/**
 * entrainement.js — Page Routines/Entraînement
 *
 * Quatre vues internes : list | detail | edit | archives
 *   - le détail, l'éditeur et les archives sont des sous-vues : chacune ouvre
 *     une couche de page (js/back.js), « retour » les referme une à une
 *     (éditeur → détail → liste, ou éditeur → liste quand on vient de la liste) ;
 *   - l'éditeur travaille sur une copie de la routine ; la quitter avec des
 *     modifications non enregistrées demande une confirmation (bouton
 *     « Annuler », retour, changement d'onglet).
 * Modales : sélecteur d'exercice et menu « type de série » partagés
 * (js/components), éditeur de séries (feuille du bas, propre à la page),
 * saisie d'un texte (nom de dossier, renommage, import d'une routine).
 *
 * Organisation des routines (aucun magasin IndexedDB supplémentaire) :
 *   - sur la routine, des champs OPTIONNELS : `folderId` (dossier ; absent ou
 *     inconnu = « Mes routines »), `order` (rang manuel dans son dossier ;
 *     absent = tri par dernière utilisation, après les routines rangées à la
 *     main), `archived` (hors de la liste, retrouvable dans les archives),
 *     `note` (texte libre) ;
 *   - dans le profil, `routineOrg` : liste ordonnée des dossiers, sections
 *     repliées, routines d'exemple masquées. Le profil fait partie de
 *     l'export JSON : les dossiers survivent à un export / import.
 * Une routine enregistrée avant ces champs s'affiche donc sans rien changer,
 * dans « Mes routines ».
 *
 * Routines d'exemple (js/data/routines-exemples.js) : jamais écrites en base ;
 * elles se démarrent comme une routine éphémère, se copient dans les routines
 * de l'utilisateur ou se masquent.
 *
 * Un exercice de routine peut ne plus être dans le catalogue courant :
 *   - archivé  → affiché avec une marque, toujours modifiable ;
 *   - supprimé → affiché comme tel, à retirer depuis l'éditeur.
 * Rien n'est masqué : le nombre d'exercices annoncé est celui des lignes.
 */

import { t, tn, getLocale } from '../i18n.js';
import {
  uid,
  formatDateShort,
  escapeHtml,
  normalize,
} from '../utils/helpers.js';
import {
  dbGetAllExercises,
  dbGetAllRoutines,
  dbGetProfile,
  dbPutRoutine,
  dbDelete,
  dbUpdateProfile,
  dbTransaction,
} from '../db.js';
import { openModal, closeModal } from '../components/modal.js';
import { confirmDialog, choiceDialog, alertDialog } from '../components/dialog.js';
import { showToast } from '../components/toast.js';
import { openExercisePicker } from '../components/exercise-picker.js';
import { openSetTypeMenu, openTempoEditor } from '../components/set-type-menu.js';
import { openPageLayer } from '../back.js';
import { navigate } from '../router.js';
import { takeSharedText } from '../utils/shared-text.js';
import { animateViewIn } from '../utils/view-anim.js';
import { getState, subscribe, unsubscribe } from '../store.js';
import { EXAMPLE_ROUTINES, exampleExercises } from '../data/routines-exemples.js';
import {
  supersetGroups, normalizeSupersets, isLinkedToNext, toggleSupersetLink,
} from '../utils/supersets.js';
import {
  SET_FIELDS,
  setColumns,
  fieldValue,
  formatSet,
  formatFieldValue,
  parseFieldValue,
  parseDuration,
  typingClock,
  durationFromDigits,
  setTypeAbbr,
  isTempoType,
  tempoPhases,
  normalizeTempo,
  applySetType,
  formatTempo,
  formatTempoShort,
} from '../utils/set-fields.js';

/** Durée d'un minuteur quand le profil n'en fixe pas (secondes). */
const DEFAULT_REST_SECONDS = 90;

/** Déplacement (px) au-delà duquel un appui n'est plus un appui long. */
const LONG_PRESS_SLOP = 10;

/** Clés de section qui ne sont pas des dossiers de l'utilisateur. */
const ROOT = 'root';
const EXAMPLES = 'examples';

/** Au-delà, la dernière utilisation s'affiche en date (comme Strong). */
const RELATIVE_DAYS_MAX = 30;

const FOLDER_NAME_MAX = 40;
const ROUTINE_NAME_MAX = 80;

/** Le sous-ensemble d'icônes embarqué n'a pas de dossier : dessin en ligne. */
const FOLDER_PLUS_SVG = `
  <svg class="wk-svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
       stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
    <path d="M12 11v5M9.5 13.5h5"/>
  </svg>`;

// ---------------------------------------------------------------------------
// Organisation (profil.routineOrg)
// ---------------------------------------------------------------------------

/**
 * Lit `profile.routineOrg` en tolérant son absence (profils existants) et des
 * valeurs mal formées (fichier d'import retouché à la main).
 * @returns {{ folders: Array<{ id: string, name: string, collapsed: boolean }>,
 *             rootCollapsed: boolean, examplesCollapsed: boolean,
 *             examplesHidden: boolean, hiddenExamples: string[] }}
 */
export function readRoutineOrg(profile) {
  const raw = profile?.routineOrg ?? {};
  const seen = new Set();
  const folders = (Array.isArray(raw.folders) ? raw.folders : [])
    .filter((f) => {
      if (!f || typeof f.id !== 'string' || !f.id || f.id === ROOT || f.id === EXAMPLES || seen.has(f.id)) return false;
      seen.add(f.id);
      return true;
    })
    .map((f) => ({ id: f.id, name: String(f.name ?? ''), collapsed: !!f.collapsed }));
  return {
    folders,
    rootCollapsed: !!raw.rootCollapsed,
    examplesCollapsed: !!raw.examplesCollapsed,
    examplesHidden: !!raw.examplesHidden,
    hiddenExamples: (Array.isArray(raw.hiddenExamples) ? raw.hiddenExamples : []).filter((id) => typeof id === 'string'),
  };
}

// ---------------------------------------------------------------------------
// Dernière utilisation
// ---------------------------------------------------------------------------

/**
 * « aujourd'hui », « hier », « il y a 3 jours »… puis la date au-delà de
 * RELATIVE_DAYS_MAX jours. Compte en jours calendaires, pas en tranches de 24 h.
 */
export function relativeDayLabel(timestamp, now = Date.now()) {
  const dayStart = (ts) => {
    const d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const days = Math.round((dayStart(now) - dayStart(timestamp)) / 86400000);
  if (days < 0 || days > RELATIVE_DAYS_MAX) return formatDateShort(timestamp);
  try {
    return new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' }).format(-days, 'day');
  } catch {
    return formatDateShort(timestamp);
  }
}

/**
 * Valeur d'un champ de série telle qu'on l'écrit dans son champ texte :
 * horloge pour une durée, séparateur décimal de la langue active sinon
 * (même rendu que l'écran de séance).
 */
function fieldText(field, value) {
  const text = formatFieldValue(field, value);
  if (field === 'duration' || !text.includes('.')) return text;
  const sep = (1.5).toLocaleString(getLocale()).charAt(1) || '.';
  return text.replace('.', sep);
}

// ---------------------------------------------------------------------------
// Partage d'une routine en texte, et lecture de ce même texte
// ---------------------------------------------------------------------------
//
//   Push A
//   > note de la routine
//
//   1. Développé couché (Barre)
//      > note de l'exercice
//      - [W] 40 kg × 10
//      - 60 kg × 8
//      - repos 90 s
//   2. Tractions
//      - 10 réps
//
//   (Routine partagée depuis Gros Monsieur)
//
// Lisible tel quel dans un message, et assez régulier pour être relu : la
// première ligne est le nom, « N. » ouvre un exercice, « - » une série,
// « > » une note. La lecture accepte les mots français et anglais.

// Étiquettes des types de série. Les types à durée y joignent leurs
// secondes : « [N5] », « [I10] », « [M3-1-3] » (positive, maintien, négative).
const TYPE_TAGS = {
  warmup: 'W', drop: 'D', failure: 'F',
  positive: 'P', negative: 'N', isometric: 'I', tempo: 'M',
};
const TAG_TYPES = Object.fromEntries(Object.entries(TYPE_TAGS).map(([type, tag]) => [tag, type]));

/** Étiquette d'une série : « [D] », « [N5] », « [M3-1-3] » ; '' pour une normale. */
function setTag(set) {
  const tag = TYPE_TAGS[set.type];
  if (!tag) return '';
  const tempo = normalizeTempo(set.type, set.tempo);
  return `[${tag}${tempo ? Object.values(tempo).join('-') : ''}] `;
}

/**
 * @param {{ name: string, note?: string, exercises: Array }} routine
 * @param {(exerciseId: string) => string|null} nameOf - nom de l'exercice, null s'il n'existe plus
 * @param {(exerciseId: string) => string|undefined} [categoryOf] - catégorie de l'exercice
 *   (forme des séries : « +10 kg × 8 », « 1:30 », « 5 km en 25:00 »… voir formatSet)
 * @returns {string}
 */
export function routineToText(routine, nameOf, categoryOf = () => undefined) {
  const lines = [String(routine.name ?? '').trim()];
  const noteLines = (text) => String(text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of noteLines(routine.note)) lines.push(`> ${line}`);
  lines.push('');

  let n = 0;
  for (const entry of routine.exercises ?? []) {
    const name = nameOf(entry.exerciseId);
    if (!name) continue; // exercice supprimé : rien à transmettre
    n++;
    lines.push(`${n}. ${name}`);
    for (const line of noteLines(entry.note)) lines.push(`   > ${line}`);
    for (const set of entry.sets ?? []) {
      if (set.type === 'timer') {
        lines.push(`   - ${t('workout.share_rest')} ${Math.round(Number(set.duration) || 0)} s`);
        continue;
      }
      const body = formatSet(set, categoryOf(entry.exerciseId)) || '—';
      lines.push(`   - ${setTag(set)}${body}`);
    }
  }
  lines.push('', `(${t('workout.share_footer')})`);
  return lines.join('\n');
}

/**
 * Relit un texte produit par routineToText (ou tapé à la main dans le même
 * esprit). Ne connaît pas le catalogue : les exercices sont rendus par leur nom.
 * @returns {{ name: string, note: string, exercises: Array<{ name: string, note: string, sets: Array }> } | null}
 *   null si le texte n'a pas de nom ou aucun exercice
 */
export function parseRoutineText(text, restDefault = DEFAULT_REST_SECONDS) {
  let name = null;
  const note = [];
  const exercises = [];
  let current = null;

  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (name === null) {
      name = line.replace(/^routine\s*:\s*/i, '').trim();
      continue;
    }
    // Pied de message « (Routine partagée depuis …) »
    if (/^\(.*\)$/.test(line)) continue;

    let m = line.match(/^>\s?(.*)$/);
    if (m) {
      (current ? current.noteLines : note).push(m[1].trim());
      continue;
    }
    m = line.match(/^\d+\s*[.)]\s+(.+)$/);
    if (m) {
      current = { name: m[1].trim(), noteLines: [], sets: [] };
      exercises.push(current);
      continue;
    }
    m = line.match(/^[-•*–]\s*(.*)$/);
    if (m && current) {
      let body = m[1].trim();
      if (/^(repos|rest)\b/i.test(body)) {
        const seconds = parseInt((body.match(/\d+/) ?? [])[0], 10);
        current.sets.push({ type: 'timer', duration: seconds >= 1 ? seconds : restDefault, reps: 0, weight: 0 });
        continue;
      }
      let type = 'normal';
      let tempo = null;
      const tag = body.match(/^\[([WDFPNIM])\s*((?:\d+\s*-\s*)*\d+)?\s*s?\]\s*/i);
      if (tag) {
        type = TAG_TYPES[tag[1].toUpperCase()];
        body = body.slice(tag[0].length);
        // Secondes dans l'ordre des phases du type (une seule, ou trois pour le mixte)
        if (isTempoType(type)) {
          const secs = (tag[2] ?? '').split('-').map((s) => parseInt(s, 10)).filter(Number.isFinite);
          tempo = normalizeTempo(type, Object.fromEntries(tempoPhases(type).map((p, i) => [p, secs[i]])));
        }
      }
      // Formes de formatSet : « 60 kg × 8 », « +10 kg × 8 », « −20 kg × 8 »
      // (le signe vient de la catégorie, il n'est pas stocké), « 12 réps »,
      // « 1:30 », « 5 km en 25:00 ».
      const w = body.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
      const r = body.match(/[×x*]\s*(\d+)/i) ?? body.match(/(\d+)\s*r[ée]ps?/i);
      const km = body.match(/(\d+(?:[.,]\d+)?)\s*km/i);
      const clock = body.match(/\d+(?::\d{1,2}){1,2}/);
      const parsed = {
        type,
        weight: w ? parseFloat(w[1].replace(',', '.')) || 0 : 0,
        reps: r ? parseInt(r[1], 10) || 0 : 0,
      };
      const distance = km ? parseFloat(km[1].replace(',', '.')) || 0 : 0;
      const duration = clock ? parseDuration(clock[0]) ?? 0 : 0;
      if (distance > 0) parsed.distance = distance;
      if (duration > 0) parsed.duration = duration;
      if (tempo) parsed.tempo = tempo;
      current.sets.push(parsed);
    }
  }

  if (!name || exercises.length === 0) return null;
  return {
    name: name.slice(0, ROUTINE_NAME_MAX),
    note: note.join('\n'),
    exercises: exercises.map((ex) => ({
      name: ex.name,
      note: ex.noteLines.join('\n'),
      sets: ex.sets.length > 0 ? ex.sets : [{ type: 'normal', reps: 0, weight: 0 }],
    })),
  };
}

// ---------------------------------------------------------------------------
// Class
// ---------------------------------------------------------------------------

export default class EntrainementPage {
  constructor(container) {
    this.container = container;
    this._view = 'list';          // 'list' | 'detail' | 'edit' | 'archives'
    this._routines = [];           // toutes les routines de l'utilisateur, archivées comprises
    this._examples = [];           // routines d'exemple (objets construits, isExample: true)
    this._org = readRoutineOrg(null);
    this._exercises = [];          // tous les exercices, archivés compris
    this._exerciseById = new Map();
    this._restDefault = DEFAULT_REST_SECONDS;
    this._selectedRoutine = null;  // routine du détail (reste renseignée sous l'éditeur)
    this._editRoutine = null;      // copie profonde en cours d'édition
    this._editBaseline = null;     // état de la copie à l'ouverture (détection des modifications)
    this._detailLayer = null;      // couches « retour » des sous-vues
    this._editLayer = null;
    this._archivesLayer = null;
    this._searchOpen = false;
    this._searchQuery = '';
    this._listScroll = 0;
    this._saving = false;
    this._destroyed = false;
    this._setTypeMenu = null;
    this._longPressTimer = null;
    this._longPressFired = false;
    this._longPressStart = null;
    this._navEl = null;
    this._onNavClick = null;
    this._onActiveSession = null;
    this._page = null;
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  async render() {
    await this._loadData();
    this.container.innerHTML = '<div class="page" id="wk-page"></div>';
    this._page = this.container.querySelector('#wk-page');
    this._renderList();
    this._bindGlobalListeners();

    // Routine reçue par « Partager vers Gros Monsieur » : s'ouvre dans l'import
    const shared = takeSharedText();
    if (shared) this._importRoutine(shared);
  }

  destroy() {
    this._destroyed = true;
    this._setTypeMenu?.close();
    closeModal();
    clearTimeout(this._longPressTimer);
    this._navEl?.removeEventListener('click', this._onNavClick, true);
    if (this._onActiveSession) unsubscribe('activeSession', this._onActiveSession);
  }

  /**
   * Fin d'une séance (appelé par le routeur à la place d'une recréation de la
   * page) : les « dernière utilisation » sont périmées, mais une sous-vue
   * ouverte — surtout un éditeur en cours de saisie — doit survivre.
   */
  async onSessionComplete() {
    await this._loadData();
    if (this._destroyed || !this._page) return;

    if (this._view === 'edit' && this._editRoutine) {
      // La copie en cours d'édition ne doit pas réécrire l'ancienne date à
      // l'enregistrement ; le reste de la saisie n'est pas touché.
      const fresh = this._routines.find(r => r.id === this._editRoutine.id);
      if (fresh) this._editRoutine.lastUsedAt = fresh.lastUsedAt ?? null;
      this._reRenderEditorList();
      return;
    }

    if (this._view === 'detail' && this._selectedRoutine) {
      const fresh = this._findRoutine(this._selectedRoutine.id);
      if (fresh) {
        this._selectedRoutine = fresh;
        this._renderDetail(fresh);
      } else {
        this._detailLayer?.release();
        this._showList();
      }
      return;
    }

    if (this._view === 'archives') {
      this._renderArchives();
      return;
    }

    this._renderList();
  }

  // -------------------------------------------------------------------------
  // Data
  // -------------------------------------------------------------------------

  async _loadData() {
    const [routines, exercises, profile] = await Promise.all([
      dbGetAllRoutines(),
      dbGetAllExercises(),
      dbGetProfile().catch(() => null),
    ]);
    // Archivés compris : une routine peut encore y faire référence. Le
    // sélecteur d'ajout écarte lui-même les archivés.
    this._exercises = exercises;
    this._exerciseById = new Map(exercises.map(ex => [ex.id, ex]));
    const rest = Number(profile?.settings?.restTimer?.defaultSeconds);
    this._restDefault = rest > 0 ? Math.round(rest) : DEFAULT_REST_SECONDS;
    this._org = readRoutineOrg(profile);
    this._routines = routines;
    this._examples = EXAMPLE_ROUTINES.map((def) => ({
      id: def.id,
      name: t(def.nameKey),
      note: t(def.noteKey),
      exercises: exampleExercises(def),
      lastUsedAt: null,
      isExample: true,
    }));
  }

  /** Routine de l'utilisateur ou routine d'exemple. */
  _findRoutine(id) {
    return this._routines.find(r => r.id === id) ?? this._examples.find(r => r.id === id) ?? null;
  }

  /**
   * Ordre dans un dossier : d'abord les routines rangées à la main (`order`),
   * puis les autres par dernière utilisation (les plus récentes en tête, les
   * jamais utilisées par date de création).
   */
  _sortRoutines(list) {
    const ranked = (r) => Number.isFinite(r.order);
    const recency = (a, b) => {
      if (a.lastUsedAt && b.lastUsedAt) return b.lastUsedAt - a.lastUsedAt;
      if (a.lastUsedAt) return -1;
      if (b.lastUsedAt) return 1;
      return (b.createdAt ?? 0) - (a.createdAt ?? 0);
    };
    return [...list].sort((a, b) => {
      if (ranked(a) && ranked(b)) return (a.order - b.order) || recency(a, b);
      if (ranked(a)) return -1;
      if (ranked(b)) return 1;
      return recency(a, b);
    });
  }

  /** Clé de la section d'une routine : son dossier s'il existe encore, sinon « Mes routines ». */
  _folderKeyOf(routine) {
    return this._org.folders.some(f => f.id === routine.folderId) ? routine.folderId : ROOT;
  }

  /** Routines non archivées d'une section, dans l'ordre d'affichage. */
  _routinesOf(folderKey) {
    return this._sortRoutines(this._routines.filter(r => !r.archived && this._folderKeyOf(r) === folderKey));
  }

  _archivedRoutines() {
    return this._routines
      .filter(r => r.archived)
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  }

  _visibleExamples() {
    if (this._org.examplesHidden) return [];
    return this._examples.filter(r => !this._org.hiddenExamples.includes(r.id));
  }

  _folderName(folderKey) {
    if (folderKey === ROOT) return t('workout.my_routines');
    return this._org.folders.find(f => f.id === folderKey)?.name ?? t('workout.my_routines');
  }

  /**
   * Modifie `profile.routineOrg` (relu et réécrit dans une transaction par
   * dbUpdateProfile) et recale la copie en mémoire sur ce qui est enregistré.
   */
  async _saveOrg(mutate) {
    try {
      const saved = await dbUpdateProfile((profile) => {
        const org = readRoutineOrg(profile);
        mutate(org);
        profile.routineOrg = org;
      });
      this._org = readRoutineOrg(saved);
      return true;
    } catch (err) {
      console.error('[Entrainement] Enregistrement de l\'organisation impossible :', err);
      showToast(t('state.error'), 'error');
      return false;
    }
  }

  /**
   * Applique des modifications partielles à des routines, en relisant chacune
   * dans la transaction : une « dernière utilisation » écrite entre-temps par
   * l'écran de séance n'est pas écrasée par une copie en mémoire périmée.
   * Une valeur `undefined` retire le champ.
   * @param {Array<[string, object]>} patches - [id, champs à poser]
   */
  async _patchRoutines(patches) {
    if (patches.length === 0) return true;
    const saved = [];
    try {
      await dbTransaction('routines', 'readwrite', (tx) => {
        const store = tx.objectStore('routines');
        for (const [id, fields] of patches) {
          const req = store.get(id);
          req.onsuccess = () => {
            if (!req.result) return;
            const next = { ...req.result, ...fields };
            for (const key of Object.keys(fields)) {
              if (fields[key] === undefined) delete next[key];
            }
            store.put(next);
            saved.push(next);
          };
        }
      });
    } catch (err) {
      console.error('[Entrainement] Mise à jour des routines impossible :', err);
      showToast(t('state.error'), 'error');
      return false;
    }
    for (const next of saved) {
      const idx = this._routines.findIndex(r => r.id === next.id);
      if (idx >= 0) this._routines[idx] = next;
      if (this._selectedRoutine?.id === next.id) this._selectedRoutine = next;
    }
    return true;
  }

  /**
   * État d'une entrée de routine vis-à-vis du catalogue.
   * @returns {{ exercise: object|null, missing: boolean, archived: boolean, name: string }}
   */
  _entryInfo(entry) {
    const exercise = this._exerciseById.get(entry.exerciseId) ?? null;
    if (!exercise) {
      return { exercise: null, missing: true, archived: false, name: t('workout.exercise_deleted') };
    }
    return { exercise, missing: false, archived: !!exercise.isArchived, name: String(exercise.name ?? '') };
  }

  /** Une routine se lance si au moins un de ses exercices existe encore. */
  _isStartable(routine) {
    return (routine.exercises ?? []).some(entry => this._exerciseById.has(entry.exerciseId));
  }

  _setsCount(entry) {
    return (entry.sets ?? []).filter(set => set.type !== 'timer').length;
  }

  /** « 3 séries » — les minuteurs intercalés ne sont pas des séries. */
  _setsLabel(entry) {
    return tn('workout.sets_count', this._setsCount(entry));
  }

  /**
   * Valeurs cibles des séries, selon la catégorie de l'exercice (formatSet) :
   * « 60 kg × 8 · 60 kg × 8 · W 40 kg × 10 », « 1:00 · 1:30 », « 5 km en 25:00 ».
   * Séparateur « · » : la virgule est le séparateur décimal en français.
   * Les séries sans valeur ne sont pas citées ; '' si aucune n'en a.
   */
  _setsValuesText(entry, info = this._entryInfo(entry)) {
    const category = info.exercise?.category;
    return (entry.sets ?? [])
      .filter(set => set.type !== 'timer')
      .map(set => {
        // Série à durée : ses durées entre parenthèses (« N 60 kg × 8 (5 s) »)
        const tempo = formatTempo(set);
        const text = [formatSet(set, category), tempo && `(${tempo})`].filter(Boolean).join(' ');
        if (!text) return '';
        const abbr = setTypeAbbr(set.type);
        return abbr ? `${abbr} ${text}` : text;
      })
      .filter(Boolean)
      .join(' · ');
  }

  /** « Dernière : il y a 3 jours » (détail). */
  _lastUsedLabel(routine) {
    return routine.lastUsedAt
      ? t('workout.last_used', { date: relativeDayLabel(routine.lastUsedAt) })
      : t('workout.never_used');
  }

  /** « 3 × Squat (Barre), 3 × Presse à cuisses (Machine)… » comme sur les cartes de Strong. */
  _previewText(routine) {
    return (routine.exercises ?? [])
      .map(entry => `${this._setsCount(entry)} × ${this._entryInfo(entry).name}`)
      .join(', ');
  }

  /** Recherche : nom de la routine ou d'un de ses exercices, sans accents ni casse. */
  _matchesSearch(routine, query) {
    if (normalize(String(routine.name ?? '')).includes(query)) return true;
    return (routine.exercises ?? []).some(entry => normalize(this._entryInfo(entry).name).includes(query));
  }

  // -------------------------------------------------------------------------
  // Fragments HTML communs au détail et à l'éditeur
  // -------------------------------------------------------------------------

  /** Pastille de l'exercice : initiale sur tuile neutre, ou alerte s'il n'existe plus. */
  _entryIconHtml(_entry, info, cls) {
    if (info.missing) {
      return `<span class="${cls} ${cls}--missing" aria-hidden="true"><i class="fa-solid fa-triangle-exclamation"></i></span>`;
    }
    const initial = info.name.trim().charAt(0).toUpperCase();
    return `<span class="${cls}" aria-hidden="true">${escapeHtml(initial)}</span>`;
  }

  /** Étiquette « Super-série A » d'un exercice de routine (rien hors super-série). */
  _supersetTagHtml(ss) {
    if (!ss) return '';
    return `<span class="routine-ss-tag"><i class="fa-solid fa-link" aria-hidden="true"></i>${escapeHtml(t('set.superset_tag', { letter: ss.letter }))}</span>`;
  }

  _archivedBadgeHtml(info) {
    if (!info.archived) return '';
    return `<span class="routine-badge"><i class="fa-solid fa-box-archive" aria-hidden="true"></i>${escapeHtml(t('workout.archived_badge'))}</span>`;
  }

  // -------------------------------------------------------------------------
  // Vue liste
  // -------------------------------------------------------------------------

  _renderList() {
    this._page.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">${t('workout.title')}</h1>
        <div class="page-actions">
          <button type="button" class="btn btn--icon" data-action="toggle-search" id="wk-search-toggle"
                  aria-expanded="${this._searchOpen}" aria-controls="wk-search"
                  aria-label="${escapeHtml(t('workout.search_routines'))}">
            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      <div class="routine-search" id="wk-search" ${this._searchOpen ? '' : 'hidden'}>
        <i class="fa-solid fa-magnifying-glass routine-search__icon" aria-hidden="true"></i>
        <input class="routine-search__input" id="wk-search-input" type="search" enterkeyhint="search"
               placeholder="${escapeHtml(t('workout.search_ph'))}"
               aria-label="${escapeHtml(t('workout.search_routines'))}"
               value="${escapeHtml(this._searchQuery)}" autocomplete="off" autocorrect="off" spellcheck="false">
        <button type="button" class="btn btn--icon routine-search__close" data-action="close-search"
                aria-label="${escapeHtml(t('workout.search_close'))}">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </div>
      <div class="routine-list" id="wk-routine-list">${this._buildListBody()}</div>`;

    // Seul le corps de la liste est redessiné pendant la frappe : le champ
    // garde le focus et le clavier reste ouvert.
    const input = this._page.querySelector('#wk-search-input');
    input.addEventListener('input', () => {
      this._searchQuery = input.value;
      this._refreshListBody();
    });
  }

  _refreshListBody() {
    const listEl = this._page?.querySelector('#wk-routine-list');
    if (listEl && this._view === 'list') listEl.innerHTML = this._buildListBody();
  }

  _buildListBody() {
    const query = normalize(this._searchQuery.trim());
    if (this._searchOpen && query) return this._buildSearchResults(query);

    const folders = this._org.folders;
    const sections = [
      { key: ROOT, name: t('workout.my_routines'), collapsed: this._org.rootCollapsed, routines: this._routinesOf(ROOT) },
      ...folders.map(f => ({ key: f.id, name: f.name, collapsed: f.collapsed, routines: this._routinesOf(f.id), folder: f })),
    ];
    const total = sections.reduce((n, s) => n + s.routines.length, 0);
    const examples = this._visibleExamples();

    // Aucune routine et aucun dossier : l'invitation à créer la première
    // remplace une section « Mes routines (0) » vide.
    const userHtml = (total === 0 && folders.length === 0)
      ? `<div class="empty-state routine-list__empty">
           <i class="fa-solid fa-dumbbell empty-state__icon" aria-hidden="true"></i>
           <p class="empty-state__title">${t('workout.empty')}</p>
           <p class="empty-state__text">${t('workout.empty_sub')}</p>
         </div>`
      : sections.map(s => this._buildSection(s)).join('');

    const examplesHtml = examples.length === 0 ? '' : this._buildSection({
      key: EXAMPLES,
      name: t('workout.examples_title'),
      collapsed: this._org.examplesCollapsed,
      routines: examples,
    });

    return `
      <div id="wk-active-session">${this._buildActiveSessionCard()}</div>
      <section class="routine-quick" aria-labelledby="wk-quick-title">
        <h2 class="routine-section-title" id="wk-quick-title">${t('workout.quick_start')}</h2>
        <button type="button" class="routine-free-btn" data-action="start-free">
          ${t('workout.start_empty')}
        </button>
      </section>
      <div class="routine-toolbar">
        <h2 class="routine-section-title">${t('workout.routines_title')}</h2>
        <div class="routine-toolbar__actions">
          <button type="button" class="btn btn--icon" data-action="new-routine" aria-label="${escapeHtml(t('workout.new_routine'))}">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
          </button>
          <button type="button" class="btn btn--icon" data-action="new-folder" aria-label="${escapeHtml(t('workout.new_folder'))}">
            ${FOLDER_PLUS_SVG}
          </button>
          <button type="button" class="btn btn--icon" data-action="open-list-menu" aria-haspopup="menu"
                  aria-label="${escapeHtml(t('workout.more_options'))}">
            <i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      ${userHtml}
      ${examplesHtml}`;
  }

  /** Reprise d'une séance en cours (le brouillon `gm-active-session` est rechargé au démarrage de l'appli). */
  _buildActiveSessionCard() {
    const session = getState('activeSession');
    if (!session) return '';
    const startedAt = session.startTime
      ? new Intl.DateTimeFormat(getLocale(), { hour: '2-digit', minute: '2-digit' }).format(new Date(session.startTime))
      : '';
    const sub = startedAt
      ? t('workout.session_running_sub', { name: session.name ?? '', time: startedAt })
      : String(session.name ?? '');
    return `
      <button type="button" class="routine-resume" data-action="resume-session">
        <span class="routine-resume__dot" aria-hidden="true"></span>
        <span class="routine-resume__text">
          <span class="routine-resume__title">${t('workout.session_running')}</span>
          <span class="routine-resume__sub">${escapeHtml(sub)}</span>
        </span>
        <span class="routine-resume__cta">${t('workout.session_resume')}</span>
      </button>`;
  }

  _refreshActiveSessionCard() {
    const slot = this._page?.querySelector('#wk-active-session');
    if (slot) slot.innerHTML = this._buildActiveSessionCard();
  }

  /**
   * Section repliable : « Mes routines », un dossier, ou les exemples.
   * @param {{ key: string, name: string, collapsed: boolean, routines: object[], folder?: object }} section
   */
  _buildSection(section) {
    const key = escapeHtml(section.key);
    const isExamples = section.key === EXAMPLES;
    const count = section.routines.length;
    const bodyId = `wk-folder-body-${key}`;

    // « Mes routines » n'a pas de menu : ni renommable, ni supprimable, toujours en tête.
    const menuHtml = section.key === ROOT ? '' : `
      <button type="button" class="btn btn--icon routine-folder__menu" aria-haspopup="menu"
              data-action="${isExamples ? 'open-examples-menu' : 'open-folder-menu'}" data-folder="${key}"
              aria-label="${escapeHtml(t('workout.folder_options', { name: section.name }))}">
        <i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
      </button>`;

    let bodyHtml = '';
    if (!section.collapsed) {
      bodyHtml = count === 0
        ? `<p class="routine-folder__empty">${t('workout.folder_empty')}</p>`
        : section.routines.map(r => this._buildRoutineCard(r)).join('');
    }

    return `
      <section class="routine-folder${section.collapsed ? ' routine-folder--collapsed' : ''}" data-folder="${key}">
        <div class="routine-folder__head">
          <button type="button" class="routine-folder__toggle" data-action="toggle-folder" data-folder="${key}"
                  aria-expanded="${!section.collapsed}" aria-controls="${bodyId}">
            <i class="fa-solid fa-chevron-down routine-folder__chevron" aria-hidden="true"></i>
            <span class="routine-folder__name">${escapeHtml(section.name)}</span>
            <span class="routine-folder__count">(${count})</span>
          </button>
          ${menuHtml}
        </div>
        <div class="routine-folder__body" id="${bodyId}" ${section.collapsed ? 'hidden' : ''}>${bodyHtml}</div>
      </section>`;
  }

  _buildSearchResults(query) {
    const matches = [
      ...this._org.folders.reduce((acc, f) => acc.concat(this._routinesOf(f.id)), this._routinesOf(ROOT)),
      ...this._visibleExamples(),
    ].filter(r => this._matchesSearch(r, query));

    if (matches.length === 0) {
      return `
        <div class="empty-state routine-list__empty" id="wk-search-empty">
          <i class="fa-solid fa-magnifying-glass empty-state__icon" aria-hidden="true"></i>
          <p class="empty-state__title">${t('workout.search_empty')}</p>
          <p class="empty-state__text">${escapeHtml(t('workout.search_empty_sub', { query: this._searchQuery.trim() }))}</p>
        </div>`;
    }
    return `
      <p class="routine-search__count" id="wk-search-count" role="status">${tn('workout.search_count', matches.length)}</p>
      ${matches.map(r => this._buildRoutineCard(r, { showFolder: true })).join('')}`;
  }

  /**
   * Carte d'une routine. Les exemples ont leurs propres classes
   * (`example-card`) : une « routine-card » est toujours une routine de
   * l'utilisateur.
   */
  _buildRoutineCard(r, { showFolder = false } = {}) {
    const cls = r.isExample ? 'example-card' : 'routine-card';
    const exCount = r.exercises ? r.exercises.length : 0;
    const exLabel = tn('workout.exercises_count', exCount);
    const id = escapeHtml(r.id);
    const preview = this._previewText(r);

    let metaHtml;
    if (r.isExample) {
      metaHtml = `<span>${escapeHtml(t('workout.example_badge'))}</span>
                  <span class="${cls}__meta-sep" aria-hidden="true">·</span>
                  <span>${exLabel}</span>`;
    } else {
      const last = r.lastUsedAt ? relativeDayLabel(r.lastUsedAt) : t('workout.never');
      const folder = showFolder && this._folderKeyOf(r) !== ROOT
        ? `<span class="${cls}__meta-sep" aria-hidden="true">·</span><span>${escapeHtml(this._folderName(this._folderKeyOf(r)))}</span>`
        : '';
      metaHtml = `<i class="fa-regular fa-clock ${cls}__meta-icon" aria-hidden="true"></i>
                  <span title="${escapeHtml(this._lastUsedLabel(r))}">${escapeHtml(last)}</span>
                  <span class="${cls}__meta-sep" aria-hidden="true">·</span>
                  <span>${exLabel}</span>${folder}`;
    }

    // Deux boutons frères : la carte ouvre le détail, « ⋮ » ouvre le menu
    // (qui reste aussi accessible par appui long sur la carte).
    return `
      <div class="${cls}" data-id="${id}">
        <button type="button" class="${cls}__main" data-action="open-routine" data-id="${id}">
          <span class="${cls}__name">${escapeHtml(r.name)}</span>
          ${preview ? `<span class="${cls}__preview">${escapeHtml(preview)}</span>` : ''}
          <span class="${cls}__meta">${metaHtml}</span>
        </button>
        <button type="button" class="btn btn--icon ${cls}__menu" data-action="open-routine-menu" data-id="${id}"
                aria-haspopup="menu" aria-label="${escapeHtml(t('workout.routine_options', { name: r.name }))}">
          <i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
        </button>
      </div>`;
  }

  // -------------------------------------------------------------------------
  // Vue archives
  // -------------------------------------------------------------------------

  _renderArchives() {
    const archived = this._archivedRoutines();
    const rowsHtml = archived.length === 0
      ? `<div class="empty-state">
           <i class="fa-solid fa-box-archive empty-state__icon" aria-hidden="true"></i>
           <p class="empty-state__title">${t('workout.archives_empty')}</p>
           <p class="empty-state__text">${t('workout.archives_empty_sub')}</p>
         </div>`
      : archived.map((r) => {
          const id = escapeHtml(r.id);
          const preview = this._previewText(r);
          return `
            <div class="routine-archived" data-id="${id}">
              <div class="routine-archived__body">
                <span class="routine-archived__name">${escapeHtml(r.name)}</span>
                ${preview ? `<span class="routine-archived__preview">${escapeHtml(preview)}</span>` : ''}
              </div>
              <div class="routine-archived__actions">
                <button type="button" class="btn btn--secondary btn--sm" data-action="restore-routine" data-id="${id}"
                        aria-label="${escapeHtml(t('workout.restore_named', { name: r.name }))}">
                  ${t('action.restore')}
                </button>
                <button type="button" class="btn btn--icon routine-archived__delete" data-action="delete-archived" data-id="${id}"
                        aria-label="${escapeHtml(t('workout.delete_named', { name: r.name }))}">
                  <i class="fa-solid fa-trash" aria-hidden="true"></i>
                </button>
              </div>
            </div>`;
        }).join('');

    this._page.innerHTML = `
      <div class="page-header">
        <button type="button" class="btn btn--icon" data-action="back-from-archives" aria-label="${escapeHtml(t('action.back'))}">
          <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
        </button>
        <h1 class="page-title routine-archives__title">${t('workout.archives_title')}</h1>
      </div>
      <div class="routine-archives" id="wk-archives">${rowsHtml}</div>`;
  }

  _showArchives() {
    if (this._view === 'list') this._listScroll = this.container.scrollTop;
    this._view = 'archives';
    this._archivesLayer = openPageLayer(() => this._showList());
    this._renderArchives();
    this.container.scrollTop = 0;
    animateViewIn(this._page, 'forward');
  }

  // -------------------------------------------------------------------------
  // Vue détail
  // -------------------------------------------------------------------------

  _renderDetail(routine) {
    const entries = routine.exercises ?? [];
    const startable = this._isStartable(routine);
    const id = escapeHtml(routine.id);
    const note = String(routine.note ?? '').trim();

    const groups = supersetGroups(entries);
    const exercisesHtml = entries.length === 0
      ? `<p class="routine-detail__empty">${t('workout.no_exercises')}</p>`
      : entries.map((entry, i) => {
          const info = this._entryInfo(entry);
          const sub = info.missing ? t('workout.exercise_deleted_hint') : this._setsLabel(entry);
          const values = info.missing ? '' : this._setsValuesText(entry, info);
          return `
            <div class="routine-detail__exercise-row${info.missing ? ' routine-detail__exercise-row--missing' : ''}${groups[i] ? ' routine-detail__exercise-row--superset' : ''}">
              ${this._entryIconHtml(entry, info, 'routine-detail__exercise-icon')}
              <div class="routine-detail__exercise-body">
                ${this._supersetTagHtml(groups[i])}
                <div class="routine-detail__exercise-name">
                  <span class="routine-detail__exercise-label">${escapeHtml(info.name)}</span>
                  ${this._archivedBadgeHtml(info)}
                </div>
                <div class="routine-detail__exercise-sets">${escapeHtml(sub)}</div>
                ${values ? `<div class="routine-detail__exercise-values">${escapeHtml(values)}</div>` : ''}
              </div>
            </div>`;
        }).join('');

    // Routine vide (ou dont tous les exercices ont disparu) : on dit pourquoi
    // elle ne se lance pas et on offre le chemin pour y remédier.
    const hintHtml = (startable || routine.isExample) ? '' : `
      <div class="routine-detail__hint" id="wk-start-hint">
        <p>${t('workout.start_needs_exercise')}</p>
        <button type="button" class="btn btn--secondary" data-action="edit-selected">
          <i class="fa-solid fa-pen" aria-hidden="true"></i>
          ${t('workout.edit_routine')}
        </button>
      </div>`;

    const subtitle = routine.isExample ? t('workout.example_badge') : this._lastUsedLabel(routine);

    const noteHtml = note ? `
      <div class="routine-detail__note" id="wk-detail-note">
        <span class="routine-detail__note-label">${t('workout.note_label')}</span>
        <p class="routine-detail__note-text">${escapeHtml(note)}</p>
      </div>` : '';

    // Un exemple ne se modifie pas : on le copie pour en faire sa routine.
    const copyHtml = routine.isExample ? `
      <button type="button" class="btn btn--secondary routine-detail__copy" data-action="copy-example" data-id="${id}">
        <i class="fa-solid fa-copy" aria-hidden="true"></i>
        ${t('workout.example_copy')}
      </button>` : '';

    this._page.innerHTML = `
      <div class="page-header">
        <button type="button" class="btn btn--icon" data-action="back-to-list" aria-label="${escapeHtml(t('action.back'))}">
          <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
        </button>
        <h1 class="page-title">${escapeHtml(routine.name)}</h1>
        <div class="page-actions">
          <button type="button" class="btn btn--icon" data-action="open-routine-menu" data-id="${id}"
                  aria-haspopup="menu" aria-label="${escapeHtml(t('workout.routine_options', { name: routine.name }))}">
            <i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      <div class="routine-detail">
        <p class="routine-detail__subtitle">
          <span id="wk-detail-last">${escapeHtml(subtitle)}</span>
          <span aria-hidden="true">·</span>
          <span id="wk-detail-count">${tn('workout.exercises_count', entries.length)}</span>
        </p>
        ${noteHtml}
        <div class="routine-detail__exercises">
          ${exercisesHtml}
        </div>
        ${hintHtml}
        ${copyHtml}
        <div class="routine-start-wrap">
          <button type="button" class="routine-start-btn" data-action="start-routine" data-id="${id}"
                  ${startable ? '' : `disabled ${hintHtml ? 'aria-describedby="wk-start-hint"' : ''}`}>
            ${t('workout.start_btn')}
          </button>
        </div>
      </div>`;
  }

  // -------------------------------------------------------------------------
  // Vue éditeur
  // -------------------------------------------------------------------------

  _renderEdit() {
    const r = this._editRoutine;
    const title = r.name ? escapeHtml(r.name) : t('workout.new_routine');

    this._page.innerHTML = `
      <div class="page-header">
        <button type="button" class="btn btn--ghost btn--sm" data-action="cancel-edit">
          ${t('action.cancel')}
        </button>
        <h1 class="page-title routine-editor__title">${title}</h1>
        <div class="page-actions">
          <button type="button" class="btn btn--ghost btn--sm" data-action="save-routine">
            ${t('action.save')}
          </button>
        </div>
      </div>
      <div class="routine-editor">
        <div class="input-group">
          <input
            class="input routine-editor__name-input"
            id="wk-name-input"
            type="text"
            placeholder="${escapeHtml(t('workout.routine_name_ph'))}"
            aria-label="${escapeHtml(t('workout.routine_name'))}"
            aria-describedby="wk-name-error"
            value="${escapeHtml(r.name)}"
            autocomplete="off"
            autocorrect="off"
            spellcheck="false"
          >
          <p class="routine-editor__error" id="wk-name-error" role="alert" hidden></p>
        </div>
        <div class="input-group">
          <label class="input-label" for="wk-note-input">${t('workout.note_label')}</label>
          <textarea
            class="input routine-editor__note-input"
            id="wk-note-input"
            rows="2"
            placeholder="${escapeHtml(t('workout.note_ph'))}"
          >${escapeHtml(r.note ?? '')}</textarea>
        </div>
        <div class="routine-editor__section">
          <div class="routine-editor__section-title">${t('exercises.title')}</div>
          <div class="editor-exercise-list" id="wk-exercise-list">
            ${this._buildEditorExerciseList()}
          </div>
          <button type="button" class="editor-add-exercise-btn" data-action="open-picker">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            ${t('workout.add_exercise')}
          </button>
        </div>
      </div>`;

    const input = this._page.querySelector('#wk-name-input');
    const noteInput = this._page.querySelector('#wk-note-input');

    // Focus on name input for new routines
    setTimeout(() => {
      if (input.isConnected && !r.name) input.focus();
    }, 50);

    // Le titre suit la saisie ; le message « nom obligatoire » disparaît dès
    // que l'on tape.
    input.addEventListener('input', () => {
      if (!this._editRoutine) return;
      this._editRoutine.name = input.value;
      const titleEl = this._page.querySelector('.page-title');
      if (titleEl) titleEl.textContent = input.value || t('workout.new_routine');
      this._setNameError(null);
    });

    noteInput.addEventListener('input', () => {
      if (this._editRoutine) this._editRoutine.note = noteInput.value;
    });
  }

  _buildEditorExerciseList() {
    const entries = this._editRoutine?.exercises ?? [];
    if (entries.length === 0) {
      return `<p class="editor-exercise-list__empty">${t('workout.no_exercises')}</p>`;
    }
    const last = entries.length - 1;
    const groups = supersetGroups(entries);
    return entries.map((entry, idx) => {
      const info = this._entryInfo(entry);
      const name = escapeHtml(info.name);
      const icon = this._entryIconHtml(entry, info, 'editor-exercise-item__icon');
      const ss = groups[idx];
      const label = `
        <span class="editor-exercise-item__name">
          ${this._supersetTagHtml(ss)}
          <span class="editor-exercise-item__label">${name}</span>
          ${this._archivedBadgeHtml(info)}
        </span>`;
      // Maillon vers l'exercice suivant : les enchaîner en super-série
      const linked = isLinkedToNext(entries, idx);
      const linkBtn = idx < last ? `
            <button type="button" class="btn btn--icon editor-exercise-item__link${linked ? ' editor-exercise-item__link--on' : ''}"
                    data-action="toggle-superset" data-idx="${idx}" aria-pressed="${linked}"
                    aria-label="${escapeHtml(t('workout.superset_toggle', { name: info.name }))}">
              <i class="fa-solid fa-link" aria-hidden="true"></i>
            </button>` : '';

      // Exercice supprimé : plus de séries à régler, la ligne ne sert qu'à
      // être vue, déplacée ou retirée.
      const main = info.missing
        ? `<div class="editor-exercise-item__main">
             ${icon}
             <span class="editor-exercise-item__body">
               ${label}
               <span class="editor-exercise-item__sets">${escapeHtml(t('workout.exercise_deleted_hint'))}</span>
             </span>
           </div>`
        : `<button type="button" class="editor-exercise-item__main" data-action="open-sets-editor" data-idx="${idx}">
             ${icon}
             <span class="editor-exercise-item__body">
               ${label}
               <span class="editor-exercise-item__sets editor-exercise-item__sets--link">
                 ${escapeHtml(this._setsLabel(entry))}
                 <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
               </span>
             </span>
           </button>`;

      return `
        <div class="editor-exercise-item${info.missing ? ' editor-exercise-item--missing' : ''}${ss ? ' editor-exercise-item--superset' : ''}" data-idx="${idx}">
          ${main}
          <div class="editor-exercise-item__actions">
            ${linkBtn}
            <button type="button" class="btn btn--icon editor-exercise-item__move editor-exercise-item__move--up"
                    data-action="move-exercise-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''}
                    aria-label="${escapeHtml(t('workout.move_up', { name: info.name }))}">
              <i class="fa-solid fa-arrow-down" aria-hidden="true"></i>
            </button>
            <button type="button" class="btn btn--icon editor-exercise-item__move"
                    data-action="move-exercise-down" data-idx="${idx}" ${idx === last ? 'disabled' : ''}
                    aria-label="${escapeHtml(t('workout.move_down', { name: info.name }))}">
              <i class="fa-solid fa-arrow-down" aria-hidden="true"></i>
            </button>
            <button type="button" class="btn btn--icon editor-exercise-item__delete"
                    data-action="remove-exercise" data-idx="${idx}"
                    aria-label="${escapeHtml(t('workout.remove_exercise', { name: info.name }))}">
              <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
          </div>
        </div>`;
    }).join('');
  }

  _reRenderEditorList() {
    const listEl = this._page?.querySelector('#wk-exercise-list');
    if (listEl && this._editRoutine) listEl.innerHTML = this._buildEditorExerciseList();
  }

  /** Affiche (ou efface, avec null) le message d'erreur sous le nom. */
  _setNameError(message) {
    const input = this._page?.querySelector('#wk-name-input');
    const errorEl = this._page?.querySelector('#wk-name-error');
    if (!input || !errorEl) return;
    errorEl.textContent = message ?? '';
    errorEl.hidden = !message;
    input.classList.toggle('routine-editor__name-input--invalid', !!message);
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  // -------------------------------------------------------------------------
  // Éditeur : exercices (ajout, ordre)
  // -------------------------------------------------------------------------

  _openExercisePicker() {
    openExercisePicker({
      // Liste complète : le sélecteur écarte lui-même les exercices archivés.
      exercises: this._exercises,
      onPick: (exercise) => {
        if (!this._editRoutine) return;
        this._editRoutine.exercises.push({
          exerciseId: exercise.id,
          sets: [{ type: 'normal', reps: 0, weight: 0 }],
          note: '',
        });
        this._reRenderEditorList();
      },
    });
  }

  /** Échange l'exercice `idx` avec son voisin (`delta` = -1 ou +1). */
  _moveExercise(idx, delta) {
    const list = this._editRoutine?.exercises;
    const to = idx + delta;
    if (!list || idx < 0 || idx >= list.length || to < 0 || to >= list.length) return;
    [list[idx], list[to]] = [list[to], list[idx]];
    // Un exercice sorti d'une super-série par le déplacement la quitte
    normalizeSupersets(list, uid);
    this._reRenderEditorList();

    // Le focus suit la ligne déplacée (plusieurs crans d'affilée au clavier) ;
    // en bout de liste le bouton est désactivé, on prend l'autre sens.
    const row = this._page.querySelector(`.editor-exercise-item[data-idx="${to}"]`);
    const same = row?.querySelector(`[data-action="move-exercise-${delta < 0 ? 'up' : 'down'}"]`);
    const other = row?.querySelector(`[data-action="move-exercise-${delta < 0 ? 'down' : 'up'}"]`);
    (same && !same.disabled ? same : other)?.focus({ preventScroll: true });
  }

  // -------------------------------------------------------------------------
  // Sets editor modal (bottom sheet)
  // -------------------------------------------------------------------------

  _openSetsEditor(exIdx) {
    const exEntry = this._editRoutine?.exercises[exIdx];
    if (!exEntry) return;
    const info = this._entryInfo(exEntry);
    if (info.missing) return;
    if (!Array.isArray(exEntry.sets)) exEntry.sets = [];
    const sets = exEntry.sets;
    // Colonnes selon la catégorie de l'exercice, comme sur l'écran de séance :
    // KG / +KG / −KG et RÉPS, RÉPS seules, DURÉE (mm:ss), ou KM et DURÉE.
    const columns = setColumns(info.exercise?.category);

    /** Numéro affiché d'une série : son rang parmi les séries, minuteurs exclus. */
    const setNumber = (si) => sets.slice(0, si + 1).filter(s => s.type !== 'timer').length;

    const typeLabel = (set, si) => setTypeAbbr(set.type) || String(setNumber(si));

    const typeClass = (set) => `type-${setTypeAbbr(set.type) ? set.type : 'normal'}`;

    const renderSetRow = (set, si) => {
      if (set.type === 'timer') {
        return `
        <div class="sets-editor__set-row sets-editor__set-row--timer" data-si="${si}">
          <span class="sets-editor__timer-icon" aria-hidden="true"><i class="fa-regular fa-stopwatch fa-lg"></i></span>
          <input
            class="sets-editor__input input"
            type="number"
            min="1"
            step="1"
            inputmode="numeric"
            value="${escapeHtml(set.duration ?? this._restDefault)}"
            placeholder="${this._restDefault}"
            aria-label="${escapeHtml(t('workout.timer_duration'))}"
            data-field="duration"
            data-si="${si}"
          >
          <span class="sets-editor__timer-unit">${escapeHtml(t('workout.seconds_short'))}</span>
          <button type="button" class="btn btn--icon sets-editor__remove" data-action="remove-set" data-si="${si}" aria-label="${escapeHtml(t('workout.delete_timer'))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>`;
      }
      const n = setNumber(si);
      const label = typeLabel(set, si);
      // Champs texte, comme l'écran de séance : séparateur décimal de la
      // langue, répétitions en chiffres seuls, durée « mm:ss » remplie par la
      // droite pendant la frappe (voir onInput et la sortie du champ).
      const inputsHtml = columns.map((col) => {
        const common = `class="sets-editor__input input" autocomplete="off" placeholder="—"
            value="${escapeHtml(fieldText(col.field, set[col.field]))}"
            aria-label="${escapeHtml(col.aria(label))}"
            data-field="${col.field}" data-si="${si}"`;
        if (col.kind === 'duration') return `<input type="text" inputmode="numeric" maxlength="9" ${common}>`;
        if (col.kind === 'integer') return `<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" ${common}>`;
        return `<input type="text" inputmode="decimal" maxlength="8" ${common}>`;
      }).join('');
      // Série à durée (positive, négative…) : ses durées sous la lettre
      const tempoText = formatTempoShort(set);
      return `
        <div class="sets-editor__set-row" data-si="${si}">
          <button type="button" class="sets-editor__set-type ${typeClass(set)}${tempoText ? ' sets-editor__set-type--tempo' : ''}" data-action="show-set-type-picker" data-si="${si}"
                  aria-haspopup="menu" aria-label="${escapeHtml(t('workout.set_type_of', { n }))}">
            <span class="sets-editor__set-type-letter">${escapeHtml(label)}</span>${tempoText ? `<span class="sets-editor__set-tempo">${escapeHtml(tempoText)}</span>` : ''}
          </button>
          ${inputsHtml}
          <button type="button" class="btn btn--icon sets-editor__remove" data-action="remove-set" data-si="${si}" aria-label="${escapeHtml(t('session.delete_set'))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>`;
    };

    const rowsHtml = () => sets.map(renderSetRow).join('');

    const { el } = openModal(`
      <div class="modal sets-editor" role="dialog" aria-modal="true" aria-label="${escapeHtml(info.name)}">
        <div class="modal__handle"></div>
        <div class="sets-editor__header">
          <span class="sets-editor__title">${escapeHtml(info.name)}</span>
          <button type="button" class="btn btn--icon sets-editor__close" data-action="close-sets-editor" aria-label="${escapeHtml(t('action.close'))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
        <div class="sets-editor__body">
          <div class="sets-editor__cols-header">
            <span class="sets-editor__col-side">${t('session.col_set')}</span>
            ${columns.map(col => `<span class="sets-editor__col-value">${escapeHtml(col.label)}</span>`).join('')}
            <span class="sets-editor__col-side"></span>
          </div>
          <div id="wk-sets-rows">${rowsHtml()}</div>
          <button type="button" class="sets-editor__add" data-action="add-set">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            ${t('session.add_series')}
          </button>
        </div>
      </div>`, {
      // Toute fermeture (backdrop, bouton ✗, Escape, retour) resynchronise la
      // liste de l'éditeur
      onClose: () => {
        this._setTypeMenu?.close();
        this._reRenderEditorList();
      },
      onInput: (e) => {
        const field = e.target.dataset.field;
        const si = parseInt(e.target.dataset.si, 10);
        if (!field || isNaN(si) || !sets[si]) return;
        const set = sets[si];
        // Ligne de minuteur : sa durée de repos, en secondes. Champ vidé : la
        // durée par défaut (celle qu'annonce le champ vide).
        if (set.type === 'timer') {
          const val = parseFloat(e.target.value) || 0;
          if (field === 'duration') set.duration = val >= 1 ? Math.round(val) : this._restDefault;
          return;
        }
        if (!SET_FIELDS.includes(field)) return;
        if (field === 'duration') {
          // Les chiffres tapés se rangent par la droite : 1, 3, 0 → 1:30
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
        // Poids et répétitions toujours présents (forme historique d'une série
        // de routine) ; durée et distance seulement quand elles sont fixées.
        if (val > 0 || field === 'weight' || field === 'reps') set[field] = val;
        else delete set[field];
      },
      onClick: (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;
        const action = target.dataset.action;
        const si = parseInt(target.dataset.si, 10);

        if (action === 'close-sets-editor') {
          closeModal();
          return;
        }
        if (action === 'add-set') {
          // La nouvelle série reprend les valeurs de la précédente (tous les
          // champs : une durée ou une distance se recopie aussi).
          const lastSet = [...sets].reverse().find(s => s.type !== 'timer');
          const added = { type: 'normal', reps: 0, weight: 0 };
          for (const field of SET_FIELDS) {
            if (fieldValue(lastSet, field) > 0) added[field] = fieldValue(lastSet, field);
          }
          sets.push(added);
          refreshRows();
          return;
        }
        if (action === 'remove-set' && sets[si]) {
          sets.splice(si, 1);
          refreshRows();
          return;
        }
        if (action === 'show-set-type-picker' && sets[si]) {
          showSetTypeMenu(target, si);
          return;
        }
      },
    });
    if (!el) return;

    // Sortie d'un champ de durée : « 0:90 » tapé devient « 1:30 ». Écouteur
    // posé sur la feuille (détruite à la fermeture), pas sur l'overlay partagé.
    el.querySelector('.sets-editor')?.addEventListener('focusout', (e) => {
      const input = e.target;
      if (input?.dataset?.field !== 'duration' || !input.classList.contains('sets-editor__input')) return;
      if (sets[Number(input.dataset.si)]?.type === 'timer') return;
      const shown = formatFieldValue('duration', durationFromDigits(input.value));
      if (input.value !== shown) input.value = shown;
    });

    // Seules les lignes sont redessinées : la feuille ne rejoue pas son
    // animation d'ouverture et garde son défilement.
    const refreshRows = () => {
      const rowsEl = el.querySelector('#wk-sets-rows');
      if (rowsEl) rowsEl.innerHTML = rowsHtml();
    };

    // Menu partagé : il se pose au-dessus de la modale (l'ancien popup maison
    // s'ouvrait derrière elle, invisible).
    // Durées d'une série à durée, appliquées à chaque appui sur − / +
    const editTempo = (si) => {
      const set = sets[si];
      const anchor = el.querySelector(`.sets-editor__set-type[data-si="${si}"]`);
      if (!set || !anchor) return;
      this._setTypeMenu = openTempoEditor(anchor, {
        type: set.type,
        tempo: set.tempo,
        onChange: (tempo) => {
          if (sets[si] !== set || !isTempoType(set.type)) return;
          set.tempo = tempo;
          refreshRows();
        },
      });
    };

    const showSetTypeMenu = (btn, si) => {
      this._setTypeMenu = openSetTypeMenu(btn, {
        setNumber: setNumber(si),
        current: sets[si].type || 'normal',
        tempo: sets[si].tempo,
        onType: (type) => {
          const set = sets[si];
          if (!set) return;
          const wasType = set.type;
          // Durées proposées : celles de la série du même type la plus proche au-dessus
          applySetType(set, type, sets.slice(0, si).reverse());
          refreshRows();
          // Nouveau type à durée : on règle aussitôt ses durées
          if (isTempoType(type) && type !== wasType) editTempo(si);
        },
        onTempo: () => editTempo(si),
        onAddTimer: () => {
          if (!sets[si]) return;
          if (sets[si + 1]?.type === 'timer') {
            showToast(t('workout.timer_exists'), 'info');
            return;
          }
          sets.splice(si + 1, 0, { type: 'timer', duration: this._restDefault, reps: 0, weight: 0 });
          refreshRows();
        },
      });
    };
  }

  // -------------------------------------------------------------------------
  // Saisie d'un texte (nom de dossier, renommage, import)
  // -------------------------------------------------------------------------

  /**
   * Feuille de saisie d'un texte. dialog.js n'en propose pas ; celle-ci en
   * reprend les classes pour avoir la même allure.
   *
   * @param {object} opts
   * @param {string} opts.title
   * @param {string} [opts.message]
   * @param {string} [opts.value]
   * @param {string} [opts.placeholder]
   * @param {string} [opts.label]        - nom accessible du champ (défaut : le titre)
   * @param {string} [opts.confirmLabel]
   * @param {boolean} [opts.multiline]   - zone de texte (Entrée passe à la ligne)
   * @param {number} [opts.maxLength]
   * @param {(value: string) => string|null} [opts.validate] - message d'erreur, ou null si la valeur convient
   * @returns {Promise<string|null>} la valeur (sans espaces autour), ou null si la feuille est fermée
   */
  _promptText({ title, message, value = '', placeholder = '', label, confirmLabel, multiline = false, maxLength, validate }) {
    return new Promise((resolve) => {
      let result = null;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve(result);
      };

      const attrs = `
        class="input routine-prompt__input" id="wk-prompt-input"
        placeholder="${escapeHtml(placeholder)}" aria-label="${escapeHtml(label ?? title)}"
        aria-describedby="wk-prompt-error" autocomplete="off" autocorrect="off" spellcheck="false"
        ${maxLength ? `maxlength="${maxLength}"` : ''}`;
      const field = multiline
        ? `<textarea ${attrs} rows="9">${escapeHtml(value)}</textarea>`
        : `<input type="text" ${attrs} value="${escapeHtml(value)}" enterkeyhint="done">`;

      const { el } = openModal(`
        <div class="modal dialog routine-prompt" role="dialog" aria-modal="true" aria-labelledby="wk-prompt-title">
          <h2 class="dialog__title" id="wk-prompt-title">${escapeHtml(title)}</h2>
          ${message ? `<p class="dialog__message">${escapeHtml(message)}</p>` : ''}
          ${field}
          <p class="routine-prompt__error" id="wk-prompt-error" role="alert" hidden></p>
          <div class="dialog__actions">
            <button type="button" class="btn dialog__btn dialog__btn--cancel" data-prompt="cancel">
              ${escapeHtml(t('action.cancel'))}
            </button>
            <button type="button" class="btn btn--primary dialog__btn" data-prompt="confirm">
              ${escapeHtml(confirmLabel ?? t('action.ok'))}
            </button>
          </div>
        </div>`, {
        onClick: (e) => {
          const btn = e.target.closest('[data-prompt]');
          if (!btn) return;
          if (btn.dataset.prompt === 'confirm') submit();
          else closeModal();
        },
        onInput: () => setError(null),
        onClose: finish,
        onReplace: finish,
      });
      if (!el) {
        finish();
        return;
      }

      const input = el.querySelector('#wk-prompt-input');
      const errorEl = el.querySelector('#wk-prompt-error');

      const setError = (text) => {
        errorEl.textContent = text ?? '';
        errorEl.hidden = !text;
        input.classList.toggle('routine-prompt__input--invalid', !!text);
      };

      const submit = () => {
        const val = input.value.trim();
        const error = validate ? validate(val) : null;
        if (error) {
          setError(error);
          input.focus();
          return;
        }
        result = val;
        closeModal(); // → onClose → finish
      };

      if (!multiline) {
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          }
        });
      }

      // Après l'animation d'ouverture ; le texte existant est sélectionné
      // (renommer = le plus souvent tout remplacer).
      setTimeout(() => {
        if (!input.isConnected) return;
        input.focus({ preventScroll: true });
        if (!multiline) input.select();
      }, 60);
    });
  }

  // -------------------------------------------------------------------------
  // Menus
  // -------------------------------------------------------------------------

  /** Menu d'une routine (bouton « ⋮ » ou appui long). */
  async _openRoutineMenu(id) {
    const routine = this._findRoutine(id);
    if (!routine) return;
    if (routine.isExample) {
      await this._openExampleMenu(routine);
      return;
    }

    // Monter / descendre : seulement dans la liste rangée par dossier (pas
    // dans le détail, ni dans des résultats de recherche qui mêlent les dossiers).
    const inFolderList = this._view === 'list' && !(this._searchOpen && this._searchQuery.trim());
    const siblings = this._routinesOf(this._folderKeyOf(routine));
    const pos = siblings.findIndex(r => r.id === id);

    const choices = [
      { value: 'edit',   label: t('workout.edit_routine'),   icon: 'fa-solid fa-pen' },
      { value: 'rename', label: t('workout.rename_routine'), icon: 'fa-solid fa-pen' },
      { value: 'move',   label: t('workout.move_to_folder'), icon: 'fa-solid fa-right-left' },
    ];
    if (inFolderList && pos > 0) {
      choices.push({ value: 'up', label: t('workout.move_routine_up'), icon: 'fa-solid fa-arrow-down wk-flip' });
    }
    if (inFolderList && pos >= 0 && pos < siblings.length - 1) {
      choices.push({ value: 'down', label: t('workout.move_routine_down'), icon: 'fa-solid fa-arrow-down' });
    }
    choices.push(
      { value: 'duplicate', label: t('workout.duplicate_routine'), icon: 'fa-solid fa-copy' },
      { value: 'share',     label: t('workout.share_routine'),     icon: 'fa-solid fa-arrow-up-from-bracket' },
      { value: 'archive',   label: t('workout.archive_routine'),   icon: 'fa-solid fa-box-archive' },
      { value: 'delete',    label: t('workout.delete_routine'),    icon: 'fa-solid fa-trash', danger: true },
    );

    const choice = await choiceDialog({ title: routine.name, choices });
    if (!choice || this._destroyed || this._view === 'edit') return;

    // La liste a pu être rechargée pendant que le menu était ouvert
    const current = this._routines.find(r => r.id === id);
    if (!current) return;

    switch (choice) {
      case 'edit':      this._showEdit(current); break;
      case 'rename':    await this._renameRoutine(current); break;
      case 'move':      await this._chooseFolderFor(current); break;
      case 'up':        await this._moveRoutine(current, -1); break;
      case 'down':      await this._moveRoutine(current, 1); break;
      case 'duplicate': await this._duplicateRoutine(current); break;
      case 'share':     await this._shareRoutine(current); break;
      case 'archive':   await this._setArchived(current, true); break;
      case 'delete':    await this._confirmDeleteRoutine(current); break;
    }
  }

  async _openExampleMenu(example) {
    const choice = await choiceDialog({
      title: example.name,
      message: t('workout.example_menu_hint'),
      choices: [
        { value: 'start', label: t('workout.example_start'), icon: 'fa-solid fa-bolt' },
        { value: 'copy',  label: t('workout.example_copy'),  icon: 'fa-solid fa-copy' },
        { value: 'share', label: t('workout.share_routine'), icon: 'fa-solid fa-arrow-up-from-bracket' },
        { value: 'hide',  label: t('workout.example_hide'),  icon: 'fa-solid fa-xmark' },
      ],
    });
    if (!choice || this._destroyed || this._view === 'edit') return;

    if (choice === 'start') this._startRoutine(example);
    else if (choice === 'copy') await this._copyExample(example);
    else if (choice === 'share') await this._shareRoutine(example);
    else if (choice === 'hide') await this._hideExample(example);
  }

  /** Menu « ⋮ » de la barre « Routines » : import, archives, exemples. */
  async _openListMenu() {
    const archivedCount = this._archivedRoutines().length;
    const examplesShown = this._visibleExamples().length > 0;
    const someHidden = this._org.examplesHidden || this._org.hiddenExamples.length > 0;

    const choices = [
      { value: 'import',   label: t('workout.import_routine'), icon: 'fa-solid fa-file-import' },
      { value: 'archives', label: t('workout.show_archives', { n: archivedCount }), icon: 'fa-solid fa-box-archive' },
    ];
    if (someHidden) {
      choices.push({ value: 'show-examples', label: t('workout.examples_show'), icon: 'fa-solid fa-rotate-right' });
    }
    if (examplesShown) {
      choices.push({ value: 'hide-examples', label: t('workout.examples_hide'), icon: 'fa-solid fa-xmark' });
    }

    const choice = await choiceDialog({ title: t('workout.routines_title'), choices });
    if (!choice || this._destroyed || this._view !== 'list') return;

    if (choice === 'import') await this._importRoutine();
    else if (choice === 'archives') this._showArchives();
    else if (choice === 'show-examples') await this._setExamplesHidden(false);
    else if (choice === 'hide-examples') await this._setExamplesHidden(true);
  }

  async _openExamplesMenu() {
    const choice = await choiceDialog({
      title: t('workout.examples_title'),
      message: t('workout.examples_hide_hint'),
      choices: [{ value: 'hide', label: t('workout.examples_hide'), icon: 'fa-solid fa-xmark' }],
    });
    if (choice === 'hide' && !this._destroyed) await this._setExamplesHidden(true);
  }

  async _openFolderMenu(folderId) {
    const idx = this._org.folders.findIndex(f => f.id === folderId);
    if (idx < 0) return;
    const folder = this._org.folders[idx];

    const choices = [
      { value: 'new',    label: t('workout.folder_new_routine'), icon: 'fa-solid fa-plus' },
      { value: 'rename', label: t('workout.folder_rename'),      icon: 'fa-solid fa-pen' },
    ];
    if (idx > 0) {
      choices.push({ value: 'up', label: t('workout.folder_move_up'), icon: 'fa-solid fa-arrow-down wk-flip' });
    }
    if (idx < this._org.folders.length - 1) {
      choices.push({ value: 'down', label: t('workout.folder_move_down'), icon: 'fa-solid fa-arrow-down' });
    }
    choices.push({ value: 'delete', label: t('workout.folder_delete'), icon: 'fa-solid fa-trash', danger: true });

    const choice = await choiceDialog({ title: folder.name, choices });
    if (!choice || this._destroyed || this._view !== 'list') return;

    if (choice === 'new') this._showEdit(null, { folderId });
    else if (choice === 'rename') await this._renameFolder(folderId);
    else if (choice === 'up' || choice === 'down') await this._moveFolder(folderId, choice === 'up' ? -1 : 1);
    else if (choice === 'delete') await this._deleteFolder(folderId);
  }

  // -------------------------------------------------------------------------
  // Dossiers
  // -------------------------------------------------------------------------

  _validateFolderName(name) {
    return name ? null : t('workout.folder_name_required');
  }

  /** Demande un nom et crée le dossier (en fin de liste). @returns {Promise<string|null>} son id */
  async _createFolder() {
    const name = await this._promptText({
      title: t('workout.new_folder'),
      placeholder: t('workout.folder_name_ph'),
      label: t('workout.folder_name'),
      confirmLabel: t('action.create'),
      maxLength: FOLDER_NAME_MAX,
      validate: (v) => this._validateFolderName(v),
    });
    if (!name || this._destroyed) return null;
    const id = uid();
    const ok = await this._saveOrg((org) => { org.folders.push({ id, name, collapsed: false }); });
    return ok ? id : null;
  }

  async _renameFolder(folderId) {
    const folder = this._org.folders.find(f => f.id === folderId);
    if (!folder) return;
    const name = await this._promptText({
      title: t('workout.folder_rename'),
      value: folder.name,
      label: t('workout.folder_name'),
      confirmLabel: t('action.save'),
      maxLength: FOLDER_NAME_MAX,
      validate: (v) => this._validateFolderName(v),
    });
    if (!name || this._destroyed || name === folder.name) return;
    await this._saveOrg((org) => {
      const target = org.folders.find(f => f.id === folderId);
      if (target) target.name = name;
    });
    this._refreshListBody();
  }

  async _moveFolder(folderId, delta) {
    await this._saveOrg((org) => {
      const from = org.folders.findIndex(f => f.id === folderId);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= org.folders.length) return;
      [org.folders[from], org.folders[to]] = [org.folders[to], org.folders[from]];
    });
    this._refreshListBody();
  }

  /**
   * Supprime un dossier. Ses routines ne sont pas supprimées : elles
   * retournent dans « Mes routines » (archivées comprises, pour qu'une
   * restauration ne pointe pas sur un dossier disparu).
   */
  async _deleteFolder(folderId) {
    const folder = this._org.folders.find(f => f.id === folderId);
    if (!folder) return;
    const count = this._routinesOf(folderId).length;
    const ok = await confirmDialog({
      title: t('workout.folder_delete_confirm', { name: folder.name }),
      message: count > 0 ? tn('workout.folder_delete_sub', count) : t('workout.folder_delete_sub_empty'),
      confirmLabel: t('action.delete'),
      danger: true,
    });
    if (!ok || this._destroyed) return;

    const members = this._routines.filter(r => r.folderId === folderId);
    if (!(await this._patchRoutines(members.map(r => [r.id, { folderId: undefined, order: undefined }])))) return;
    if (!(await this._saveOrg((org) => { org.folders = org.folders.filter(f => f.id !== folderId); }))) return;
    showToast(t('workout.folder_deleted'));
    this._refreshListBody();
  }

  /** Replie ou déplie une section ; l'état est retenu dans le profil. */
  _toggleFolder(key) {
    const flip = (org) => {
      if (key === ROOT) org.rootCollapsed = !org.rootCollapsed;
      else if (key === EXAMPLES) org.examplesCollapsed = !org.examplesCollapsed;
      else {
        const folder = org.folders.find(f => f.id === key);
        if (folder) folder.collapsed = !folder.collapsed;
      }
    };
    // Affichage immédiat, enregistrement derrière
    flip(this._org);
    this._refreshListBody();
    this._page.querySelector(`.routine-folder__toggle[data-folder="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    this._saveOrg(flip);
  }

  /** « Déplacer vers un dossier » : chemin visible, sans glisser-déposer. */
  async _chooseFolderFor(routine) {
    const currentKey = this._folderKeyOf(routine);
    const choices = [
      { key: ROOT, name: t('workout.my_routines') },
      ...this._org.folders.map(f => ({ key: f.id, name: f.name })),
    ]
      .filter(s => s.key !== currentKey)
      .map(s => ({ value: s.key, label: s.name, icon: 'fa-solid fa-chevron-right' }));
    choices.push({ value: '__new__', label: t('workout.move_new_folder'), icon: 'fa-solid fa-plus' });

    let target = await choiceDialog({
      title: t('workout.move_to_folder'),
      message: t('workout.move_current', { name: routine.name, folder: this._folderName(currentKey) }),
      choices,
    });
    if (!target || this._destroyed) return;

    if (target === '__new__') {
      target = await this._createFolder();
      if (!target || this._destroyed) return;
    }

    // Rang manuel abandonné : il n'avait de sens que dans l'ancien dossier.
    // La routine prend sa place « par dernière utilisation » dans le nouveau.
    const ok = await this._patchRoutines([[routine.id, {
      folderId: target === ROOT ? undefined : target,
      order: undefined,
    }]]);
    if (!ok || this._destroyed) return;

    // Un dossier replié cacherait la routine qu'on vient d'y ranger
    if (target !== ROOT && this._org.folders.find(f => f.id === target)?.collapsed) {
      await this._saveOrg((org) => {
        const folder = org.folders.find(f => f.id === target);
        if (folder) folder.collapsed = false;
      });
    }
    showToast(t('workout.moved_to', { folder: this._folderName(target) }));
    this._refreshListBody();
  }

  /**
   * Monte ou descend une routine d'un cran dans son dossier. Tout le dossier
   * reçoit alors un rang explicite : l'ordre affiché devient l'ordre retenu.
   */
  async _moveRoutine(routine, delta) {
    const list = this._routinesOf(this._folderKeyOf(routine));
    const from = list.findIndex(r => r.id === routine.id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];

    const patches = list
      .map((r, i) => [r, i])
      .filter(([r, i]) => r.order !== i)
      .map(([r, i]) => [r.id, { order: i }]);
    if (!(await this._patchRoutines(patches)) || this._destroyed) return;
    this._refreshListBody();
    // Le focus suit la carte : plusieurs crans d'affilée sans la rechercher
    this._page.querySelector(`.routine-card[data-id="${CSS.escape(routine.id)}"] .routine-card__menu`)
      ?.focus({ preventScroll: true });
  }

  // -------------------------------------------------------------------------
  // Routines d'exemple
  // -------------------------------------------------------------------------

  async _copyExample(example) {
    const now = Date.now();
    const copy = {
      id: uid(),
      name: example.name,
      note: example.note ?? '',
      exercises: JSON.parse(JSON.stringify(example.exercises)),
      createdAt: now,
      updatedAt: now,
      lastUsedAt: null,
    };
    try {
      await dbPutRoutine(copy);
    } catch (err) {
      console.error('[Entrainement] Copie de l\'exemple impossible :', err);
      showToast(t('state.error'), 'error');
      return;
    }
    this._routines.push(copy);
    showToast(t('workout.example_copied'));
    if (this._destroyed) return;
    // Depuis le détail de l'exemple : retour à la liste, où se trouve la copie
    if (this._view === 'detail') {
      this._detailLayer?.release();
      this._showList();
    } else {
      this._refreshListBody();
    }
  }

  async _hideExample(example) {
    const ok = await this._saveOrg((org) => {
      if (!org.hiddenExamples.includes(example.id)) org.hiddenExamples.push(example.id);
    });
    if (!ok || this._destroyed) return;
    showToast(t('workout.example_hidden'));
    if (this._view === 'detail') {
      this._detailLayer?.release();
      this._showList();
    } else {
      this._refreshListBody();
    }
  }

  /** Masque toutes les routines d'exemple, ou les fait toutes revenir. */
  async _setExamplesHidden(hidden) {
    const ok = await this._saveOrg((org) => {
      org.examplesHidden = hidden;
      if (!hidden) {
        org.hiddenExamples = [];
        org.examplesCollapsed = false;
      }
    });
    if (!ok || this._destroyed) return;
    showToast(t(hidden ? 'workout.examples_hidden_toast' : 'workout.examples_shown_toast'), 'info');
    this._refreshListBody();
  }

  // -------------------------------------------------------------------------
  // Partage et import en texte
  // -------------------------------------------------------------------------

  /**
   * Partage la routine en texte : feuille de partage du système si elle
   * existe, sinon presse-papiers, sinon le texte est montré pour être copié
   * à la main.
   */
  async _shareRoutine(routine) {
    const text = routineToText(
      routine,
      (exerciseId) => this._exerciseById.get(exerciseId)?.name ?? null,
      (exerciseId) => this._exerciseById.get(exerciseId)?.category,
    );

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: routine.name, text });
        return;
      } catch (err) {
        // Feuille de partage refermée par l'utilisateur : rien d'autre à faire
        if (err?.name === 'AbortError') return;
        // Autre échec (partage refusé par le système) : on tente la copie
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      showToast(t('workout.share_copied'));
    } catch {
      if (this._destroyed) return;
      await this._promptText({
        title: t('workout.share_manual_title'),
        message: t('workout.share_manual_sub'),
        value: text,
        label: t('workout.share_routine'),
        confirmLabel: t('action.close'),
        multiline: true,
      });
    }
  }

  /**
   * Crée une routine à partir d'un texte de partage collé par l'utilisateur.
   * @param {string} [prefill] - texte déjà dans le champ (reçu par « Partager
   *   vers Gros Monsieur ») ; l'utilisateur le relit et valide
   */
  async _importRoutine(prefill = '') {
    // Exercices du catalogue par nom, sans accents ni casse ; à nom égal, un
    // exercice actif l'emporte sur un archivé.
    const byName = new Map();
    for (const ex of this._exercises) {
      const key = normalize(String(ex.name ?? '').trim());
      if (!key) continue;
      const known = byName.get(key);
      if (!known || (known.isArchived && !ex.isArchived)) byName.set(key, ex);
    }
    const resolve = (parsed) => {
      const found = [];
      const unknown = [];
      for (const ex of parsed.exercises) {
        const match = byName.get(normalize(ex.name));
        if (match) found.push({ exerciseId: match.id, sets: ex.sets, note: ex.note });
        else unknown.push(ex.name);
      }
      return { found, unknown };
    };

    const text = await this._promptText({
      title: t('workout.import_routine'),
      message: t('workout.import_hint'),
      value: prefill,
      placeholder: t('workout.import_ph'),
      label: t('workout.import_label'),
      confirmLabel: t('action.import'),
      multiline: true,
      validate: (value) => {
        const parsed = parseRoutineText(value, this._restDefault);
        if (!parsed) return t('workout.import_invalid');
        if (resolve(parsed).found.length === 0) return t('workout.import_no_match');
        return null;
      },
    });
    if (!text || this._destroyed) return;

    const parsed = parseRoutineText(text, this._restDefault);
    if (!parsed) return;
    const { found, unknown } = resolve(parsed);
    const now = Date.now();
    const routine = {
      id: uid(),
      name: parsed.name,
      note: parsed.note,
      exercises: found,
      createdAt: now,
      updatedAt: now,
      lastUsedAt: null,
    };
    try {
      await dbPutRoutine(routine);
    } catch (err) {
      console.error('[Entrainement] Import de la routine impossible :', err);
      showToast(t('state.error'), 'error');
      return;
    }
    this._routines.push(routine);
    if (this._destroyed) return;
    // « Mes routines » dépliée : la routine importée doit se voir
    if (this._org.rootCollapsed) await this._saveOrg((org) => { org.rootCollapsed = false; });
    this._refreshListBody();

    if (unknown.length > 0) {
      await alertDialog({
        title: t('workout.import_partial_title', { name: routine.name }),
        message: `${tn('workout.import_partial', unknown.length)}\n${unknown.map(n => `• ${n}`).join('\n')}`,
      });
    } else {
      showToast(t('workout.imported', { name: routine.name }));
    }
  }

  // -------------------------------------------------------------------------
  // Navigation helpers
  // -------------------------------------------------------------------------

  _showList() {
    this._view = 'list';
    this._selectedRoutine = null;
    this._detailLayer = null;
    this._archivesLayer = null;
    this._renderList();
    this.container.scrollTop = this._listScroll;
    animateViewIn(this._page, 'back');
  }

  _showDetail(routine) {
    if (this._view === 'list') this._listScroll = this.container.scrollTop;
    this._view = 'detail';
    this._selectedRoutine = routine;
    // « Retour » et la flèche de l'en-tête passent par le même chemin
    this._detailLayer = openPageLayer(() => this._showList());
    this._renderDetail(routine);
    this.container.scrollTop = 0;
    animateViewIn(this._page, 'forward');
  }

  /**
   * @param {object|null} routine - routine à modifier, ou null pour une nouvelle
   * @param {{ folderId?: string }} [opts] - dossier d'une nouvelle routine
   */
  _showEdit(routine = null, { folderId } = {}) {
    if (this._view === 'list') this._listScroll = this.container.scrollTop;
    this._view = 'edit';
    // _selectedRoutine et la couche du détail restent en place : quitter
    // l'éditeur ouvert depuis le détail y revient.
    this._editRoutine = routine
      ? JSON.parse(JSON.stringify(routine))
      : { id: uid(), name: '', note: '', exercises: [], createdAt: Date.now(), updatedAt: Date.now(), lastUsedAt: null };
    if (!routine && folderId) this._editRoutine.folderId = folderId;
    if (!Array.isArray(this._editRoutine.exercises)) this._editRoutine.exercises = [];
    this._editBaseline = this._editSnapshot();
    this._editLayer = openPageLayer(() => this._onEditBack());
    this._renderEdit();
    this.container.scrollTop = 0;
    animateViewIn(this._page, 'forward');
  }

  /** Ce qui compte comme « contenu » de la routine en cours d'édition. */
  _editSnapshot() {
    const r = this._editRoutine;
    return JSON.stringify([String(r.name ?? '').trim(), r.exercises, String(r.note ?? '').trim()]);
  }

  _isDirty() {
    return this._view === 'edit' && !!this._editRoutine && this._editSnapshot() !== this._editBaseline;
  }

  _confirmDiscard() {
    return confirmDialog({
      title: t('workout.discard_title'),
      message: t('workout.discard_message'),
      confirmLabel: t('workout.discard_confirm'),
      cancelLabel: t('workout.discard_cancel'),
      danger: true,
    });
  }

  /**
   * « Retour » a dépilé la couche de l'éditeur. S'il reste des modifications,
   * l'éditeur n'est pas quitté pour autant : sa couche est rouverte (le
   * prochain « retour » repassera ici) et la confirmation est demandée.
   */
  _onEditBack() {
    this._editLayer = null;
    if (this._isDirty()) {
      this._editLayer = openPageLayer(() => this._onEditBack());
    }
    this._requestLeaveEdit();
  }

  /** Quitte l'éditeur, après confirmation s'il y a des modifications. */
  async _requestLeaveEdit() {
    if (this._view !== 'edit') return;
    if (this._isDirty() && !(await this._confirmDiscard())) return;
    if (this._destroyed || this._view !== 'edit') return;
    this._leaveEdit();
  }

  /** Ferme l'éditeur sans rien demander : retour au détail s'il est dessous, sinon à la liste. */
  _leaveEdit() {
    this._editLayer?.release();
    this._editLayer = null;
    this._editRoutine = null;
    this._editBaseline = null;

    if (this._detailLayer?.isOpen && this._selectedRoutine) {
      const routine = this._routines.find(r => r.id === this._selectedRoutine.id);
      if (routine) {
        this._view = 'detail';
        this._selectedRoutine = routine;
        this._renderDetail(routine);
        this.container.scrollTop = 0;
        animateViewIn(this._page, 'back');
        return;
      }
    }
    this._detailLayer?.release();
    this._showList();
  }

  // -------------------------------------------------------------------------
  // CRUD helpers
  // -------------------------------------------------------------------------

  async _saveRoutine() {
    if (this._saving || !this._editRoutine) return;
    const nameInput = this._page.querySelector('#wk-name-input');
    const name = (nameInput ? nameInput.value : this._editRoutine.name).trim();
    if (!name) {
      this._setNameError(t('workout.name_required'));
      nameInput?.focus();
      return;
    }

    this._saving = true;
    const routine = this._editRoutine;
    try {
      routine.name = name;
      routine.note = String(routine.note ?? '').trim();
      routine.updatedAt = Date.now();
      await dbPutRoutine(routine);
    } catch (err) {
      console.error('[Entrainement] Enregistrement de la routine impossible :', err);
      showToast(t('state.error'), 'error');
      return;
    } finally {
      this._saving = false;
    }
    if (this._destroyed) return;

    const idx = this._routines.findIndex(r => r.id === routine.id);
    if (idx >= 0) this._routines[idx] = { ...routine };
    else this._routines.push({ ...routine });
    // Court : le message recouvre l'en-tête de la vue où l'on revient
    showToast(t('state.saved'), 'success', { duration: 2000 });
    this._leaveEdit();
  }

  /** Renommer sans passer par l'éditeur. */
  async _renameRoutine(routine) {
    const name = await this._promptText({
      title: t('workout.rename_routine'),
      value: routine.name,
      label: t('workout.routine_name'),
      confirmLabel: t('action.save'),
      maxLength: ROUTINE_NAME_MAX,
      validate: (v) => (v ? null : t('workout.name_required')),
    });
    if (!name || this._destroyed || name === routine.name) return;
    if (!(await this._patchRoutines([[routine.id, { name, updatedAt: Date.now() }]])) || this._destroyed) return;
    showToast(t('workout.renamed'));
    this._refreshCurrentView();
  }

  /** Redessine la vue courante après une modification faite depuis un menu. */
  _refreshCurrentView() {
    if (this._view === 'detail' && this._selectedRoutine) this._renderDetail(this._selectedRoutine);
    else if (this._view === 'archives') this._renderArchives();
    else if (this._view === 'list') this._refreshListBody();
  }

  async _setArchived(routine, archived) {
    // Une routine restaurée reprend sa place « par dernière utilisation »
    const fields = archived ? { archived: true, updatedAt: Date.now() } : { archived: undefined, order: undefined, updatedAt: Date.now() };
    if (!(await this._patchRoutines([[routine.id, fields]])) || this._destroyed) return;
    showToast(t(archived ? 'workout.archived_toast' : 'workout.restored_toast'));
    if (this._view === 'detail') {
      // Le détail affichait cette routine : sa couche part avec elle
      this._detailLayer?.release();
      this._showList();
    } else {
      this._refreshCurrentView();
    }
  }

  async _confirmDeleteRoutine(routine) {
    const ok = await confirmDialog({
      title: t('workout.delete_confirm'),
      message: t('workout.delete_confirm_sub'),
      confirmLabel: t('action.delete'),
      danger: true,
    });
    if (ok && !this._destroyed) await this._deleteRoutine(routine.id);
  }

  async _deleteRoutine(id) {
    await dbDelete('routines', id);
    this._routines = this._routines.filter(r => r.id !== id);
    showToast(t('state.deleted'));
    if (this._view === 'detail') {
      // Le détail affichait cette routine : sa couche part avec elle
      this._detailLayer?.release();
      this._showList();
    } else {
      this._refreshCurrentView();
    }
  }

  async _duplicateRoutine(original) {
    const copy = {
      ...JSON.parse(JSON.stringify(original)),
      id: uid(),
      name: t('workout.copy_name', { name: original.name }),
      lastUsedAt: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    delete copy.archived;
    // Dossier rangé à la main : la copie se place juste après l'original.
    // Sinon elle suit la règle commune (dernière utilisation, puis création).
    if (Number.isFinite(original.order)) copy.order = original.order + 0.5;
    await dbPutRoutine(copy);
    this._routines.push(copy);
    showToast(t('workout.duplicated'));
    // Depuis le détail, on y reste (le message suffit) ; la copie est dans le même dossier.
    if (this._view === 'list' && !this._destroyed) this._refreshListBody();
  }

  // -------------------------------------------------------------------------
  // Event binding
  // -------------------------------------------------------------------------

  _bindGlobalListeners() {
    // ESC : la fermeture des modales est gérée par le composant modal

    // Delegated click handler on the page container
    this._page.addEventListener('click', e => this._onPageClick(e));

    // Long-press on routine cards opens the action menu (raccourci : le
    // bouton « ⋮ » de la carte fait la même chose)
    this._page.addEventListener('pointerdown',  e  => this._onPointerDown(e));
    this._page.addEventListener('pointerup',    ()  => clearTimeout(this._longPressTimer));
    this._page.addEventListener('pointercancel',()  => clearTimeout(this._longPressTimer));
    this._page.addEventListener('pointermove',  e  => this._onPointerMove(e));

    // Séance démarrée, reprise (brouillon rechargé après le premier rendu de
    // la page) ou terminée : la carte « Séance en cours » suit.
    this._onActiveSession = () => {
      if (!this._destroyed && this._view === 'list') this._refreshActiveSessionCard();
    };
    subscribe('activeSession', this._onActiveSession);

    // Changement d'onglet avec un éditeur modifié : le routeur détruirait la
    // page sans prévenir. On intercepte l'appui sur la barre du bas (en
    // capture, avant son propre écouteur) le temps de demander confirmation.
    this._navEl = document.getElementById('bottom-nav');
    this._onNavClick = (e) => {
      if (!this._isDirty()) return;
      const route = e.target.closest?.('.bottom-nav__item')?.dataset.route;
      if (!route) return;
      e.preventDefault();
      e.stopPropagation();
      this._confirmDiscard().then((ok) => {
        if (!ok || this._destroyed) return;
        // Plus rien à perdre : l'éditeur est abandonné, puis on suit l'onglet
        // demandé (navigate attend que l'historique des couches soit stable).
        this._leaveEdit();
        navigate(route);
      });
    };
    this._navEl?.addEventListener('click', this._onNavClick, true);
  }

  _onPointerDown(e) {
    clearTimeout(this._longPressTimer);
    // Nouveau geste : l'appui long précédent est soldé. (Au doigt, aucun clic
    // ne suit un appui long : sans cette remise à zéro, l'appui suivant sur
    // la page serait pris pour son « clic fantôme » et ignoré.)
    this._longPressFired = false;
    this._longPressStart = null;
    const card = e.target.closest('.routine-card, .example-card');
    // Le bouton « ⋮ » ouvre déjà le menu à l'appui simple
    if (!card || e.target.closest('.routine-card__menu, .example-card__menu')) return;
    this._longPressStart = { x: e.clientX, y: e.clientY };
    this._longPressTimer = setTimeout(() => {
      this._longPressFired = true;
      this._openRoutineMenu(card.dataset.id);
    }, 500);
  }

  _onPointerMove(e) {
    // Un doigt posé tremble toujours un peu : seul un vrai déplacement
    // (défilement de la liste) annule l'appui long.
    const start = this._longPressStart;
    if (!start) return;
    if (Math.abs(e.clientX - start.x) > LONG_PRESS_SLOP || Math.abs(e.clientY - start.y) > LONG_PRESS_SLOP) {
      clearTimeout(this._longPressTimer);
      this._longPressStart = null;
    }
  }

  /**
   * @param {string|null} routineId - routine enregistrée, ou null (séance vide)
   * @param {object} [routine] - routine éphémère (exemple), à la place de l'id
   */
  _startSession(routineId, routine) {
    this.container.dispatchEvent(
      new CustomEvent('start-session', {
        bubbles: true,
        detail: routine ? { routine } : { routineId },
      })
    );
  }

  _startRoutine(routine) {
    if (!this._isStartable(routine)) {
      // Le bouton est désactivé dans ce cas ; filet de sécurité
      showToast(t('workout.start_needs_exercise'), 'warning');
      return;
    }
    if (routine.isExample) {
      // Jamais enregistrée : la séance part d'une routine éphémère, sans id
      // (aucune « dernière utilisation » à écrire). Les exercices supprimés
      // du catalogue par l'utilisateur sont laissés de côté.
      this._startSession(null, {
        name: routine.name,
        exercises: JSON.parse(JSON.stringify(
          routine.exercises.filter(entry => this._exerciseById.has(entry.exerciseId)))),
      });
      return;
    }
    this._startSession(routine.id);
  }

  _openSearch() {
    this._searchOpen = true;
    const bar = this._page.querySelector('#wk-search');
    if (bar) bar.hidden = false;
    this._page.querySelector('#wk-search-toggle')?.setAttribute('aria-expanded', 'true');
    this._refreshListBody();
    this._page.querySelector('#wk-search-input')?.focus();
  }

  _closeSearch() {
    this._searchOpen = false;
    this._searchQuery = '';
    const bar = this._page.querySelector('#wk-search');
    const input = this._page.querySelector('#wk-search-input');
    if (input) input.value = '';
    if (bar) bar.hidden = true;
    const toggle = this._page.querySelector('#wk-search-toggle');
    toggle?.setAttribute('aria-expanded', 'false');
    this._refreshListBody();
    toggle?.focus({ preventScroll: true });
  }

  _onPageClick(e) {
    // Ignore the ghost click fired on pointer release after a long-press
    if (this._longPressFired) {
      this._longPressFired = false;
      return;
    }

    const target = e.target.closest('[data-action]');
    if (!target) return;

    const action = target.dataset.action;

    switch (action) {
      case 'new-routine':
        this._showEdit(null);
        break;

      case 'new-folder':
        this._createFolder().then((id) => {
          if (!id || this._destroyed || this._view !== 'list') return;
          this._refreshListBody();
          showToast(t('workout.folder_created'));
        });
        break;

      case 'toggle-search':
        if (this._searchOpen) this._closeSearch();
        else this._openSearch();
        break;

      case 'close-search':
        this._closeSearch();
        break;

      case 'toggle-folder':
        this._toggleFolder(target.dataset.folder);
        break;

      case 'open-folder-menu':
        this._openFolderMenu(target.dataset.folder);
        break;

      case 'open-examples-menu':
        this._openExamplesMenu();
        break;

      case 'open-list-menu':
        this._openListMenu();
        break;

      case 'resume-session':
        // La barre de séance réduite (js/pages/session.js) rouvre l'écran de
        // séance à l'appui : même chemin, sans dépendre de l'objet séance.
        document.getElementById('session-bar')?.click();
        break;

      case 'open-routine': {
        const routine = this._findRoutine(target.dataset.id);
        if (routine) this._showDetail(routine);
        break;
      }

      case 'back-to-list':
        // close() → onClose de la couche → _showList()
        if (!this._detailLayer?.close()) this._showList();
        break;

      case 'back-from-archives':
        if (!this._archivesLayer?.close()) this._showList();
        break;

      case 'restore-routine': {
        const routine = this._routines.find(r => r.id === target.dataset.id);
        if (routine) this._setArchived(routine, false);
        break;
      }

      case 'delete-archived': {
        const routine = this._routines.find(r => r.id === target.dataset.id);
        if (routine) this._confirmDeleteRoutine(routine);
        break;
      }

      case 'copy-example': {
        const example = this._examples.find(r => r.id === target.dataset.id);
        if (example) this._copyExample(example);
        break;
      }

      case 'cancel-edit':
        this._requestLeaveEdit();
        break;

      case 'save-routine':
        this._saveRoutine();
        break;

      case 'edit-selected':
        if (this._selectedRoutine && !this._selectedRoutine.isExample) this._showEdit(this._selectedRoutine);
        break;

      case 'open-picker':
        this._openExercisePicker();
        break;

      case 'open-sets-editor': {
        const idx = parseInt(target.dataset.idx, 10);
        if (!isNaN(idx)) this._openSetsEditor(idx);
        break;
      }

      case 'move-exercise-up':
      case 'move-exercise-down': {
        const idx = parseInt(target.dataset.idx, 10);
        if (!isNaN(idx)) this._moveExercise(idx, action === 'move-exercise-up' ? -1 : 1);
        break;
      }

      case 'remove-exercise': {
        const idx = parseInt(target.dataset.idx, 10);
        if (!isNaN(idx) && this._editRoutine) {
          this._editRoutine.exercises.splice(idx, 1);
          normalizeSupersets(this._editRoutine.exercises, uid);
          this._reRenderEditorList();
        }
        break;
      }

      case 'toggle-superset': {
        const idx = parseInt(target.dataset.idx, 10);
        if (!isNaN(idx) && this._editRoutine) {
          toggleSupersetLink(this._editRoutine.exercises, idx, uid());
          this._reRenderEditorList();
          this._page?.querySelector(`[data-action="toggle-superset"][data-idx="${idx}"]`)?.focus({ preventScroll: true });
        }
        break;
      }

      case 'open-routine-menu':
        this._openRoutineMenu(target.dataset.id);
        break;

      case 'start-routine': {
        const routine = this._findRoutine(target.dataset.id);
        if (routine) this._startRoutine(routine);
        break;
      }

      case 'start-free':
        this._startSession(null);
        break;
    }
  }
}
