// =============================================================================
// js/pages/historique.js — Page Historique
// =============================================================================
//
// Trois vues dans le même conteneur :
//   'list'   — les séances, sous deux présentations au choix (boutons de
//              l'en-tête) : la liste groupée par mois, ou le calendrier (un
//              mois à la fois, jours d'entraînement marqués, un tap sur un
//              jour montre ses séances). Recherche (nom de séance ou
//              d'exercice) et filtre par exercice s'appliquent aux deux.
//              Tirer pour rafraîchir ; appui long sur une carte pour supprimer.
//   'detail' — une séance : stats, exercices, séries ; refaire, partager,
//              modifier, supprimer ;
//   'edit'   — correction d'une séance terminée (nom, début, durée, exercices,
//              séries, notes), enregistrée explicitement.
//
// Détail et éditeur sont des sous-vues : chacune ouvre une couche de
// js/back.js, « retour » les referme l'une après l'autre.
//
// Route `#historique/<idDeSéance>` : ouvre directement le détail de cette
// séance (lien depuis la fiche d'un exercice : `navigate('historique', id)`).
// Ce détail n'a pas de liste « dessous » : « retour » — bouton matériel ou
// flèche à l'écran — ramène à l'écran d'où l'on vient. Identifiant inconnu
// (séance supprimée depuis) : la liste s'affiche, avec un message.
//
// Toute suppression ou modification passe par recomputeDerived() : records,
// volumes et compteurs d'utilisation dépendent de l'historique entier. Le
// `lastUsedAt` de la routine d'origine est recalculé de la même façon.
//
// Premier jour de la semaine du calendrier : `profile.settings.firstDayOfWeek`
// (1 = lundi, valeur par défaut ; 0 = dimanche).

import { t, tn, getLocale } from '../i18n.js';
import {
  dbGetAllSessions, dbGetAllExercises, dbGetProfile, dbPutSession, dbDelete, dbTransaction,
} from '../db.js';
import { getState } from '../store.js';
import { navigate, getCurrentRoute } from '../router.js';
import { openPageLayer, afterBackSettled } from '../back.js';
import { animateViewIn } from '../utils/view-anim.js';
import { showToast } from '../components/toast.js';
import { confirmDialog } from '../components/dialog.js';
import { openSetTypeMenu, openTempoEditor, openRpePicker } from '../components/set-type-menu.js';
import { openExercisePicker } from '../components/exercise-picker.js';
import { recomputeDerived } from '../utils/stats.js';
import {
  formatSet, formatTempo, formatTempoShort, setTypeAbbr as typeAbbr,
  isTempoType, normalizeTempo, applySetType,
  SET_FIELDS, setColumns, typingClock, durationFromDigits,
  formatClock as formatSetClock, formatRpe, normalizeRpe,
} from '../utils/set-fields.js';
import { supersetGroups, normalizeSupersets } from '../utils/supersets.js';
import {
  firstDayOfWeek,
  formatDuration,
  formatDate,
  formatDateShort,
  formatMonthYear,
  groupBy,
  formatWeight,
  formatNumber,
  toDateInputValue,
  fromDateInputValue,
  normalize,
  escapeHtml,
} from '../utils/helpers.js';

// ---------------------------------------------------------------------------
// Utilitaires locaux
// ---------------------------------------------------------------------------

/** Nombre d'exercices listés sur une carte avant « + n autres ». */
const CARD_MAX_EXERCISES = 4;

/**
 * Séance dont le détail se rouvre au prochain affichage de la page. Posé
 * quand on part vers la fiche d'un exercice : « retour » ramène alors au
 * détail qu'on lisait, pas en haut de la liste (la page est recréée par le
 * routeur à chaque changement de route).
 */
let _resumeSessionId = null;

/**
 * Présentation choisie, gardée tant que l'appli reste ouverte : la page est
 * recréée à chaque changement d'onglet, et retrouver la liste alors qu'on
 * venait de passer au calendrier serait déroutant.
 * `month` : mois affiché par le calendrier ({ year, month }), null = mois courant.
 */
const _listPrefs = { mode: 'list', month: null };

/** Abréviation du type de série (une série normale porte son numéro ou « N »). */
function setTypeAbbr(type, fallback = 'N') {
  return typeAbbr(type) || fallback;
}

/** Libellés des types de série autres que « normale » (texte partagé). */
const SET_TYPE_LABEL = {
  warmup:    'session.set_type_warmup',
  drop:      'session.set_type_drop',
  failure:   'session.set_type_failure',
  positive:  'session.set_type_positive',
  negative:  'session.set_type_negative',
  isometric: 'session.set_type_isometric',
  tempo:     'session.set_type_tempo',
};

/** Heure « 18:05 » dans la langue de l'appli (pas celle du navigateur). */
function formatClock(timestamp) {
  return new Date(timestamp).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
}

const pad2 = (n) => String(n).padStart(2, '0');

const capitalize = (str) => str.charAt(0).toUpperCase() + str.slice(1);

/** Fin d'une séance (ms) : celle enregistrée, sinon début + durée. */
function sessionEnd(session) {
  if (Number.isFinite(session?.endTime)) return session.endTime;
  return (Number(session?.startTime) || 0) + (Number(session?.duration) || 0) * 1000;
}

/**
 * Recalcule le `lastUsedAt` de routines d'après les séances qui restent en
 * base : la fin de la plus récente séance issue de la routine, ou null s'il
 * n'y en a plus. À appeler après la suppression d'une séance ou le changement
 * de sa date — l'écran de séance ne pose cette valeur qu'à la fin d'une séance.
 *
 * Lecture et écriture dans une seule transaction ; une routine supprimée
 * depuis est ignorée, et rien n'est écrit si la valeur est déjà juste.
 *
 * @param {(string|null|undefined)[]} routineIds
 * @returns {Promise<void>}
 */
async function refreshRoutinesLastUsed(routineIds) {
  const ids = [...new Set(routineIds.filter(Boolean))];
  if (ids.length === 0) return;

  await dbTransaction(['sessions', 'routines'], 'readwrite', (tx) => {
    const byRoutine = tx.objectStore('sessions').index('routineId');
    const routines  = tx.objectStore('routines');

    for (const id of ids) {
      const routineReq = routines.get(id);
      routineReq.onsuccess = () => {
        const routine = routineReq.result;
        if (!routine) return;

        const sessionsReq = byRoutine.getAll(id);
        sessionsReq.onsuccess = () => {
          let last = null;
          for (const session of sessionsReq.result) {
            const end = sessionEnd(session);
            if (end > 0 && (last === null || end > last)) last = end;
          }
          if ((routine.lastUsedAt ?? null) !== last) routines.put({ ...routine, lastUsedAt: last });
        };
      };
    }
  });
}

/**
 * Copie un texte dans le presse-papiers.
 * @returns {Promise<boolean>} false si aucun moyen n'a fonctionné
 */
async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission refusée ou contexte non sécurisé : on tente l'ancienne méthode
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Série vide et cochée : point de départ d'une série ou d'un exercice ajouté. */
const blankSet = (values = {}) => ({
  src: null, type: 'normal', weight: '', reps: '', duration: '', distance: '', completed: true, ...values,
});

/** Colonnes de chaque champ, toutes catégories confondues (libellés compris). */
const ANY_FIELD_COLUMN = (field) =>
  [...setColumns('barbell'), ...setColumns('cardio')].find(col => col.field === field);

/**
 * Copie de travail d'une séance pour l'éditeur. Les champs gardent le texte
 * saisi (chaînes) ; `src` pointe sur l'exercice ou la série d'origine, dont
 * les autres champs (isPR, duration…) seront repris à l'enregistrement
 * (null : ajouté dans l'éditeur).
 *
 * Les lignes de minuteur (`type: 'timer'`) ne sont pas modifiables : elles
 * restent dans la liste, à leur place, marquées `hidden`, et sont réécrites
 * telles quelles.
 */
function makeDraft(session) {
  const start    = new Date(session.startTime);
  const duration = Math.max(0, Math.floor(Number(session.duration) || 0));
  return {
    name:    String(session.name ?? ''),
    date:    toDateInputValue(session.startTime),
    time:    `${pad2(start.getHours())}:${pad2(start.getMinutes())}`,
    hours:   String(Math.floor(duration / 3600)),
    minutes: String(Math.floor((duration % 3600) / 60)),
    exercises: (session.exercises || []).map(ex => ({
      src:          ex ?? null,
      exerciseId:   ex?.exerciseId ?? null,
      exerciseName: String(ex?.exerciseName ?? ''),
      note:         String(ex?.note ?? ''),
      sets: (ex?.sets || []).map(set => (!set || set.type === 'timer')
        ? { hidden: true, src: set }
        : {
            src:       set,
            type:      set.type || 'normal',
            tempo:     isTempoType(set.type) ? normalizeTempo(set.type, set.tempo) : undefined,
            weight:    set.weight > 0 ? String(set.weight) : '',
            reps:      set.reps > 0 ? String(set.reps) : '',
            duration:  set.duration > 0 ? formatSetClock(set.duration) : '',
            distance:  set.distance > 0 ? String(set.distance) : '',
            rpe:       normalizeRpe(set.rpe) ?? undefined,
            completed: Boolean(set.completed),
          }),
    })),
  };
}

/** Nombre saisi → nombre ≥ 0 (champ vide = 0), ou null si ce n'en est pas un. */
function parseAmount(str, { integer = false } = {}) {
  const raw = String(str ?? '').trim();
  if (raw === '') return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  if (integer && !Number.isInteger(n)) return null;
  return n;
}

/** Icône « calendrier » (absente du sous-ensemble Font Awesome embarqué). */
const CALENDAR_ICON = `
  <svg class="hist-switch__svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
       stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>
  </svg>`;

// =============================================================================
// Page
// =============================================================================

export default class HistoriquePage {
  /**
   * @param {HTMLElement} container
   * @param {{ id?: string|null }} [params] - `id` : séance à ouvrir d'emblée
   *   (route `#historique/<id>`)
   */
  constructor(container, params = {}) {
    this.container = container;
    this._routeSessionId = params?.id ?? null;

    // État
    this._view            = 'list';   // 'list' | 'detail' | 'edit'
    this._sessions        = [];
    this._exercises       = new Map(); // id → exercice (noms actuels)
    this._selectedSession = null;
    this._destroyed       = false;

    // Liste : présentation, recherche, filtre, calendrier
    this._mode           = _listPrefs.mode;   // 'list' | 'calendar'
    this._query          = '';
    this._exerciseFilter = null;              // id d'exercice, ou null
    this._haystacks      = new Map();         // id de séance → texte cherché (normalisé)
    this._firstDay       = 1;                 // 1 = lundi, 0 = dimanche
    this._calMonth       = _listPrefs.month;  // { year, month } ; null = mois courant
    this._calDay         = null;              // jour sélectionné « AAAA-MM-JJ », ou null

    // Sous-vues : couches « retour » et défilement de la vue quittée
    this._detailLayer  = null;
    this._rootDetail   = false;  // détail ouvert par la route #historique/<id>
    this._editLayer    = null;
    this._listScroll   = 0;
    this._detailScroll = 0;

    // Éditeur
    this._draft        = null;   // copie de travail (makeDraft)
    this._draftInitial = '';     // son état à l'ouverture (JSON), pour savoir si elle a changé
    this._saving       = false;
    this._leavePrompt  = null;   // confirmation « quitter sans enregistrer » en cours
    this._navGuard     = null;   // écouteur qui retient un changement d'onglet

    // Appui long
    this._pressTimer     = null;
    this._pressStartX    = 0;
    this._pressStartY    = 0;
    this._pressingCard   = null;
    this._longPressFired = false;

    // Tirer pour rafraîchir
    this._ptrHandlers = null;
  }

  // ---------------------------------------------------------------------------
  // API publique (routeur)
  // ---------------------------------------------------------------------------

  async render() {
    await this._loadData();

    // #historique/<id> : le détail de cette séance, directement
    if (this._routeSessionId) {
      _resumeSessionId = null;
      const target = this._sessions.find(s => s.id === this._routeSessionId);
      if (target) {
        this._openDetail(target, { root: true });
        return;
      }
      showToast(t('history.not_found'), 'error');
    }

    const resumeId = _resumeSessionId;
    _resumeSessionId = null;
    const session = resumeId ? this._sessions.find(s => s.id === resumeId) : null;

    if (session) this._openDetail(session);
    else this._renderList();
  }

  /**
   * Fin d'une séance : la liste doit montrer la nouvelle séance, mais un
   * détail ou un éditeur ouvert reste ouvert (sans ce crochet, le routeur
   * recréerait la page et la saisie en cours serait perdue).
   */
  async onSessionComplete() {
    await this._loadData();
    if (this._destroyed) return;

    if (this._view === 'list') {
      this._renderList();
      return;
    }

    const fresh = this._sessions.find(s => s.id === this._selectedSession?.id);
    if (!fresh) {
      // La séance affichée n'existe plus : retour à la liste.
      this._abandonSubViews();
      this._showList();
      return;
    }
    this._selectedSession = fresh;
    // L'éditeur garde sa copie de travail : on ne redessine que le détail.
    if (this._view === 'detail') this._renderDetail();
  }

  destroy() {
    this._destroyed = true;
    this._clearPressTimer();
    this._removePullToRefresh();
    this._setNavGuard(false);
  }

  // ---------------------------------------------------------------------------
  // Données
  // ---------------------------------------------------------------------------

  async _loadData() {
    const [sessions, exercises, profile] = await Promise.all([
      dbGetAllSessions(),
      dbGetAllExercises().catch(() => []),
      dbGetProfile().catch(() => null),
    ]);
    // Plus récentes d'abord
    this._sessions  = sessions.sort((a, b) => b.startTime - a.startTime);
    this._exercises = new Map(exercises.map(e => [e.id, e]));
    this._haystacks.clear();

    // Réglage « Premier jour de la semaine » (absent des anciens profils : lundi)
    this._firstDay = firstDayOfWeek(profile);
  }

  /**
   * Nom à afficher pour un exercice d'une séance : le nom actuel s'il existe
   * encore (il a pu être renommé depuis), sinon la copie gardée dans la séance.
   */
  _exerciseName(ex) {
    return this._exercises.get(ex?.exerciseId)?.name || ex?.exerciseName || '?';
  }

  // ---------------------------------------------------------------------------
  // Recherche et filtre
  // ---------------------------------------------------------------------------

  /**
   * Texte dans lequel la recherche cherche, pour une séance : son nom et ceux
   * de ses exercices (nom actuel ET copie gardée dans la séance, pour qu'un
   * exercice renommé se retrouve sous ses deux noms). Sans accents ni majuscules.
   */
  _haystack(session) {
    let text = this._haystacks.get(session.id);
    if (text === undefined) {
      const parts = [session.name];
      for (const ex of (session.exercises || [])) {
        parts.push(this._exercises.get(ex?.exerciseId)?.name, ex?.exerciseName);
      }
      text = normalize(parts.filter(Boolean).join(' \n '));
      this._haystacks.set(session.id, text);
    }
    return text;
  }

  _hasFilters() {
    return this._query.trim() !== '' || this._exerciseFilter !== null;
  }

  /** Séances retenues par la recherche (tous les mots saisis) et le filtre d'exercice. */
  _filteredSessions() {
    const tokens = normalize(this._query).split(/\s+/).filter(Boolean);
    const exId   = this._exerciseFilter;
    if (tokens.length === 0 && exId === null) return this._sessions;

    return this._sessions.filter(session => {
      if (exId !== null && !(session.exercises || []).some(ex => ex?.exerciseId === exId)) return false;
      if (tokens.length === 0) return true;
      const text = this._haystack(session);
      return tokens.every(tk => text.includes(tk));
    });
  }

  /** Exercices (encore existants) présents dans au moins une séance. */
  _exercisesInHistory() {
    const ids = new Set();
    for (const session of this._sessions) {
      for (const ex of (session.exercises || [])) ids.add(ex?.exerciseId);
    }
    return [...this._exercises.values()].filter(ex => ids.has(ex.id));
  }

  // ---------------------------------------------------------------------------
  // VUE LISTE
  // ---------------------------------------------------------------------------

  /** Revient à la liste (fermeture du détail). */
  _showList() {
    this._view            = 'list';
    this._selectedSession = null;
    this._detailLayer     = null;
    this._rootDetail      = false;
    this._renderList();
    this.container.scrollTop = this._listScroll;
    animateViewIn(this.container, 'back');
  }

  _renderList() {
    this._removePullToRefresh();

    if (this._sessions.length === 0) {
      this.container.innerHTML = `
        <div class="page">
          <div class="page-header">
            <h1 class="page-title">${t('history.title')}</h1>
          </div>
          <div class="empty-state">
            <i class="fa-solid fa-clock-rotate-left empty-state__icon" aria-hidden="true"></i>
            <p class="empty-state__title">${t('history.empty')}</p>
            <p class="empty-state__text">${t('history.empty_sub')}</p>
          </div>
        </div>`;
      return;
    }

    const modeBtn = (mode, icon, label) => `
      <button type="button" class="hist-switch__btn${this._mode === mode ? ' hist-switch__btn--active' : ''}"
              data-mode="${mode}" aria-pressed="${this._mode === mode}" aria-label="${escapeHtml(t(label))}">
        ${icon}
      </button>`;

    const filterName = this._exerciseFilter !== null
      ? (this._exercises.get(this._exerciseFilter)?.name ?? '?')
      : null;
    const filterChipHtml = filterName !== null
      ? `<div class="hist-filter-row">
           <button type="button" class="hist-filter-chip" id="hist-filter-clear"
                   aria-label="${escapeHtml(t('history.filter_remove', { name: filterName }))}">
             <i class="fa-solid fa-dumbbell" aria-hidden="true"></i>
             <span class="hist-filter-chip__name">${escapeHtml(filterName)}</span>
             <i class="fa-solid fa-xmark" aria-hidden="true"></i>
           </button>
         </div>`
      : '';

    this.container.innerHTML = `
      <div class="page">
        <div id="ptr-indicator" class="ptr-indicator">
          <i class="fa-solid fa-arrow-down ptr-indicator__icon" aria-hidden="true"></i>
        </div>
        <div class="page-header hist-header">
          <h1 class="page-title">${t('history.title')}</h1>
          <div class="hist-switch" role="group" aria-label="${escapeHtml(t('history.view_label'))}">
            ${modeBtn('list', '<i class="fa-solid fa-list" aria-hidden="true"></i>', 'history.view_list')}
            ${modeBtn('calendar', CALENDAR_ICON, 'history.view_calendar')}
          </div>
        </div>

        <div class="hist-tools">
          <div class="hist-search">
            <i class="fa-solid fa-magnifying-glass hist-search__icon" aria-hidden="true"></i>
            <input class="hist-search__input" id="hist-search" type="search" autocomplete="off"
                   enterkeyhint="search" spellcheck="false"
                   placeholder="${escapeHtml(t('history.search_ph'))}"
                   aria-label="${escapeHtml(t('history.search_ph'))}"
                   value="${escapeHtml(this._query)}">
            <button type="button" class="hist-search__clear" id="hist-search-clear"
                    aria-label="${escapeHtml(t('history.search_clear'))}"${this._query ? '' : ' hidden'}>
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>
          <button type="button" class="hist-filter-btn${filterName !== null ? ' hist-filter-btn--active' : ''}"
                  id="hist-filter-btn" aria-label="${escapeHtml(t('history.filter_exercise'))}">
            <i class="fa-solid fa-sliders" aria-hidden="true"></i>
          </button>
        </div>
        ${filterChipHtml}

        <div id="hist-results"></div>
      </div>`;

    this._renderResults();
    this._bindListEvents();
  }

  /**
   * (Re)dessine ce qui dépend de la recherche, du filtre et de la
   * présentation — et rien d'autre : le champ de recherche garde le focus et
   * le curseur pendant la frappe.
   */
  _renderResults() {
    const box = this.container.querySelector('#hist-results');
    if (!box) return;

    const sessions = this._filteredSessions();
    const foundHtml = this._hasFilters()
      ? `<p class="hist-found" role="status">${escapeHtml(tn('history.found', sessions.length))}</p>`
      : '';

    if (this._mode === 'calendar') {
      box.innerHTML = foundHtml + this._calendarHtml(sessions);
      return;
    }

    if (sessions.length === 0) {
      box.innerHTML = `
        <div class="empty-state hist-noresult">
          <i class="fa-solid fa-magnifying-glass empty-state__icon" aria-hidden="true"></i>
          <p class="empty-state__title">${t('history.no_result')}</p>
          <button type="button" class="btn btn--secondary" data-action="clear-filters">
            ${t('history.clear_filters')}
          </button>
        </div>`;
      return;
    }

    // Regroupement par mois (ordre d'insertion conservé → déjà trié)
    const grouped = groupBy(sessions, s => formatMonthYear(s.startTime));

    let sectionsHtml = '';
    for (const [month, monthSessions] of grouped) {
      const countLabel = tn('history.month_count', monthSessions.length);
      sectionsHtml += `
        <section class="hist-month">
          <div class="hist-month__label">
            ${escapeHtml(month)}
            <span class="hist-month__count">${escapeHtml(countLabel)}</span>
          </div>
          ${monthSessions.map(s => this._sessionCardHtml(s)).join('')}
        </section>`;
    }

    box.innerHTML = `${foundHtml}<div class="hist-list">${sectionsHtml}</div>`;
  }

  /**
   * Résumé des exercices d'une séance pour sa carte : « 3 × Squat (Barre) »,
   * où 3 est le nombre de séries cochées. Un exercice sans série cochée n'a
   * pas été pratiqué (même règle que les compteurs d'utilisation) : il
   * n'apparaît pas.
   */
  _cardExercisesHtml(session) {
    // Deux colonnes, comme Strong : « 3 × Squat (Barre) » | meilleure série
    const lines = [];
    for (const ex of (session.exercises || [])) {
      const done = (ex?.sets || []).filter(s => s && s.completed && s.type !== 'timer').length;
      if (done === 0) continue;
      const category = this._categoryOf(ex);
      lines.push({
        text: t('history.card_exercise', { n: done, name: this._exerciseName(ex) }),
        best: ex.bestSet ? formatSet(ex.bestSet, category) : '',
        pr:   (ex.sets || []).some(s => s && s.isPR),
      });
    }
    if (lines.length === 0) return '';

    // Un seul exercice de trop tient sur la ligne qu'occuperait « + 1 autre ».
    const shown = lines.length > CARD_MAX_EXERCISES + 1 ? lines.slice(0, CARD_MAX_EXERCISES) : lines;
    const rest  = lines.length - shown.length;

    return `
      <span class="hist-card__exercises">
        <span class="hist-card__col-label" aria-hidden="true">${escapeHtml(t('history.card_exercises'))}</span>
        <span class="hist-card__col-label" aria-hidden="true">${escapeHtml(t('history.best_set'))}</span>
        ${shown.map(line => `
          <span class="hist-card__exercise">${escapeHtml(line.text)}</span>
          <span class="hist-card__best">${escapeHtml(line.best)}${line.pr
            ? ` <i class="fa-solid fa-trophy hist-card__best-pr" aria-label="${escapeHtml(t('session.pr_badge'))}"></i>` : ''}</span>`).join('')}
        ${rest > 0 ? `<span class="hist-card__more">${escapeHtml(tn('history.more_exercises', rest))}</span>` : ''}
      </span>`;
  }

  _sessionCardHtml(session) {
    const dateStr     = formatDateShort(session.startTime);
    const timeStr     = formatClock(session.startTime);
    const durationStr = formatDuration(session.duration);

    const volumeHtml = session.totalVolume > 0
      ? `<span class="hist-card__stat">
           <i class="fa-solid fa-weight-hanging" aria-hidden="true"></i>
           ${escapeHtml(formatWeight(session.totalVolume))}
         </span>`
      : '';

    const prBadgeHtml = session.prCount > 0
      ? `<span class="hist-card__pr-badge">
           <i class="fa-solid fa-trophy" aria-hidden="true"></i>
           ${escapeHtml(tn('history.prs', session.prCount))}
         </span>`
      : '';

    // Un vrai bouton : atteignable au clavier, et pas de sélection de texte à
    // l'appui long. Son contenu est donc fait de <span>.
    return `
      <button type="button" class="hist-card" data-session-id="${escapeHtml(session.id)}">
        <span class="hist-card__header">
          <span class="hist-card__name">${escapeHtml(session.name)}</span>
          <span class="hist-card__date">${escapeHtml(dateStr)} · ${escapeHtml(timeStr)}</span>
        </span>
        ${this._cardExercisesHtml(session)}
        <span class="hist-card__stats">
          <span class="hist-card__stat">
            <i class="fa-solid fa-stopwatch" aria-hidden="true"></i>
            ${escapeHtml(durationStr)}
          </span>
          ${volumeHtml}
          ${prBadgeHtml}
        </span>
      </button>`;
  }

  // ---------------------------------------------------------------------------
  // Calendrier
  // ---------------------------------------------------------------------------

  /** Mois affiché par le calendrier ({ year, month }) ; par défaut le mois courant. */
  _currentCalMonth() {
    if (!this._calMonth) {
      const now = new Date();
      this._calMonth = { year: now.getFullYear(), month: now.getMonth() };
    }
    return this._calMonth;
  }

  /** Change le mois affiché (et le retient pour le prochain passage sur l'onglet). */
  _setCalMonth(year, month) {
    const d = new Date(year, month, 1);   // normalise (mois 12 → janvier suivant)
    this._calMonth = { year: d.getFullYear(), month: d.getMonth() };
    _listPrefs.month = this._calMonth;
    this._calDay = null;
  }

  /**
   * Bornes de la navigation, en mois comptés depuis l'an 0 : de la plus
   * ancienne séance au mois courant (rien à voir avant ni après).
   */
  _calBounds() {
    const idx = (d) => d.getFullYear() * 12 + d.getMonth();
    const now = idx(new Date());
    let min = now;
    let max = now;
    for (const s of this._sessions) {
      const i = idx(new Date(s.startTime));
      if (i < min) min = i;
      if (i > max) max = i;
    }
    return { min, max, now };
  }

  /**
   * Calendrier du mois : grille des jours (jours d'entraînement marqués,
   * aujourd'hui cerclé), total du mois, puis les séances du jour choisi — ou
   * celles du mois tant qu'aucun jour n'est choisi.
   * @param {object[]} sessions - séances retenues par la recherche et le filtre
   */
  _calendarHtml(sessions) {
    const { year, month } = this._currentCalMonth();
    const bounds   = this._calBounds();
    const monthIdx = year * 12 + month;
    const first    = new Date(year, month, 1);
    const days     = new Date(year, month + 1, 0).getDate();
    const todayKey = toDateInputValue();

    // Séances du mois, par jour
    const byDay = new Map();
    const monthSessions = [];
    for (const s of sessions) {
      const d = new Date(s.startTime);
      if (d.getFullYear() !== year || d.getMonth() !== month) continue;
      monthSessions.push(s);
      const key = toDateInputValue(s.startTime);
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(s);
    }
    if (this._calDay && !byDay.has(this._calDay)) this._calDay = null;

    // En-têtes des jours, à partir du premier jour de la semaine réglé.
    // (Le 7 janvier 2024 est un dimanche : + n donne le jour n de la semaine.)
    const weekdayFmt = new Intl.DateTimeFormat(getLocale(), { weekday: 'short' });
    let weekdaysHtml = '';
    for (let i = 0; i < 7; i++) {
      const label = weekdayFmt.format(new Date(2024, 0, 7 + ((this._firstDay + i) % 7))).replace(/\.$/, '');
      weekdaysHtml += `<span class="hist-cal__weekday">${escapeHtml(label)}</span>`;
    }

    // Cases vides avant le 1er, puis les jours
    const lead = (first.getDay() - this._firstDay + 7) % 7;
    let cellsHtml = '<span class="hist-cal__blank"></span>'.repeat(lead);
    for (let day = 1; day <= days; day++) {
      const ts      = new Date(year, month, day).getTime();
      const key     = toDateInputValue(ts);
      const list    = byDay.get(key);
      const isToday = key === todayKey;
      const classes = ['hist-cal__day'];
      if (isToday) classes.push('hist-cal__day--today');

      if (!list) {
        // Jour sans séance : simple repère, rien à ouvrir
        cellsHtml += `
          <span class="${classes.join(' ')}"${isToday ? ' aria-current="date"' : ''}>
            <span class="hist-cal__num">${day}</span>
          </span>`;
        continue;
      }

      classes.push('hist-cal__day--has');
      const selected = this._calDay === key;
      if (selected) classes.push('hist-cal__day--selected');
      const label = `${formatDate(ts)}, ${tn('history.month_count', list.length)}`;
      cellsHtml += `
        <button type="button" class="${classes.join(' ')}" data-day="${key}"
                aria-pressed="${selected}"${isToday ? ' aria-current="date"' : ''}
                aria-label="${escapeHtml(label)}">
          <span class="hist-cal__num">${day}</span>
          ${list.length > 1 ? `<span class="hist-cal__count" aria-hidden="true">${list.length}</span>` : ''}
        </button>`;
    }

    // Total du mois
    let summaryHtml;
    if (monthSessions.length === 0) {
      summaryHtml = `<p class="hist-cal__summary hist-cal__summary--empty">${t('history.cal_empty_month')}</p>`;
    } else {
      const duration = monthSessions.reduce((sum, s) => sum + (Number(s.duration) || 0), 0);
      const volume   = monthSessions.reduce((sum, s) => sum + (Number(s.totalVolume) || 0), 0);
      const parts = [tn('history.month_count', monthSessions.length), formatDuration(duration)];
      if (volume > 0) parts.push(formatWeight(volume));
      summaryHtml = `<p class="hist-cal__summary">${parts.map(escapeHtml).join(' · ')}</p>`;
    }

    // Séances du jour choisi, sinon du mois
    const shown = this._calDay ? byDay.get(this._calDay) : monthSessions;
    const dayTitleHtml = this._calDay
      ? `<h3 class="hist-cal__day-title">${escapeHtml(capitalize(formatDate(fromDateInputValue(this._calDay))))}</h3>`
      : '';

    const atNow = monthIdx === bounds.now;
    return `
      <div class="hist-cal" data-month="${year}-${pad2(month + 1)}">
        <div class="hist-cal__nav">
          <button type="button" class="icon-btn hist-cal__nav-btn" data-cal="prev"
                  aria-label="${escapeHtml(t('history.cal_prev'))}"${monthIdx <= bounds.min ? ' disabled' : ''}>
            <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
          </button>
          <h2 class="hist-cal__title" aria-live="polite">${escapeHtml(formatMonthYear(first.getTime()))}</h2>
          ${atNow ? '' : `
          <button type="button" class="hist-cal__today-btn" data-cal="today">${t('history.cal_today')}</button>`}
          <button type="button" class="icon-btn hist-cal__nav-btn" data-cal="next"
                  aria-label="${escapeHtml(t('history.cal_next'))}"${monthIdx >= bounds.max ? ' disabled' : ''}>
            <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </button>
        </div>
        <div class="hist-cal__weekdays" aria-hidden="true">${weekdaysHtml}</div>
        <div class="hist-cal__grid">${cellsHtml}</div>
      </div>
      ${summaryHtml}
      ${dayTitleHtml}
      <div class="hist-cal__sessions">
        ${(shown || []).map(s => this._sessionCardHtml(s)).join('')}
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Liste : événements (délégation + appui long)
  // ---------------------------------------------------------------------------

  _bindListEvents() {
    const page = this.container.querySelector('.page');
    if (!page) return;

    this._initPullToRefresh();

    // ---- Recherche : seule la zone de résultats est redessinée ----
    const search = page.querySelector('#hist-search');
    const clear  = page.querySelector('#hist-search-clear');
    search?.addEventListener('input', () => {
      this._query = search.value;
      if (clear) clear.hidden = this._query === '';
      this._renderResults();
    });
    // « Rechercher » du clavier : rien à valider, on le referme
    search?.addEventListener('keydown', e => { if (e.key === 'Enter') search.blur(); });

    // ---- Appui long → suppression (raccourci : le bouton visible est dans le détail) ----
    page.addEventListener('pointerdown', e => {
      const card = e.target.closest('.hist-card');
      if (!card) return;

      this._clearPressTimer();
      this._pressStartX    = e.clientX;
      this._pressStartY    = e.clientY;
      this._pressingCard   = card;
      this._longPressFired = false;
      card.classList.add('hist-card--pressing');

      this._pressTimer = setTimeout(() => {
        this._pressTimer = null;
        card.classList.remove('hist-card--pressing');
        this._pressingCard   = null;
        this._longPressFired = true;
        this._confirmDelete(card.dataset.sessionId);
      }, 500);
    });

    page.addEventListener('pointermove', e => {
      if (!this._pressTimer) return;
      const dx = Math.abs(e.clientX - this._pressStartX);
      const dy = Math.abs(e.clientY - this._pressStartY);
      if (dx > 5 || dy > 5) this._clearPressTimer();
    });

    const cancelPress = () => this._clearPressTimer();
    page.addEventListener('pointerup',     cancelPress);
    page.addEventListener('pointercancel', cancelPress);

    page.addEventListener('click', e => {
      // ---- Présentation : liste / calendrier ----
      const modeBtn = e.target.closest('.hist-switch__btn');
      if (modeBtn) {
        const mode = modeBtn.dataset.mode;
        if (mode && mode !== this._mode) {
          this._mode = mode;
          _listPrefs.mode = mode;
          this._calDay = null;
          page.querySelectorAll('.hist-switch__btn').forEach(btn => {
            const on = btn.dataset.mode === mode;
            btn.classList.toggle('hist-switch__btn--active', on);
            btn.setAttribute('aria-pressed', String(on));
          });
          this._renderResults();
        }
        return;
      }

      // ---- Recherche et filtre ----
      if (e.target.closest('#hist-search-clear')) {
        this._query = '';
        if (search) { search.value = ''; search.focus(); }
        if (clear) clear.hidden = true;
        this._renderResults();
        return;
      }
      if (e.target.closest('#hist-filter-btn')) {
        this._pickExerciseFilter();
        return;
      }
      if (e.target.closest('#hist-filter-clear')) {
        this._exerciseFilter = null;
        this._renderList();
        this.container.querySelector('#hist-filter-btn')?.focus({ preventScroll: true });
        return;
      }
      if (e.target.closest('[data-action="clear-filters"]')) {
        this._query = '';
        this._exerciseFilter = null;
        this._renderList();
        return;
      }

      // ---- Calendrier : mois précédent / suivant / courant, choix d'un jour ----
      const calBtn = e.target.closest('[data-cal]');
      if (calBtn) {
        const { year, month } = this._currentCalMonth();
        const action = calBtn.dataset.cal;
        if (action === 'today') {
          const now = new Date();
          this._setCalMonth(now.getFullYear(), now.getMonth());
        } else {
          this._setCalMonth(year, month + (action === 'next' ? 1 : -1));
        }
        this._renderResults();
        // Le rendu a remplacé le bouton : le focus le suit (clavier), ou va au
        // titre du mois si le bouton est maintenant désactivé ou absent.
        const again = this.container.querySelector(`[data-cal="${action}"]:not(:disabled)`);
        (again ?? this.container.querySelector('[data-cal]:not(:disabled)'))?.focus({ preventScroll: true });
        return;
      }
      const dayBtn = e.target.closest('.hist-cal__day[data-day]');
      if (dayBtn) {
        // Un second tap sur le même jour revient aux séances du mois
        this._calDay = this._calDay === dayBtn.dataset.day ? null : dayBtn.dataset.day;
        this._renderResults();
        this.container.querySelector(`.hist-cal__day[data-day="${dayBtn.dataset.day}"]`)?.focus({ preventScroll: true });
        return;
      }

      // ---- Tap sur une carte → détail ----
      // Le clic de relâchement qui suit un appui long n'ouvre pas le détail
      if (this._longPressFired) {
        this._longPressFired = false;
        return;
      }

      const card = e.target.closest('.hist-card');
      if (!card) return;

      const session = this._sessions.find(s => s.id === card.dataset.sessionId);
      if (session) this._openDetail(session);
    });
  }

  /** Choix de l'exercice du filtre, parmi ceux qui figurent dans l'historique. */
  _pickExerciseFilter() {
    openExercisePicker({
      exercises:       this._exercisesInHistory(),
      title:           t('history.filter_exercise'),
      includeArchived: true,   // un exercice archivé a toujours ses séances
      onPick: (exercise) => {
        if (this._destroyed || this._view !== 'list') return;
        this._exerciseFilter = exercise.id;
        this._renderList();
      },
    });
  }

  _clearPressTimer() {
    if (this._pressTimer) {
      clearTimeout(this._pressTimer);
      this._pressTimer = null;
    }
    if (this._pressingCard) {
      this._pressingCard.classList.remove('hist-card--pressing');
      this._pressingCard = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Tirer pour rafraîchir (vue liste seulement)
  // ---------------------------------------------------------------------------

  _removePullToRefresh() {
    if (!this._ptrHandlers) return;
    this.container.removeEventListener('touchstart',  this._ptrHandlers.onTouchStart);
    this.container.removeEventListener('touchmove',   this._ptrHandlers.onTouchMove);
    this.container.removeEventListener('touchend',    this._ptrHandlers.onTouchEnd);
    this.container.removeEventListener('touchcancel', this._ptrHandlers.onTouchCancel);
    this._ptrHandlers = null;
  }

  _initPullToRefresh() {
    const container = this.container;   // élément qui défile
    const THRESHOLD = 60;               // px à tirer pour déclencher au relâchement

    // Appelé à chaque rendu de la liste : on repart d'écouteurs neufs.
    this._removePullToRefresh();

    const indicator = container.querySelector('#ptr-indicator');
    if (!indicator) return;

    let startY     = 0;
    let pulling    = false;
    let refreshing = false;

    const reset = () => {
      pulling = false;
      indicator.classList.remove('ptr-indicator--pulling', 'ptr-indicator--ready');
    };

    const onTouchStart = (e) => {
      if (container.scrollTop > 0 || refreshing || e.touches.length !== 1) return;
      startY  = e.touches[0].clientY;
      pulling = true;
    };

    const onTouchMove = (e) => {
      if (!pulling || refreshing) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0) { reset(); return; }

      // Empêche le rafraîchissement natif du navigateur
      if (e.cancelable) e.preventDefault();

      indicator.classList.add('ptr-indicator--pulling');
      indicator.classList.toggle('ptr-indicator--ready', dy >= THRESHOLD);
    };

    const onTouchEnd = async () => {
      if (!pulling || refreshing) return;
      const ready = indicator.classList.contains('ptr-indicator--ready');
      reset();
      if (!ready) return;

      refreshing = true;
      indicator.classList.add('ptr-indicator--refreshing');
      indicator.innerHTML = '<div class="ptr-indicator__spinner"></div>';

      try {
        await this._loadData();
      } catch (err) {
        console.error('[Historique] Rafraîchissement impossible :', err);
        showToast(t('state.error'), 'error');
      }
      refreshing = false;
      // Entre-temps l'utilisateur a pu ouvrir une séance ou changer d'onglet :
      // on ne redessine la liste que si elle est encore affichée.
      if (!this._destroyed && this._view === 'list') this._renderList();
    };

    const onTouchCancel = () => reset();

    container.addEventListener('touchstart',  onTouchStart,  { passive: true });
    container.addEventListener('touchmove',   onTouchMove,   { passive: false });
    container.addEventListener('touchend',    onTouchEnd,    { passive: true });
    container.addEventListener('touchcancel', onTouchCancel, { passive: true });

    this._ptrHandlers = { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel };
  }

  // ---------------------------------------------------------------------------
  // VUE DÉTAIL
  // ---------------------------------------------------------------------------

  /**
   * @param {object}  session
   * @param {object}  [opts]
   * @param {boolean} [opts.root=false] - détail ouvert par la route
   *   `#historique/<id>` : pas de liste dessous, donc pas de couche « retour »
   *   (le retour du navigateur ramène à l'écran précédent).
   */
  _openDetail(session, { root = false } = {}) {
    this._listScroll      = this._view === 'list' ? this.container.scrollTop : 0;
    this._selectedSession = session;
    this._view            = 'detail';
    this._rootDetail      = root;
    this._renderDetail();
    this.container.scrollTop = 0;
    animateViewIn(this.container, 'forward');
    // « Retour » (bouton à l'écran ou bouton matériel) → liste
    this._detailLayer = root ? null : openPageLayer(() => this._showList());
  }

  /**
   * Quitte un détail ouvert par `#historique/<id>` : retour à l'écran d'où
   * l'on vient (la fiche de l'exercice) ; s'il n'y en a pas — adresse ouverte
   * directement — la liste de l'historique.
   */
  _leaveRootDetail() {
    if (history.length > 1) afterBackSettled(() => history.back());
    else navigate('historique');
  }

  _renderDetail() {
    const session = this._selectedSession;
    if (!session) return;
    this._removePullToRefresh();

    const dateStr     = `${formatDate(session.startTime)} · ${formatClock(session.startTime)}`;
    const durationStr = formatDuration(session.duration);

    const volumeHtml = session.totalVolume > 0
      ? `<div class="hist-detail__stat">
           <span class="hist-detail__stat-value">${escapeHtml(formatWeight(session.totalVolume))}</span>
           <span class="hist-detail__stat-label"><i class="fa-solid fa-weight-hanging" aria-hidden="true"></i></span>
         </div>`
      : '';

    const prHtml = session.prCount > 0
      ? `<div class="hist-detail__stat">
           <span class="hist-detail__stat-value">${escapeHtml(formatNumber(session.prCount))}</span>
           <span class="hist-detail__stat-label"><i class="fa-solid fa-trophy" aria-hidden="true"></i></span>
         </div>`
      : '';

    const groups = supersetGroups(session.exercises || []);
    const exercisesHtml = (session.exercises || [])
      .map((ex, i) => this._exerciseHtml(ex, groups[i]))
      .join('');

    this.container.innerHTML = `
      <div class="page">
        <div class="hist-detail__header">
          <button type="button" class="icon-btn" id="hist-back-btn" aria-label="${escapeHtml(t('action.back'))}">
            <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
          </button>
          <span class="hist-detail__title">${escapeHtml(session.name)}</span>
          <button type="button" class="icon-btn" id="hist-edit-btn" aria-label="${escapeHtml(t('history.edit'))}">
            <i class="fa-solid fa-pen" aria-hidden="true"></i>
          </button>
          <button type="button" class="icon-btn btn--danger" id="hist-delete-btn" aria-label="${escapeHtml(t('action.delete'))}">
            <i class="fa-solid fa-trash" aria-hidden="true"></i>
          </button>
        </div>

        <div class="hist-detail">
          <p class="hist-detail__date">${escapeHtml(dateStr)}</p>

          <div class="hist-detail__stats">
            <div class="hist-detail__stat">
              <span class="hist-detail__stat-value">${escapeHtml(durationStr)}</span>
              <span class="hist-detail__stat-label"><i class="fa-solid fa-stopwatch" aria-hidden="true"></i></span>
            </div>
            ${volumeHtml}
            ${prHtml}
          </div>

          <div class="hist-detail__actions">
            <button type="button" class="btn btn--primary hist-detail__repeat" id="hist-repeat-btn">
              <i class="fa-solid fa-rotate-right" aria-hidden="true"></i>
              ${t('history.repeat')}
            </button>
            <button type="button" class="btn btn--secondary hist-detail__share" id="hist-share-btn">
              <i class="fa-solid fa-arrow-up-from-bracket" aria-hidden="true"></i>
              ${t('history.share')}
            </button>
          </div>

          <div class="hist-detail__exercises">
            ${exercisesHtml}
          </div>
        </div>
      </div>`;

    this._bindDetailEvents();
  }

  /**
   * @param {object} exercise - bloc de la séance
   * @param {object|null} [ss] - sa super-série (supersetGroups), s'il en fait partie
   */
  _exerciseHtml(exercise, ss = null) {
    const name     = this._exerciseName(exercise);
    const category = this._categoryOf(exercise);
    const ssTag = ss
      ? `<span class="hist-exercise__ss-tag"><i class="fa-solid fa-link" aria-hidden="true"></i>${escapeHtml(t('set.superset_tag', { letter: ss.letter }))}</span>`
      : '';

    let bestSetHtml = '';
    const best = exercise.bestSet ? formatSet(exercise.bestSet, category) : '';
    if (best) {
      bestSetHtml = `
        <p class="hist-exercise__best-set">
          <i class="fa-solid fa-star" aria-hidden="true"></i>
          ${t('session.best_set')} : ${escapeHtml(best)}
        </p>`;
    }

    const noteHtml = exercise.note
      ? `<p class="hist-exercise__note">${escapeHtml(exercise.note)}</p>`
      : '';

    // Les lignes de minuteur ne sont pas des séries : elles ne s'affichent pas.
    const setsHtml = (exercise.sets || [])
      .filter(set => set && set.type !== 'timer')
      .map(set => this._setRowHtml(set, category))
      .join('');

    // Le nom mène à la fiche de l'exercice s'il existe encore (un exercice
    // supprimé depuis n'a plus de fiche : simple texte).
    const nameHtml = this._exercises.has(exercise.exerciseId)
      ? `<button type="button" class="hist-exercise__link" data-exercise-id="${escapeHtml(exercise.exerciseId)}">
           <span class="hist-exercise__name">${escapeHtml(name)}</span>
           <i class="fa-solid fa-chevron-right hist-exercise__chevron" aria-hidden="true"></i>
         </button>`
      : `<p class="hist-exercise__name hist-exercise__name--plain">${escapeHtml(name)}</p>`;

    return `
      <div class="hist-exercise${ss ? ' hist-exercise--superset' : ''}">
        <div class="hist-exercise__header">
          ${ssTag}
          ${nameHtml}
          ${bestSetHtml}
        </div>
        ${noteHtml}
        <div class="hist-sets">
          ${setsHtml}
        </div>
      </div>`;
  }

  /** Catégorie d'un exercice de séance (fiche actuelle, sinon copie gardée). */
  _categoryOf(exercise) {
    return this._exercises.get(exercise?.exerciseId)?.category ?? exercise?.category;
  }

  /**
   * Série en texte selon la catégorie de l'exercice (« 22,5 kg × 8 »,
   * « +10 kg × 8 », « 12 réps », « 0:45 », « 5 km en 25:00 ») ; une série à
   * exécution contrôlée y joint ses durées (« 22,5 kg × 8 · 5 s »).
   */
  _setValueText(set, category) {
    const rpe   = formatRpe(set);
    const value = (formatSet(set, category) || '—') + (rpe ? ` ${rpe}` : '');
    const tempo = formatTempo(set);
    return tempo ? `${value} · ${tempo}` : value;
  }

  _setRowHtml(set, category) {
    const abbr     = setTypeAbbr(set.type);
    const valueStr = this._setValueText(set, category);
    const incomplete = !set.completed ? ' hist-set-row--incomplete' : '';

    let markHtml;
    if (set.isPR) {
      markHtml = `<span class="hist-set-row__mark hist-set-row__mark--pr" title="${escapeHtml(t('session.new_pr'))}">
                    <i class="fa-solid fa-star" aria-hidden="true"></i>
                  </span>`;
    } else if (set.completed) {
      markHtml = `<span class="hist-set-row__mark">
                    <i class="fa-solid fa-check" aria-hidden="true"></i>
                  </span>`;
    } else {
      markHtml = `<span class="hist-set-row__mark">
                    <i class="fa-regular fa-circle" aria-hidden="true"></i>
                  </span>`;
    }

    return `
      <div class="hist-set-row${incomplete}">
        <span class="hist-set-row__type">${escapeHtml(abbr)}</span>
        <span class="hist-set-row__value">${escapeHtml(valueStr)}</span>
        ${markHtml}
      </div>`;
  }

  _bindDetailEvents() {
    const page = this.container.querySelector('.page');
    if (!page) return;

    page.addEventListener('click', e => {
      if (e.target.closest('#hist-back-btn')) {
        // Un seul chemin de fermeture : celui de la couche (→ _showList)
        if (this._rootDetail) this._leaveRootDetail();
        else this._detailLayer?.close();
        return;
      }
      if (e.target.closest('#hist-edit-btn')) {
        this._openEditor();
        return;
      }
      if (e.target.closest('#hist-delete-btn')) {
        this._confirmDelete(this._selectedSession?.id);
        return;
      }
      if (e.target.closest('#hist-repeat-btn')) {
        this._repeatSession(this._selectedSession);
        return;
      }
      if (e.target.closest('#hist-share-btn')) {
        this._shareSession(this._selectedSession);
        return;
      }
      const link = e.target.closest('.hist-exercise__link');
      if (link?.dataset.exerciseId) {
        // Détail ouvert par sa route : « retour » y ramènera de lui-même
        _resumeSessionId = this._rootDetail ? null : (this._selectedSession?.id ?? null);
        navigate('exercices', link.dataset.exerciseId);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Partager une séance
  // ---------------------------------------------------------------------------

  /**
   * Texte d'une séance, à la manière de Strong : nom, date, puis par exercice
   * une ligne par série faite.
   *
   *   Haut du corps
   *   lundi 12 janvier 2026 · 18:00
   *   1h · 1 530 kg · 2 PRs
   *
   *   Bench Press (Barre)
   *   Échauffement : 60 kg × 10
   *   Série 1 : 100 kg × 5
   *   Série 2 : 100 kg × 5
   *
   * Seules les séries cochées y figurent (les autres n'ont pas été faites) ;
   * comme dans Strong, W / D / F ne consomment pas de numéro.
   */
  _shareText(session) {
    const summary = [formatDuration(session.duration)];
    if (session.totalVolume > 0) summary.push(formatWeight(session.totalVolume));
    if (session.prCount > 0) summary.push(tn('history.prs', session.prCount));

    const lines = [
      String(session.name ?? ''),
      `${formatDate(session.startTime)} · ${formatClock(session.startTime)}`,
      summary.join(' · '),
    ];

    for (const ex of (session.exercises || [])) {
      const done = (ex?.sets || []).filter(s => s && s.type !== 'timer' && s.completed);
      if (done.length === 0) continue;

      lines.push('', this._exerciseName(ex));
      let number = 0;
      for (const set of done) {
        const label = SET_TYPE_LABEL[set.type]
          ? t(SET_TYPE_LABEL[set.type])
          : t('history.share_set', { n: ++number });
        lines.push(t('history.share_line', { label, value: this._setValueText(set, this._categoryOf(ex)) }));
      }
      if (ex.note) lines.push(t('history.share_note', { note: ex.note }));
    }

    // Les nombres portent des espaces insécables (1 530 kg) : dans un message,
    // une espace ordinaire passe partout.
    return lines.join('\n').replace(/[\u00A0\u202F]/g, ' ');
  }

  /**
   * Partage le texte de la séance : feuille de partage du système si elle
   * existe (API Web Share), sinon copie dans le presse-papiers, avec un
   * message. Dans l'APK, la WebView n'a pas d'API de partage : c'est la copie.
   */
  async _shareSession(session) {
    if (!session) return;
    const text = this._shareText(session);

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: String(session.name ?? ''), text });
        return;
      } catch (err) {
        // Feuille de partage refermée sans choisir : rien à dire
        if (err?.name === 'AbortError') return;
        // Partage refusé par le système : on se rabat sur la copie
      }
    }

    if (await copyText(text)) showToast(t('history.share_copied'));
    else showToast(t('history.share_failed'), 'error');
  }

  // ---------------------------------------------------------------------------
  // Refaire une séance
  // ---------------------------------------------------------------------------

  /**
   * Rejoue une séance passée : construit une routine éphémère (non persistée)
   * depuis la séance et déclenche le démarrage via l'événement 'start-session'
   * — le même mécanisme que les routines (app.js → SessionOverlay.start()).
   */
  _repeatSession(session) {
    if (!session) return;

    // Une seule séance à la fois
    if (getState('activeSession')) {
      showToast(t('history.session_active'), 'error');
      return;
    }

    // Routine éphémère : poids/reps repris comme cibles, séries non complétées
    // (SessionOverlay.start() remet completed/isPR à false). Les lignes de
    // repos (type 'timer') ne sont pas des séries — exclues.
    const routine = {
      id: session.routineId ?? null,   // routine d'origine si elle existe (prev-sets)
      name: session.name,
      exercises: (session.exercises || [])
        .map(ex => ({
          exerciseId: ex.exerciseId,
          note: '',
          ...(ex.supersetId ? { supersetId: ex.supersetId } : {}),
          sets: (ex.sets || [])
            .filter(s => s.type !== 'timer')
            .map(s => {
              const set = {
                type:   s.type   || 'normal',
                weight: s.weight || 0,
                reps:   s.reps   || 0,
              };
              // Durée et distance (gainage, cardio) reprises comme cibles aussi
              if (s.duration > 0) set.duration = s.duration;
              if (s.distance > 0) set.distance = s.distance;
              // Série à durée (positive, négative…) : mêmes durées
              if (isTempoType(set.type)) set.tempo = normalizeTempo(set.type, s.tempo);
              return set;
            }),
        }))
        .filter(ex => ex.sets.length > 0),
    };

    this.container.dispatchEvent(
      new CustomEvent('start-session', {
        bubbles: true,
        detail: { routine },
      })
    );
  }

  // ---------------------------------------------------------------------------
  // Suppression
  // ---------------------------------------------------------------------------

  async _confirmDelete(sessionId) {
    const session = this._sessions.find(s => s.id === sessionId);
    if (!session) return;

    const ok = await confirmDialog({
      title:        t('history.delete_confirm'),
      message:      t('history.delete_confirm_sub', {
        name: session.name,
        date: formatDateShort(session.startTime),
      }),
      confirmLabel: t('action.delete'),
      danger:       true,
    });
    if (!ok || this._destroyed) return;

    try {
      await dbDelete('sessions', sessionId);
      // Un record de cette séance revient à la suivante, les compteurs
      // d'utilisation des exercices baissent : tout se recalcule.
      await recomputeDerived();
      await this._refreshRoutine(session.routineId);
      await this._loadData();
    } catch (err) {
      console.error('[Historique] Suppression impossible :', err);
      showToast(t('state.error'), 'error');
      return;
    }
    if (this._destroyed) return;

    showToast(t('state.deleted'));
    if (this._view === 'detail' && this._rootDetail) this._leaveRootDetail();
    else if (this._view === 'detail' && this._detailLayer) this._detailLayer.close();   // → _showList
    else if (this._view === 'list') this._renderList();
  }

  /**
   * « Dernière utilisation » de la routine d'origine, après suppression ou
   * changement de date d'une de ses séances. Un échec ici ne remet pas en
   * cause l'opération (la séance est déjà écrite) : il est seulement noté.
   */
  async _refreshRoutine(routineId) {
    try {
      await refreshRoutinesLastUsed([routineId]);
    } catch (err) {
      console.warn('[Historique] Dernière utilisation de la routine non recalculée :', err);
    }
  }

  // ---------------------------------------------------------------------------
  // VUE ÉDITEUR
  // ---------------------------------------------------------------------------

  _openEditor() {
    const session = this._selectedSession;
    if (!session || this._view !== 'detail') return;

    this._draft        = makeDraft(session);
    this._draftInitial = JSON.stringify(this._draft);
    this._detailScroll = this.container.scrollTop;
    this._view         = 'edit';
    this._renderEditor();
    this.container.scrollTop = 0;
    animateViewIn(this.container, 'forward');

    this._editLayer = openPageLayer(() => this._onEditorLayerClosed());
    this._setNavGuard(true);
  }

  /** La copie de travail diffère-t-elle de la séance ouverte ? */
  _isDirty() {
    return this._view === 'edit' && this._draft !== null
      && JSON.stringify(this._draft) !== this._draftInitial;
  }

  /**
   * « Retour » sur l'éditeur (bouton à l'écran ou bouton matériel). La couche
   * est déjà retirée quand on arrive ici : s'il y a des modifications, on en
   * rouvre une aussitôt — l'éditeur reste affiché — et on demande.
   */
  _onEditorLayerClosed() {
    this._editLayer = null;
    if (this._view !== 'edit') return;

    if (!this._isDirty()) {
      this._closeEditor();
      return;
    }

    this._editLayer = openPageLayer(() => this._onEditorLayerClosed());
    this._askLeave().then(leave => {
      if (leave && this._view === 'edit' && !this._destroyed) this._closeEditor();
    });
  }

  /** Demande s'il faut abandonner les modifications. @returns {Promise<boolean>} */
  _askLeave() {
    // Une seule question à la fois (deux « retour » rapprochés)
    this._leavePrompt ??= confirmDialog({
      title:        t('history.edit_leave_title'),
      message:      t('history.edit_leave_message'),
      confirmLabel: t('history.edit_leave_confirm'),
      cancelLabel:  t('history.edit_leave_cancel'),
      danger:       true,
    }).finally(() => { this._leavePrompt = null; });
    return this._leavePrompt;
  }

  /**
   * Retient un changement d'onglet tant que l'éditeur a des modifications non
   * enregistrées : la barre d'onglets reste visible sous l'éditeur, et le
   * routeur détruirait la page sans rien demander.
   */
  _setNavGuard(on) {
    if (this._navGuard) {
      document.removeEventListener('click', this._navGuard, true);
      this._navGuard = null;
    }
    if (!on) return;

    this._navGuard = (e) => {
      const item = e.target.closest?.('.bottom-nav__item');
      const route = item?.dataset.route;
      if (!route || route === getCurrentRoute() || !this._isDirty()) return;

      e.preventDefault();
      e.stopPropagation();
      this._askLeave().then(leave => {
        if (!leave || this._destroyed) return;
        this._draft = null;   // abandon : plus rien à protéger
        navigate(route);
      });
    };
    // Phase de capture : avant l'écouteur de la barre d'onglets.
    document.addEventListener('click', this._navGuard, true);
  }

  /** Quitte l'éditeur pour le détail (sans rien enregistrer ici). */
  _closeEditor() {
    this._setNavGuard(false);
    this._draft  = null;
    this._saving = false;
    this._view   = 'detail';

    const layer = this._editLayer;
    this._editLayer = null;
    layer?.release();

    this._renderDetail();
    this.container.scrollTop = this._detailScroll;
    animateViewIn(this.container, 'back');
  }

  /** Ferme détail et éditeur sans passer par leurs fermetures (séance disparue). */
  _abandonSubViews() {
    this._setNavGuard(false);
    this._draft = null;
    this._editLayer?.release();
    this._detailLayer?.release();
    this._editLayer = null;
    this._detailLayer = null;
  }

  // ── Rendu ──────────────────────────────────────────────────────────────────

  /** Nom d'un exercice de la copie de travail (nom actuel, sinon copie gardée). */
  _draftExerciseName(dex) {
    return this._exercises.get(dex.exerciseId)?.name || dex.exerciseName || '?';
  }

  _renderEditor() {
    const session = this._selectedSession;
    const draft   = this._draft;
    if (!session || !draft) return;
    this._removePullToRefresh();

    const exercisesHtml = draft.exercises.map((dex, exIdx) => {
      const name = this._draftExerciseName(dex);
      return `
        <section class="hist-exercise hist-edit-ex" data-ex-block="${exIdx}" aria-label="${escapeHtml(name)}">
          <div class="hist-edit-ex__head">
            <h2 class="hist-edit-ex__name">${escapeHtml(name)}</h2>
            <button type="button" class="hist-edit-ex__btn" data-edit="replace-ex" data-ex="${exIdx}"
                    aria-label="${escapeHtml(t('history.edit_replace_exercise_aria', { name }))}">
              <i class="fa-solid fa-right-left" aria-hidden="true"></i>
            </button>
            <button type="button" class="hist-edit-ex__btn hist-edit-ex__btn--danger" data-edit="remove-ex" data-ex="${exIdx}"
                    aria-label="${escapeHtml(t('history.edit_remove_exercise_aria', { name }))}">
              <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
          </div>
          <div class="hist-edit-sets" data-sets="${exIdx}" style="--hist-edit-cols:${this._editColumns(dex).length}">
            ${this._editSetsHtml(exIdx)}
          </div>
          <button type="button" class="hist-edit__add-set" data-edit="add-set" data-ex="${exIdx}">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            ${t('history.edit_add_set')}
          </button>
          <div class="hist-edit__field hist-edit__field--note">
            <label class="hist-edit__label" for="hist-edit-note-${exIdx}">${t('history.edit_note')}</label>
            <textarea class="form-input hist-edit__note" id="hist-edit-note-${exIdx}" rows="2"
                      data-field="note" data-ex="${exIdx}"
                      placeholder="${escapeHtml(t('session.note_ph'))}">${escapeHtml(dex.note)}</textarea>
          </div>
        </section>`;
    }).join('');

    this.container.innerHTML = `
      <div class="page hist-edit-page">
        <div class="hist-detail__header hist-edit__header">
          <button type="button" class="icon-btn" data-edit="back" aria-label="${escapeHtml(t('action.back'))}">
            <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
          </button>
          <h1 class="hist-detail__title">${t('history.edit')}</h1>
          <button type="submit" form="hist-edit-form" class="btn btn--primary hist-edit__save">
            ${t('action.save')}
          </button>
        </div>

        <form class="hist-edit" id="hist-edit-form" novalidate>
          <p class="hist-edit__error" id="hist-edit-error" role="alert" hidden></p>

          <div class="hist-edit__field">
            <label class="hist-edit__label" for="hist-edit-name">${t('history.edit_name')}</label>
            <input class="form-input" id="hist-edit-name" type="text" maxlength="80" autocomplete="off"
                   data-field="name" value="${escapeHtml(draft.name)}">
          </div>

          <div class="hist-edit__row">
            <div class="hist-edit__field">
              <label class="hist-edit__label" for="hist-edit-date">${t('history.edit_date')}</label>
              <input class="form-input" id="hist-edit-date" type="date"
                     data-field="date" value="${escapeHtml(draft.date)}" max="${escapeHtml(toDateInputValue())}">
            </div>
            <div class="hist-edit__field">
              <label class="hist-edit__label" for="hist-edit-time">${t('history.edit_time')}</label>
              <input class="form-input" id="hist-edit-time" type="time"
                     data-field="time" value="${escapeHtml(draft.time)}">
            </div>
          </div>

          <fieldset class="hist-edit__field hist-edit__duration">
            <legend class="hist-edit__label">${t('history.edit_duration')}</legend>
            <input class="form-input hist-edit__num" id="hist-edit-hours" type="number" inputmode="numeric" min="0" step="1"
                   data-field="hours" value="${escapeHtml(draft.hours)}" aria-label="${escapeHtml(t('history.edit_hours'))}">
            <span class="hist-edit__unit" aria-hidden="true">${t('history.edit_hours_unit')}</span>
            <input class="form-input hist-edit__num" id="hist-edit-minutes" type="number" inputmode="numeric" min="0" max="59" step="1"
                   data-field="minutes" value="${escapeHtml(draft.minutes)}" aria-label="${escapeHtml(t('history.edit_minutes'))}">
            <span class="hist-edit__unit" aria-hidden="true">${t('history.edit_minutes_unit')}</span>
          </fieldset>

          ${exercisesHtml}

          <button type="button" class="btn btn--secondary btn--full hist-edit__add-ex" data-edit="add-ex">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            ${t('history.edit_add_exercise')}
          </button>
        </form>
      </div>`;

    this._bindEditorEvents();
  }

  /**
   * Redessine tout l'éditeur à partir de la copie de travail (exercice ajouté,
   * retiré ou remplacé : les indices des blocs changent), sans bouger l'écran.
   */
  _reRenderEditor() {
    const top = this.container.scrollTop;
    this._renderEditor();
    this.container.scrollTop = top;
  }

  /**
   * Colonnes de saisie d'un exercice de l'éditeur : celles de sa catégorie
   * (comme l'écran de séance), plus celle de tout champ qu'une de ses séries
   * renseigne déjà (gainage importé de Strong dans un exercice à charge,
   * exercice remplacé par un autre de catégorie différente) : rien n'est caché.
   */
  _editColumns(dex) {
    const cols  = setColumns(this._exercises.get(dex.exerciseId)?.category);
    const shown = new Set(cols.map(col => col.field));
    for (const field of SET_FIELDS) {
      if (!shown.has(field) && dex.sets.some(s => !s.hidden && String(s[field] ?? '') !== '')) {
        cols.push(ANY_FIELD_COLUMN(field));
      }
    }
    return cols;
  }

  /** Lignes des séries d'un exercice dans l'éditeur (minuteurs exclus). */
  _editSetsHtml(exIdx) {
    const dex  = this._draft.exercises[exIdx];
    const sets = dex.sets;
    const cols = this._editColumns(dex);
    let number = 0;

    const inputHtml = (col, set, si) => {
      const attrs = col.kind === 'duration'
        ? 'type="text" inputmode="numeric" maxlength="9" placeholder="0:00" autocomplete="off"'
        : `type="number" inputmode="${col.inputmode}" min="0" step="${col.kind === 'integer' ? 1 : 'any'}" placeholder="—"`;
      return `
           <input class="form-input hist-edit-set__input" ${attrs} value="${escapeHtml(set[col.field] ?? '')}"
                  data-field="${col.field}" data-ex="${exIdx}" data-si="${si}"
                  aria-label="${escapeHtml(col.aria(number))}">`;
    };

    const rows = sets.map((set, si) => {
      if (set.hidden) return '';
      number++;
      const done   = set.completed;
      const tempoText = formatTempoShort(set);
      const rpeText   = formatRpe(set);
      const fields = cols.map(col => inputHtml(col, set, si)).join('');

      return `
        <div class="hist-edit-set${done ? '' : ' hist-edit-set--undone'}">
          <button type="button" class="hist-edit-set__type hist-edit-set__type--${escapeHtml(set.type)}"
                  data-edit="set-type" data-ex="${exIdx}" data-si="${si}" data-number="${number}"
                  aria-haspopup="menu" aria-label="${escapeHtml(t('history.edit_set_type', { n: number }))}">
            <span class="hist-edit-set__type-letter">${escapeHtml(setTypeAbbr(set.type, String(number)))}</span>${tempoText ? `<span class="hist-edit-set__tempo">${escapeHtml(tempoText)}</span>` : ''}${rpeText ? `<span class="hist-edit-set__tempo hist-edit-set__rpe">${escapeHtml(rpeText)}</span>` : ''}
          </button>
          ${fields}
          <button type="button" class="hist-edit-set__check${done ? ' hist-edit-set__check--on' : ''}"
                  data-edit="toggle-set" data-ex="${exIdx}" data-si="${si}"
                  aria-pressed="${done}" aria-label="${escapeHtml(t('history.edit_set_done', { n: number }))}">
            <i class="${done ? 'fa-solid' : 'fa-regular'} fa-circle-check" aria-hidden="true"></i>
          </button>
          <button type="button" class="hist-edit-set__delete"
                  data-edit="delete-set" data-ex="${exIdx}" data-si="${si}"
                  aria-label="${escapeHtml(t('history.edit_set_delete', { n: number }))}">
            <i class="fa-solid fa-trash" aria-hidden="true"></i>
          </button>
        </div>`;
    }).join('');

    if (number === 0) {
      return `<p class="hist-edit-sets__empty">${t('history.edit_no_sets')}</p>`;
    }

    return `
      <div class="hist-edit-sets__head" aria-hidden="true">
        <span></span>
        ${cols.map(col => `<span>${escapeHtml(col.label)}</span>`).join('')}
        <span></span>
        <span></span>
      </div>
      ${rows}`;
  }

  _reRenderEditSets(exIdx) {
    const box = this.container.querySelector(`.hist-edit-sets[data-sets="${exIdx}"]`);
    if (!box) return;
    box.innerHTML = this._editSetsHtml(exIdx);
    box.style.setProperty('--hist-edit-cols', String(this._editColumns(this._draft.exercises[exIdx]).length));
  }

  // ── Événements ─────────────────────────────────────────────────────────────

  _bindEditorEvents() {
    const page = this.container.querySelector('.hist-edit-page');
    if (!page) return;

    // Saisie → copie de travail (le texte tel quel, validé à l'enregistrement)
    page.addEventListener('input', e => {
      const el    = e.target;
      const field = el.dataset?.field;
      const draft = this._draft;
      if (!field || !draft) return;

      el.classList.remove('hist-edit__invalid');
      el.removeAttribute('aria-invalid');

      const exIdx = Number(el.dataset.ex);
      if (SET_FIELDS.includes(field)) {
        const set = draft.exercises[exIdx]?.sets[Number(el.dataset.si)];
        // Durée tapée comme à l'écran de séance : chiffres remplis par la droite
        if (field === 'duration') el.value = typingClock(el.value);
        if (set) set[field] = el.value;
      } else if (field === 'note') {
        if (draft.exercises[exIdx]) draft.exercises[exIdx].note = el.value;
      } else {
        draft[field] = el.value;   // name, date, time, hours, minutes
      }
    });

    page.addEventListener('click', e => {
      const btn = e.target.closest('[data-edit]');
      if (!btn || !this._draft) return;

      const exIdx = Number(btn.dataset.ex);
      const si    = Number(btn.dataset.si);
      const sets  = this._draft.exercises[exIdx]?.sets;

      switch (btn.dataset.edit) {
        case 'back':
          this._editLayer?.close();   // → _onEditorLayerClosed
          break;

        case 'toggle-set':
          if (sets?.[si]) {
            sets[si].completed = !sets[si].completed;
            this._reRenderEditSets(exIdx);
          }
          break;

        case 'delete-set':
          // Sans confirmation : rien n'est écrit avant « Enregistrer », et
          // quitter sans enregistrer annule tout.
          if (sets?.[si]) {
            sets.splice(si, 1);
            this._reRenderEditSets(exIdx);
          }
          break;

        case 'add-set': {
          if (!sets) break;
          // Mêmes valeurs que la dernière série ; cochée, puisqu'on corrige
          // une séance déjà faite.
          const last = [...sets].reverse().find(s => !s.hidden);
          sets.push(blankSet(last ? Object.fromEntries(SET_FIELDS.map(f => [f, last[f] ?? ''])) : {}));
          this._reRenderEditSets(exIdx);
          break;
        }

        case 'set-type':
          if (sets?.[si]) {
            // Durées d'une série à durée, appliquées à chaque appui sur − / +
            const editTempo = () => {
              const set = this._draft?.exercises[exIdx]?.sets[si];
              const anchor = this.container.querySelector(
                `.hist-edit-set__type[data-ex="${exIdx}"][data-si="${si}"]`);
              if (!set || set.hidden || !anchor) return;
              openTempoEditor(anchor, {
                type: set.type,
                tempo: set.tempo,
                onChange: (tempo) => {
                  if (this._draft?.exercises[exIdx]?.sets[si] !== set || !isTempoType(set.type)) return;
                  set.tempo = tempo;
                  this._reRenderEditSets(exIdx);
                },
              });
            };
            openSetTypeMenu(btn, {
              setNumber: btn.dataset.number,
              current:   sets[si].type,
              tempo:     sets[si].tempo,
              onType: (type) => {
                // La ligne a pu être supprimée pendant que le menu était ouvert
                const dex = this._draft?.exercises[exIdx];
                const set = dex?.sets[si];
                if (!set || set.hidden) return;
                const wasType = set.type;
                applySetType(set, type, dex.sets.slice(0, si).reverse());
                this._reRenderEditSets(exIdx);
                if (isTempoType(type) && type !== wasType) editTempo();
              },
              onTempo: editTempo,
              rpe: sets[si].rpe,
              onRpe: () => {
                const set = this._draft?.exercises[exIdx]?.sets[si];
                const anchor = this.container.querySelector(
                  `.hist-edit-set__type[data-ex="${exIdx}"][data-si="${si}"]`);
                if (!set || set.hidden || !anchor) return;
                openRpePicker(anchor, {
                  value: set.rpe,
                  onChange: (rpe) => {
                    if (this._draft?.exercises[exIdx]?.sets[si] !== set) return;
                    if (rpe === null) delete set.rpe;
                    else set.rpe = rpe;
                    this._reRenderEditSets(exIdx);
                  },
                });
              },
            });
          }
          break;

        case 'remove-ex':
          // Sans confirmation, comme une série : rien n'est écrit avant
          // « Enregistrer ».
          if (this._draft.exercises[exIdx]) {
            this._draft.exercises.splice(exIdx, 1);
            this._reRenderEditor();
          }
          break;

        case 'replace-ex':
          if (this._draft.exercises[exIdx]) this._pickDraftExercise(this._draft.exercises[exIdx]);
          break;

        case 'add-ex':
          this._pickDraftExercise(null);
          break;
      }
    });

    // « Enregistrer » (bouton de l'en-tête, rattaché au formulaire) ou Entrée
    page.querySelector('#hist-edit-form')?.addEventListener('submit', e => {
      e.preventDefault();
      this._saveEdit();
    });
  }

  /**
   * Ouvre le sélecteur d'exercice de l'éditeur.
   * @param {object|null} target - exercice de la copie de travail à remplacer
   *   (ses séries et sa note sont gardées : on corrige une erreur de choix) ;
   *   null : ajout d'un exercice en fin de séance, avec une première série.
   */
  _pickDraftExercise(target) {
    const draft = this._draft;
    openExercisePicker({
      exercises: [...this._exercises.values()],
      title:     t(target ? 'history.edit_replace_exercise' : 'history.edit_add_exercise'),
      // Un exercice archivé reste proposé : il a pu être pratiqué avant de l'être.
      includeArchived: true,
      onPick: (exercise) => {
        // L'éditeur a pu être quitté pendant que le sélecteur était ouvert
        if (this._destroyed || this._view !== 'edit' || this._draft !== draft) return;

        if (target) {
          if (!draft.exercises.includes(target)) return;
          target.exerciseId   = exercise.id;
          target.exerciseName = exercise.name;
          this._reRenderEditor();
          return;
        }

        draft.exercises.push({
          src:          null,
          exerciseId:   exercise.id,
          exerciseName: exercise.name,
          note:         '',
          sets:         [blankSet()],
        });
        this._reRenderEditor();
        // Le nouvel exercice est en bas : on l'amène à l'écran, prêt à saisir
        const block = this.container.querySelector(`[data-ex-block="${draft.exercises.length - 1}"]`);
        block?.scrollIntoView({ block: 'center' });
        block?.querySelector('.hist-edit-set__input')?.focus({ preventScroll: true });
      },
    });
  }

  // ── Enregistrement ─────────────────────────────────────────────────────────

  /** Affiche une erreur de saisie et amène le champ fautif à l'écran. */
  _showEditError(message, field) {
    const errorEl = this.container.querySelector('#hist-edit-error');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
    if (field) {
      field.classList.add('hist-edit__invalid');
      field.setAttribute('aria-invalid', 'true');
      field.scrollIntoView({ block: 'center' });
      field.focus({ preventScroll: true });
    } else {
      errorEl?.scrollIntoView({ block: 'center' });
    }
  }

  /**
   * Construit la séance corrigée à partir de la copie de travail.
   * @returns {{ session: object } | { error: string, field: Element|null }}
   */
  _buildEditedSession() {
    const original = this._selectedSession;
    const draft    = this._draft;
    const initial  = JSON.parse(this._draftInitial);
    const $        = (sel) => this.container.querySelector(sel);

    // Un texte que le champ numérique n'a pas su lire donne une valeur vide :
    // sans ce contrôle, il serait enregistré comme 0.
    const unreadable = [...this.container.querySelectorAll('.hist-edit-page input')]
      .find(input => input.validity.badInput);
    if (unreadable) {
      const isSet = SET_FIELDS.includes(unreadable.dataset.field);
      return { error: t(isSet ? 'history.edit_error_set' : 'history.edit_error_duration'), field: unreadable };
    }

    const name = draft.name.trim();
    if (!name) return { error: t('history.edit_error_name'), field: $('#hist-edit-name') };

    // Une séance sans exercice n'en est plus une : pour l'effacer, il y a « Supprimer ».
    if (draft.exercises.length === 0) {
      return { error: t('history.edit_error_empty'), field: null };
    }

    // Début : inchangé au caractère près → on garde l'horodatage d'origine
    // (secondes comprises) ; sinon date et heure saisies, en heure locale.
    let startTime = original.startTime;
    if (draft.date !== initial.date || draft.time !== initial.time) {
      const day  = fromDateInputValue(draft.date);
      const time = /^(\d{2}):(\d{2})/.exec(draft.time);
      if (day === null) return { error: t('history.edit_error_date'), field: $('#hist-edit-date') };
      if (!time)        return { error: t('history.edit_error_date'), field: $('#hist-edit-time') };
      const d = new Date(day);
      d.setHours(Number(time[1]), Number(time[2]), 0, 0);
      startTime = d.getTime();
      if (startTime > Date.now()) return { error: t('history.edit_error_future'), field: $('#hist-edit-date') };
    }

    // Durée : même principe (la durée d'origine est à la seconde près).
    let duration = original.duration;
    if (draft.hours !== initial.hours || draft.minutes !== initial.minutes) {
      const hours   = parseAmount(draft.hours, { integer: true });
      const minutes = parseAmount(draft.minutes, { integer: true });
      if (hours === null)                   return { error: t('history.edit_error_duration'), field: $('#hist-edit-hours') };
      if (minutes === null || minutes > 59) return { error: t('history.edit_error_duration'), field: $('#hist-edit-minutes') };
      duration = hours * 3600 + minutes * 60;
    }

    const exercises = [];
    for (let exIdx = 0; exIdx < draft.exercises.length; exIdx++) {
      const dex  = draft.exercises[exIdx];
      const sets = [];
      for (let si = 0; si < dex.sets.length; si++) {
        const dset = dex.sets[si];
        if (dset.hidden) {
          sets.push(dset.src);   // minuteur : réécrit tel quel, à sa place
          continue;
        }
        const weight   = parseAmount(dset.weight);
        const reps     = parseAmount(dset.reps, { integer: true });
        const distance = parseAmount(dset.distance);
        const duration = durationFromDigits(dset.duration);
        if (weight === null || reps === null || distance === null) {
          const field = weight === null ? 'weight' : reps === null ? 'reps' : 'distance';
          return {
            error: t('history.edit_error_set'),
            field: $(`[data-field="${field}"][data-ex="${exIdx}"][data-si="${si}"]`),
          };
        }
        const saved = {
          isPR: false,           // série ajoutée ; recalculé de toute façon
          ...dset.src,           // champs non modifiables conservés (rest…)
          type:      dset.type,
          weight,
          reps,
          completed: dset.completed,
        };
        // Durée et distance : absentes plutôt qu'à 0, comme à l'écran de séance
        if (duration > 0) saved.duration = duration; else delete saved.duration;
        if (distance > 0) saved.distance = distance; else delete saved.distance;
        if (dset.rpe) saved.rpe = dset.rpe; else delete saved.rpe;
        // Durées : celles du brouillon pour un type à durée, aucune sinon
        if (isTempoType(dset.type)) saved.tempo = normalizeTempo(dset.type, dset.tempo);
        else delete saved.tempo;
        sets.push(saved);
      }

      // Exercice inchangé : sa fiche d'origine, nom copié compris. Exercice
      // ajouté ou remplacé : le nom actuel de l'exercice choisi.
      const sameExercise = dex.src && dex.src.exerciseId === dex.exerciseId;
      exercises.push({
        bestSet: null,           // exercice ajouté ; recalculé de toute façon
        ...dex.src,
        exerciseId:   dex.exerciseId,
        exerciseName: sameExercise ? dex.src.exerciseName : this._draftExerciseName(dex),
        note:         dex.note.trim(),
        sets,
      });
    }
    // Un exercice retiré peut laisser son partenaire seul dans une super-série
    normalizeSupersets(exercises);

    const moved = startTime !== original.startTime || duration !== original.duration;
    return {
      session: {
        ...original,
        name,
        startTime,
        duration,
        endTime: moved ? startTime + duration * 1000 : original.endTime,
        exercises,
      },
    };
  }

  async _saveEdit() {
    if (this._saving || this._view !== 'edit' || !this._draft) return;

    if (!this._isDirty()) {
      this._closeEditor();
      return;
    }

    const built = this._buildEditedSession();
    if (built.error) {
      this._showEditError(built.error, built.field);
      return;
    }

    this._saving = true;
    try {
      await dbPutSession(built.session);
      // Volume, meilleure série, records (de cette séance et des suivantes) et
      // compteurs d'utilisation découlent des séries : tout se recalcule.
      await recomputeDerived();
      // La date ou la durée a pu changer : « dernière utilisation » de la routine
      await this._refreshRoutine(built.session.routineId);
      await this._loadData();
    } catch (err) {
      console.error('[Historique] Enregistrement impossible :', err);
      this._saving = false;
      showToast(t('state.error'), 'error');
      return;
    }
    if (this._destroyed) return;

    // La version relue porte les valeurs recalculées.
    this._selectedSession = this._sessions.find(s => s.id === built.session.id) ?? built.session;
    this._closeEditor();
    showToast(t('state.saved'));
  }
}
