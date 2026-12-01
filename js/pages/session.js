import { t, tn, getLocale } from '../i18n.js';
import {
  uid,
  formatDuration,
  formatDate,
  formatNumber,
  escapeHtml,
} from '../utils/helpers.js';
import {
  dbGetAllExercises,
  dbGetAllSessions,
  dbGetAllRoutines,
  dbGetProfile,
  dbUpdateProfile,
  dbTransaction,
} from '../db.js';
import {
  deriveSession,
  computeBestSet,
  hasCompletedSet,
  sortChronologically,
  categoryMap,
} from '../utils/stats.js';
import {
  SET_FIELDS,
  setColumns,
  fieldValue,
  formatSet,
  formatFieldValue,
  parseFieldValue,
  formatClock,
  typingClock,
  durationFromDigits,
  setTypeAbbr,
  isNumberedSet,
  isTempoType,
  normalizeTempo,
  applySetType,
  formatTempoShort,
  formatRpe,
  fieldMode,
  computeWarmupSets,
} from '../utils/set-fields.js';
import {
  supersetGroups, normalizeSupersets, nextInSuperset, linkSuperset, unlinkSuperset, supersetSignature,
} from '../utils/supersets.js';
import { setState } from '../store.js';
import { openLayer } from '../back.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { confirmDialog, choiceDialog } from '../components/dialog.js';
import { openExercisePicker } from '../components/exercise-picker.js';
import { openSetTypeMenu, openTempoEditor, openRpePicker } from '../components/set-type-menu.js';
import { createNumpad } from '../components/numpad.js';
import { updateExerciseExtras, NOTE_MAX_LENGTH } from './exercice-form.js';

// Clé localStorage du brouillon de séance active (persistance anti-crash/refresh)
const DRAFT_KEY = 'gm-active-session';
// État des minuteurs en cours (repos + global), persisté séparément du
// brouillon : l'objet séance est sauvé tel quel en base à la fin, il ne
// doit pas transporter d'état éphémère.
const TIMERS_KEY = 'gm-active-timers';

// Ids des notifications système programmées (coquille Capacitor Android)
const NATIVE_NOTIF_REST   = 1001;
const NATIVE_NOTIF_GLOBAL = 1002;

// Calculateur de disques : jeu standard de disques (kg, par côté, ordre
// décroissant pour l'algorithme glouton) et barres proposées (kg)
const PLATE_SET   = [25, 20, 15, 10, 5, 2.5, 1.25];
const BAR_OPTIONS = [20, 15, 10, 7.5, 6];

// Fenêtre du minuteur : durées toujours proposées (secondes), en plus du repos
// par défaut du profil et des durées personnalisées enregistrées
// (settings.restTimer.customDurations).
const TIMER_PRESETS       = [60, 120, 180, 240];
const TIMER_CUSTOM_MAX    = 8;     // nombre de durées personnalisées conservées
const TIMER_MIN_SECONDS   = 5;
const TIMER_MAX_SECONDS   = 3600;

// Repos automatique : pas des boutons − / + de la barre de repos, quand le
// profil n'en fixe pas (settings.restTimer.stepSeconds).
const REST_STEP_DEFAULT   = 15;
/** Circonférence de l'anneau du panneau de repos (cercle de rayon 27). */
const REST_RING_C         = 169.6;
/** Durée d'affichage du bandeau « Nouveau PR ! » (ms). */
const PR_BANNER_MS        = 3800;
// Types de série qui ont leur propre durée de repos sur l'exercice
// (`exercise.rest.{work,warmup,drop}`) ; l'échec se repose comme une série de travail.
const REST_KINDS          = ['work', 'warmup', 'drop'];

/**
 * Tranches horaires du nom automatique d'une séance libre (« Séance du
 * matin »…) : [heure de début incluse, clé de traduction], dans l'ordre.
 */
const AUTO_NAME_SLOTS = [
  [5,  'session.auto_name_morning'],
  [12, 'session.auto_name_noon'],
  [14, 'session.auto_name_afternoon'],
  [18, 'session.auto_name_evening'],
  [22, 'session.auto_name_night'],
];

/** Nom automatique d'une séance libre selon l'heure de son début. */
export function autoSessionName(timestamp = Date.now()) {
  const hour = new Date(timestamp).getHours();
  let key = 'session.auto_name_night'; // avant 5 h
  for (const [from, slotKey] of AUTO_NAME_SLOTS) {
    if (hour >= from) key = slotKey;
  }
  return t(key);
}

/** Structure d'une liste de blocs d'exercice : ordre des exercices et nombre de séries. */
function structureOf(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  return list.map((block) => {
    const count = (Array.isArray(block?.sets) ? block.sets : []).filter(s => s && s.type !== 'timer').length;
    return `${block?.exerciseId}×${count}`;
  }).join('|') + `#${supersetSignature(list)}`;   // super-séries comprises
}

export default class SessionOverlay {
  constructor() {
    this._overlay   = document.getElementById('session-overlay');
    this._bar       = document.getElementById('session-bar');
    this._session   = null;        // active session object
    this._exercises = [];          // tous les exercices, archivés compris (le sélecteur d'ajout écarte les archivés)
    this._elapsed   = 0;          // seconds since session start
    this._minimized = false;
    this._prevSets  = {};          // {exerciseId: [{weight,reps,type}]} (séries complétées non-timer)
    // Notes épinglées (exercise.note, la « note épinglée » de la fiche) :
    // exercices dont la note vient d'être épinglée vide (champ affiché quand
    // même) et enregistrements différés en attente, par exercice.
    this._pinnedOpen  = new Set();
    this._pinnedTimers = new Map();
    // Meilleur 1RM estimé de chaque exercice dans l'HISTORIQUE (séance en
    // cours exclue) : point de départ de la règle des records de stats.js.
    this._bestBefore = new Map();
    this._timerInterval = null;
    this._settings  = {};          // profile.settings, relu à chaque `profile-changed`
    this._starting  = false;       // start() en cours (chargements asynchrones)
    this._finishing = false;       // garde de réentrance de _finishSession
    this._saving    = false;       // écriture de fin de séance en cours
    // Couches « retour » (js/back.js) : écran agrandi, fenêtre du minuteur,
    // mode réordonnancement.
    this._layer        = null;
    this._timerLayer   = null;
    this._reorderLayer = null;
    this._hideTimeout  = null;     // setTimeout de _hide() (annulé par _show())
    this._draftTimeout = null;     // debounce de sauvegarde du brouillon
    this._wakeLock     = null;     // Screen Wake Lock sentinel
    this._audioCtx     = null;     // AudioContext lazy pour les bips (soundEffects)

    // Inline rest timer state (barre dans les séries, indépendant)
    // Basé sur timestamp (_restEndsAt) : fiable même si setInterval est
    // throttlé/suspendu en arrière-plan (mobile, écran verrouillé).
    this._restDuration  = 90;  // seconds, overridden from profile on session start
    this._restRemaining = 0;
    this._restTotal     = 0;
    this._restEndsAt    = 0;    // timestamp (ms) de fin du décompte
    this._restInterval  = null;
    this._restDoneTimeout = null; // setTimeout de nettoyage post-fin (2.5 s)
    this._restEx        = null; // référence de l'exercice (objet) qui a déclenché le repos
    this._restSet       = null; // référence du set timer (objet) — insensible aux splice/reorder
    this._restAnchor    = null; // série cochée qui a lancé un repos automatique (la barre se place sous elle)
    this._restPaused    = false; // repos en pause : _restRemaining est figé, plus d'échéance

    // Global timer state (pill header + modale, indépendant)
    this._globalInterval  = null;
    this._globalRemaining = 0;
    this._globalTotal     = 0;
    this._globalEndsAt    = 0;    // timestamp (ms) de fin du décompte
    this._globalDoneTimeout = null; // setTimeout de nettoyage post-fin (2.5 s)

    // Swipe-to-delete state
    this._swipeRow     = null;   // .session-set-row en cours de swipe
    this._swipeStartX  = 0;
    this._swipeStartY  = 0;
    this._swipeDir     = null;   // 'h' | 'v' | null
    this._openSwipeRow = null;   // .session-set-row actuellement révélé

    // Long press / reorder state
    this._lpTimer      = null;
    this._lpStartX     = 0;
    this._lpStartY     = 0;
    this._lpExIdx      = -1;

    // Drag-to-reorder state (active while finger is held after long press)
    this._reorderActive    = false;
    this._reorderDragging  = null;   // item DOM element being dragged
    this._reorderStartY    = 0;      // touch Y when drag started
    this._reorderStartIdx  = -1;
    this._reorderTargetIdx = -1;
    this._reorderMids      = [];     // milieux (Y) des items capturés au début du drag

    // Bind overlay events once in constructor using event delegation.
    // Since innerHTML is replaced on each _render(), using delegation on the
    // persistent element means handlers always work without re-attaching.
    this._overlay.addEventListener('input',       e => this._onOverlayInput(e));
    this._overlay.addEventListener('focusout',    e => this._onOverlayFocusOut(e));
    this._overlay.addEventListener('focusin',     e => this._onOverlayFocusIn(e));
    // Appui long sur le nom d'un exercice : pas de menu contextuel du système
    this._overlay.addEventListener('contextmenu', e => {
      if (e.target.closest?.('.session-exercise__name')) e.preventDefault();
    });
    this._overlay.addEventListener('click',       e => this._onOverlayClick(e));
    this._overlay.addEventListener('touchstart',  e => this._onTouchStart(e),  { passive: true });
    this._overlay.addEventListener('touchmove',   e => this._onTouchMove(e),   { passive: false });
    this._overlay.addEventListener('touchend',    e => this._onTouchEnd(e));
    this._overlay.addEventListener('touchcancel', e => this._onTouchCancel(e));
    this._overlay.addEventListener('keydown',     e => this._onOverlayKeydown(e));
    this._bar.addEventListener('click', () => this._session && this._expand());

    // Réglages modifiés pendant la séance (page Réglages, calculateur de
    // disques, durées du minuteur) : dbUpdateProfile émet `profile-changed`.
    this._onProfileChanged = (e) => this._applyProfileChange(e.detail?.profile);
    document.addEventListener('profile-changed', this._onProfileChanged);

    // Resynchronise les timers (basés timestamp) au retour au premier plan et
    // ré-acquiert le wake lock (libéré par le navigateur en arrière-plan).
    this._onVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || !this._session) return;
      this._syncElapsed();
      this._updateTimerDisplay();
      if (this._restInterval)   this._tickRestTimer();
      if (this._globalInterval) this._tickGlobalTimer();
      if (!this._minimized) this._acquireWakeLock();
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Démarre une séance.
   * @param {string|object|null} routineOrId
   *   - string : id d'une routine persistée en base (flux classique)
   *   - object : routine éphémère non persistée (ex. « Refaire cette séance »
   *     depuis l'historique) — {id?, name, exercises: [{exerciseId, sets, note?}]}
   *   - null   : séance libre
   */
  async start(routineOrId) {
    // Une seule séance à la fois : on le dit, et on ramène à l'écran la
    // séance en cours (sans cela, « Commencer » semblait ne rien faire).
    if (this._session) {
      showToast(t('session.already_running'), 'warning');
      if (this._minimized) this._expand();
      return;
    }
    // Deux demandes coup sur coup (double appui) : la première suffit.
    if (this._starting) return;
    this._starting = true;
    try {
      await this._start(routineOrId);
    } finally {
      this._starting = false;
    }
  }

  async _start(routineOrId) {
    // Load data in parallel
    const [exercises, sessions, routines, profile] = await Promise.all([
      dbGetAllExercises(),
      dbGetAllSessions(),
      dbGetAllRoutines(),
      dbGetProfile(),
    ]);

    // Tous les exercices, archivés compris : un exercice archivé présent dans
    // la routine reste affiché et utilisable. Seul le sélecteur d'ajout les écarte.
    this._exercises = exercises;

    // Routine éphémère (objet) ou routine persistée (id) ?
    const isEphemeral = routineOrId !== null && typeof routineOrId === 'object';
    const routine = isEphemeral
      ? routineOrId
      : (routineOrId ? routines.find(r => r.id === routineOrId) : null);
    // routineId : conservé pour prev-sets / lastUsedAt. Une routine éphémère
    // peut porter l'id de la routine d'origine (ou null si séance libre).
    const routineId = isEphemeral ? (routine.id ?? null) : (routineOrId || null);

    // Garde défensive : routine introuvable ou sans exercices valides
    const routineExercises = routine
      ? (Array.isArray(routine.exercises) ? routine.exercises : [])
      : [];
    if ((routineId || isEphemeral) && (!routine || routineExercises.length === 0)) {
      showToast(t('session.routine_empty'), 'error');
      return;
    }

    // Build session
    const startTime = Date.now();
    this._session = {
      id: uid(),
      routineId: routineId || null,
      // Séance libre : nommée d'après l'heure (« Séance du matin »…), modifiable
      name: routine ? routine.name : autoSessionName(startTime),
      startTime,
      note: '',
      exercises: routineExercises.map(ex => ({
        exerciseId: ex.exerciseId,
        // Nom recopié : il reste affichable si l'exercice est supprimé de la
        // liste pendant la séance (ou l'était déjà et que la routine le connaît).
        exerciseName: this._getExercise(ex.exerciseId)?.name ?? ex.exerciseName ?? null,
        sets: (ex.sets || []).map(s => {
          // Ligne de minuteur d'une routine : sa durée doit suivre.
          if (s.type === 'timer') {
            return { type: 'timer', duration: s.duration, completed: false, weight: 0, reps: 0, isPR: false };
          }
          // Valeurs cibles de la routine : de vraies valeurs. Un champ laissé
          // vide dans la routine reste vide ici et montre, en gris, la valeur
          // de la dernière fois (voir _ghostFor).
          const set = this._emptySet(s.type, s);
          for (const field of SET_FIELDS) {
            if (fieldValue(s, field) > 0) set[field] = fieldValue(s, field);
          }
          return set;
        }),
        note: ex.note || '',
        // Super-série de la routine : les exercices restent enchaînés
        ...(ex.supersetId ? { supersetId: ex.supersetId } : {}),
      })),
    };
    normalizeSupersets(this._session.exercises, uid);
    // Structure de départ : sert, à la fin, à savoir si la séance s'est
    // écartée de sa routine (voir _routineProposal).
    this._session.startStructure = structureOf(this._session.exercises);
    this._finishing = false;
    this._minimized = false;

    // Precompute PR history
    this._computePRHistory(sessions);

    // Profile settings (rest duration, lockCompletedSets, soundEffects, …)
    this._applyProfileSettings(profile);

    // Precompute previous sets (using setting or default same_routine)
    const prevMode = profile?.settings?.previousSets || 'same_routine';
    this._computePrevSets(sessions, routineId, prevMode);

    // Update global state
    setState('activeSession', this._session);

    // Persist draft immediately (crash/refresh recovery)
    this._saveDraft();

    // Start timer
    this._syncElapsed();
    this._startTimer();

    // Show overlay
    this._render();
    this._show();
  }

  /**
   * Reprend une séance interrompue depuis le brouillon localStorage.
   * Appelé au démarrage de l'app (app.js). La séance reprend automatiquement
   * en mode minimisé (barre de session visible) : non-intrusif, l'utilisateur
   * agrandit d'un tap ou peut annuler normalement.
   *
   * @returns {Promise<boolean>} true si une séance a été reprise
   */
  async resumeDraft() {
    if (this._session) return false;

    let draft = null;
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    } catch {
      draft = null;
    }
    if (!draft || !draft.id || !draft.startTime || !Array.isArray(draft.exercises)) {
      this._clearDraft();
      return false;
    }

    const [exercises, sessions, profile] = await Promise.all([
      dbGetAllExercises(),
      dbGetAllSessions(),
      dbGetProfile(),
    ]);

    // Brouillon d'une séance DÉJÀ enregistrée (appli fermée entre l'écriture
    // en base et l'effacement du brouillon) : le reprendre créerait un doublon
    // à la prochaine fin de séance.
    if (sessions.some(s => s.id === draft.id)) {
      this._clearDraft();
      return false;
    }

    this._exercises = exercises;
    this._session   = draft;
    this._finishing = false;
    // Reprise en mode réduit : rien de ce qui est redessiné ci-dessous n'est
    // encore visible (pas de couche « retour » pour la fenêtre du minuteur).
    this._minimized = true;

    this._computePRHistory(sessions);
    // Marques de record du brouillon remises d'aplomb par rapport à l'historique
    this._refreshRecords();

    this._applyProfileSettings(profile);
    const prevMode = profile?.settings?.previousSets || 'same_routine';
    this._computePrevSets(sessions, draft.routineId, prevMode);

    setState('activeSession', this._session);

    // Le chrono se recalcule depuis startTime (rien à persister)
    this._syncElapsed();
    this._startTimer();

    // Minuteurs (repos / global) : relancés depuis leurs timestamps persistés
    this._resumeTimers();

    this._render();
    if (this._pendingModalOpen) {
      this._pendingModalOpen = false;
      this._showTimerModal();
    }
    this._minimize();
    showToast(t('session.resumed'), 'success');
    return true;
  }

  /** Applique les réglages du profil sur l'état interne. */
  _applyProfileSettings(profile) {
    this._settings = profile?.settings ?? {};
    // Durée de repos par défaut : settings.restTimer.defaultSeconds (cf. db.js)
    const rest = Math.round(Number(this._settings.restTimer?.defaultSeconds));
    this._restDuration = rest > 0 ? rest : 90;
  }

  /**
   * Le profil vient d'être réécrit (dbUpdateProfile) : les réglages lus au
   * démarrage de la séance sont périmés. On les relit, et on met à jour ce
   * qui en dépend à l'écran.
   */
  _applyProfileChange(profile) {
    if (!profile) return;
    const before = this._settings;
    this._applyProfileSettings(profile);
    if (!this._session) return;

    // Durées proposées par la fenêtre du minuteur (repos par défaut, « Mes durées »)
    this._refreshTimerDurations();
    // Repos annoncé par « Ajouter une série » (repos par défaut, démarrage automatique)
    this._refreshAddSetLabels();

    // Colonne « précédent » : dépend du réglage previousSets
    if ((before.previousSets || 'same_routine') !== (this._settings.previousSets || 'same_routine')) {
      this._reloadPrevSets();
    } else if (!!before.lockCompletedSets !== !!this._settings.lockCompletedSets
            || (before.customKeypad !== false) !== this._numpadOn()) {
      // Séries cochées verrouillées ou non, clavier de l'appli ou du
      // téléphone : champs à redessiner
      this._closeNumpad();
      this._reRenderAllSets();
    }
  }

  /** Remet à jour le libellé des boutons « Ajouter une série » (repos annoncé). */
  _refreshAddSetLabels() {
    this._session?.exercises.forEach((ex, exIdx) => {
      const btn = this._overlay.querySelector(`.session-add-set[data-ex-idx="${exIdx}"]`);
      if (btn) btn.innerHTML = this._addSetHtml(ex);
    });
  }

  /** Contenu du bouton « Ajouter une série », avec le repos qui suivra la série. */
  _addSetHtml(ex) {
    return `<i class="fa-solid fa-plus" aria-hidden="true"></i>${t('session.add_series')}${this._addSetRestHint(ex)}`;
  }

  /** Relit l'historique pour la colonne « précédent », puis redessine les séries. */
  async _reloadPrevSets() {
    try {
      const sessions = await dbGetAllSessions();
      if (!this._session) return;
      this._computePrevSets(sessions, this._session.routineId, this._settings.previousSets || 'same_routine');
      this._reRenderAllSets();
    } catch { /* la colonne « précédent » garde ses valeurs */ }
  }

  // ---------------------------------------------------------------------------
  // Draft persistence (localStorage) — reprise après refresh/crash
  // ---------------------------------------------------------------------------

  /** Sauvegarde immédiate du brouillon (mutations importantes : toggle, splice…). */
  _saveDraft() {
    if (!this._session) return;
    clearTimeout(this._draftTimeout);
    this._draftTimeout = null;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(this._session));
    } catch { /* quota / private mode — non bloquant */ }
  }

  /** Sauvegarde débouncée (~300 ms) pour les saisies clavier (kg/reps/note). */
  _saveDraftDebounced() {
    clearTimeout(this._draftTimeout);
    this._draftTimeout = setTimeout(() => this._saveDraft(), 300);
  }

  /** Supprime le brouillon (fin ou annulation de séance). */
  _clearDraft() {
    clearTimeout(this._draftTimeout);
    this._draftTimeout = null;
    try {
      localStorage.removeItem(DRAFT_KEY);
      localStorage.removeItem(TIMERS_KEY);
    } catch { /* non bloquant */ }
  }

  /**
   * Snapshot des minuteurs actifs (repos + global) dans localStorage.
   * Appelé à chaque démarrage / ajustement / arrêt : à la reprise du
   * brouillon, les décomptes réapparaissent au lieu d'être perdus
   * (la notification système native, elle, survivait déjà).
   */
  _saveTimers() {
    try {
      const state = {};
      if ((this._restInterval && this._restEndsAt > Date.now()) || this._restPaused) {
        const { exIdx, si } = this._restIndices();
        state.rest = {
          endsAt: this._restEndsAt,
          total:  this._restTotal,
          exIdx,
          si,
          // Série cochée sous laquelle se place la barre d'un repos automatique
          anchorSi: (this._restEx && this._restAnchor) ? this._restEx.sets.indexOf(this._restAnchor) : -1,
          exId:   this._restEx?.exerciseId ?? null,
        };
        // En pause : plus d'échéance, seul le temps restant est gardé
        if (this._restPaused) {
          state.rest.paused    = true;
          state.rest.remaining = this._restRemaining;
          delete state.rest.endsAt;
        }
      }
      if (this._globalInterval && this._globalEndsAt > Date.now()) {
        state.global = { endsAt: this._globalEndsAt, total: this._globalTotal };
      }
      // Modale plein écran ouverte : à restaurer telle quelle à la reprise
      if (document.getElementById('session-timer-modal')) state.modalOpen = true;
      if (state.rest || state.global) {
        localStorage.setItem(TIMERS_KEY, JSON.stringify(state));
      } else {
        localStorage.removeItem(TIMERS_KEY);
      }
    } catch { /* quota / private mode — non bloquant */ }
  }

  /**
   * Relance les minuteurs sauvegardés si leur échéance n'est pas passée.
   * Appelé par resumeDraft() AVANT _render() : le bouton chrono global lit
   * _globalInterval au rendu ; la barre de repos est réinsérée après.
   */
  _resumeTimers() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(TIMERS_KEY) || 'null');
    } catch { saved = null; }
    if (!saved) return;
    const now = Date.now();

    const restPaused = !!saved.rest?.paused && saved.rest.remaining > 0;
    if (saved.rest?.endsAt > now || restPaused) {
      // Re-liaison des références exercice/série (perdues au JSON.parse du
      // brouillon) : index d'abord, validé par exerciseId, sinon recherche.
      let ex = this._session.exercises[saved.rest.exIdx] ?? null;
      if (saved.rest.exId && ex?.exerciseId !== saved.rest.exId) {
        ex = this._session.exercises.find(e => e.exerciseId === saved.rest.exId) ?? null;
      }
      this._restEx        = ex;
      this._restSet       = (ex && Number.isInteger(saved.rest.si)) ? (ex.sets[saved.rest.si] ?? null) : null;
      this._restAnchor    = (ex && saved.rest.anchorSi >= 0) ? (ex.sets[saved.rest.anchorSi] ?? null) : null;
    }
    if (restPaused) {
      // Repos mis en pause avant la fermeture : il le reste, sans échéance
      // (donc sans notification système à reprogrammer).
      this._restPaused    = true;
      this._restEndsAt    = 0;
      this._restRemaining = Math.round(saved.rest.remaining);
      this._restTotal     = Math.max(saved.rest.total || 0, this._restRemaining);
    } else if (saved.rest?.endsAt > now) {
      this._restEndsAt    = saved.rest.endsAt;
      this._restRemaining = Math.max(0, Math.ceil((saved.rest.endsAt - now) / 1000));
      this._restTotal     = Math.max(saved.rest.total || 0, this._restRemaining);
      this._restInterval  = setInterval(() => this._tickRestTimer(), 1000);
      // Reprogramme la notification système : sans effet si déjà en place,
      // la restaure après un « Forcer l'arrêt » Android qui purge les alarmes.
      this._nativeSchedule(NATIVE_NOTIF_REST, this._restEndsAt);
    }

    if (saved.global?.endsAt > now) {
      this._globalEndsAt    = saved.global.endsAt;
      this._globalRemaining = Math.max(0, Math.ceil((saved.global.endsAt - now) / 1000));
      this._globalTotal     = Math.max(saved.global.total || 0, this._globalRemaining);
      this._globalInterval  = setInterval(() => this._tickGlobalTimer(), 1000);
      this._nativeSchedule(NATIVE_NOTIF_GLOBAL, this._globalEndsAt);
    }

    // La modale ne peut être recréée qu'après _render() (qui écrase l'overlay)
    this._pendingModalOpen = !!saved.modalOpen && !!this._globalInterval;

    // Échéances passées pendant la fermeture : la notification a déjà sonné,
    // on repart proprement.
    if (!this._restActive() && !this._globalInterval) {
      try { localStorage.removeItem(TIMERS_KEY); } catch { /* non bloquant */ }
    }
    // Filet pour Android < 8 (pas de setTimeoutAfter) : retire une éventuelle
    // notification à chronomètre restée affichée après une échéance manquée.
    if (!this._restInterval)   this._nativeChronoHide(NATIVE_NOTIF_REST);
    if (!this._globalInterval) this._nativeChronoHide(NATIVE_NOTIF_GLOBAL);
  }

  // ---------------------------------------------------------------------------
  // PR & previous sets computation
  // ---------------------------------------------------------------------------

  /**
   * Meilleur 1RM estimé de chaque exercice dans l'historique. La règle est
   * celle de stats.js : deriveSession() met la table à jour au passage quand
   * on lui présente les séances dans l'ordre chronologique.
   */
  _computePRHistory(sessions) {
    const best = new Map();
    const categories = this._categories();
    for (const sess of sortChronologically(sessions)) {
      if (sess.id === this._session?.id) continue;
      deriveSession(sess, best, categories);
    }
    this._bestBefore = best;
  }

  /** Table « id d'exercice → catégorie » : elle fixe la règle de score de stats.js. */
  _categories() {
    return categoryMap(this._exercises);
  }

  /**
   * Catégorie d'un bloc de la séance : celle de l'exercice, à défaut celle
   * recopiée dans le bloc (exercice supprimé depuis). Elle décide des colonnes
   * de saisie (set-fields.js).
   */
  _categoryOf(ex) {
    return this._getExercise(ex.exerciseId)?.category ?? ex.category;
  }

  /**
   * Série vide (aucune valeur saisie) du type donné. Un type à durée
   * (positive, négative…) reprend les durées de `from` (série de la routine,
   * de la dernière fois), à défaut celles par défaut.
   */
  _emptySet(type = 'normal', from = null) {
    const set = {
      type: type && type !== 'timer' ? type : 'normal',
      weight: 0, reps: 0, completed: false, isPR: false,
    };
    if (isTempoType(set.type)) set.tempo = normalizeTempo(set.type, from?.tempo);
    return set;
  }

  /**
   * Remet d'aplomb les marques de record (`set.isPR`) de TOUTE la séance en
   * cours, avec la règle de stats.js (deriveSession) appliquée à partir de
   * l'historique. À appeler après chaque changement qui peut déplacer un
   * record : coche, poids ou répétitions d'une série cochée, suppression,
   * remplacement ou déplacement d'un exercice.
   *
   * @returns {Set<object>} les séries qui viennent de devenir des records
   */
  _refreshRecords() {
    const gained = new Set();
    if (!this._session) return gained;
    const derived = deriveSession(this._session, new Map(this._bestBefore), this._categories());
    if (!derived) return gained;
    this._session.exercises.forEach((ex, i) => {
      const fixed = derived.exercises[i];
      if (!fixed || fixed === ex) return; // bloc déjà juste
      ex.sets.forEach((set, j) => {
        const isPR = Boolean(fixed.sets[j]?.isPR);
        if (Boolean(set.isPR) === isPR) return;
        set.isPR = isPR;
        if (isPR) gained.add(set);
      });
    });
    return gained;
  }

  /** Aligne les badges « PR » affichés sur les marques de record des séries. */
  _syncRecordBadges() {
    if (!this._session) return;
    this._overlay.querySelectorAll('.session-set-row:not(.session-set-row--timer)').forEach((row) => {
      const set = this._session.exercises[Number(row.dataset.exIdx)]?.sets[Number(row.dataset.si)];
      const cell = row.querySelector('.session-set-row__type-cell');
      if (!set || !cell) return;
      const badge = cell.querySelector('.session-set-row__pr');
      if (set.isPR && !badge) cell.insertAdjacentHTML('beforeend', this._prBadgeHtml());
      else if (!set.isPR && badge) badge.remove();
    });
  }

  /**
   * Bandeau doré « Nouveau PR ! » sous l'en-tête de la séance (l'or est
   * réservé aux records). Il remplace le précédent et s'efface seul.
   */
  _celebrateRecord(ex, set) {
    const old = document.getElementById('session-pr-banner');
    old?.remove();
    clearTimeout(this._prBannerTimeout);
    const banner = document.createElement('div');
    banner.id = 'session-pr-banner';
    banner.className = 'session-pr-banner';
    banner.setAttribute('role', 'status');
    banner.innerHTML = `
      <i class="fa-solid fa-trophy session-pr-banner__icon" aria-hidden="true"></i>
      <span class="session-pr-banner__text">
        <span class="session-pr-banner__title">${escapeHtml(t('session.pr_banner_title'))}</span>
        <span class="session-pr-banner__detail">${escapeHtml(t('session.pr_banner_detail', {
          name: this._exerciseLabel(ex),
          set: formatSet(set, this._categoryOf(ex)),
        }))}</span>
      </span>`;
    // Un appui le ferme ; sinon il part seul après quelques secondes
    banner.addEventListener('click', () => banner.remove());
    this._overlay.appendChild(banner);
    this._prBannerTimeout = setTimeout(() => banner.remove(), PR_BANNER_MS);
  }

  _prBadgeHtml() {
    return `<span class="session-set-row__pr">${escapeHtml(t('session.pr_badge'))}</span>`;
  }

  _computePrevSets(sessions, routineId, mode) {
    this._prevSets = {};
    let candidates = [...sessions];
    if (mode === 'same_routine' && routineId) {
      candidates = candidates.filter(s => s.routineId === routineId);
    }
    candidates.sort((a, b) => b.startTime - a.startTime);

    for (const ex of this._session.exercises) {
      for (const sess of candidates) {
        const found = (sess.exercises || []).find(e => e.exerciseId === ex.exerciseId);
        if (found) {
          // Ne garder que les séries non-timer COMPLÉTÉES : la colonne
          // « précédent » s'aligne alors correctement sur les lignes du jour.
          this._prevSets[ex.exerciseId] = (found.sets || [])
            .filter(s => s.completed && s.type !== 'timer');
          break;
        }
      }
    }
  }

  /**
   * Série « précédente » alignée sur la position non-timer de la série si :
   * les lignes timer de la séance courante ne décalent plus l'index.
   */
  _prevSetFor(ex, si) {
    const prev = this._prevSets[ex.exerciseId] || [];
    let idx = 0;
    for (let i = 0; i < si; i++) {
      if (ex.sets[i]?.type !== 'timer') idx++;
    }
    return prev[idx];
  }

  /**
   * Valeurs « fantômes » d'une série : ce que ses champs vides montrent en
   * gris, et ce que cocher la série sans rien saisir valide (comme Strong).
   *
   *  - d'abord la série de même rang de la dernière fois (colonne « précédent ») ;
   *  - un POIDS réellement saisi plus haut dans le bloc prend le pas dessus :
   *    60 kg tapés en série 1 deviennent le poids proposé aux séries suivantes ;
   *  - à défaut de « dernière fois » (série ajoutée en plus), la valeur de la
   *    série d'au-dessus.
   * Les échauffements et les autres séries ne se proposent pas leurs valeurs.
   *
   * @returns {object} champ → valeur (> 0), pour les seules colonnes de la catégorie
   */
  _ghostFor(ex, si) {
    const ghost = {};
    const set = ex.sets[si];
    if (!set || set.type === 'timer') return ghost;
    const prev = this._prevSetFor(ex, si);
    const isWarmup = set.type === 'warmup';

    // Série d'au-dessus (même nature) qui porte une vraie valeur pour ce champ
    const above = (field) => {
      for (let i = si - 1; i >= 0; i--) {
        const other = ex.sets[i];
        if (!other || other.type === 'timer' || (other.type === 'warmup') !== isWarmup) continue;
        if (fieldValue(other, field) > 0) return fieldValue(other, field);
      }
      return 0;
    };

    for (const { field } of setColumns(this._categoryOf(ex))) {
      const fromPrev  = fieldValue(prev, field);
      const fromAbove = above(field);
      const value = field === 'weight' ? (fromAbove || fromPrev) : (fromPrev || fromAbove);
      if (value > 0) ghost[field] = value;
    }
    return ghost;
  }

  /** Valeur fantôme telle qu'on l'écrit en gris dans un champ. */
  _ghostText(field, value) {
    return field === 'duration' ? formatClock(value) : formatNumber(value);
  }

  /** Cocher une série sans rien saisir : ses champs vides prennent les valeurs fantômes. */
  _applyGhost(ex, si) {
    const set = ex.sets[si];
    const ghost = this._ghostFor(ex, si);
    for (const [field, value] of Object.entries(ghost)) {
      if (!(fieldValue(set, field) > 0)) set[field] = value;
    }
  }

  /**
   * Met à jour, sans redessiner (le champ en cours de saisie garde le focus),
   * les valeurs grises des champs vides d'un bloc : un poids vient d'être tapé
   * plus haut.
   */
  _syncGhosts(exIdx) {
    const ex = this._session?.exercises[exIdx];
    const setsEl = document.getElementById(`session-sets-${exIdx}`);
    if (!ex || !setsEl) return;
    const cache = new Map();
    setsEl.querySelectorAll('.session-set-row__input[data-field]').forEach((input) => {
      const si = Number(input.dataset.si);
      if (!cache.has(si)) cache.set(si, this._ghostFor(ex, si));
      const value = cache.get(si)[input.dataset.field];
      input.placeholder = value > 0 ? this._ghostText(input.dataset.field, value) : '—';
    });
  }

  /** Recopie dans la série les valeurs de la dernière fois (appui sur « précédent »). */
  _copyPrev(exIdx, si) {
    const ex   = this._session?.exercises[exIdx];
    const set  = ex?.sets[si];
    const prev = ex ? this._prevSetFor(ex, si) : null;
    if (!set || !prev || set.type === 'timer') return;
    if (this._settings.lockCompletedSets && set.completed) return;
    for (const { field } of setColumns(this._categoryOf(ex))) {
      const value = fieldValue(prev, field);
      if (value > 0) set[field] = value;
      else if (field === 'weight' || field === 'reps') set[field] = 0;
      else delete set[field];
    }
    if (set.completed) this._refreshRecords();
    this._saveDraft();
    this._reRenderSetsSection(exIdx);
    this._syncRecordBadges();
  }

  // ---------------------------------------------------------------------------
  // Timer
  // ---------------------------------------------------------------------------

  /** Recalcule _elapsed depuis startTime (fiable après throttling/suspension). */
  _syncElapsed() {
    if (!this._session) return;
    this._elapsed = Math.max(0, Math.floor((Date.now() - this._session.startTime) / 1000));
  }

  _startTimer() {
    this._stopTimer();
    this._timerInterval = setInterval(() => {
      this._syncElapsed();
      this._updateTimerDisplay();
    }, 1000);
    setState('sessionTimer', this._timerInterval);
  }

  _stopTimer() {
    if (this._timerInterval) {
      clearInterval(this._timerInterval);
      this._timerInterval = null;
    }
    setState('sessionTimer', null);
  }

  _formatElapsed(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    return `${m}:${String(s).padStart(2,'0')}`;
  }

  _updateTimerDisplay() {
    const display = this._formatElapsed(this._elapsed);
    const timerEl = document.getElementById('session-timer');
    if (timerEl) timerEl.textContent = display;
    const barTimerEl = document.getElementById('session-bar-timer');
    if (barTimerEl) barTimerEl.textContent = t('session.elapsed', { t: display });
    this._updateBarCountdown();
  }

  // ---------------------------------------------------------------------------
  // Show / hide / minimize
  // ---------------------------------------------------------------------------

  _show() {
    // Annule un _hide() en cours (réduire puis ré-agrandir < 400 ms)
    clearTimeout(this._hideTimeout);
    this._hideTimeout = null;
    // Remove hidden, then animate in on next frame
    this._overlay.classList.remove('hidden');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => this._overlay.classList.add('visible'));
    });
    // Écran allumé pendant la séance en plein écran
    if (this._session) this._acquireWakeLock();
    // Bouton retour : l'écran agrandi est une couche, « retour » le réduit
    // (au lieu de changer d'onglet ou de quitter l'appli derrière lui).
    if (!this._layer?.isOpen) {
      this._layer = openLayer(() => { if (this._session) this._minimize(); });
    }
    // Fenêtre du minuteur restée dans l'écran réduit (reprise d'un brouillon) :
    // elle redevient visible, donc fermable par « retour ».
    this._syncTimerLayer();
  }

  _hide() {
    this._closeNumpad();
    this._overlay.classList.remove('visible');
    clearTimeout(this._hideTimeout);
    this._hideTimeout = setTimeout(() => {
      this._overlay.classList.add('hidden');
      this._hideTimeout = null;
    }, 400);
    this._releaseWakeLock();
    // L'écran n'est plus affiché : ses couches « retour » n'ont plus lieu
    // d'être (sans effet si c'est « retour » qui vient de les dépiler).
    this._cancelReorder();
    this._timerLayer?.release();
    this._timerLayer = null;
    this._layer?.release();
    this._layer = null;
  }

  _minimize() {
    this._minimized = true;
    this._hide();
    this._renderBar();
    this._bar.classList.remove('hidden');
  }

  _expand() {
    this._minimized = false;
    this._bar.classList.add('hidden');
    this._show();
  }

  // ---------------------------------------------------------------------------
  // Render: minimized bar
  // ---------------------------------------------------------------------------

  _renderBar() {
    this._bar.innerHTML = `
      <i class="fa-solid fa-dumbbell session-bar__icon" aria-hidden="true"></i>
      <span class="session-bar__info">
        <span class="session-bar__name">${escapeHtml(this._session.name)}</span>
        <span class="session-bar__timer" id="session-bar-timer">${escapeHtml(t('session.elapsed', { t: this._formatElapsed(this._elapsed) }))}</span>
      </span>
      <span class="session-bar__countdown" id="session-bar-countdown"></span>
      <i class="fa-solid fa-chevron-up session-bar__caret" aria-hidden="true"></i>
      <span class="session-bar__track" id="session-bar-track" aria-hidden="true"></span>`;
    this._updateBarCountdown();
    // Note: bar click is handled by the constructor-bound listener on this._bar
  }

  /**
   * Décompte du minuteur actif (global prioritaire, sinon repos) dans la barre
   * réduite. Sans lui, un minuteur lancé puis l'app réduite ou relancée reste
   * invisible : son décompte ne vit que dans l'overlay plein écran.
   */
  _updateBarCountdown() {
    const el = document.getElementById('session-bar-countdown');
    if (!el) return;
    const secs = this._globalInterval ? this._globalRemaining
               : this._restActive()   ? this._restRemaining
               : null;
    const total = this._globalInterval ? this._globalTotal : this._restTotal;
    // Filet du bas de la barre : se vide avec le minuteur
    const track = document.getElementById('session-bar-track');
    if (track) {
      track.style.width = secs !== null && total > 0
        ? `${Math.min(100, (secs / total) * 100)}%`
        : '0';
    }
    if (secs === null) {
      el.textContent = '';
      el.classList.remove('session-bar__countdown--visible');
      return;
    }
    el.innerHTML = `<i class="fa-regular fa-stopwatch" aria-hidden="true"></i> ${this._formatRestTime(secs)}`;
    el.classList.add('session-bar__countdown--visible');
  }

  // ---------------------------------------------------------------------------
  // Render: full overlay
  // ---------------------------------------------------------------------------

  _render() {
    this._openSwipeRow = null;
    this._closeNumpad();   // le champ suivi va disparaître avec l'ancien rendu
    const exercisesHtml = this._session.exercises.map((ex, i) =>
      this._buildExerciseBlock(ex, i)
    ).join('');

    // La fenêtre du minuteur vit dans l'overlay : on la garde par-dessus le
    // nouveau rendu (elle a son état, ses champs en cours de saisie).
    const timerModal = document.getElementById('session-timer-modal');

    this._overlay.innerHTML = `
      <div class="session">
        ${this._buildHeader()}
        ${this._buildTitle()}
        <div class="session__content" id="session-content">
          ${exercisesHtml}
          <div class="session__bottom-actions">
            <button type="button" class="session-add-exercise" data-action="add-exercise">
              <i class="fa-solid fa-plus" aria-hidden="true"></i>
              ${t('session.add_exercise')}
            </button>
            <button type="button" class="session-cancel" data-action="cancel-session">
              ${t('session.cancel')}
            </button>
          </div>
        </div>
      </div>`;
    // Event delegation handlers are already bound in constructor — no re-attach needed.
    if (timerModal) {
      this._overlay.appendChild(timerModal);
      timerModal.style.top = `${this._overlay.scrollTop}px`;
    }

    // Re-insert inline bar and update header pill if a countdown was already running
    if (this._restActive()) {
      this._insertRestTimerBar();
    }
  }

  /**
   * Titre de la séance : un bouton qui ouvre la fenêtre « Modifier la séance »
   * (nom, heure de début, note). La note, si elle existe, est rappelée dessous.
   */
  _buildTitle() {
    const note = (this._session.note || '').trim();
    return `
        <div class="session__title-row">
          <button type="button" class="session__name-btn" data-action="edit-session"
                  aria-label="${escapeHtml(t('session.edit_aria', { name: this._session.name }))}">
            <span class="session__name">${escapeHtml(this._session.name)}</span>
            <i class="fa-solid fa-pen session__name-icon" aria-hidden="true"></i>
          </button>
        </div>
        ${note ? `<p class="session__note">${escapeHtml(note)}</p>` : ''}`;
  }

  // ---------------------------------------------------------------------------
  // Modifier la séance en cours : nom, heure de début, note
  // ---------------------------------------------------------------------------

  /** Valeur d'un `<input type="datetime-local">` (heure locale, à la minute). */
  _toLocalInput(timestamp) {
    const d = new Date(timestamp);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  _openSessionEdit() {
    const session = this._session;
    if (!session) return;
    const now = Date.now();

    const { el } = openModal(`
      <div class="modal session-edit" role="dialog" aria-modal="true" aria-labelledby="session-edit-title">
        <div class="modal__handle"></div>
        <h2 class="session-edit__title" id="session-edit-title">${escapeHtml(t('session.edit_title'))}</h2>
        <label class="session-edit__field">
          <span class="session-edit__label">${escapeHtml(t('session.edit_name'))}</span>
          <input class="session-edit__input" id="session-edit-name" type="text" maxlength="60"
                 autocomplete="off" value="${escapeHtml(session.name)}">
        </label>
        <label class="session-edit__field">
          <span class="session-edit__label">${escapeHtml(t('session.edit_start'))}</span>
          <input class="session-edit__input" id="session-edit-start" type="datetime-local"
                 value="${this._toLocalInput(session.startTime)}" max="${this._toLocalInput(now)}">
        </label>
        <label class="session-edit__field">
          <span class="session-edit__label">${escapeHtml(t('session.edit_note'))}</span>
          <textarea class="session-edit__input session-edit__note" id="session-edit-note" rows="3"
                    maxlength="500" placeholder="${escapeHtml(t('session.edit_note_ph'))}">${escapeHtml(session.note || '')}</textarea>
        </label>
        <p class="session-edit__error" id="session-edit-error" role="alert" hidden></p>
        <div class="session-edit__actions">
          <button type="button" class="session-edit__btn session-edit__btn--cancel" data-action="session-edit-cancel">${escapeHtml(t('action.cancel'))}</button>
          <button type="button" class="session-edit__btn session-edit__btn--save" data-action="session-edit-save">${escapeHtml(t('action.save'))}</button>
        </div>
      </div>`, {
      onClick: (e) => {
        const action = e.target.closest('[data-action]')?.dataset.action;
        if (action === 'session-edit-cancel') {
          closeModal();
        } else if (action === 'session-edit-save') {
          const error = this._applySessionEdit(session, {
            name:  el.querySelector('#session-edit-name').value,
            start: el.querySelector('#session-edit-start').value,
            note:  el.querySelector('#session-edit-note').value,
          });
          if (error) {
            const errorEl = el.querySelector('#session-edit-error');
            errorEl.textContent = error;
            errorEl.hidden = false;
          } else {
            closeModal();
          }
        }
      },
    });
  }

  /**
   * Applique les champs de la fenêtre « Modifier la séance ».
   * @returns {string|null} message d'erreur, ou null si tout est appliqué
   */
  _applySessionEdit(session, { name, start, note }) {
    if (this._session !== session) return null;

    // Heure de début : un champ vidé garde l'heure actuelle ; jamais dans le futur
    let startTime = session.startTime;
    if (start) {
      const parsed = new Date(start).getTime();
      if (!Number.isFinite(parsed)) return t('session.edit_start_invalid');
      // Le champ est à la minute : on ne touche pas aux secondes si la minute n'a pas changé
      if (this._toLocalInput(parsed) !== this._toLocalInput(session.startTime)) startTime = parsed;
    }
    if (startTime > Date.now()) return t('session.edit_start_future');

    const typed = name.trim();
    // Nom automatique d'une séance libre laissé tel quel : il suit la nouvelle
    // heure de début. Un nom effacé garde l'ancien.
    const wasAuto = !session.routineId && session.name === autoSessionName(session.startTime);
    if (wasAuto && (!typed || typed === session.name)) session.name = autoSessionName(startTime);
    else if (typed) session.name = typed;
    session.startTime = startTime;
    session.note = note.trim();

    this._saveDraft();
    this._syncElapsed();
    this._render();
    this._updateTimerDisplay();
    return null;
  }

  /** En-tête collant : réduire, chrono de la séance, minuteur, terminer. */
  _buildHeader() {
    return `
        <div class="session__header">
          <button type="button" class="session__btn-minimize" data-action="minimize" aria-label="${escapeHtml(t('session.minimize_aria'))}">
            <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
          </button>
          <div class="session__clock">
            <span class="session__clock-label" aria-hidden="true">${escapeHtml(t('session.elapsed_label'))}</span>
            <span class="session__timer" id="session-timer">${this._formatElapsed(this._elapsed)}</span>
          </div>
          <button type="button" class="session__btn-timer${this._globalInterval ? ' session__btn-timer--running' : ''}" data-action="open-timer-modal" aria-label="${escapeHtml(t('timer.open_aria'))}">
            <i class="fa-regular fa-stopwatch" aria-hidden="true"></i>${this._globalInterval ? ` ${this._formatRestTime(this._globalRemaining)}` : ''}
          </button>
          <button type="button" class="session__btn-finish" data-action="finish">
            ${t('session.finish')}
          </button>
        </div>`;
  }

  /** « Barre à disques · Pectoraux » : catégorie et groupe musculaire d'un exercice. */
  _exerciseMeta(exercise) {
    if (!exercise) return '';
    const label = (key) => { const s = t(key); return s === key ? '' : s; };
    return [
      exercise.category ? label(`cat.${exercise.category}`) : '',
      exercise.muscleGroup ? label(`muscle.${exercise.muscleGroup}`) : '',
    ].filter(Boolean).join(' · ');
  }

  // ---------------------------------------------------------------------------
  // Build HTML: exercise block
  // ---------------------------------------------------------------------------

  /**
   * Nom affiché d'un exercice de la séance. Un exercice supprimé de la liste
   * depuis (ou absent dès le départ) garde le nom recopié dans la séance, à
   * défaut « Exercice inconnu ».
   */
  _exerciseLabel(ex) {
    return this._getExercise(ex.exerciseId)?.name || ex.exerciseName || t('session.exercise_unknown');
  }

  _buildExerciseBlock(ex, exIdx) {
    // Tout exercice de la séance est affiché : un bloc invisible resterait
    // dans les données (et dans l'historique) sans que l'on puisse y toucher.
    const exercise = this._getExercise(ex.exerciseId);
    const name    = this._exerciseLabel(ex);
    const meta    = this._exerciseMeta(exercise);

    const setsHtml = this._buildSetsTable(ex, exIdx);

    const tag = exercise?.isArchived
      ? `<span class="session-exercise__tag">${escapeHtml(t('session.exercise_archived'))}</span>`
      : '';
    // Exercice introuvable : signalé, avec les deux issues en clair.
    const missingNotice = exercise ? '' : `
        <div class="session-exercise__missing" role="note">
          <p class="session-exercise__missing-text">
            <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
            ${escapeHtml(t('session.exercise_missing_notice'))}
          </p>
          <div class="session-exercise__missing-actions">
            <button type="button" class="session-exercise__missing-btn" data-action="replace-ex" data-ex-idx="${exIdx}">
              ${escapeHtml(t('session.replace_exercise'))}
            </button>
            <button type="button" class="session-exercise__missing-btn session-exercise__missing-btn--danger" data-action="remove-ex" data-ex-idx="${exIdx}">
              ${escapeHtml(t('session.remove_exercise'))}
            </button>
          </div>
        </div>`;

    // Super-série : filet d'accent qui relie ses exercices, et son étiquette
    const ss = supersetGroups(this._session.exercises)[exIdx];
    const ssClass = ss
      ? ` session-exercise--superset${ss.first ? ' session-exercise--ss-first' : ''}${ss.last ? ' session-exercise--ss-last' : ''}`
      : '';
    const ssTag = ss
      ? `<span class="session-exercise__ss-tag"><i class="fa-solid fa-link" aria-hidden="true"></i>${escapeHtml(t('set.superset_tag', { letter: ss.letter }))}</span>`
      : '';

    return `
      <div class="session-exercise${exercise ? '' : ' session-exercise--missing'}${ssClass}" id="session-ex-${exIdx}">
        <div class="session-exercise__header">
          <div class="session-exercise__titles">
            ${ssTag}
            <span class="session-exercise__name">${escapeHtml(name)}</span>
            ${meta || tag ? `<span class="session-exercise__meta">${escapeHtml(meta)}${tag}</span>` : ''}
          </div>
          <button type="button" class="session-exercise__menu" data-action="open-ex-menu" data-ex-idx="${exIdx}"
                  aria-label="${escapeHtml(t('session.exercise_menu_aria', { name }))}">
            <i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
          </button>
        </div>
        ${missingNotice}
        ${this._pinnedNoteHtml(exercise, name)}
        <textarea
          class="session-exercise__note"
          placeholder="${escapeHtml(t('session.note_ph'))}"
          aria-label="${escapeHtml(t('session.note_ph'))}"
          data-action="note-input"
          data-ex-idx="${exIdx}"
          rows="1"
        >${escapeHtml(ex.note || '')}</textarea>
        <div class="session-sets" id="session-sets-${exIdx}">
          ${setsHtml}
        </div>
        <button type="button" class="session-add-set" data-action="add-set" data-ex-idx="${exIdx}">
          ${this._addSetHtml(ex)}
        </button>
      </div>`;
  }

  /**
   * Note épinglée d'un exercice (Strong : « Pin note ») : la note de sa fiche,
   * affichée et modifiable à chaque séance où il figure. Rien si l'exercice
   * n'en a pas (sauf juste après « Épingler une note »).
   */
  _pinnedNoteHtml(exercise, name) {
    if (!exercise) return '';
    const note = exercise.note ?? '';
    if (!note && !this._pinnedOpen.has(exercise.id)) return '';
    return `
        <div class="session-exercise__pinned">
          <i class="fa-solid fa-thumbtack session-exercise__pin" aria-hidden="true"></i>
          <textarea class="session-exercise__pinned-input" rows="1" maxlength="${NOTE_MAX_LENGTH}"
                    data-action="pinned-input" data-exercise-id="${escapeHtml(exercise.id)}"
                    placeholder="${escapeHtml(t('session.pinned_note_ph'))}"
                    aria-label="${escapeHtml(t('session.pinned_note_aria', { name }))}">${escapeHtml(note)}</textarea>
        </div>`;
  }

  /** Note épinglée tapée : copie en mémoire, autres blocs du même exercice, enregistrement différé. */
  _onPinnedInput(input) {
    const id = input.dataset.exerciseId;
    const note = input.value;
    this._exercises = this._exercises.map(ex => (ex.id === id ? { ...ex, note } : ex));
    this._overlay.querySelectorAll('[data-action="pinned-input"]').forEach((other) => {
      if (other !== input && other.dataset.exerciseId === id) other.value = note;
    });
    clearTimeout(this._pinnedTimers.get(id));
    this._pinnedTimers.set(id, setTimeout(() => this._flushPinnedNote(id), 600));
  }

  /** Enregistre tout de suite la note épinglée en attente de l'exercice `id`. */
  async _flushPinnedNote(id) {
    if (!this._pinnedTimers.has(id)) return;
    clearTimeout(this._pinnedTimers.get(id));
    this._pinnedTimers.delete(id);
    const note = this._getExercise(id)?.note ?? '';
    try {
      await updateExerciseExtras(id, { note });
    } catch (err) {
      console.error('[Session] Note épinglée non enregistrée :', err);
      showToast(t('session.pinned_note_error'), 'error');
    }
  }

  /** Enregistre toutes les notes épinglées en attente (fin de séance, fermeture). */
  _flushAllPinnedNotes() {
    return Promise.all([...this._pinnedTimers.keys()].map(id => this._flushPinnedNote(id)));
  }

  /**
   * « Épingler une note » : la note de séance de ce bloc devient la note
   * épinglée de l'exercice (ou un champ vide s'ouvre pour l'écrire).
   */
  async _pinNote(ex) {
    const exercise = this._getExercise(ex.exerciseId);
    if (!exercise) return;
    const text = String(ex.note ?? '').trim();
    if (text) {
      this._exercises = this._exercises.map(e => (e.id === exercise.id ? { ...e, note: text } : e));
      ex.note = '';
      this._saveDraft();
      this._pinnedTimers.set(exercise.id, null);
      await this._flushPinnedNote(exercise.id);
    } else {
      this._pinnedOpen.add(exercise.id);
    }
    if (!this._session) return;
    this._render();
    const idx = this._session.exercises.indexOf(ex);
    document.querySelector(`#session-ex-${idx} [data-action="pinned-input"]`)?.focus();
  }

  /**
   * « Désépingler la note » : elle n'apparaîtra plus aux prochaines séances ;
   * pour celle-ci, elle redevient la note de séance du bloc s'il n'en a pas.
   */
  async _unpinNote(ex) {
    const exercise = this._getExercise(ex.exerciseId);
    if (!exercise) return;
    const text = String(exercise.note ?? '').trim();
    if (text && !String(ex.note ?? '').trim()) {
      ex.note = text;
      this._saveDraft();
    }
    this._pinnedOpen.delete(exercise.id);
    this._exercises = this._exercises.map(e => (e.id === exercise.id ? { ...e, note: '' } : e));
    this._pinnedTimers.set(exercise.id, null);
    await this._flushPinnedNote(exercise.id);
    if (this._session) this._render();
  }

  // ---------------------------------------------------------------------------
  // Build HTML: sets table
  // ---------------------------------------------------------------------------

  _buildSetsTable(ex, exIdx) {
    // Colonnes de saisie selon la catégorie de l'exercice (set-fields.js)
    // La grille (css : .session-cols-1 / -2) dépend du nombre de champs.
    const columns = setColumns(this._categoryOf(ex));
    const headerRow = `
      <div class="session-sets__header session-cols-${columns.length}">
        <span class="session-sets__col-set">${t('session.col_set')}</span>
        <span class="session-sets__col-prev">${t('session.col_prev')}</span>
        ${columns.map(col => `<span class="session-sets__col-field">${escapeHtml(col.label)}</span>`).join('')}
        <span class="session-sets__col-check"><i class="fa-solid fa-check" aria-hidden="true"></i></span>
      </div>`;

    const rows = ex.sets.map((set, si) => this._buildSetRow(set, si, exIdx, ex)).join('');

    return headerRow + rows;
  }

  /**
   * Numéro que porte (ou porterait, si elle était normale) une série. Comme
   * dans Strong, seules les séries normales consomment un numéro : ni les
   * lignes de minuteur, ni échauffement / dégressive / échec (1, D, 2, 3).
   */
  _setNumber(ex, si) {
    let n = 1;
    for (let i = 0; i < si; i++) {
      if (ex.sets[i]?.type !== 'timer' && isNumberedSet(ex.sets[i])) n++;
    }
    return n;
  }

  /** Ce que la série affiche à la place du numéro : son numéro, ou la lettre de son type. */
  _setLabel(ex, si) {
    const set = ex.sets[si];
    return isNumberedSet(set) ? String(this._setNumber(ex, si)) : setTypeAbbr(set.type);
  }

  _buildSetRow(set, si, exIdx, ex) {
    // Timer row — special layout, no weight/reps
    if (set.type === 'timer') {
      const doneClass = set.completed ? ' session-set-row--timer-done' : '';
      return `
      <div class="session-set-row session-set-row--timer${doneClass}" data-ex-idx="${exIdx}" data-si="${si}">
        <span class="session-set-row__timer-icon"><i class="fa-regular fa-stopwatch fa-lg" aria-hidden="true"></i></span>
        <span class="session-set-row__timer-duration">${this._formatRestTime(set.duration ?? this._restDuration)}</span>
        ${set.completed
          ? `<i class="fa-solid fa-circle-check session-set-row__timer-check" aria-hidden="true"></i>`
          : `<button type="button" class="session-set-row__timer-start" data-action="start-timer-row" data-ex-idx="${exIdx}" data-si="${si}">${escapeHtml(t('timer.start'))}</button>
             <button type="button" class="session-set-row__timer-remove" data-action="remove-timer-row" data-ex-idx="${exIdx}" data-si="${si}" aria-label="${escapeHtml(t('timer.row_remove_aria'))}"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>`}
      </div>`;
    }

    const category  = this._categoryOf(ex);
    const number    = this._setLabel(ex, si);
    const typeLabel = number;
    const typeClass = `type-${setTypeAbbr(set.type) ? set.type : 'normal'}`;
    // Série à durée (positive, négative…) : ses durées sous la lettre
    const tempoText = formatTempoShort(set);
    // RPE noté : « @8 » sous la lettre (avec les durées s'il y en a)
    const rpeText = formatRpe(set);
    const tempoHtml = (tempoText
      ? `<span class="session-set-row__tempo">${escapeHtml(tempoText)}</span>`
      : '') + (rpeText ? `<span class="session-set-row__tempo session-set-row__rpe">${escapeHtml(rpeText)}</span>` : '');
    // Réglage lockCompletedSets : série cochée → inputs en lecture seule.
    // Le bouton de type reste actif : son menu porte « Supprimer la série ».
    const locked    = !!(this._settings.lockCompletedSets && set.completed);
    const lockAttr  = locked ? ' disabled' : '';
    const doneClass = set.completed ? ' session-set-row--done' : '';
    const checkClass = set.completed ? ' session-set-row__check--checked' : '';
    const prBadge   = set.isPR ? this._prBadgeHtml() : '';

    // « Précédent » : la série de même rang de la dernière fois. Un appui la
    // recopie dans les champs de la ligne.
    const prevSet  = this._prevSetFor(ex, si);
    const prevText = prevSet ? formatSet(prevSet, category, { compact: true }) : '';
    const prevHtml = (prevText && !locked)
      ? `<button type="button" class="session-set-row__prev session-set-row__prev--btn" data-action="copy-prev" data-ex-idx="${exIdx}" data-si="${si}"
                  aria-label="${escapeHtml(t('session.copy_prev_aria', { n: number, v: prevText }))}">${escapeHtml(prevText)}</button>`
      : `<span class="session-set-row__prev">${escapeHtml(prevText || '—')}</span>`;

    // Champs de saisie : un par colonne de la catégorie. Un champ vide montre
    // en gris la valeur fantôme (voir _ghostFor).
    const ghost = this._ghostFor(ex, si);
    const fieldCols = setColumns(category);
    // Clavier de l'appli : inputmode="none", le clavier du téléphone reste fermé
    const im = (mode) => (this._numpadOn() ? 'none' : mode);
    const inputsHtml = fieldCols.map((col) => {
      const ghostText = ghost[col.field] > 0 ? this._ghostText(col.field, ghost[col.field]) : '';
      const common = `class="session-set-row__input"
            value="${escapeHtml(this._fieldText(col.field, set[col.field]))}"
            placeholder="${escapeHtml(ghostText || '—')}"
            aria-label="${escapeHtml(col.aria(number))}"
            data-field="${col.field}" data-ex-idx="${exIdx}" data-si="${si}"${lockAttr}`;
      // Durée : champ texte « mm:ss », les chiffres tapés se rangent par la droite
      // Champs texte (et non type="number") : le séparateur décimal affiché est
      // celui de la langue de l'appli, sans mélange virgule / point d'un rendu
      // à l'autre, et les répétitions n'acceptent que des chiffres.
      if (col.kind === 'duration') {
        return `<input type="text" inputmode="${im('numeric')}" autocomplete="off" maxlength="9" enterkeyhint="next" ${common}>`;
      }
      if (col.kind === 'integer') {
        return `<input type="text" inputmode="${im('numeric')}" pattern="[0-9]*" autocomplete="off" maxlength="4" enterkeyhint="next" ${common}>`;
      }
      return `<input type="text" inputmode="${im('decimal')}" autocomplete="off" maxlength="8" enterkeyhint="next" ${common}>`;
    }).join('');

    return `
      <div class="set-row-wrap">
        <button type="button" class="set-row-delete" tabindex="-1" data-action="delete-set" data-ex-idx="${exIdx}" data-si="${si}" aria-label="${escapeHtml(t('session.delete_set'))}">
          <i class="fa-solid fa-trash" aria-hidden="true"></i>
        </button>
        <div class="session-set-row session-cols-${fieldCols.length}${doneClass}" data-ex-idx="${exIdx}" data-si="${si}">
          <span class="session-set-row__type-cell">
            <button type="button" class="session-set-row__type ${typeClass}${(tempoText || rpeText) ? ' session-set-row__type--tempo' : ''}" data-action="show-type-picker" data-ex-idx="${exIdx}" data-si="${si}"
                    aria-haspopup="menu" aria-label="${escapeHtml(t('session.set_menu_aria', { n: number }))}">
              <span class="session-set-row__type-letter">${escapeHtml(typeLabel)}</span>${tempoHtml}
            </button>
            ${prBadge}
          </span>
          ${prevHtml}
          ${inputsHtml}
          <button type="button" class="session-set-row__check${checkClass}" data-action="toggle-set" data-ex-idx="${exIdx}" data-si="${si}"
                  aria-pressed="${set.completed ? 'true' : 'false'}" aria-label="${escapeHtml(t('session.check_aria', { n: number }))}">
            <i class="fa-solid fa-check" aria-hidden="true"></i>
          </button>
        </div>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Targeted re-renders
  // ---------------------------------------------------------------------------

  _reRenderSetsSection(exIdx) {
    const setsEl = document.getElementById(`session-sets-${exIdx}`);
    if (!setsEl) return;
    if (this._openSwipeRow && setsEl.contains(this._openSwipeRow)) this._openSwipeRow = null;
    const ex = this._session.exercises[exIdx];
    setsEl.innerHTML = this._buildSetsTable(ex, exIdx);
    // Si le timer de repos est actif sur cet exercice, le réinsérer
    if (this._restActive() && this._restEx === ex) {
      this._insertRestTimerBar();
    }
  }

  /** Redessine les séries de tous les blocs (réglage ou historique changé). */
  _reRenderAllSets() {
    if (!this._session) return;
    this._session.exercises.forEach((_, exIdx) => this._reRenderSetsSection(exIdx));
  }

  // ---------------------------------------------------------------------------
  // Event handlers (bound once in constructor via delegation)
  // ---------------------------------------------------------------------------

  _onOverlayInput(e) {
    if (!this._session || this._saving) return;
    const field = e.target.dataset.field;
    const exIdx = parseInt(e.target.dataset.exIdx);
    const si    = parseInt(e.target.dataset.si);

    // Champs d'une série (poids, répétitions, durée, distance) : jamais négatifs
    if (field && !isNaN(exIdx) && !isNaN(si)) {
      const set = this._session.exercises[exIdx]?.sets[si];
      if (!set || !SET_FIELDS.includes(field)) return;
      if (field === 'duration') {
        // Les chiffres tapés se rangent par la droite : 2, 5, 3 → 2:53
        const shown = typingClock(e.target.value);
        if (e.target.value !== shown) e.target.value = shown;
      } else {
        // Répétitions : chiffres seuls ; poids / distance : un seul séparateur
        const clean = field === 'reps'
          ? e.target.value.replace(/\D/g, '')
          : e.target.value.replace(/[^0-9.,]/g, '').replace(/([.,].*)[.,]/g, '$1');
        if (clean !== e.target.value) e.target.value = clean;
      }
      const val = parseFieldValue(field, e.target.value);
      if (val > 0 || field === 'weight' || field === 'reps') set[field] = val;
      else delete set[field];
      // Un poids saisi se propose (en gris) aux séries suivantes encore vides
      this._syncGhosts(exIdx);
      // Série déjà cochée : son 1RM estimé vient de changer, un record peut
      // apparaître, disparaître ou passer à une autre série. Seuls les badges
      // sont retouchés (le champ en cours de saisie garde le focus).
      if (set.completed) {
        this._refreshRecords();
        this._syncRecordBadges();
      }
      this._saveDraftDebounced();
      return;
    }

    // Note épinglée (enregistrée sur l'exercice, pas dans la séance)
    if (e.target.dataset.action === 'pinned-input') {
      this._onPinnedInput(e.target);
      return;
    }

    // Note textarea
    if (e.target.dataset.action === 'note-input') {
      const idx = parseInt(e.target.dataset.exIdx);
      if (!isNaN(idx) && this._session.exercises[idx]) {
        this._session.exercises[idx].note = e.target.value;
        this._saveDraftDebounced();
      }
    }
  }

  /** Sortie d'un champ de durée : « 0:90 » tapé devient « 1:30 ». */
  /** Champ de série suivant dans le même exercice (ou null). */
  _nextSetInput(input) {
    const block = input.closest('.session-sets');
    if (!block) return null;
    const all = [...block.querySelectorAll('.session-set-row__input:not([disabled])')];
    return all[all.indexOf(input) + 1] ?? null;
  }

  /**
   * Au focus d'un champ de série : le dernier champ de l'exercice annonce
   * « OK » au clavier (sinon « Suivant » sautait sur la note de l'exercice
   * suivant), et un champ déjà rempli est sélectionné pour être remplacé.
   */
  _onOverlayFocusIn(e) {
    const input = e.target;
    if (!input.classList?.contains('session-set-row__input')) return;
    input.enterKeyHint = this._nextSetInput(input) ? 'next' : 'done';
    if (input.value) {
      requestAnimationFrame(() => {
        if (document.activeElement === input) { try { input.select(); } catch { /* sans effet */ } }
      });
    }
    if (this._numpadOn()) this._openNumpad(input);
  }

  // ---------------------------------------------------------------------------
  // Clavier numérique de l'appli (réglage customKeypad, actif par défaut)
  // ---------------------------------------------------------------------------

  /** Le clavier de l'appli remplace-t-il celui du téléphone ? */
  _numpadOn() {
    return this._settings?.customKeypad !== false;
  }

  /** Ouvre le clavier sous le champ `input` (créé au premier usage). */
  _openNumpad(input) {
    this._numpad ??= createNumpad({
      onNext: (el) => {
        const next = this._nextSetInput(el);
        if (next) next.focus();
        else el.blur();
      },
      onStep: (el, sign) => this._numpadStep(el, sign),
      onShow: (height) => {
        this._overlay.classList.add('session-overlay--numpad');
        this._overlay.style.setProperty('--numpad-height', `${height}px`);
      },
      onHide: () => this._overlay.classList.remove('session-overlay--numpad'),
    });
    this._numpad.open(input);
    // Le champ ne doit pas rester caché sous le clavier
    requestAnimationFrame(() => {
      if (document.activeElement !== input) return;
      const limit = window.innerHeight - this._numpad.height() - 12;
      const rect = input.closest('.session-set-row')?.getBoundingClientRect() ?? input.getBoundingClientRect();
      if (rect.bottom > limit) this._overlay.scrollTop += rect.bottom - limit;
    });
  }

  _closeNumpad() {
    this._numpad?.close();
  }

  /**
   * − / + du clavier : la valeur du champ (à défaut celle proposée en gris)
   * moins ou plus un pas — 2,5 kg, 1 répétition, 5 s, 0,1 km.
   */
  _numpadStep(input, sign) {
    const field = input.dataset.field;
    const ex = this._session?.exercises[Number(input.dataset.exIdx)];
    const si = Number(input.dataset.si);
    if (!ex || !ex.sets[si] || !SET_FIELDS.includes(field)) return;
    const step = { weight: 2.5, reps: 1, duration: 5, distance: 0.1 }[field];
    const current = parseFieldValue(field, input.value) || this._ghostFor(ex, si)[field] || 0;
    const next = Math.max(0, Math.round((current + sign * step) * 100) / 100);
    input.value = next > 0 ? this._fieldText(field, next) : '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    // Durée : le texte affiché doit rester une horloge propre (« 1:35 »)
    if (field === 'duration') input.value = formatFieldValue('duration', next);
    try { input.setSelectionRange(input.value.length, input.value.length); } catch { /* sans effet */ }
  }

  /** Valeur d'un champ en texte, séparateur décimal de la langue active. */
  _fieldText(field, value) {
    const text = formatFieldValue(field, value);
    if (field === 'duration' || !text.includes('.')) return text;
    const sep = (1.5).toLocaleString(getLocale()).charAt(1) || '.';
    return text.replace('.', sep);
  }

  _onOverlayFocusOut(e) {
    const input = e.target;
    // Clavier de l'appli : refermé quand le focus quitte les champs de série
    if (this._numpad?.isOpen() && input?.classList?.contains('session-set-row__input')) {
      setTimeout(() => {
        if (!document.activeElement?.classList?.contains('session-set-row__input')) this._closeNumpad();
      }, 0);
    }
    if (input?.dataset?.action === 'pinned-input') {
      this._flushPinnedNote(input.dataset.exerciseId);
      return;
    }
    if (!this._session || input?.dataset?.field !== 'duration') return;
    const set = this._session.exercises[Number(input.dataset.exIdx)]?.sets[Number(input.dataset.si)];
    if (!set) return;
    const shown = formatFieldValue('duration', durationFromDigits(input.value));
    if (input.value !== shown) input.value = shown;
  }

  /** Entrée dans les champs de la fenêtre du minuteur = « Démarrer ». */
  _onOverlayKeydown(e) {
    if (e.key !== 'Enter') return;
    if (e.target.classList?.contains('session-set-row__input')) {
      e.preventDefault();
      const next = this._nextSetInput(e.target);
      if (next) next.focus();
      else e.target.blur();
      return;
    }
    if (!e.target.closest?.('[data-role="timer-custom-form"]')) return;
    if (e.target.tagName !== 'INPUT' || e.target.type === 'checkbox') return;
    e.preventDefault();
    this._startCustomTimer();
  }

  _onOverlayClick(e) {
    const target = e.target.closest('[data-action]');
    // Pas d'action sans séance (résumé affiché) ni pendant l'écriture de fin
    // de séance (ce qui serait modifié ne serait pas enregistré).
    if (!target || !this._session || this._saving) return;
    const action = target.dataset.action;
    const exIdx  = parseInt(target.dataset.exIdx);
    const si     = parseInt(target.dataset.si);

    switch (action) {
      case 'minimize':
        this._minimize();
        break;

      case 'finish':
        this._finishSession();
        break;

      case 'cancel-session':
        this._confirmCancel();
        break;

      case 'add-exercise':
        this._openExercisePicker();
        break;

      case 'toggle-set':
        if (!isNaN(exIdx) && !isNaN(si)) this._toggleSet(exIdx, si);
        break;

      case 'copy-prev':
        if (!isNaN(exIdx) && !isNaN(si)) this._copyPrev(exIdx, si);
        break;

      case 'edit-session':
        this._openSessionEdit();
        break;

      case 'show-type-picker':
        if (!isNaN(exIdx) && !isNaN(si)) this._showTypePicker(target, exIdx, si);
        break;

      case 'start-timer-row': {
        if (!isNaN(exIdx) && !isNaN(si)) {
          const set = this._session.exercises[exIdx]?.sets[si];
          if (set?.type === 'timer' && !set.completed) {
            this._startRestTimer(set.duration ?? this._restDuration, exIdx, si);
          }
        }
        break;
      }

      case 'remove-timer-row': {
        // Timer rows : suppression directe sans confirmation
        if (!isNaN(exIdx) && !isNaN(si)) {
          this._session.exercises[exIdx].sets.splice(si, 1);
          this._saveDraft();
          this._reRenderSetsSection(exIdx);
        }
        break;
      }

      case 'delete-set': {
        // Séries normales : confirmation selon le réglage confirmDeleteSet
        if (!isNaN(exIdx) && !isNaN(si)) {
          this._requestDeleteSet(exIdx, si);
        }
        break;
      }

      case 'add-set': {
        const sets = this._session.exercises[exIdx]?.sets;
        if (sets) {
          // Série vide : ses champs montrent en gris les valeurs de la
          // dernière fois ou de la série d'au-dessus, que la coche valide.
          sets.push(this._emptySet());
          this._saveDraft();
          this._reRenderSetsSection(exIdx);
        }
        break;
      }

      case 'open-ex-menu':
        if (!isNaN(exIdx)) this._openExerciseMenu(exIdx);
        break;

      // Boutons du bandeau « exercice introuvable » (mêmes actions que le menu)
      case 'replace-ex':
        if (this._session.exercises[exIdx]) this._openExercisePicker(this._session.exercises[exIdx]);
        break;

      case 'remove-ex':
        if (this._session.exercises[exIdx]) this._removeExercise(this._session.exercises[exIdx]);
        break;

      // Inline rest bar controls
      case 'rest-skip':
        this._stopRestTimer();
        break;

      case 'rest-adjust': {
        const delta = parseInt(target.dataset.delta, 10);
        if (!isNaN(delta)) this._addRestTime(delta);
        break;
      }

      case 'rest-pause':
        this._toggleRestPause();
        break;

      // Global timer modal controls
      case 'timer-skip':
        this._stopGlobalTimer();
        break;

      case 'timer-adjust': {
        const delta = parseInt(target.dataset.delta, 10);
        if (!isNaN(delta)) this._adjustGlobalTimer(delta);
        break;
      }

      case 'open-timer-modal':
        this._showTimerModal();
        break;

      case 'timer-modal-close':
        this._closeTimerModal();
        break;

      case 'timer-preset': {
        const secs = parseInt(target.dataset.seconds, 10);
        if (secs > 0) {
          this._startGlobalTimer(secs);
          this._showTimerModal();
        }
        break;
      }

      case 'timer-custom-start':
        this._startCustomTimer();
        break;

      case 'timer-custom-remove': {
        const secs = parseInt(target.dataset.seconds, 10);
        if (secs > 0) this._removeCustomDuration(secs);
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Menu de la série (composant partagé) : type, minuteur, suppression
  // ---------------------------------------------------------------------------

  /** Bouton de type (lettre ou numéro) d'une série, tel qu'affiché. */
  _typeButton(exIdx, si) {
    return this._overlay?.querySelector(
      `.session-set-row__type[data-ex-idx="${exIdx}"][data-si="${si}"]`) ?? null;
  }

  _showTypePicker(btn, exIdx, si) {
    const ex  = this._session?.exercises[exIdx];
    const set = ex?.sets[si];
    if (!set || set.type === 'timer') return;
    // Série cochée verrouillée : son type ne change plus, mais on doit
    // toujours pouvoir la supprimer sans passer par le glissement.
    const locked = !!(this._settings.lockCompletedSets && set.completed);

    // Le menu vit hors de l'overlay et son action arrive plus tard : on
    // retrouve la série par référence, pas par des index qui ont pu bouger.
    const locate = () => {
      const eIdx = this._session ? this._session.exercises.indexOf(ex) : -1;
      const sIdx = eIdx === -1 ? -1 : ex.sets.indexOf(set);
      return sIdx === -1 ? null : { eIdx, sIdx };
    };

    // Durées d'une série à durée : appliquées à chaque appui sur − / +
    const editTempo = () => {
      const at = locate();
      if (!at) return;
      const anchor = this._typeButton(at.eIdx, at.sIdx) ?? btn;
      openTempoEditor(anchor, {
        type: set.type,
        tempo: set.tempo,
        onChange: (tempo) => {
          const now = locate();
          if (!now || !isTempoType(set.type)) return;
          set.tempo = tempo;
          this._saveDraft();
          this._reRenderSetsSection(now.eIdx);
          this._syncRecordBadges();
        },
      });
    };

    openSetTypeMenu(btn, {
      setNumber: this._setNumber(ex, si),
      current: set.type,
      tempo: set.tempo,
      onType: locked ? undefined : (type) => {
        const at = locate();
        if (!at) return;
        const wasType = set.type;
        // Durées proposées : celles de la dernière fois, sinon de la série
        // du même type la plus proche au-dessus, sinon celles par défaut.
        const above = ex.sets.slice(0, at.sIdx).reverse();
        applySetType(set, type, [this._prevSetFor(ex, at.sIdx), ...above]);
        // Un échauffement ne compte pas dans les records : une série cochée
        // qui change de type peut en gagner ou en perdre un.
        this._refreshRecords();
        this._saveDraft();
        this._reRenderSetsSection(at.eIdx);
        this._syncRecordBadges();
        // Nouveau type à durée : on règle aussitôt ses durées
        if (isTempoType(type) && type !== wasType) editTempo();
      },
      onTempo: locked ? undefined : editTempo,
      rpe: set.rpe,
      // RPE (effort ressenti) : se note le plus souvent juste après la série,
      // donc aussi sur une série cochée verrouillée
      onRpe: () => {
        const at = locate();
        if (!at) return;
        openRpePicker(this._typeButton(at.eIdx, at.sIdx) ?? btn, {
          value: set.rpe,
          onChange: (rpe) => {
            const now = locate();
            if (!now) return;
            if (rpe === null) delete set.rpe;
            else set.rpe = rpe;
            this._saveDraft();
            this._reRenderSetsSection(now.eIdx);
            this._syncRecordBadges();
          },
        });
      },
      onAddTimer: () => {
        const at = locate();
        if (!at || ex.sets[at.sIdx + 1]?.type === 'timer') return;
        ex.sets.splice(at.sIdx + 1, 0, {
          type: 'timer', duration: this._restDuration, completed: false, weight: 0, reps: 0, isPR: false,
        });
        this._saveDraft();
        this._reRenderSetsSection(at.eIdx);
      },
      onDelete: () => {
        const at = locate();
        if (at) this._requestDeleteSet(at.eIdx, at.sIdx);
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Set deletion (réglage confirmDeleteSet)
  // ---------------------------------------------------------------------------

  /** Supprime avec ou sans confirmation selon le réglage confirmDeleteSet. */
  async _requestDeleteSet(exIdx, si) {
    const ex  = this._session?.exercises[exIdx];
    const set = ex?.sets[si];
    if (!set) return;

    if (this._settings.confirmDeleteSet !== false) {
      // Dialogue de l'appli : fermé par « retour », Échap ou un appui à côté.
      const ok = await confirmDialog({
        title: t('session.delete_set_confirm'),
        confirmLabel: t('action.delete'),
        danger: true,
      });
      if (!ok) {
        this._closeOpenSwipeRow();
        return;
      }
    }

    // La séance a pu bouger pendant la question : on retrouve la série.
    const eIdx = this._session ? this._session.exercises.indexOf(ex) : -1;
    const sIdx = eIdx === -1 ? -1 : ex.sets.indexOf(set);
    if (sIdx !== -1) this._deleteSet(eIdx, sIdx);
  }

  _deleteSet(exIdx, si) {
    const sets = this._session?.exercises[exIdx]?.sets;
    if (!sets || !sets[si]) return;
    sets.splice(si, 1);
    // Une série cochée en moins : le record peut revenir à une autre série
    this._refreshRecords();
    this._saveDraft();
    this._reRenderSetsSection(exIdx);
    this._syncRecordBadges();
  }

  // ---------------------------------------------------------------------------
  // Toggle set completion + PR detection
  // ---------------------------------------------------------------------------

  _toggleSet(exIdx, si) {
    const ex  = this._session.exercises[exIdx];
    const set = ex?.sets[si];
    if (!set || set.type === 'timer') return;
    // Cocher sans rien saisir valide les valeurs affichées en gris
    if (!set.completed) this._applyGhost(ex, si);
    set.completed = !set.completed;

    // Haptic + sound feedback on completion
    if (set.completed) {
      navigator.vibrate?.(40);
      this._playBeep(1);
    }

    // Records : règle de stats.js sur toute la séance (cocher une série peut
    // aussi retirer la marque à une série plus bas dans la liste).
    const gained = this._refreshRecords();
    if (set.completed && gained.has(set)) {
      this._celebrateRecord(ex, set);
    }

    if (set.completed) {
      this._autoStartRest(ex, exIdx, si);
    } else {
      // Stop any running timer when a set is uncompleted
      this._stopRestTimer();
    }

    // Mutation importante : flush immédiat du brouillon
    this._saveDraft();

    // Targeted DOM update — replace the whole .set-row-wrap (or .session-set-row for timer rows)
    const toggleBtn = this._overlay.querySelector(
      `[data-action="toggle-set"][data-ex-idx="${exIdx}"][data-si="${si}"]`
    );
    const rowEl = toggleBtn?.closest('.set-row-wrap') ?? toggleBtn?.closest('.session-set-row');
    if (rowEl) {
      const newHtml = this._buildSetRow(set, si, exIdx, ex);
      const temp = document.createElement('div');
      temp.innerHTML = newHtml;
      rowEl.replaceWith(temp.firstElementChild);
    }
    // Les valeurs validées se proposent aux séries suivantes encore vides
    this._syncGhosts(exIdx);
    // Les autres lignes ne sont pas redessinées : seuls leurs badges suivent
    this._syncRecordBadges();
  }

  // ---------------------------------------------------------------------------
  // Exercise menu (feuille de choix du socle)
  // ---------------------------------------------------------------------------

  async _openExerciseMenu(exIdx) {
    const ex = this._session?.exercises[exIdx];
    if (!ex) return;
    const count = this._session.exercises.length;
    const inSuperset = !!supersetGroups(this._session.exercises)[exIdx];
    const exercise = this._getExercise(ex.exerciseId);
    const pinned = !!(exercise?.note || (exercise && this._pinnedOpen.has(exercise.id)));

    // « Monter » / « Descendre » : chemin visible du réordonnancement, qui
    // n'existait que par un appui long sur le nom de l'exercice.
    const choices = [
      // Durées de repos : réglées sur l'exercice lui-même, donc pas sans lui
      this._getExercise(ex.exerciseId) && { value: 'rest', label: t('session.rest_settings'), icon: 'fa-regular fa-stopwatch' },
      { value: 'plates',  label: t('plates.title'),             icon: 'fa-solid fa-calculator' },
      // Échauffement calculé : seulement pour une charge (barre, haltère, machine)
      fieldMode(this._categoryOf(ex)) === 'weight' && { value: 'warmup', label: t('session.warmup_calc'), icon: 'fa-solid fa-fire' },
      // Note épinglée : enregistrée sur l'exercice, donc pas sans lui
      exercise && (pinned
        ? { value: 'unpin', label: t('session.unpin_note'), icon: 'fa-solid fa-thumbtack-slash' }
        : { value: 'pin',   label: t('session.pin_note'),   icon: 'fa-solid fa-thumbtack' }),
      count > 1 && {
        value: 'superset', icon: 'fa-solid fa-link',
        label: t(inSuperset ? 'session.superset_add' : 'session.superset_with'),
      },
      inSuperset && { value: 'unsuperset', label: t('session.superset_remove'), icon: 'fa-solid fa-link-slash' },
      exIdx > 0         && { value: 'up',   label: t('session.move_up'),   icon: 'fa-solid fa-arrow-down session-icon-flip' },
      exIdx < count - 1 && { value: 'down', label: t('session.move_down'), icon: 'fa-solid fa-arrow-down' },
      { value: 'replace', label: t('session.replace_exercise'), icon: 'fa-solid fa-right-left' },
      { value: 'remove',  label: t('session.remove_exercise'),  icon: 'fa-solid fa-trash', danger: true },
    ].filter(Boolean);

    const choice = await choiceDialog({ title: this._exerciseLabel(ex), choices });

    // La feuille est fermée ; l'exercice a pu bouger (ou la séance finir) entre-temps.
    const idx = this._session ? this._session.exercises.indexOf(ex) : -1;
    if (!choice || idx === -1) return;

    switch (choice) {
      case 'rest':    this._openRestSettings(ex);     break;
      case 'plates':  this._openPlateCalc(idx);       break;
      case 'warmup':     this._addWarmupSets(ex);       break;
      case 'pin':        this._pinNote(ex);             break;
      case 'unpin':      this._unpinNote(ex);           break;
      case 'superset':   this._pickSupersetPartner(ex); break;
      case 'unsuperset':
        unlinkSuperset(this._session.exercises, idx);
        this._afterReorder();
        break;
      case 'up':      this._moveExercise(idx, -1);    break;
      case 'down':    this._moveExercise(idx, 1);     break;
      case 'replace': this._openExercisePicker(ex);   break;
      case 'remove':  this._removeExercise(ex);       break;
    }
  }

  /** Déplace un exercice d'un cran (delta = -1 : monter, +1 : descendre). */
  _moveExercise(exIdx, delta) {
    const list = this._session?.exercises;
    const to   = exIdx + delta;
    if (!list || !list[exIdx] || to < 0 || to >= list.length) return;
    const [moved] = list.splice(exIdx, 1);
    list.splice(to, 0, moved);
    this._afterReorder();
    // Le bloc déplacé reste sous les yeux
    document.getElementById(`session-ex-${to}`)?.scrollIntoView({ block: 'nearest' });
  }

  /**
   * « Séries d'échauffement » : calculées d'après la charge de la première
   * série de travail (saisie, sinon celle proposée en gris), insérées avant
   * elle. Les échauffements pas encore faits sont remplacés, ceux déjà cochés
   * restent.
   */
  _addWarmupSets(ex) {
    const list = this._session?.exercises;
    const exIdx = list ? list.indexOf(ex) : -1;
    if (exIdx === -1) return;
    const firstWork = ex.sets.findIndex(s => s.type !== 'timer' && s.type !== 'warmup');
    const working = firstWork === -1 ? 0
      : (fieldValue(ex.sets[firstWork], 'weight') || this._ghostFor(ex, firstWork).weight || 0);
    if (!(working > 0)) {
      showToast(t('session.warmup_need_weight'), 'warning');
      return;
    }
    const isBarbell = this._categoryOf(ex) === 'barbell';
    const bar = isBarbell ? (parseFloat(this._settings?.plateCalc?.barWeight) || 20) : 0;
    const ramp = computeWarmupSets(working, { bar });
    if (ramp.length === 0) {
      showToast(t('session.warmup_too_light'), 'warning');
      return;
    }

    // Échauffements pas encore faits : remplacés par le calcul
    ex.sets = ex.sets.filter(s => !(s.type === 'warmup' && !s.completed));
    const at = ex.sets.findIndex(s => s.type !== 'timer' && s.type !== 'warmup');
    const sets = ramp.map(({ weight, reps }) => ({ ...this._emptySet('warmup'), weight, reps }));
    ex.sets.splice(at === -1 ? ex.sets.length : at, 0, ...sets);

    this._refreshRecords();
    this._saveDraft();
    this._reRenderSetsSection(exIdx);
    showToast(tn('session.warmup_added', sets.length, {
      list: ramp.map(s => `${formatNumber(s.weight)} × ${s.reps}`).join(', '),
    }), 'success');
  }

  /**
   * « Super-série avec… » : choix de l'exercice à enchaîner avec `ex`. Il
   * rejoint la super-série de `ex` (créée au besoin) et vient se placer juste
   * après elle, comme dans Strong.
   */
  async _pickSupersetPartner(ex) {
    const list   = this._session?.exercises;
    const idx    = list ? list.indexOf(ex) : -1;
    if (idx === -1) return;
    const groups = supersetGroups(list);
    const mine   = groups[idx]?.id ?? null;
    const choices = list
      .map((other, i) => ({ other, i }))
      .filter(({ i }) => i !== idx && !(mine && groups[i]?.id === mine))
      .map(({ other, i }) => ({
        value: String(i),
        label: groups[i]
          ? `${this._exerciseLabel(other)} · ${t('set.superset_tag', { letter: groups[i].letter })}`
          : this._exerciseLabel(other),
        icon: 'fa-solid fa-link',
      }));
    if (choices.length === 0) return;

    const choice = await choiceDialog({
      title:   t('session.superset_pick', { name: this._exerciseLabel(ex) }),
      message: t('session.superset_hint'),
      choices,
    });
    if (choice === null || !this._session) return;
    const partner = list[Number(choice)];
    const from = this._session.exercises.indexOf(ex);
    const to   = this._session.exercises.indexOf(partner);
    if (from === -1 || to === -1) return;   // la séance a changé entre-temps
    linkSuperset(this._session.exercises, from, to, uid());
    this._afterReorder();
  }

  /** Après tout changement d'ordre des exercices (menu ou glisser-déposer). */
  _afterReorder() {
    // Un déplacement peut séparer les exercices d'une super-série
    normalizeSupersets(this._session.exercises, uid);
    // Même exercice présent dans deux blocs : l'ordre des lignes décide de
    // laquelle porte le record.
    this._refreshRecords();
    this._saveDraft();
    this._render();
  }

  /**
   * Retire un exercice de la séance (menu ou bandeau « exercice introuvable »).
   * Des séries déjà cochées seraient perdues : on le demande d'abord.
   */
  async _removeExercise(ex) {
    if (!this._session?.exercises.includes(ex)) return;
    const done = ex.sets.filter(s => s.completed && s.type !== 'timer').length;
    if (done > 0) {
      const ok = await confirmDialog({
        title: t('session.remove_exercise_title', { name: this._exerciseLabel(ex) }),
        message: tn('session.remove_exercise_message', done),
        confirmLabel: t('session.remove_exercise'),
        danger: true,
      });
      if (!ok) return;
    }
    // La séance a pu bouger pendant la question
    const idx = this._session ? this._session.exercises.indexOf(ex) : -1;
    if (idx === -1) return;
    this._session.exercises.splice(idx, 1);
    normalizeSupersets(this._session.exercises, uid);
    // Si le repos en cours appartenait à cet exercice, l'arrêter
    if (this._restEx === ex) this._stopRestTimerImmediate();
    this._refreshRecords();
    this._saveDraft();
    // Re-render entire overlay content to reflect removal
    this._render();
  }

  // ---------------------------------------------------------------------------
  // Plate calculator — calculateur de disques par exercice
  // ---------------------------------------------------------------------------

  /**
   * Répartition gloutonne des disques PAR CÔTÉ pour charger `total` kg sur
   * une barre de `bar` kg. Calcul en quarts de kg (entiers : 1.25 kg = 5)
   * pour éviter les erreurs d'arrondi flottant.
   *
   * @returns {{perSide: {weight:number,count:number}[], achieved:number, exact:boolean}}
   *   perSide  — disques par côté (poids décroissants)
   *   achieved — poids total réellement chargeable (barre incluse)
   *   exact    — true si `total` est atteignable exactement
   */
  _computePlates(total, bar) {
    const barQ   = Math.round(bar * 4);
    const totalQ = Math.round(total * 4);
    let remaining = Math.max(0, Math.floor((totalQ - barQ) / 2));
    const perSide = [];
    for (const plate of PLATE_SET) {
      const plateQ = Math.round(plate * 4);
      const count  = Math.floor(remaining / plateQ);
      if (count > 0) {
        perSide.push({ weight: plate, count });
        remaining -= count * plateQ;
      }
    }
    const loadedQ  = perSide.reduce((sum, p) => sum + p.count * Math.round(p.weight * 4) * 2, barQ);
    const achieved = loadedQ / 4;
    return { perSide, achieved, exact: achieved === total };
  }

  /**
   * Composeur de barre : on ajoute des disques (par côté) en tapant sur la
   * palette, on en retire en tapant sur la pile, et le poids total
   * (barre + 2 × côté) se calcule en direct. Uniquement des nombres et des
   * chaînes de locale — aucun texte utilisateur.
   */
  _openPlateCalc(exIdx) {
    const ex = this._session?.exercises[exIdx];

    // Barre persistée : profile.settings.plateCalc.barWeight (défensif si absent)
    let barWeight = parseFloat(this._settings?.plateCalc?.barWeight);
    if (!BAR_OPTIONS.includes(barWeight)) barWeight = 20;

    // Pré-composition : décompose le poids de la dernière série renseignée
    // (non-timer) en disques, pour ouvrir la modale déjà chargée.
    const counts = {}; // poids (string) → nombre de disques PAR CÔTÉ
    PLATE_SET.forEach(w => { counts[w] = 0; });
    if (ex) {
      for (let i = ex.sets.length - 1; i >= 0; i--) {
        const s = ex.sets[i];
        if (s.type !== 'timer' && s.weight > 0) {
          this._computePlates(s.weight, barWeight).perSide
            .forEach(p => { counts[p.weight] = p.count; });
          break;
        }
      }
    }

    // Total en quarts de kg (entiers) pour éviter les erreurs de flottants.
    const totalKg = () => {
      const sideQ = PLATE_SET.reduce((sum, w) => sum + counts[w] * Math.round(w * 4), 0);
      return (Math.round(barWeight * 4) + 2 * sideQ) / 4;
    };

    const plateClass = (w) => `plate--${String(w).replace('.', '-')}`;
    const unitKg = escapeHtml(t('set.unit_kg'));

    // Palette : une tuile par disque (pastille de couleur, poids, nombre par côté)
    const paletteHtml = PLATE_SET.map(w => `
      <button type="button" class="plate-calc__plate" data-action="plate-add" data-w="${w}"
              aria-label="${escapeHtml(t('plates.add_aria', { w: formatNumber(w) }))}">
        <span class="plate-calc__dot ${plateClass(w)}" aria-hidden="true"></span>
        <span class="plate-calc__plate-w">${formatNumber(w)}</span>
        <span class="plate-calc__count" data-count-for="${w}" aria-hidden="true"></span>
      </button>`).join('');

    const barsHtml = BAR_OPTIONS.map(w => `
      <button type="button" class="plate-calc__bar${w === barWeight ? ' plate-calc__bar--active' : ''}"
              data-action="plate-bar" data-bar="${w}" aria-pressed="${w === barWeight}">${formatNumber(w)} ${unitKg}</button>`).join('');

    /** Charge d'un côté (kg) : somme des disques posés. */
    const sideKg = () => PLATE_SET.reduce((sum, w) => sum + counts[w] * Math.round(w * 4), 0) / 4;

    // Vue latérale de la barre : manche + épaulement + disques (un rectangle
    // vertical par disque, du plus lourd au plus léger, comme en vrai).
    // Taper un disque sur la barre le retire.
    const barbellHtml = () => {
      const plates = [];
      PLATE_SET.forEach(w => { for (let i = 0; i < counts[w]; i++) plates.push(w); });
      const platesHtml = plates.map(w => `
        <button type="button" class="barbell__plate ${plateClass(w)}" data-action="plate-remove" data-w="${w}"
                aria-label="${escapeHtml(t('plates.remove_aria', { w: formatNumber(w) }))}">${formatNumber(w)}</button>`).join('');
      return `
        <div class="barbell">
          <span class="barbell__bar-end">${formatNumber(barWeight)} ${unitKg}</span>
          <span class="barbell__collar"></span>
          <div class="barbell__plates">${platesHtml}</div>
          <span class="barbell__sleeve" aria-hidden="true"></span>
        </div>`;
    };

    const update = () => {
      const stackEl = document.getElementById('plate-calc-stack');
      const totalEl = document.getElementById('plate-calc-total');
      const sideEl  = document.getElementById('plate-calc-side');
      const seqEl   = document.getElementById('plate-calc-seq');
      if (stackEl) stackEl.innerHTML = barbellHtml();
      // « 102,5 kg » : le chiffre en grand, l'unité en petit
      if (totalEl) totalEl.innerHTML = `${formatNumber(totalKg())} <span class="plate-calc__unit">${unitKg}</span>`;
      if (sideEl) sideEl.textContent = t('plates.summary', { side: formatNumber(sideKg()), bar: formatNumber(barWeight) });
      if (seqEl) {
        const seq = [];
        PLATE_SET.forEach(w => { for (let i = 0; i < counts[w]; i++) seq.push(formatNumber(w)); });
        seqEl.textContent = seq.length ? seq.join(' + ') : t('plates.empty');
      }
      document.querySelectorAll('.plate-calc [data-count-for]').forEach((n) => {
        const c = counts[parseFloat(n.dataset.countFor)] || 0;
        n.textContent = c > 0 ? `×${c}` : '';
      });
    };

    const { el } = openModal(`
      <div class="modal plate-calc">
        <div class="modal__handle"></div>
        <div class="plate-calc__header">
          <h2 class="plate-calc__title">${t('plates.title')}</h2>
          <button type="button" class="plate-calc__close" data-action="close-plate-calc" aria-label="${escapeHtml(t('action.close'))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
        <div class="plate-calc__body">
          <div class="plate-calc__total-row">
            <span class="sr-only">${t('plates.total')}</span>
            <span class="plate-calc__total" id="plate-calc-total"></span>
            <span class="plate-calc__side" id="plate-calc-side"></span>
          </div>
          <span class="sr-only">${t('plates.bar')}</span>
          <div class="plate-calc__bars" role="group" aria-label="${escapeHtml(t('plates.bar'))}">${barsHtml}</div>
          <div class="plate-calc__stack-head">
            <span class="plate-calc__label">${t('plates.per_side')}</span>
          </div>
          <div id="plate-calc-stack"></div>
          <p class="plate-calc__seq" id="plate-calc-seq"></p>
          <span class="plate-calc__label">${t('plates.palette')}</span>
          <div class="plate-calc__palette">
            ${paletteHtml}
            <button type="button" class="plate-calc__reset" data-action="plate-reset" aria-label="${escapeHtml(t('plates.reset'))}"
                    title="${escapeHtml(t('plates.reset'))}"><i class="fa-solid fa-rotate-right" aria-hidden="true"></i></button>
          </div>
        </div>
      </div>`, {
      // Backdrop → fermeture (dismissible par défaut)
      onClick: (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;
        const action = target.dataset.action;
        if (action === 'close-plate-calc') {
          closeModal();
        } else if (action === 'plate-add') {
          const w = parseFloat(target.dataset.w);
          if (counts[w] === undefined) return;
          counts[w]++;
          update();
        } else if (action === 'plate-remove') {
          const w = parseFloat(target.dataset.w);
          if (!(counts[w] > 0)) return;
          counts[w]--;
          update();
        } else if (action === 'plate-reset') {
          PLATE_SET.forEach(w => { counts[w] = 0; });
          update();
        } else if (action === 'plate-bar') {
          const w = parseFloat(target.dataset.bar);
          if (!BAR_OPTIONS.includes(w)) return;
          barWeight = w;
          el.querySelectorAll('.plate-calc__bar').forEach(btn => {
            const active = parseFloat(btn.dataset.bar) === w;
            btn.classList.toggle('plate-calc__bar--active', active);
            btn.setAttribute('aria-pressed', String(active));
          });
          update();
          this._savePlateCalcBar(w);
        }
      },
    });
    update();
  }

  /**
   * Persiste le choix de barre dans profile.settings.plateCalc.barWeight.
   * dbUpdateProfile relit le profil avant d'écrire : un réglage modifié
   * ailleurs pendant la séance n'est pas écrasé par une copie périmée.
   */
  _savePlateCalcBar(weight) {
    this._settings.plateCalc = { ...(this._settings.plateCalc || {}), barWeight: weight };
    dbUpdateProfile((profile) => {
      profile.settings.plateCalc = { ...(profile.settings.plateCalc || {}), barWeight: weight };
    }).catch(() => { /* persistance non bloquante */ });
  }

  // ---------------------------------------------------------------------------
  // Exercise picker (sélecteur partagé du socle)
  // ---------------------------------------------------------------------------

  /**
   * Sélecteur d'exercice plein écran.
   * Sans argument : ajoute l'exercice choisi à la séance.
   * Avec `replaceEx` (un bloc de la séance) : remplace son exercice en
   * CONSERVANT ses séries (poids, réps, coches) — cf. _replaceExercise.
   */
  async _openExercisePicker(replaceEx = null) {
    // Liste relue à chaque ouverture : un exercice créé, renommé ou archivé
    // depuis le début de la séance doit s'y retrouver.
    try {
      this._exercises = await dbGetAllExercises();
    } catch { /* on garde la liste chargée au démarrage */ }
    if (!this._session) return;

    openExercisePicker({
      // Tous les exercices sont passés : le sélecteur écarte lui-même les
      // archivés (includeArchived vaut false par défaut).
      exercises: this._exercises,
      title: replaceEx ? t('session.replace_exercise') : t('workout.choose_exercise'),
      onPick: (exercise) => {
        if (!this._session) return;
        if (replaceEx) {
          this._replaceExercise(replaceEx, exercise);
          return;
        }
        const block = {
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          sets: [this._emptySet()],
          note: '',
        };
        this._session.exercises.push(block);
        this._saveDraft();
        this._render(); // Full re-render to include new exercise
        document.getElementById(`session-ex-${this._session.exercises.length - 1}`)
          ?.scrollIntoView({ block: 'nearest' });
        this._recreateFromPrev(block);
      },
    });
  }

  /**
   * Exercice ajouté en cours de séance : on recrée les séries de sa dernière
   * exécution (leur nombre et leur type), vides — leurs valeurs s'affichent en
   * gris et se valident d'une coche, comme dans Strong. Les lignes de minuteur
   * ne sont pas recréées : le repos part tout seul à la coche (repos par
   * exercice). Sans historique, le bloc garde sa série vide.
   */
  async _recreateFromPrev(block) {
    let sessions;
    try {
      sessions = await dbGetAllSessions();
    } catch { return; /* pas d'historique lisible : le bloc reste tel quel */ }
    if (!this._session?.exercises.includes(block)) return;

    this._computePrevSets(sessions, this._session.routineId, this._settings?.previousSets || 'same_routine');
    const prev = this._prevSets[block.exerciseId] || [];
    // Seulement si l'on n'a encore rien fait du bloc pendant la lecture
    const untouched = block.sets.length === 1 && !block.sets[0].completed
      && SET_FIELDS.every(field => !(fieldValue(block.sets[0], field) > 0));
    if (prev.length > 0 && untouched) {
      block.sets = prev.map(p => this._emptySet(p.type, p));
      this._saveDraft();
    }
    this._reRenderSetsSection(this._session.exercises.indexOf(block));
  }

  /**
   * Remplace l'exercice du bloc `ex` par `exercise` en conservant toutes ses
   * séries (poids, réps, types, coches). Le bloc est muté EN PLACE : son
   * tableau `sets` garde son identité, donc les références du minuteur de
   * repos (_restEx/_restSet) restent valides.
   */
  async _replaceExercise(ex, exercise) {
    if (!this._session || !this._session.exercises.includes(ex)) return;
    if (ex.exerciseId === exercise.id) return;

    ex.exerciseId   = exercise.id;
    ex.exerciseName = exercise.name;

    // Records : les séries conservées sont réévaluées contre l'historique du
    // nouvel exercice, et l'ancien perd leur contribution.
    this._refreshRecords();
    this._saveDraft();
    this._render();

    // Colonne « précédent » du nouvel exercice — rechargée en arrière-plan,
    // puis re-render ciblé des séries. Non bloquant si la lecture échoue.
    try {
      const sessions = await dbGetAllSessions();
      const exIdx = this._session ? this._session.exercises.indexOf(ex) : -1;
      if (exIdx === -1) return;
      const prevMode = this._settings?.previousSets || 'same_routine';
      this._computePrevSets(sessions, this._session.routineId, prevMode);
      this._reRenderSetsSection(exIdx);
    } catch { /* la colonne précédent restera vide pour ce bloc */ }
  }

  // ---------------------------------------------------------------------------
  // Cancel confirmation
  // ---------------------------------------------------------------------------

  /**
   * « Annuler l'entraînement » : dialogue de l'appli (vrais boutons, focus,
   * Échap, « retour »), à la place de l'ancienne feuille faite de `div`.
   */
  async _confirmCancel() {
    const session = this._session;
    const ok = await confirmDialog({
      title: t('session.cancel_confirm'),
      message: t('session.cancel_confirm_sub'),
      confirmLabel: t('session.cancel_confirm_yes'),
      cancelLabel: t('session.finish_resume'),
      danger: true,
    });
    if (ok && this._session === session) this._cancelSession();
  }

  _cancelSession() {
    this._stopTimer();
    this._stopRestTimerImmediate();
    this._stopGlobalTimer();
    this._clearDraft();
    this._releaseWakeLock();
    setState('activeSession', null);
    this._session   = null;
    this._finishing = false;
    this._prevSets  = {};
    this._bestBefore = new Map();
    this._bar.classList.add('hidden');
    this._hide();
  }

  // ---------------------------------------------------------------------------
  // Finish session
  // ---------------------------------------------------------------------------

  /**
   * Bouton « Terminer ». Rien n'est arrêté ni modifié tant que l'utilisateur
   * n'a pas confirmé : chaque dialogue permet de renoncer et de reprendre la
   * séance telle quelle (chrono, minuteurs, séries).
   *
   *  - aucune série cochée : rien à enregistrer → abandonner ou continuer ;
   *  - séries non cochées (les lignes de minuteur n'en sont pas) et réglage
   *    manageIncompleteSets = 'ask' : choix explicite conserver / retirer ;
   *  - sinon : simple confirmation, qui annonce ce que le réglage 'keep' ou
   *    'delete' fera des séries non cochées.
   */
  async _finishSession() {
    // Garde de réentrance : un second appui pendant les questions ou
    // l'écriture ne doit pas enregistrer la séance deux fois.
    if (this._finishing || !this._session) return;
    this._finishing = true;
    this._flushAllPinnedNotes();   // note épinglée en cours de frappe
    try {
      const session = this._session;
      let done = 0;
      let pending = 0;
      for (const ex of session.exercises) {
        for (const set of ex.sets) {
          if (set.type === 'timer') continue;
          if (set.completed) done++;
          else pending++;
        }
      }

      if (done === 0) {
        const abandon = await confirmDialog({
          title: t('session.finish_empty_title'),
          message: t('session.finish_empty_message'),
          confirmLabel: t('session.finish_empty_abandon'),
          cancelLabel: t('session.finish_resume'),
          danger: true,
        });
        if (abandon && this._session === session) this._cancelSession();
        return;
      }

      // Réglage lu au moment de la question (il a pu changer pendant la séance)
      const mode = this._settings.manageIncompleteSets || 'ask';
      let discardIncomplete = false;

      if (pending > 0 && mode === 'ask') {
        const choice = await choiceDialog({
          title: t('session.finish_title'),
          message: tn('session.finish_incomplete', pending),
          choices: [
            { value: 'keep',   label: t('session.finish_keep'),   icon: 'fa-solid fa-check' },
            { value: 'remove', label: t('session.finish_remove'), icon: 'fa-solid fa-trash', danger: true },
          ],
          cancelLabel: t('session.finish_resume'),
        });
        if (!choice) return;
        discardIncomplete = choice === 'remove';
      } else {
        discardIncomplete = pending > 0 && mode === 'delete';
        const ok = await confirmDialog({
          title: t('session.finish_title'),
          message: pending > 0
            ? tn(discardIncomplete ? 'session.finish_will_remove' : 'session.finish_will_keep', pending)
            : undefined,
          confirmLabel: t('session.finish_confirm'),
          cancelLabel: t('session.finish_resume'),
        });
        if (!ok) return;
      }

      if (this._session !== session) return;
      await this._saveAndClose(discardIncomplete);
    } finally {
      this._finishing = false;
    }
  }

  /**
   * Retire d'une liste de séries celles qui ne sont pas cochées. Une ligne de
   * minuteur n'est gardée que si elle suit encore une vraie série : sans cela
   * il resterait des minuteurs orphelins à la place des séries retirées.
   */
  _withoutIncomplete(sets) {
    const kept = [];
    for (const set of sets) {
      if (set.type === 'timer') {
        const prev = kept[kept.length - 1];
        if (prev && prev.type !== 'timer') kept.push(set);
      } else if (set.completed) {
        kept.push(set);
      }
    }
    return kept;
  }

  /**
   * Construit l'enregistrement de la séance SANS toucher à la séance en
   * cours (copies) : si l'écriture échoue, tout est encore là.
   * Valeurs dérivées (isPR, bestSet, totalVolume, prCount) : règle de stats.js.
   */
  _buildRecord(session, discardIncomplete) {
    const endTime   = Date.now();
    const exercises = [];

    for (const ex of session.exercises) {
      let sets = ex.sets.map(set => ({ ...set }));
      if (discardIncomplete) {
        sets = this._withoutIncomplete(sets);
        if (sets.length === 0) continue; // bloc dont rien n'a été fait
      }
      const category = this._categoryOf(ex);
      const block = {
        exerciseId:   ex.exerciseId,
        exerciseName: this._getExercise(ex.exerciseId)?.name ?? ex.exerciseName ?? '?',
        sets,
        note:         ex.note || '',
        bestSet:      computeBestSet(sets, category),
      };
      // Catégorie recopiée, comme le nom : si l'exercice est supprimé un
      // jour, ses séries restent lisibles et notées avec la bonne règle.
      if (category) block.category = category;
      if (ex.supersetId) block.supersetId = ex.supersetId;
      exercises.push(block);
    }
    // Un bloc écarté (rien de fait) peut laisser un exercice seul dans sa super-série
    normalizeSupersets(exercises, uid);

    // `startStructure` ne sert qu'à la séance en cours (proposition de mise à
    // jour de la routine) : il ne va pas dans l'historique.
    const { startStructure: _unused, ...kept } = session;
    const record = {
      ...kept,
      endTime,
      duration:    Math.floor((endTime - session.startTime) / 1000),
      totalVolume: 0,
      prCount:     0,
      exercises,
      createdAt:   Date.now(),
    };
    // deriveSession renvoie null si l'enregistrement est déjà juste
    return deriveSession(record, new Map(this._bestBefore), this._categories()) ?? record;
  }

  /**
   * Écrit la séance, les compteurs d'utilisation des exercices pratiqués et le
   * `lastUsedAt` de la routine dans UNE transaction : tout est écrit, ou rien.
   * @returns {Promise<void>} rejetée si la transaction n'aboutit pas
   */
  _writeRecord(record) {
    // Une fois par séance et par exercice, même s'il occupe deux blocs
    const practised = new Set(
      record.exercises.filter(ex => hasCompletedSet(ex.sets)).map(ex => ex.exerciseId)
    );

    return dbTransaction(['sessions', 'exercises', 'routines'], 'readwrite', (tx) => {
      tx.objectStore('sessions').put(record);

      // Compteurs relus DANS la transaction : la liste en mémoire date du
      // début de la séance.
      const exerciseStore = tx.objectStore('exercises');
      for (const id of practised) {
        const req = exerciseStore.get(id);
        req.onsuccess = () => {
          const exercise = req.result;
          if (exercise) exerciseStore.put({ ...exercise, usageCount: (exercise.usageCount || 0) + 1 });
        };
      }

      if (record.routineId) {
        const routineStore = tx.objectStore('routines');
        const req = routineStore.get(record.routineId);
        req.onsuccess = () => {
          if (req.result) routineStore.put({ ...req.result, lastUsedAt: record.endTime });
        };
      }
    });
  }

  /**
   * Enregistre la séance puis ferme l'écran. Le brouillon n'est effacé et la
   * séance arrêtée QU'APRÈS le succès de l'écriture : en cas d'échec (quota,
   * base indisponible) on le dit, la séance reste ouverte et intacte, et l'on
   * peut réessayer tout de suite ou plus tard.
   */
  async _saveAndClose(discardIncomplete) {
    const session = this._session;
    // Une saisie attendait la sauvegarde différée : le brouillon est mis à
    // jour avant la tentative, c'est la copie de secours.
    this._saveDraft();

    let record = null;
    this._saving = true;
    try {
      for (;;) {
        try {
          // Historique relu : une séance supprimée ou modifiée dans
          // l'historique pendant celle-ci a pu déplacer des records.
          this._computePRHistory(await dbGetAllSessions());
          record = this._buildRecord(session, discardIncomplete);
          await this._writeRecord(record);
          break;
        } catch (err) {
          console.error('[Session] Enregistrement de la séance impossible :', err);
          const retry = await confirmDialog({
            title: t('session.save_error_title'),
            message: t('session.save_error_message'),
            confirmLabel: t('session.save_retry'),
            cancelLabel: t('session.finish_resume'),
          });
          if (!retry || this._session !== session) return;
        }
      }
    } finally {
      this._saving = false;
    }

    // Routine à mettre à jour, ou séance libre à enregistrer comme routine :
    // proposé dans le résumé, sans étape de plus (null s'il n'y a rien à proposer).
    const proposal = await this._routineProposal(session, record);

    // La séance est en base : on peut tout arrêter et effacer le brouillon.
    this._stopTimer();
    this._stopRestTimerImmediate();
    this._stopGlobalTimer();
    this._clearDraft();
    this._releaseWakeLock();
    this._session    = null;
    this._prevSets   = {};
    this._bestBefore = new Map();
    setState('activeSession', null);
    this._bar.classList.add('hidden');

    // Résumé par-dessus l'écran de séance, qui se referme avec lui
    this._showSummary(record, proposal);
  }

  // ---------------------------------------------------------------------------
  // Fin de séance : routine à mettre à jour, ou à créer
  // ---------------------------------------------------------------------------

  /**
   * Que proposer pour la routine à la fin de la séance ?
   *  - séance issue d'une routine dont la STRUCTURE a été modifiée pendant la
   *    séance (exercices ajoutés, retirés, réordonnés, nombre de séries) et
   *    diffère de la routine enregistrée : la mettre à jour ;
   *  - séance sans routine (libre, ou routine supprimée depuis) : l'enregistrer
   *    comme routine ;
   *  - sinon rien.
   * On compare la séance telle qu'elle a été menée (`session`), avant le
   * retrait éventuel des séries non cochées : une série sautée aujourd'hui
   * n'est pas une série retirée de la routine.
   *
   * @returns {Promise<{kind: 'update'|'create', routine?: object, blocks: object[]}|null>}
   */
  async _routineProposal(session, record) {
    try {
      const routines = await dbGetAllRoutines();
      const routine  = session.routineId ? routines.find(r => r.id === session.routineId) : null;
      if (!routine) {
        return record.exercises.length > 0 ? { kind: 'create', blocks: record.exercises } : null;
      }
      const now = structureOf(session.exercises);
      const changedHere = session.startStructure === undefined || session.startStructure !== now;
      if (!changedHere || structureOf(routine.exercises) === now || session.exercises.length === 0) return null;
      // Copie : la séance en cours est abandonnée juste après
      return { kind: 'update', routine, blocks: JSON.parse(JSON.stringify(session.exercises)) };
    } catch {
      return null; // routines illisibles : on ne propose rien
    }
  }

  /**
   * Blocs d'une routine d'après ceux d'une séance : même ordre d'exercices,
   * mêmes séries (type) et mêmes lignes de minuteur. Les valeurs cibles et la
   * note d'un bloc déjà présent dans la routine sont conservées, série par
   * série ; une série nouvelle n'a pas de cible (ses valeurs viendront, en
   * gris, de la dernière séance).
   */
  _routineBlocksFrom(blocks, routine) {
    const taken = new Set();
    const old   = Array.isArray(routine?.exercises) ? routine.exercises : [];
    return blocks.map((block) => {
      const at  = old.findIndex((b, i) => !taken.has(i) && b.exerciseId === block.exerciseId);
      const src = at === -1 ? null : old[at];
      if (src) taken.add(at);
      const targets = (src?.sets || []).filter(s => s.type !== 'timer');
      let n = 0;
      const sets = (block.sets || []).map((set) => {
        if (set.type === 'timer') {
          const timer = { type: 'timer', weight: 0, reps: 0 };
          if (set.duration > 0) timer.duration = set.duration;
          return timer;
        }
        const target = targets[n++];
        const out = { type: set.type || 'normal', weight: target?.weight || 0, reps: target?.reps || 0 };
        // Durées d'une série à durée : celles réglées pendant la séance
        if (isTempoType(out.type)) out.tempo = normalizeTempo(out.type, set.tempo);
        // Cibles de durée et de distance conservées aussi (exercices de durée,
        // cardio) : sans elles, accepter la mise à jour les effaçait.
        if (target?.duration > 0) out.duration = target.duration;
        if (target?.distance > 0) out.distance = target.distance;
        return out;
      });
      const out = { ...(src || {}), exerciseId: block.exerciseId, sets, note: src?.note ?? '' };
      // Super-séries : celles de la séance
      if (block.supersetId) out.supersetId = block.supersetId;
      else delete out.supersetId;
      return out;
    });
  }

  /**
   * Applique la proposition du résumé. Tout est relu et écrit dans une
   * transaction : la routine a pu être modifiée ailleurs entre-temps.
   * Une routine créée devient celle de la séance enregistrée, pour que sa
   * prochaine exécution retrouve ces séries dans « précédent ».
   * @returns {Promise<void>} rejetée si l'écriture n'aboutit pas
   */
  _applyRoutineProposal(proposal, record) {
    const now = Date.now();
    if (proposal.kind === 'update') {
      return dbTransaction(['routines'], 'readwrite', (tx) => {
        const store = tx.objectStore('routines');
        const req = store.get(proposal.routine.id);
        req.onsuccess = () => {
          const fresh = req.result ?? proposal.routine;
          store.put({ ...fresh, exercises: this._routineBlocksFrom(proposal.blocks, fresh), updatedAt: now });
        };
      });
    }
    const routine = {
      id: uid(),
      name: record.name,
      exercises: this._routineBlocksFrom(proposal.blocks, null),
      createdAt: now,
      updatedAt: now,
      lastUsedAt: record.endTime,
    };
    return dbTransaction(['routines', 'sessions'], 'readwrite', (tx) => {
      tx.objectStore('routines').put(routine);
      const store = tx.objectStore('sessions');
      const req = store.get(record.id);
      req.onsuccess = () => {
        if (req.result) store.put({ ...req.result, routineId: routine.id });
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Session summary
  // ---------------------------------------------------------------------------

  _showSummary(session, proposal = null) {
    const durationStr = formatDuration(session.duration);
    const volumeStr   = `${formatNumber(session.totalVolume)} ${t('set.unit_kg')}`;

    // Routine : mise à jour ou création proposée d'un bouton, dans le résumé
    const proposalHtml = !proposal ? '' : `
        <div class="session-summary__routine" data-role="routine-proposal">
          <p class="session-summary__routine-text">${escapeHtml(proposal.kind === 'update'
            ? t('session.routine_changed', { name: proposal.routine.name })
            : t('session.routine_save_hint'))}</p>
          <button type="button" class="session-summary__routine-btn" data-action="routine-apply">
            ${escapeHtml(t(proposal.kind === 'update' ? 'session.routine_update' : 'session.routine_save'))}
          </button>
        </div>`;

    const exerciseRows = session.exercises
      .filter(ex => hasCompletedSet(ex.sets))
      .map(ex => {
        // Meilleure série dans la forme de la catégorie (durée, distance…).
        // Le libellé « Meilleure série : » reste dans le texte (lecteurs
        // d'écran) mais n'est pas affiché : la liste porte déjà son titre.
        const bestText = ex.bestSet ? formatSet(ex.bestSet, ex.category) : '';
        const best = bestText
          ? `<span class="session-summary__ex-best-label">${escapeHtml(t('session.best_set'))} : </span>${escapeHtml(bestText)}`
          : escapeHtml(tn('session.sets_done', ex.sets.filter(s => s.completed && s.type !== 'timer').length));
        const pr = ex.sets.some(s => s.isPR)
          ? `<span class="badge badge--pr">${escapeHtml(t('session.pr_badge'))}</span>`
          : '';
        return `
          <div class="session-summary__ex-item">
            <span class="session-summary__ex-name">${escapeHtml(ex.exerciseName)}</span>
            <span class="session-summary__ex-best">${best}</span>
            ${pr}
          </div>`;
      }).join('');

    // « Séance du soir · mar. 1 déc. · 18:04 »
    const start = session.startTime ?? session.createdAt;
    const when = start
      ? `${formatDate(start, { weekday: 'short', day: 'numeric', month: 'short', year: undefined })} · ${
          new Intl.DateTimeFormat(getLocale(), { hour: '2-digit', minute: '2-digit' }).format(new Date(start))}`
      : '';
    const prs = session.prCount > 0;

    openModal(`
      <div class="modal session-summary" role="dialog" aria-modal="true" aria-labelledby="session-summary-title">
        <div class="session-summary__header">
          <span class="session-summary__trophy" aria-hidden="true"><i class="fa-solid fa-trophy"></i></span>
          <h2 class="session-summary__title" id="session-summary-title">${t('session.summary_title')}</h2>
          <p class="session-summary__when">${escapeHtml([session.name, when].filter(Boolean).join(' · '))}</p>
        </div>
        <div class="session-summary__stats">
          <div class="session-summary__stat">
            <span class="session-summary__stat-label">${t('session.summary_duration')}</span>
            <span class="session-summary__stat-value">${durationStr}</span>
          </div>
          <div class="session-summary__stat">
            <span class="session-summary__stat-label">${t('session.summary_volume')}</span>
            <span class="session-summary__stat-value">${volumeStr}</span>
          </div>
          <div class="session-summary__stat${prs ? ' session-summary__stat--gold' : ''}">
            <span class="session-summary__stat-label">${t('session.summary_prs')}</span>
            <span class="session-summary__stat-value">${formatNumber(session.prCount || 0)}</span>
          </div>
        </div>
        <div class="session-summary__exercises">
          ${exerciseRows ? `<span class="session-summary__list-title">${escapeHtml(t('session.best_sets'))}</span>${exerciseRows}`
                         : `<p class="session-summary__empty">${t('session.no_sets')}</p>`}
        </div>
        ${proposalHtml}
        <div class="session-summary__footer">
          <button type="button" class="session-summary__close-btn" data-action="close-summary">
            ${t('action.done')}
          </button>
        </div>
      </div>`, {
      // Fermeture (bouton Terminé, fond, Échap ou « retour ») : l'écran de
      // séance resté derrière le résumé se referme, une seule fois.
      onClose: () => {
        // Garde : une nouvelle séance démarrée pendant le résumé ne doit pas
        // être masquée par la fermeture de celui-ci.
        if (!this._session) {
          this._hide();
          this._elapsed = 0;
        }
        // Notify pages so they can refresh their data
        document.dispatchEvent(new CustomEvent('session-complete', { bubbles: true }));
      },
      onClick: (e) => {
        if (e.target.closest('[data-action="close-summary"]')) {
          closeModal();
          return;
        }
        const applyBtn = e.target.closest('[data-action="routine-apply"]');
        if (applyBtn && proposal && !applyBtn.disabled) {
          applyBtn.disabled = true; // un seul envoi
          const box = applyBtn.closest('[data-role="routine-proposal"]');
          this._applyRoutineProposal(proposal, session).then(() => {
            // Le résultat prend la place de la proposition, dans le résumé
            if (box?.isConnected) {
              box.innerHTML = `<p class="session-summary__routine-text session-summary__routine-text--done" role="status">
                <i class="fa-solid fa-check" aria-hidden="true"></i>
                ${escapeHtml(t(proposal.kind === 'update' ? 'session.routine_updated' : 'session.routine_saved'))}</p>`;
            }
          }).catch((err) => {
            console.error('[Session] Routine non enregistrée :', err);
            applyBtn.disabled = false;
            showToast(t('session.routine_error'), 'error');
          });
        }
      },
    });
  }

  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Touch gestures — swipe-to-delete + long-press reorder
  // ---------------------------------------------------------------------------

  _onTouchStart(e) {
    const touch = e.touches[0];
    this._swipeStartX = touch.clientX;
    this._swipeStartY = touch.clientY;
    this._swipeDir    = null;

    // Close revealed row if touch is outside its wrapper
    if (this._openSwipeRow) {
      const wrap = this._openSwipeRow.closest('.set-row-wrap');
      if (wrap && !wrap.contains(e.target)) this._closeOpenSwipeRow();
    }

    // Swipe-to-delete: track non-timer set rows
    const setRow = e.target.closest('.session-set-row:not(.session-set-row--timer)');
    this._swipeRow = setRow || null;

    // Long press: exercise name → reorder mode
    const exName = e.target.closest('.session-exercise__name');
    if (exName) {
      this._lpStartX = touch.clientX;
      this._lpStartY = touch.clientY;
      const exEl = exName.closest('.session-exercise');
      this._lpExIdx = exEl ? parseInt(exEl.id.replace('session-ex-', ''), 10) : 0;
      this._lpTimer = setTimeout(() => {
        this._lpTimer = null;
        this._showReorderMode(this._lpExIdx);
      }, 500);
    }
  }

  _onTouchMove(e) {
    const touch = e.touches[0];
    const dx = touch.clientX - this._swipeStartX;
    const dy = touch.clientY - this._swipeStartY;

    // Cancel long press on movement
    if (this._lpTimer && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      clearTimeout(this._lpTimer);
      this._lpTimer = null;
    }

    // Reorder drag — takes priority while reorder view is active
    if (this._reorderActive && this._reorderDragging) {
      e.preventDefault();
      const container = document.getElementById('session-reorder');
      if (!container) return;
      const dragDy = touch.clientY - this._reorderStartY;
      this._reorderDragging.style.transform = `translateY(${dragDy}px)`;

      // Determine target index from finger position.
      // Basé sur les milieux capturés au début du drag (positions stables,
      // insensibles aux translateY d'animation). Cible = nombre d'items
      // (hors item déplacé) dont le milieu est au-dessus du doigt : si le
      // doigt est au-dessus du milieu du premier item, la cible vaut 0.
      const containerTop = container.getBoundingClientRect().top;
      const fingerY      = touch.clientY - containerTop;
      const items        = [...container.querySelectorAll('.session-reorder__item')];
      let   newTarget    = 0;
      for (let i = 0; i < this._reorderMids.length; i++) {
        if (i === this._reorderStartIdx) continue;
        if (fingerY > this._reorderMids[i]) newTarget++;
      }
      if (newTarget !== this._reorderTargetIdx) {
        this._reorderTargetIdx = newTarget;
        const h = this._reorderDragging.offsetHeight;
        items.forEach((it, i) => {
          if (it === this._reorderDragging) return;
          let shift = 0;
          if (this._reorderStartIdx < newTarget && i > this._reorderStartIdx && i <= newTarget)      shift = -h;
          else if (this._reorderStartIdx > newTarget && i >= newTarget && i < this._reorderStartIdx) shift = h;
          it.style.transition = 'transform 0.15s';
          it.style.transform  = shift ? `translateY(${shift}px)` : '';
        });
      }
      return;
    }

    if (!this._swipeRow) return;

    // Determine direction on first significant movement
    if (this._swipeDir === null && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
      this._swipeDir = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    }
    if (this._swipeDir !== 'h') return;

    e.preventDefault(); // block scroll while swiping horizontally

    const isOpen = this._openSwipeRow === this._swipeRow;
    if (dx < 0) {
      // Swipe left — clamp to delete-button width
      const clamped = Math.max(dx, -72);
      this._swipeRow.style.transition = 'none';
      this._swipeRow.style.transform  = `translateX(${clamped}px)`;
    } else if (dx > 0 && isOpen) {
      // Swipe right to close
      const clamped = Math.min(dx - 72, 0);
      this._swipeRow.style.transition = 'none';
      this._swipeRow.style.transform  = `translateX(${clamped}px)`;
    }
  }

  _onTouchEnd(e) {
    clearTimeout(this._lpTimer);
    this._lpTimer = null;

    // Reorder: finger lifted → commit order and return to normal view
    if (this._reorderActive) {
      this._reorderActive = false;
      const from = this._reorderStartIdx;
      const to   = this._reorderTargetIdx;
      this._reorderDragging = null;
      this._reorderLayer?.release();
      this._reorderLayer = null;
      if (from !== to && this._session?.exercises[from]) {
        const [moved] = this._session.exercises.splice(from, 1);
        this._session.exercises.splice(to, 0, moved);
        this._afterReorder();
      } else if (this._session) {
        this._render();
      }
      return;
    }

    if (this._swipeRow && this._swipeDir === 'h') {
      const dx = e.changedTouches[0].clientX - this._swipeStartX;
      const isOpen = this._openSwipeRow === this._swipeRow;
      if (dx < -40) {
        // Snap to revealed
        this._swipeRow.style.transition = 'transform 0.2s';
        this._swipeRow.style.transform  = 'translateX(-72px)';
        if (this._openSwipeRow && this._openSwipeRow !== this._swipeRow) this._closeOpenSwipeRow();
        this._openSwipeRow = this._swipeRow;
        const eIdx = parseInt(this._swipeRow.dataset.exIdx, 10);
        const sIdx = parseInt(this._swipeRow.dataset.si, 10);
        this._requestDeleteSet(eIdx, sIdx);
      } else if (dx > 20 && isOpen) {
        this._closeOpenSwipeRow();
      } else if (!isOpen) {
        // Snap back
        this._swipeRow.style.transition = 'transform 0.2s';
        this._swipeRow.style.transform  = 'translateX(0)';
      }
    }
    this._swipeRow  = null;
    this._swipeDir  = null;
  }

  _onTouchCancel(e) {
    clearTimeout(this._lpTimer);
    this._lpTimer = null;

    // Reorder: touch cancelled → discard order change and return to normal view
    if (this._reorderActive) {
      this._cancelReorder();
      return;
    }

    if (this._swipeRow) {
      this._swipeRow.style.transition = 'transform 0.2s';
      this._swipeRow.style.transform  = 'translateX(0)';
      this._swipeRow = null;
    }
    this._swipeDir = null;
  }

  _closeOpenSwipeRow() {
    if (!this._openSwipeRow) return;
    this._openSwipeRow.style.transition = 'transform 0.2s';
    this._openSwipeRow.style.transform  = 'translateX(0)';
    this._openSwipeRow = null;
  }

  // ---------------------------------------------------------------------------
  // Reorder mode — long press on exercise name → drag-to-sort
  // (chemin visible équivalent : « Monter » / « Descendre » du menu de l'exercice)
  // ---------------------------------------------------------------------------

  _showReorderMode(lpExIdx) {
    if (!this._session || !this._session.exercises[lpExIdx]) return;
    navigator.vibrate?.(50);
    const itemsHtml = this._session.exercises.map((ex, i) => {
      const name     = this._exerciseLabel(ex);
      const initial  = name.trim().charAt(0).toUpperCase();
      // Initiale sur tuile neutre, comme les listes d'exercices des routines
      return `
        <div class="session-reorder__item" data-ex-idx="${i}">
          <div class="session-reorder__icon" aria-hidden="true">${escapeHtml(initial)}</div>
          <span class="session-reorder__name">${escapeHtml(name)}</span>
          <i class="fa-solid fa-grip-lines session-reorder__grip" aria-hidden="true"></i>
        </div>`;
    }).join('');

    // Le contenu de la séance est MASQUÉ, pas détruit : le navigateur envoie la
    // suite du geste (touchmove, touchend) à l'élément sur lequel le doigt
    // s'est posé. S'il est retiré du document, ces événements ne remontent
    // plus jusqu'à l'overlay : la liste ne suivait pas le doigt et le mode
    // restait affiché jusqu'à l'appui suivant.
    const sessionEl = this._overlay.querySelector('.session');
    if (!sessionEl) return;
    document.getElementById('session-reorder')?.remove();
    sessionEl.classList.add('session--reordering');
    sessionEl.insertAdjacentHTML('beforeend',
      `<div class="session-reorder" id="session-reorder">${itemsHtml}</div>`);

    // « Retour » pendant le déplacement : on quitte le mode sans rien changer.
    this._reorderLayer?.release();
    this._reorderLayer = openLayer(() => {
      this._reorderLayer = null;
      this._cancelReorder();
    });

    // Immediately start dragging the long-pressed exercise — drag follows finger
    // until touchend/touchcancel, at which point the order is committed and
    // the normal view is restored.
    const container = document.getElementById('session-reorder');
    if (!container) return;
    const items = [...container.querySelectorAll('.session-reorder__item')];
    const item  = items[lpExIdx];
    if (!item) return;

    this._reorderActive    = true;
    this._reorderDragging  = item;
    this._reorderStartY    = this._lpStartY;
    this._reorderStartIdx  = lpExIdx;
    this._reorderTargetIdx = lpExIdx;
    // Capture les milieux des items AVANT toute translation d'animation :
    // positions de référence stables pour le calcul de la cible du drag.
    const containerTop = container.getBoundingClientRect().top;
    this._reorderMids = items.map(it =>
      it.getBoundingClientRect().top + it.offsetHeight / 2 - containerTop
    );
    item.classList.add('session-reorder__item--dragging');
  }

  /**
   * Quitte le mode réordonnancement sans changer l'ordre (bouton retour,
   * geste interrompu, écran réduit) et réaffiche la séance. Sans effet si le
   * mode n'est pas actif.
   */
  _cancelReorder() {
    const wasActive = this._reorderActive || !!this._reorderLayer;
    this._reorderActive   = false;
    this._reorderDragging = null;
    this._reorderLayer?.release();
    this._reorderLayer = null;
    if (wasActive && this._session) this._render();
  }

  // ---------------------------------------------------------------------------
  // Timer modal — fenêtre du minuteur (choix d'une durée, puis décompte)
  // Entièrement indépendant du timer inline (_restInterval).
  // ---------------------------------------------------------------------------

  _startGlobalTimer(seconds) {
    this._requestNotifyPermission();
    if (this._globalInterval) {
      clearInterval(this._globalInterval);
      this._globalInterval = null;
    }
    // Annule le nettoyage différé d'un timer précédent (course de timers)
    clearTimeout(this._globalDoneTimeout);
    this._globalDoneTimeout = null;
    this._globalTotal     = seconds;
    this._globalEndsAt    = Date.now() + seconds * 1000;
    this._globalRemaining = seconds;
    this._globalInterval  = setInterval(() => this._tickGlobalTimer(), 1000);
    this._nativeSchedule(NATIVE_NOTIF_GLOBAL, this._globalEndsAt);
    this._saveTimers();
    this._updateTimerBtn();
  }

  _stopGlobalTimer() {
    if (this._globalInterval) {
      clearInterval(this._globalInterval);
      this._globalInterval = null;
    }
    clearTimeout(this._globalDoneTimeout);
    this._globalDoneTimeout = null;
    this._globalRemaining = 0;
    this._globalTotal     = 0;
    this._globalEndsAt    = 0;
    this._nativeCancel(NATIVE_NOTIF_GLOBAL);
    this._saveTimers();
    this._closeTimerModal();
    this._updateTimerBtn();
  }

  _tickGlobalTimer() {
    // Restant recalculé depuis le timestamp de fin (fiable en arrière-plan)
    this._globalRemaining = Math.max(0, Math.ceil((this._globalEndsAt - Date.now()) / 1000));
    if (this._globalRemaining <= 0) {
      clearInterval(this._globalInterval);
      this._globalInterval = null;
      this._updateGlobalTimerModal();
      this._updateTimerBtn();
      navigator.vibrate?.([200, 100, 200]);
      this._playBeep(2);
      this._notifyTimerDone();
      this._nativeChronoHide(NATIVE_NOTIF_GLOBAL);
      this._saveTimers();
      document.getElementById('session-timer-modal')?.classList.add('timer-modal--done');
      clearTimeout(this._globalDoneTimeout);
      this._globalDoneTimeout = setTimeout(() => {
        this._globalDoneTimeout = null;
        this._globalRemaining = 0;
        this._globalTotal     = 0;
        this._globalEndsAt    = 0;
        this._closeTimerModal();
        this._updateTimerBtn();
      }, 2500);
      return;
    }
    this._updateGlobalTimerModal();
    this._updateTimerBtn();
  }

  _updateTimerBtn() {
    const btn = this._overlay.querySelector('[data-action="open-timer-modal"]');
    if (!btn) return;
    if (this._globalInterval || this._globalRemaining > 0) {
      btn.className = 'session__btn-timer session__btn-timer--running';
      btn.innerHTML = `<i class="fa-regular fa-stopwatch fa-lg" aria-hidden="true"></i> ${this._formatRestTime(this._globalRemaining)}`;
    } else {
      btn.className = 'session__btn-timer';
      btn.innerHTML = `<i class="fa-regular fa-stopwatch fa-lg" aria-hidden="true"></i>`;
    }
    this._updateBarCountdown();
  }

  _showTimerModal() {
    document.getElementById('session-timer-modal')?.remove();
    const isRunning = !!this._globalInterval || this._globalRemaining > 0;
    const modal = document.createElement('div');
    modal.id        = 'session-timer-modal';
    modal.className = 'timer-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', t('timer.title'));
    modal.innerHTML = isRunning ? this._buildTimerModalRunning() : this._buildTimerModalIdle();
    // L'overlay est le conteneur qui défile : la fenêtre (position absolue)
    // est posée à la hauteur de défilement courante, et le défilement est
    // bloqué tant qu'elle est ouverte — sinon elle s'ouvrirait hors de vue
    // dès que la séance a été déroulée vers le bas.
    modal.style.top = `${this._overlay.scrollTop}px`;
    this._overlay.classList.add('session-overlay--timer-open');
    this._overlay.appendChild(modal);
    this._syncTimerLayer();
  }

  /**
   * Bouton retour : la fenêtre du minuteur est une couche tant qu'elle est
   * visible (écran de séance agrandi). Écran réduit, elle reste dans
   * l'overlay masqué sans couche ; _show() la lui rend.
   */
  _syncTimerLayer() {
    if (this._timerLayer?.isOpen) return;
    if (!this._session || this._minimized) return;
    if (!document.getElementById('session-timer-modal')) return;
    this._timerLayer = openLayer(() => {
      this._timerLayer = null;
      this._closeTimerModal();
    });
  }

  /** Ferme la fenêtre du minuteur (✕, retour, fin du décompte, « Ignorer »). */
  _closeTimerModal() {
    const modal = document.getElementById('session-timer-modal');
    this._timerLayer?.release();
    this._timerLayer = null;
    this._overlay.classList.remove('session-overlay--timer-open');
    if (!modal) return;
    modal.remove();
    // Le brouillon des minuteurs retient si la fenêtre est ouverte
    this._saveTimers();
  }

  /**
   * Notification de fin de minuteur (plan B après l'échec de l'intent
   * Android ACTION_SET_TIMER, bloqué par Chrome pour les pages web).
   * Ne s'affiche que si l'app est en arrière-plan : au premier plan, le
   * bip/vibration existants suffisent. Passe par le Service Worker
   * (obligatoire sur Chrome Android, `new Notification()` y est interdit).
   */
  /** Plugin Capacitor LocalNotifications (coquille Android native), sinon null. */
  _nativeNotifs() {
    return window.Capacitor?.Plugins?.LocalNotifications ?? null;
  }

  /**
   * Programme (ou reprogramme) la notification SYSTÈME de fin de minuteur.
   * Contrairement à la notification web, elle est enregistrée auprès
   * d'Android : elle sonne à l'heure dite même si l'app est tuée ou
   * l'écran verrouillé. No-op hors coquille Capacitor.
   */
  _nativeSchedule(id, endsAt) {
    const ln = this._nativeNotifs();
    if (!ln || !(endsAt > Date.now())) return;
    // On attend la réponse à la demande de permission (sinon le tout premier
    // minuteur était programmé avant l'accord et rejeté en silence), puis on
    // ne demande une alarme exacte que si Android l'autorise déjà : sinon le
    // plugin ouvre l'écran système « Alarmes et rappels » à chaque minuteur,
    // et depuis l'arrière-plan cette ouverture est bloquée et plus rien n'est
    // programmé. L'APK déclare USE_EXACT_ALARM (accordée d'office aux applis
    // de minuteur) : l'alarme exacte est le cas normal.
    this._ensureNotifyPermission()
      .then((exact) => ln.cancel({ notifications: [{ id }] })
        .catch(() => {})
        .then(() => {
          // Échéance passée ou minuteur arrêté pendant l'attente : rien à faire
          if (!(endsAt > Date.now()) || !this._nativeTimerActive(id, endsAt)) return;
          return ln.schedule({
            notifications: [{
              id,
              title: t('session.rest_done_title'),
              body: t('session.rest_done_body'),
              schedule: { at: new Date(endsAt), allowWhileIdle: true },
              isExactNotification: exact,
            }],
          });
        }))
      .catch(() => { /* permission refusée : bip/vibration restent */ });
    this._nativeChronoShow(id, endsAt);
  }

  /** Le minuteur `id` vise-t-il toujours l'échéance `endsAt` ? */
  _nativeTimerActive(id, endsAt) {
    return id === NATIVE_NOTIF_REST
      ? this._restEndsAt === endsAt
      : this._globalEndsAt === endsAt;
  }

  /**
   * Demande (une seule fois) la permission de notifier puis vérifie
   * l'autorisation d'alarme exacte. Résout `true` si une alarme exacte peut
   * être programmée sans ouvrir les réglages système.
   * @returns {Promise<boolean>}
   */
  _ensureNotifyPermission() {
    const ln = this._nativeNotifs();
    if (!ln) return Promise.resolve(false);
    if (!this._notifyPermissionPromise) {
      this._notifyPermissionPromise = ln.requestPermissions()
        .catch(() => null)
        .then(() => ln.checkExactNotificationSetting?.())
        .then((res) => res?.exact_alarm === 'granted')
        .catch(() => false);
    }
    return this._notifyPermissionPromise;
  }

  /** Annule une notification système programmée (skip, stop, annulation). */
  _nativeCancel(id) {
    this._nativeNotifs()?.cancel({ notifications: [{ id }] }).catch(() => {});
    this._nativeChronoHide(id);
  }

  /**
   * Notification persistante à chronomètre décroissant (plugin natif maison).
   * Android dessine lui-même la seconde qui tourne à partir de l'instant de
   * fin : le décompte reste juste app tuée / écran éteint, et les surcouches
   * « capsule » qui écoutent les notifications peuvent l'afficher.
   * No-op hors coquille Capacitor.
   */
  _nativeChronoShow(id, endsAt) {
    const tn = window.Capacitor?.Plugins?.TimerNotification;
    if (!tn || !(endsAt > Date.now())) return;
    const isRest = id === NATIVE_NOTIF_REST;
    this._bindNativeActions();
    tn.show({
      endsAt,
      // Durée totale : sert la barre de progression, que les capsules
      // dessinent en arc autour de l'icône.
      totalSeconds: isRest ? this._restTotal : this._globalTotal,
      kind:  isRest ? 'rest' : 'global',
      title: isRest ? t('session.chrono_rest_title') : t('session.chrono_timer_title'),
      body:  t('session.chrono_body'),
      skipLabel: t('session.chrono_skip'),
      addLabel:  '+ 1:00',
    }).catch(() => { /* permission refusée : sans gravité */ });
  }

  /**
   * Écoute les appuis sur les boutons de la notification (une seule fois).
   * Ils empruntent les mêmes méthodes que les boutons de l'écran, pour que
   * l'affichage et l'échéance restent d'un seul tenant.
   */
  _bindNativeActions() {
    if (this._nativeActionsBound) return;
    const tn = window.Capacitor?.Plugins?.TimerNotification;
    if (!tn?.addListener) return;
    this._nativeActionsBound = true;
    tn.addListener('timerAction', (ev) => {
      const isRest = ev?.kind !== 'global';
      if (ev?.action === 'skip') {
        if (isRest) this._stopRestTimer();
        else        this._stopGlobalTimer();
      } else if (ev?.action === 'add') {
        const secs = Number(ev.seconds) || 60;
        if (isRest) this._addRestTime(secs);
        else        this._adjustGlobalTimer(secs);
      }
    });
  }

  /**
   * Retire le décompte persistant. Un seul service pour les deux minuteurs :
   * on ne le coupe donc que si plus aucun des deux ne tourne.
   */
  _nativeChronoHide(id) {
    const stillRunning = (id === NATIVE_NOTIF_REST)
      ? !!this._globalInterval
      : !!this._restInterval;
    if (stillRunning) return;
    window.Capacitor?.Plugins?.TimerNotification?.hide({}).catch(() => {});
  }

  _notifyTimerDone() {
    // Coquille native : la notification programmée par Android s'en charge.
    if (window.Capacitor) return;
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted' || !document.hidden) return;
    navigator.serviceWorker?.ready
      .then((reg) => reg.showNotification(t('session.rest_done_title'), {
        body: t('session.rest_done_body'),
        icon: './assets/icons/icon-192.png',
        badge: './assets/icons/icon-monochrome-512.png',
        vibrate: [200, 100, 200],
        tag: 'gm-timer-done',
      }))
      .catch(() => { /* notification impossible : bip/vibration restent */ });
  }

  /** Demande la permission de notifier au premier lancement d'un minuteur. */
  _requestNotifyPermission() {
    if (this._nativeNotifs()) {
      this._ensureNotifyPermission();
      return;
    }
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }

  /** Durées personnalisées enregistrées (secondes), valides, sans doublon, triées. */
  _customDurations() {
    const list = this._settings.restTimer?.customDurations;
    if (!Array.isArray(list)) return []; // champ absent des profils d'avant ce réglage
    const valid = list
      .map(v => Math.round(Number(v)))
      .filter(v => v >= TIMER_MIN_SECONDS && v <= TIMER_MAX_SECONDS);
    return [...new Set(valid)].sort((a, b) => a - b).slice(0, TIMER_CUSTOM_MAX);
  }

  /**
   * Durées proposées : le repos par défaut du profil, les durées courantes,
   * puis les durées personnalisées (chacune supprimable).
   */
  _buildTimerDurations() {
    const def     = this._restDuration;
    const presets = TIMER_PRESETS.filter(s => s !== def);
    const custom  = this._customDurations();

    const chip = (secs, extraClass = '') => `
      <button type="button" class="timer-modal__preset${extraClass}" data-action="timer-preset" data-seconds="${secs}">
        ${this._formatRestTime(secs)}
      </button>`;

    const customHtml = custom.length === 0
      ? `<p class="timer-modal__empty">${escapeHtml(t('timer.custom_empty'))}</p>`
      : `<div class="timer-modal__grid">${custom.map(secs => `
          <div class="timer-modal__custom">
            ${chip(secs)}
            <button type="button" class="timer-modal__custom-remove" data-action="timer-custom-remove" data-seconds="${secs}"
                    aria-label="${escapeHtml(t('timer.custom_remove_aria', { d: this._formatRestTime(secs) }))}">
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>`).join('')}</div>`;

    return `
      <h3 class="timer-modal__label">${escapeHtml(t('timer.default_label'))}</h3>
      <div class="timer-modal__grid">${chip(def, ' timer-modal__preset--default')}</div>
      <h3 class="timer-modal__label">${escapeHtml(t('timer.presets_label'))}</h3>
      <div class="timer-modal__grid">${presets.map(secs => chip(secs)).join('')}</div>
      <h3 class="timer-modal__label">${escapeHtml(t('timer.custom_label'))}</h3>
      ${customHtml}`;
  }

  /** Case « enregistrer cette durée », ou la raison pour laquelle on ne peut plus. */
  _buildTimerSaveRow() {
    if (this._customDurations().length >= TIMER_CUSTOM_MAX) {
      return `<p class="timer-modal__note">${escapeHtml(t('timer.custom_full', { n: TIMER_CUSTOM_MAX }))}</p>`;
    }
    return `
      <label class="timer-modal__save">
        <input type="checkbox" id="timer-custom-save" checked>
        <span>${escapeHtml(t('timer.custom_save'))}</span>
      </label>`;
  }

  _buildTimerModalHeader() {
    return `
      <div class="timer-modal__header">
        <button type="button" class="timer-modal__close" data-action="timer-modal-close" aria-label="${escapeHtml(t('action.close'))}">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
        <h2 class="timer-modal__title">${escapeHtml(t('timer.title'))}</h2>
      </div>`;
  }

  _buildTimerModalIdle() {
    return `
      ${this._buildTimerModalHeader()}
      <div class="timer-modal__body">
        <p class="timer-modal__hint">${escapeHtml(t('timer.hint_idle'))}</p>
        <div data-role="timer-durations">${this._buildTimerDurations()}</div>
        <h3 class="timer-modal__label">${escapeHtml(t('timer.custom_new'))}</h3>
        <div class="timer-modal__form" data-role="timer-custom-form">
          <div class="timer-modal__fields">
            <label class="timer-modal__field">
              <input class="timer-modal__input" id="timer-custom-min" type="number" min="0" max="60" step="1"
                     inputmode="numeric" placeholder="0" aria-label="${escapeHtml(t('timer.minutes_aria'))}">
              <span class="timer-modal__unit">${escapeHtml(t('timer.minutes'))}</span>
            </label>
            <label class="timer-modal__field">
              <input class="timer-modal__input" id="timer-custom-sec" type="number" min="0" max="59" step="1"
                     inputmode="numeric" placeholder="0" aria-label="${escapeHtml(t('timer.seconds_aria'))}">
              <span class="timer-modal__unit">${escapeHtml(t('timer.seconds'))}</span>
            </label>
            <button type="button" class="timer-modal__custom-start" data-action="timer-custom-start">
              ${escapeHtml(t('timer.start'))}
            </button>
          </div>
          <p class="timer-modal__error" id="timer-custom-error" role="alert" hidden></p>
          <div data-role="timer-save-row">${this._buildTimerSaveRow()}</div>
        </div>
      </div>`;
  }

  /**
   * Met à jour les durées proposées dans la fenêtre ouverte (réglage modifié,
   * durée enregistrée ou supprimée) sans toucher aux champs en cours de saisie.
   */
  _refreshTimerDurations() {
    const modal = document.getElementById('session-timer-modal');
    const list  = modal?.querySelector('[data-role="timer-durations"]');
    if (!list) return; // fenêtre fermée, ou décompte en cours
    list.innerHTML = this._buildTimerDurations();
    const saveRow = modal.querySelector('[data-role="timer-save-row"]');
    if (saveRow) {
      const wasChecked = modal.querySelector('#timer-custom-save')?.checked;
      saveRow.innerHTML = this._buildTimerSaveRow();
      const box = modal.querySelector('#timer-custom-save');
      if (box && wasChecked === false) box.checked = false;
    }
  }

  /** « Démarrer » du formulaire : durée saisie en minutes et secondes. */
  _startCustomTimer() {
    const modal = document.getElementById('session-timer-modal');
    if (!modal) return;
    const read = (id) => {
      const raw = modal.querySelector(id)?.value ?? '';
      if (raw.trim() === '') return 0;
      const n = Number(raw);
      return Number.isInteger(n) && n >= 0 ? n : NaN;
    };
    const minutes = read('#timer-custom-min');
    const seconds = read('#timer-custom-sec');
    const total   = minutes * 60 + seconds;

    const errorEl = modal.querySelector('#timer-custom-error');
    if (!(total >= TIMER_MIN_SECONDS && total <= TIMER_MAX_SECONDS) || seconds > 59) {
      if (errorEl) {
        errorEl.textContent = t('timer.custom_invalid', {
          min: TIMER_MIN_SECONDS,
          max: Math.round(TIMER_MAX_SECONDS / 60),
        });
        errorEl.hidden = false;
      }
      return;
    }
    if (errorEl) errorEl.hidden = true;

    if (modal.querySelector('#timer-custom-save')?.checked) this._saveCustomDuration(total);
    this._startGlobalTimer(total);
    this._showTimerModal();
  }

  /**
   * Enregistre une durée dans settings.restTimer.customDurations : pas de
   * doublon (ni entre elles, ni avec les durées déjà proposées), nombre limité.
   * L'écriture passe par dbUpdateProfile, qui relit le profil et prévient les
   * écrans (profile-changed → _applyProfileChange → liste rafraîchie).
   */
  _saveCustomDuration(seconds) {
    if (seconds === this._restDuration || TIMER_PRESETS.includes(seconds)) return;
    if (this._customDurations().includes(seconds)) return;
    dbUpdateProfile((profile) => {
      const rest = profile.settings.restTimer = { ...(profile.settings.restTimer || {}) };
      const list = Array.isArray(rest.customDurations) ? rest.customDurations.filter(v => v !== seconds) : [];
      if (list.length >= TIMER_CUSTOM_MAX) return; // plein (modifié ailleurs entre-temps)
      rest.customDurations = [...list, seconds].sort((a, b) => a - b);
    }).catch((err) => {
      console.warn('[Session] Durée personnalisée non enregistrée :', err);
      showToast(t('timer.custom_save_error'), 'error');
    });
  }

  /** Retire une durée personnalisée (bouton ✕ à côté d'elle). */
  _removeCustomDuration(seconds) {
    dbUpdateProfile((profile) => {
      const rest = profile.settings.restTimer = { ...(profile.settings.restTimer || {}) };
      rest.customDurations = (Array.isArray(rest.customDurations) ? rest.customDurations : [])
        .filter(v => Math.round(Number(v)) !== seconds);
    }).catch((err) => {
      console.warn('[Session] Durée personnalisée non supprimée :', err);
      showToast(t('timer.custom_save_error'), 'error');
    });
  }

  _buildTimerModalRunning() {
    const circ   = 628.32;
    const offset = this._globalTotal > 0
      ? (circ * (1 - this._globalRemaining / this._globalTotal)).toFixed(1)
      : '0';
    return `
      ${this._buildTimerModalHeader()}
      <p class="timer-modal__hint">${escapeHtml(t('timer.hint_running'))}</p>
      <div class="timer-modal__ring-wrap">
        <svg class="timer-modal__svg" viewBox="0 0 220 220" aria-hidden="true">
          <circle class="timer-modal__track" cx="110" cy="110" r="100"/>
          <circle class="timer-modal__progress" id="timer-modal-progress" cx="110" cy="110" r="100"
                  stroke-dasharray="${circ}" stroke-dashoffset="${offset}"
                  transform="rotate(-90 110 110)"/>
        </svg>
        <div class="timer-modal__countdown">
          <span class="timer-modal__time" id="timer-modal-time" role="timer">${this._formatRestTime(this._globalRemaining)}</span>
          <span class="timer-modal__total">${this._formatRestTime(this._globalTotal)}</span>
        </div>
      </div>
      <div class="timer-modal__actions">
        <button type="button" class="timer-modal__adj" data-action="timer-adjust" data-delta="-30">${escapeHtml(t('timer.minus_30'))}</button>
        <button type="button" class="timer-modal__adj" data-action="timer-adjust" data-delta="30">${escapeHtml(t('timer.plus_30'))}</button>
        <button type="button" class="timer-modal__skip" data-action="timer-skip">${escapeHtml(t('timer.skip'))}</button>
      </div>`;
  }

  _updateGlobalTimerModal() {
    const timeEl = document.getElementById('timer-modal-time');
    const progEl = document.getElementById('timer-modal-progress');
    if (!timeEl && !progEl) return;
    if (timeEl) timeEl.textContent = this._formatRestTime(this._globalRemaining);
    if (progEl) {
      const circ   = 628.32;
      const offset = this._globalTotal > 0
        ? (circ * (1 - this._globalRemaining / this._globalTotal)).toFixed(1)
        : '0';
      progEl.style.strokeDashoffset = offset;
    }
  }

  // ---------------------------------------------------------------------------
  // Repos automatique par exercice
  // ---------------------------------------------------------------------------

  /** Un repos est-il à l'écran : en cours de décompte, ou en pause ? */
  _restActive() {
    return !!this._restInterval || this._restPaused;
  }

  /**
   * Durée de repos (secondes) après une série, selon son type : celle réglée
   * sur l'exercice (`exercise.rest.{work,warmup,drop}`, 0 = aucun repos), à
   * défaut le repos par défaut du profil pour une série de travail (normale ou
   * à l'échec) et aucun repos après un échauffement ou une dégressive — les
   * valeurs par défaut de Strong.
   */
  _restSecondsFor(ex, set) {
    const kind = set?.type === 'warmup' ? 'warmup' : set?.type === 'drop' ? 'drop' : 'work';
    const own  = this._getExercise(ex.exerciseId)?.rest?.[kind];
    if (Number.isFinite(own) && own >= 0) return Math.round(own);
    return kind === 'work' ? this._restDuration : 0;
  }

  /** Le repos part-il tout seul à la coche ? (settings.restTimer.autoStart, vrai par défaut) */
  _restAutoStart() {
    return this._settings.restTimer?.autoStart !== false;
  }

  /** « (1:30) » après « Ajouter une série » : le repos qui suivra chaque série de travail. */
  _addSetRestHint(ex) {
    if (!this._restAutoStart()) return '';
    const secs = this._restSecondsFor(ex, { type: 'normal' });
    return secs > 0 ? ` (${this._formatRestTime(secs)})` : '';
  }

  /**
   * Une série vient d'être cochée : lance son repos, sauf si le démarrage
   * automatique est coupé dans les réglages.
   *  - une ligne de minuteur suit (posée à la main ou venue de la routine) :
   *    c'est elle qui fixe la durée, et elle devient la barre de repos ;
   *  - sinon, repos de l'exercice selon le type de la série (_restSecondsFor),
   *    affiché sous la série.
   * Un repos déjà en cours est remplacé : la série que l'on vient de finir décide.
   */
  _autoStartRest(ex, exIdx, si) {
    if (!this._restAutoStart()) return;
    const next = ex.sets[si + 1];
    if (next?.type === 'timer') {
      if (!next.completed) this._startRestTimer(next.duration ?? this._restDuration, exIdx, si + 1);
      return;
    }
    // Super-série : on enchaîne sur l'exercice suivant sans repos ; celui-ci
    // part après la série du dernier exercice (règle de Strong).
    if (nextInSuperset(this._session.exercises, exIdx) !== -1) return;
    const seconds = this._restSecondsFor(ex, ex.sets[si]);
    if (seconds > 0) this._startRestTimer(seconds, exIdx, null, ex.sets[si]);
    // Pas de repos après cette série (dégressive, échauffement…) : celui de
    // la série d'avant n'a plus lieu d'être.
    else if (this._restActive()) this._stopRestTimer();
  }

  // ---------------------------------------------------------------------------
  // Durées de repos d'un exercice (menu de l'exercice)
  // ---------------------------------------------------------------------------

  /**
   * Fenêtre « Minuteurs de repos » : trois durées (série de travail,
   * échauffement, dégressive) enregistrées sur l'exercice. Champ vide = valeur
   * par défaut ; 0 = aucun repos.
   */
  _openRestSettings(ex) {
    const exercise = this._getExercise(ex.exerciseId);
    if (!exercise) return;
    const own = exercise.rest || {};

    const rowsHtml = REST_KINDS.map((kind) => {
      const value = Number.isFinite(own[kind]) && own[kind] >= 0 ? this._formatRestTime(Math.round(own[kind])) : '';
      const fallback = kind === 'work' ? this._formatRestTime(this._restDuration) : t('session.rest_none');
      return `
        <label class="session-edit__field session-edit__field--inline">
          <span class="session-edit__label">${escapeHtml(t(`session.rest_kind_${kind}`))}</span>
          <input class="session-edit__input session-edit__input--time" type="text" inputmode="numeric" autocomplete="off"
                 maxlength="6" data-rest-kind="${kind}" value="${value}" placeholder="${escapeHtml(fallback)}">
        </label>`;
    }).join('');

    const { el } = openModal(`
      <div class="modal session-edit" role="dialog" aria-modal="true" aria-labelledby="rest-settings-title">
        <div class="modal__handle"></div>
        <h2 class="session-edit__title" id="rest-settings-title">${escapeHtml(t('session.rest_settings'))}</h2>
        <p class="session-edit__hint">${escapeHtml(t('session.rest_settings_hint', { name: exercise.name }))}</p>
        ${rowsHtml}
        <p class="session-edit__error" id="rest-settings-error" role="alert" hidden></p>
        <div class="session-edit__actions">
          <button type="button" class="session-edit__btn session-edit__btn--cancel" data-action="rest-settings-cancel">${escapeHtml(t('action.cancel'))}</button>
          <button type="button" class="session-edit__btn session-edit__btn--save" data-action="rest-settings-save">${escapeHtml(t('action.save'))}</button>
        </div>
      </div>`, {
      // Saisie façon minuteur : les chiffres se rangent par la droite (1, 3, 0 → 1:30)
      onInput: (e) => {
        if (!e.target.dataset?.restKind) return;
        const digits = e.target.value.replace(/\D/g, '');
        e.target.value = /^0+$/.test(digits) ? '0' : typingClock(digits);
      },
      onClick: (e) => {
        const action = e.target.closest('[data-action]')?.dataset.action;
        if (action === 'rest-settings-cancel') {
          closeModal();
          return;
        }
        if (action !== 'rest-settings-save') return;
        const rest = {};
        for (const input of el.querySelectorAll('[data-rest-kind]')) {
          const text = input.value.trim();
          if (text === '') continue; // valeur par défaut
          const seconds = durationFromDigits(text);
          if (seconds > TIMER_MAX_SECONDS) {
            const errorEl = el.querySelector('#rest-settings-error');
            errorEl.textContent = t('session.rest_settings_invalid', { max: Math.round(TIMER_MAX_SECONDS / 60) });
            errorEl.hidden = false;
            input.focus();
            return;
          }
          rest[input.dataset.restKind] = seconds;
        }
        closeModal();
        this._saveExerciseRest(exercise.id, rest);
      },
    });
  }

  /**
   * Enregistre `exercise.rest` (ou le retire s'il est vide). L'exercice est
   * relu dans la transaction : seul ce champ est touché, quoi qui ait été
   * modifié ailleurs depuis le début de la séance.
   */
  async _saveExerciseRest(exerciseId, rest) {
    const apply = (exercise) => {
      const next = { ...exercise };
      if (Object.keys(rest).length > 0) next.rest = rest;
      else delete next.rest;
      return next;
    };
    try {
      await dbTransaction(['exercises'], 'readwrite', (tx) => {
        const store = tx.objectStore('exercises');
        const req = store.get(exerciseId);
        req.onsuccess = () => {
          if (req.result) store.put(apply(req.result));
        };
      });
    } catch (err) {
      console.error('[Session] Durées de repos non enregistrées :', err);
      showToast(t('session.rest_settings_error'), 'error');
      return;
    }
    // Copie en mémoire, puis l'écran (le bouton « Ajouter une série » annonce le repos)
    this._exercises = this._exercises.map(ex => (ex.id === exerciseId ? apply(ex) : ex));
    if (this._session) this._render();
    showToast(t('session.rest_settings_saved'), 'success');
  }

  // ---------------------------------------------------------------------------
  // Rest timer — barre inline dans le bloc exercice
  // ---------------------------------------------------------------------------

  /**
   * Lance le repos.
   * @param {number} seconds
   * @param {number} exIdx - bloc d'exercice concerné
   * @param {number|null} [si] - index de la ligne de minuteur qui devient la barre
   * @param {object|null} [anchor] - sans ligne de minuteur : la série cochée
   *   sous laquelle la barre se place (repos automatique)
   */
  _startRestTimer(seconds, exIdx, si = null, anchor = null) {
    this._requestNotifyPermission();
    this._stopRestTimerImmediate();
    // Références d'objets (pas d'index bruts) : insensibles aux splice /
    // réordonnancements survenant pendant le repos.
    this._restEx  = (exIdx != null && this._session) ? (this._session.exercises[exIdx] ?? null) : null;
    this._restSet = (si !== null && this._restEx)    ? (this._restEx.sets[si] ?? null)          : null;
    this._restAnchor = this._restEx ? anchor : null;
    this._restTotal     = seconds;
    this._restEndsAt    = Date.now() + seconds * 1000;
    this._restRemaining = seconds;
    this._restInterval  = setInterval(() => this._tickRestTimer(), 1000);
    this._nativeSchedule(NATIVE_NOTIF_REST, this._restEndsAt);
    this._saveTimers();
    this._insertRestTimerBar();
  }

  /** Pas (secondes) des boutons − / + de la barre de repos. */
  _restStep() {
    const step = Math.round(Number(this._settings.restTimer?.stepSeconds));
    return step > 0 ? step : REST_STEP_DEFAULT;
  }

  /**
   * Allonge ou raccourcit le repos (boutons − / + de la barre, « + 1:00 » de
   * la notification). Le repos ne descend pas sous une seconde.
   * @param {number} seconds à ajouter (négatif : à retirer)
   */
  _addRestTime(seconds) {
    // En pause : seul le temps restant bouge, il n'y a pas d'échéance.
    if (this._restPaused) {
      this._restRemaining = Math.max(1, this._restRemaining + seconds);
      this._restTotal     = Math.max(this._restTotal, this._restRemaining);
      this._saveTimers();
      this._updateRestTimerDisplay();
      this._updateBarCountdown();
      return;
    }
    // Repos terminé (barre verte) : on peut le rallonger, pas le raccourcir.
    if (!this._restInterval && seconds <= 0) return;
    clearTimeout(this._restDoneTimeout);
    this._restDoneTimeout = null;
    // Base timestamp : fin en cours si le timer tourne, sinon maintenant
    const base = this._restInterval ? this._restEndsAt : Date.now();
    this._restEndsAt    = Math.max(Date.now() + 1000, base + seconds * 1000);
    this._restRemaining = Math.max(1, Math.ceil((this._restEndsAt - Date.now()) / 1000));
    // La durée totale suit l'ajout : le temps écoulé reste le même, la barre
    // de progression (écran et notification) ne recule pas.
    this._restTotal     = Math.max(this._restTotal + seconds, this._restRemaining);
    if (!this._restInterval) {
      const el = document.getElementById('session-rest-timer');
      if (el) el.classList.remove('session-rest-bar--done');
      this._restInterval = setInterval(() => this._tickRestTimer(), 1000);
    }
    this._nativeSchedule(NATIVE_NOTIF_REST, this._restEndsAt);
    this._saveTimers();
    this._updateRestTimerDisplay();
  }

  /**
   * Pause / reprise du repos (bouton de la barre). En pause, il n'y a plus
   * d'échéance : la notification programmée et le décompte dessiné par le
   * système sont annulés ; la reprise les reprogramme pour la nouvelle
   * échéance (maintenant + temps restant).
   */
  _toggleRestPause() {
    if (this._restPaused) {
      this._restPaused    = false;
      this._restEndsAt    = Date.now() + this._restRemaining * 1000;
      this._restInterval  = setInterval(() => this._tickRestTimer(), 1000);
      this._nativeSchedule(NATIVE_NOTIF_REST, this._restEndsAt);
    } else if (this._restInterval) {
      this._restRemaining = Math.max(1, Math.ceil((this._restEndsAt - Date.now()) / 1000));
      clearInterval(this._restInterval);
      this._restInterval  = null;
      this._restPaused    = true;
      this._restEndsAt    = 0;
      this._nativeCancel(NATIVE_NOTIF_REST);
    } else {
      return; // repos terminé ou absent : rien à mettre en pause
    }
    this._saveTimers();
    this._insertRestTimerBar();
    this._updateBarCountdown();
  }

  /**
   * Ajuste le minuteur global (boutons ±15 s de la modale, +1:00 de la
   * notification). Le delta peut être négatif ; la fin reste future.
   * @param {number} delta secondes à ajouter (négatif = retirer)
   */
  _adjustGlobalTimer(delta) {
    clearTimeout(this._globalDoneTimeout);
    this._globalDoneTimeout = null;
    const base = this._globalInterval
      ? this._globalEndsAt
      : Date.now() + this._globalRemaining * 1000;
    this._globalEndsAt    = Math.max(Date.now() + 1000, base + delta * 1000);
    this._globalRemaining = Math.max(1, Math.ceil((this._globalEndsAt - Date.now()) / 1000));
    this._globalTotal     = Math.max(this._globalTotal + delta, this._globalRemaining);
    if (!this._globalInterval) {
      document.getElementById('session-timer-modal')?.classList.remove('timer-modal--done');
      this._globalInterval = setInterval(() => this._tickGlobalTimer(), 1000);
    }
    this._nativeSchedule(NATIVE_NOTIF_GLOBAL, this._globalEndsAt);
    this._saveTimers();
    this._updateGlobalTimerModal();
    this._updateTimerBtn();
  }

  /** Index courants (live) de l'exercice/set du repos. -1 si supprimés. */
  _restIndices() {
    const exIdx = (this._session && this._restEx)
      ? this._session.exercises.indexOf(this._restEx)
      : -1;
    const si = (exIdx !== -1 && this._restSet)
      ? this._restEx.sets.indexOf(this._restSet)
      : -1;
    return { exIdx, si };
  }

  /** Suppression immédiate (bouton Ignorer) — réaffiche la ligne timer en idle */
  _stopRestTimer() {
    if (this._restInterval) {
      clearInterval(this._restInterval);
      this._restInterval = null;
    }
    clearTimeout(this._restDoneTimeout);
    this._restDoneTimeout = null;
    this._nativeCancel(NATIVE_NOTIF_REST);
    const { exIdx } = this._restIndices();
    this._restRemaining = 0;
    this._restTotal     = 0;
    this._restEndsAt    = 0;
    this._restEx        = null;
    this._restSet       = null;
    this._restAnchor    = null;
    this._restPaused    = false;
    this._saveTimers();
    document.getElementById('session-rest-timer')?.remove();
    if (exIdx !== -1) this._reRenderSetsSection(exIdx);
  }

  /** Suppression instantanée (annulation / fin de séance) */
  _stopRestTimerImmediate() {
    if (this._restInterval) {
      clearInterval(this._restInterval);
      this._restInterval = null;
    }
    clearTimeout(this._restDoneTimeout);
    this._restDoneTimeout = null;
    this._nativeCancel(NATIVE_NOTIF_REST);
    this._restRemaining = 0;
    this._restTotal     = 0;
    this._restEndsAt    = 0;
    this._restEx        = null;
    this._restSet       = null;
    this._restAnchor    = null;
    this._restPaused    = false;
    this._saveTimers();
    document.getElementById('session-rest-timer')?.remove();
  }

  _tickRestTimer() {
    // Restant recalculé depuis le timestamp de fin (fiable en arrière-plan)
    this._restRemaining = Math.max(0, Math.ceil((this._restEndsAt - Date.now()) / 1000));
    if (this._restRemaining <= 0) {
      clearInterval(this._restInterval);
      this._restInterval = null;
      this._updateRestTimerDisplay();
      navigator.vibrate?.([200, 100, 200]);
      this._playBeep(2);
      this._notifyTimerDone();
      this._nativeChronoHide(NATIVE_NOTIF_REST);
      this._saveTimers();

      // Mark the timer set as completed (référence directe, index-safe)
      if (this._restSet?.type === 'timer') {
        this._restSet.completed = true;
        this._saveDraft();
      }

      const el = document.getElementById('session-rest-timer');
      if (el) el.classList.add('session-rest-bar--done');

      // After 2.5 s, replace bar with the done row — annulable si un
      // nouveau timer démarre entre-temps (course de timers).
      clearTimeout(this._restDoneTimeout);
      this._restDoneTimeout = setTimeout(() => {
        this._restDoneTimeout = null;
        const { exIdx } = this._restIndices();
        this._restEx        = null;
        this._restSet       = null;
        this._restAnchor    = null;
        this._restRemaining = 0;
        this._restTotal     = 0;
        this._restEndsAt    = 0;
        document.getElementById('session-rest-timer')?.remove();
        if (exIdx !== -1) this._reRenderSetsSection(exIdx);
      }, 2500);
      return;
    }
    this._updateRestTimerDisplay();
  }

  /**
   * Insère (ou réinsère après un _reRenderSetsSection) la barre de repos
   * dans le tableau de séries de l'exercice courant, après la dernière série
   * complétée.
   */
  _insertRestTimerBar() {
    document.getElementById('session-rest-timer')?.remove();
    if (!this._restEx) return;
    const { exIdx, si } = this._restIndices();
    if (exIdx === -1) {
      // L'exercice a été supprimé pendant le repos → arrêt propre
      this._stopRestTimerImmediate();
      return;
    }

    const ratio = this._restTotal > 0 ? this._restRemaining / this._restTotal : 1;
    const pct   = (ratio * 100).toFixed(1);
    const next  = this._restNextName(exIdx);
    const label = next
      ? `${t('timer.rest_label')} · ${t('timer.rest_next', { name: next })}`
      : t('timer.rest_label');

    const step = this._restStep();
    const el = document.createElement('div');
    el.id        = 'session-rest-timer';
    el.className = `session-rest-bar${this._restPaused ? ' session-rest-bar--paused' : ''}`;
    // Deux parties : une ligne fine dans le tableau des séries (là où le repos
    // a été lancé), et un panneau ancré en bas de l'écran (position: fixed)
    // avec l'anneau, le décompte et − / pause / + / ignorer, comme Strong.
    el.innerHTML = `
      <div class="session-rest-bar__inline" aria-hidden="true">
        <i class="fa-regular fa-stopwatch"></i>
        <span class="session-rest-bar__track"><span class="session-rest-bar__fill" data-rest-fill style="width:${pct}%"></span></span>
        <span class="session-rest-bar__inline-time" data-rest-time>${this._formatRestTime(this._restRemaining)}</span>
      </div>
      <div class="session-rest-bar__dock" role="region" aria-label="${escapeHtml(t('timer.rest_region'))}">
        <span class="session-rest-bar__progress"><span class="session-rest-bar__fill" data-rest-fill style="width:${pct}%"></span></span>
        <div class="session-rest-bar__main">
          <span class="session-rest-bar__ring" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="64" height="64">
              <circle class="session-rest-bar__ring-track" cx="32" cy="32" r="27"></circle>
              <circle class="session-rest-bar__ring-fill" data-rest-ring cx="32" cy="32" r="27" transform="rotate(-90 32 32)"
                      stroke-dasharray="${REST_RING_C}" stroke-dashoffset="${(REST_RING_C * (1 - ratio)).toFixed(1)}"></circle>
            </svg>
            <i class="fa-regular fa-stopwatch"></i>
          </span>
          <span class="session-rest-bar__text">
            <span class="session-rest-bar__label">${escapeHtml(label)}</span>
            <span class="session-rest-bar__time" id="session-rest-time" role="timer">${this._formatRestTime(this._restRemaining)}</span>
          </span>
        </div>
        <div class="session-rest-bar__content">
          <button type="button" class="session-rest-bar__btn" data-action="rest-adjust" data-delta="${-step}"
                  aria-label="${escapeHtml(t('timer.rest_minus_aria', { n: step }))}">${escapeHtml(t('timer.rest_minus', { n: step }))}</button>
          <button type="button" class="session-rest-bar__btn" data-action="rest-pause" aria-pressed="${this._restPaused}">
            ${escapeHtml(t(this._restPaused ? 'timer.resume' : 'timer.pause'))}</button>
          <button type="button" class="session-rest-bar__btn" data-action="rest-adjust" data-delta="${step}"
                  aria-label="${escapeHtml(t('timer.rest_plus_aria', { n: step }))}">${escapeHtml(t('timer.rest_plus', { n: step }))}</button>
          <button type="button" class="session-rest-bar__btn session-rest-bar__btn--skip" data-action="rest-skip">${escapeHtml(t('timer.skip'))}</button>
        </div>
      </div>`;

    // La barre prend la place de la ligne de minuteur qui l'a lancée ; pour un
    // repos automatique, elle se pose sous la série cochée ; à défaut, en fin
    // de bloc.
    const timerRow = si !== -1
      ? this._overlay.querySelector(`.session-set-row--timer[data-ex-idx="${exIdx}"][data-si="${si}"]`)
      : null;
    const anchorIdx = (!timerRow && this._restAnchor) ? this._restEx.sets.indexOf(this._restAnchor) : -1;
    const anchorRow = anchorIdx === -1 ? null : this._overlay
      .querySelector(`#session-sets-${exIdx} .session-set-row[data-si="${anchorIdx}"]`)?.closest('.set-row-wrap');
    if (timerRow) {
      timerRow.replaceWith(el);
    } else if (anchorRow) {
      anchorRow.after(el);
    } else {
      const setsEl = document.getElementById(`session-sets-${exIdx}`);
      if (setsEl) setsEl.appendChild(el);
    }
  }

  _updateRestTimerDisplay() {
    const el = document.getElementById('session-rest-timer');
    if (!el) return;
    const text  = this._formatRestTime(this._restRemaining);
    const ratio = this._restTotal > 0 ? this._restRemaining / this._restTotal : 0;
    const timeEl = document.getElementById('session-rest-time');
    if (timeEl) timeEl.textContent = text;
    el.querySelectorAll('[data-rest-time]').forEach((n) => { n.textContent = text; });
    el.querySelectorAll('[data-rest-fill]').forEach((n) => { n.style.width = `${(ratio * 100).toFixed(1)}%`; });
    el.querySelector('[data-rest-ring]')?.setAttribute('stroke-dashoffset', (REST_RING_C * (1 - ratio)).toFixed(1));
  }

  /**
   * Nom de l'exercice qui attend après le repos : celui de la prochaine série
   * non cochée (dans l'exercice du repos, puis les suivants). '' sinon.
   */
  _restNextName(exIdx) {
    const exercises = this._session?.exercises ?? [];
    for (let i = Math.max(0, exIdx); i < exercises.length; i++) {
      const ex = exercises[i];
      const from = (i === exIdx && this._restAnchor) ? ex.sets.indexOf(this._restAnchor) + 1 : 0;
      if (ex.sets.slice(from).some((s) => s.type !== 'timer' && !s.completed)) return this._exerciseLabel(ex);
    }
    return '';
  }

  _formatRestTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  // ---------------------------------------------------------------------------
  // Screen Wake Lock — écran allumé pendant la séance en plein écran
  // ---------------------------------------------------------------------------

  async _acquireWakeLock() {
    if (!('wakeLock' in navigator)) return; // API non supportée partout
    if (this._wakeLock) return;
    try {
      this._wakeLock = await navigator.wakeLock.request('screen');
      // Libéré par le navigateur (onglet en arrière-plan) → réinitialise le
      // sentinel ; la ré-acquisition se fait sur visibilitychange.
      this._wakeLock.addEventListener('release', () => {
        this._wakeLock = null;
      });
    } catch {
      this._wakeLock = null;
    }
  }

  _releaseWakeLock() {
    try {
      this._wakeLock?.release();
    } catch { /* déjà libéré */ }
    this._wakeLock = null;
  }

  // ---------------------------------------------------------------------------
  // Sound effects — bip discret (WebAudio, oscillateur court, aucun fichier)
  // ---------------------------------------------------------------------------

  _playBeep(times = 1) {
    if (!this._settings.soundEffects) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!this._audioCtx) this._audioCtx = new Ctx();
      const ctx = this._audioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      for (let i = 0; i < times; i++) {
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0   = ctx.currentTime + i * 0.18;
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.08, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.15);
      }
    } catch { /* audio indisponible — non bloquant */ }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  _getExercise(id) {
    return this._exercises.find(ex => ex.id === id);
  }

  /** Nettoyage complet (listeners globaux, timers, wake lock). */
  destroy() {
    this._numpad?.destroy();
    this._numpad = null;
    this._flushAllPinnedNotes();
    this._stopTimer();
    this._stopRestTimerImmediate();
    this._stopGlobalTimer();
    clearTimeout(this._hideTimeout);
    this._hideTimeout = null;
    clearTimeout(this._draftTimeout);
    this._draftTimeout = null;
    this._releaseWakeLock();
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    document.removeEventListener('profile-changed', this._onProfileChanged);
  }
}
