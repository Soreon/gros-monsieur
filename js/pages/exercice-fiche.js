// =============================================================================
// js/pages/exercice-fiche.js — Fiche d'un exercice (#exercices/<id>)
// =============================================================================
//
// Affichée par js/pages/exercices.js quand la route porte un id d'exercice.
// Sous l'en-tête (nom, catégorie, partie du corps), quatre onglets comme dans
// Strong :
//   - À propos   : note personnelle, instructions pas à pas (chargées à la
//                  demande par js/data/exercise-instructions.js), durées de
//                  repos de l'exercice, actions (modifier, archiver, supprimer) ;
//   - Historique : les séances où l'exercice a été pratiqué, la plus récente
//                  d'abord ; chaque séance mène à son détail (#historique/<id>) ;
//   - Graphiques : une courbe par mesure (1RM estimé, poids max, volume de la
//                  séance, répétitions max, durée max, distance max), sur une
//                  période au choix ;
//   - Records    : records par type, historique des records, tableau des
//                  meilleures performances de 1 à 12 répétitions, totaux.
//
// Tout est calculé à partir des séances enregistrées, par computeExerciseStats()
// (fonction pure, testée sur un jeu de séances connu). Les règles sont celles
// de js/utils/stats.js : une séance compte si l'exercice y a au moins une série
// cochée qui n'est pas une ligne de minuteur (même règle que `usageCount`) ;
// une série entre dans les records et les totaux si isScoringSet() l'accepte
// pour la catégorie de l'exercice (échauffements exclus). Les marques de record
// de l'historique viennent de `set.isPR`, tenu à jour par recomputeDerived() :
// la fiche et l'onglet Historique marquent les mêmes séries.
//
// Catégorie de l'exercice (js/utils/set-fields.js) : elle décide des records,
// des courbes et de l'affichage des séries — charge (1RM, poids, volume,
// répétitions, tableau 1 à 12), poids du corps (répétitions, lest, volume du
// lest), assisté et répétitions seules (répétitions), durée (durée), cardio
// (distance, durée). Les séries s'affichent par formatSet() : « 60 kg × 8 »,
// « +10 kg × 8 », « −20 kg × 8 », « 12 réps », « 1:30 », « 5 km en 25:00 ».
//
// Retour : la fiche est une route. Le bouton retour du téléphone passe par le
// routeur ; le bouton « ← » de l'écran fait la même chose quand on vient de la
// liste (history.back : pas d'entrée d'historique en plus), et navigue vers la
// liste sinon (fiche ouverte par son adresse ou depuis un autre onglet).
// L'onglet affiché est retenu par exercice : revenir du détail d'une séance
// retrouve l'onglet Historique.

import { t, tn, getLocale } from '../i18n.js';
import {
  escapeHtml,
  formatWeight,
  formatNumber,
  formatDate,
  formatDateShort,
} from '../utils/helpers.js';
import { dbGet, dbGetAllSessions } from '../db.js';
import { navigate } from '../router.js';
import { afterBackSettled } from '../back.js';
import { lineChart } from '../utils/chart.js';
import { showToast } from '../components/toast.js';
import {
  isScoringSet,
  setEstimated1RM,
  setVolume,
  computeBestSet,
  hasCompletedSet,
  sortChronologically,
} from '../utils/stats.js';
import {
  fieldMode,
  fieldValue,
  formatSet,
  formatClock,
  setTypeAbbr,
  isNumberedSet,
  formatTempo,
  formatRpe,
} from '../utils/set-fields.js';
import { loadExerciseInstructions, instructionLang } from '../data/exercise-instructions.js';
import {
  REST_KINDS,
  NOTE_MAX_LENGTH,
  categoryLabel,
  muscleLabel,
  openOptionPicker,
  openExerciseForm,
  setExerciseArchived,
  updateExerciseExtras,
  confirmAndDeleteExercise,
} from './exercice-form.js';

/** Nombre de séances de l'historique affichées d'emblée, puis ajoutées par « Afficher plus ». */
const HISTORY_PAGE = 20;

/** Onglets de la fiche, dans l'ordre d'affichage. */
const TABS = ['about', 'history', 'charts', 'records'];

/** Types de record (et de courbe), tous modes confondus. */
export const RECORD_TYPES = ['e1rm', 'weight', 'volume', 'reps', 'duration', 'distance'];

/**
 * Types retenus selon le mode de saisie de la catégorie (fieldMode), dans
 * l'ordre d'affichage. En mode poids du corps, `weight` est le lest.
 */
const MODE_TYPES = {
  weight:     ['e1rm', 'weight', 'volume', 'reps'],
  bodyweight: ['reps', 'weight', 'volume'],
  assisted:   ['reps'],
  reps:       ['reps'],
  duration:   ['duration'],
  cardio:     ['distance', 'duration'],
};

/**
 * Types de record et de courbe d'une catégorie d'exercice.
 * @param {string} [category]
 * @returns {string[]}
 */
export function recordTypesFor(category) {
  return MODE_TYPES[fieldMode(category)];
}

/** Le tableau des meilleures performances va de 1 à REP_MAX_ROWS répétitions. */
const REP_MAX_ROWS = 12;

/** Périodes proposées pour les courbes (mois ; 0 = tout l'historique). */
const PERIODS = [
  { value: '3m',  months: 3,  key: 'exercises.period_3m' },
  { value: '6m',  months: 6,  key: 'exercises.period_6m' },
  { value: '1y',  months: 12, key: 'exercises.period_1y' },
  { value: 'all', months: 0,  key: 'exercises.period_all' },
];

/** Durées de repos proposées pour un exercice (secondes). */
const REST_CHOICES = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

/** Délai (ms) entre la dernière frappe dans la note et son enregistrement. */
const NOTE_SAVE_DELAY = 600;

/**
 * Onglet affiché en dernier, et pour quel exercice. Au niveau du module : le
 * routeur recrée la page à chaque changement d'adresse.
 */
const lastTab = { id: null, tab: 'about' };

// ── Calcul (fonctions pures) ─────────────────────────────────────────────────

/**
 * Charge estimée pour `reps` répétitions à partir d'un 1RM estimé : l'inverse
 * de la formule d'Epley de estimate1RM() (js/utils/helpers.js), arrondie au
 * demi-kilo comme elle.
 * @param {number} e1rm
 * @param {number} reps
 * @returns {number} 0 si les valeurs ne sont pas exploitables
 */
export function predictRepMax(e1rm, reps) {
  if (!(e1rm > 0) || !(reps > 0)) return 0;
  if (reps === 1) return e1rm;
  return Math.round((e1rm / (1 + reps / 30)) * 2) / 2;
}

/**
 * Date de la dernière séance où chaque exercice a été pratiqué (au moins une
 * série cochée qui n'est pas un minuteur).
 * @param {object[]} sessions
 * @returns {Map<string, number>} exerciseId → startTime
 */
export function computeLastPerformed(sessions) {
  const last = new Map();
  for (const session of (Array.isArray(sessions) ? sessions : [])) {
    const date = Number(session?.startTime) || 0;
    for (const block of (Array.isArray(session?.exercises) ? session.exercises : [])) {
      if (!block || !block.exerciseId || !hasCompletedSet(block.sets)) continue;
      if (date > (last.get(block.exerciseId) ?? -Infinity)) last.set(block.exerciseId, date);
    }
  }
  return last;
}

/**
 * Historique, records et séries de points d'un exercice, à partir des séances
 * enregistrées.
 *
 * @param {string}   exerciseId
 * @param {object[]} sessions - toutes les séances (ordre quelconque)
 * @param {string}   [category] - catégorie de l'exercice (« charge » par défaut)
 * @returns {{
 *   types: string[],
 *   entries: { session: object, sets: object[], bestSet: object|null, notes: string[] }[],
 *   lastTime: number|null,
 *   records: Record<string, RecordMark|null>,
 *   recordHistory: Record<string, RecordMark[]>,
 *   repMaxes: { reps: number, best: RecordMark|null, predicted: number }[],
 *   totals: { sessions: number, sets: number, reps: number, volume: number,
 *             duration: number, distance: number },
 *   series: Record<string, { x: number, y: number }[]>,
 * }}
 *
 * RecordMark = { value, weight, reps, duration, distance, date, sessionId }
 *
 *  - types : les types de record et de courbe de la catégorie (recordTypesFor).
 *  - entries : une entrée par séance où l'exercice a été pratiqué, dans l'ordre
 *    chronologique ; `sets` réunit les séries de tous les blocs de l'exercice
 *    dans la séance, sans les minuteurs.
 *  - records : la série qui détient chaque record (clés de RECORD_TYPES, null
 *    hors de `types`) :
 *      e1rm     meilleur 1RM estimé (la plus ancienne en cas d'égalité)
 *      weight   charge la plus lourde, ou lest le plus lourd (à valeur égale,
 *               le plus de répétitions)
 *      volume   plus grand volume sur une série (poids ou lest × répétitions)
 *      reps     plus grand nombre de répétitions sur une série
 *      duration plus longue durée
 *      distance plus longue distance
 *  - recordHistory : pour chaque type, les séances où le record a été battu
 *    (strictement), dans l'ordre chronologique ; une séance qui le bat
 *    plusieurs fois n'apparaît qu'une fois, avec sa meilleure valeur.
 *  - repMaxes (exercices à charge seulement, sinon vide) : pour n = 1 à 12,
 *    `best` est la série la plus lourde d'AU MOINS n répétitions (une série de
 *    8 à 85 kg prouve aussi 85 kg pour 5), et `predicted` la charge estimée
 *    pour n répétitions d'après le meilleur 1RM.
 *  - totals : séances, séries comptées, répétitions, volume, durée et
 *    distance cumulés.
 *  - series : un point par séance (x = date) pour chaque type — volume de la
 *    séance pour `volume`, valeur maximale de la séance pour les autres.
 *
 * Une série compte si isScoringSet(set, category) l'accepte : cochée, ni
 * minuteur ni échauffement, et renseignée comme sa catégorie l'exige.
 */
export function computeExerciseStats(exerciseId, sessions, category) {
  const mode  = fieldMode(category);
  const types = MODE_TYPES[mode];
  const byType = (make) => Object.fromEntries(RECORD_TYPES.map((type) => [type, make()]));
  const stats = {
    types,
    entries: [],
    lastTime: null,
    records: byType(() => null),
    recordHistory: byType(() => []),
    repMaxes: [],
    totals: { sessions: 0, sets: 0, reps: 0, volume: 0, duration: 0, distance: 0 },
    series: byType(() => []),
  };
  const bestAtReps = new Array(REP_MAX_ROWS + 1).fill(null); // index = nombre de répétitions

  for (const session of sortChronologically(Array.isArray(sessions) ? sessions : [])) {
    const blocks = (Array.isArray(session?.exercises) ? session.exercises : [])
      .filter((block) => block && block.exerciseId === exerciseId);
    if (blocks.length === 0) continue;

    const sets = blocks
      .flatMap((block) => (Array.isArray(block.sets) ? block.sets : []))
      .filter((set) => set && set.type !== 'timer');
    if (!hasCompletedSet(sets)) continue;

    const date = session.startTime;
    const day  = byType(() => 0);

    /** Propose une valeur comme record du type ; tient l'historique des records. */
    const offer = (type, value, mark) => {
      if (!(value > 0)) return;
      const current = stats.records[type];
      const beaten  = !current || value > current.value;
      // À charge égale, la série la plus longue détient le record de poids —
      // sans que ce soit un record battu.
      const tieWin  = type === 'weight' && current && value === current.value && mark.reps > current.reps;
      if (!beaten && !tieWin) return;

      const entry = { ...mark, value, date, sessionId: session.id };
      stats.records[type] = entry;
      if (!beaten) return;
      const history = stats.recordHistory[type];
      if (history.length > 0 && history[history.length - 1].sessionId === session.id) {
        history[history.length - 1] = entry;
      } else {
        history.push(entry);
      }
    };

    for (const set of sets) {
      if (!isScoringSet(set, category)) continue;
      const mark = {
        weight:   fieldValue(set, 'weight'),
        reps:     fieldValue(set, 'reps'),
        duration: fieldValue(set, 'duration'),
        distance: fieldValue(set, 'distance'),
      };
      const volume = setVolume(set, category);
      // Valeur de la série pour chaque type de record (seuls ceux de la
      // catégorie sont retenus, voir MODE_TYPES)
      const values = {
        e1rm:     setEstimated1RM(set),
        weight:   mark.weight,
        volume,
        reps:     mark.reps,
        duration: mark.duration,
        distance: mark.distance,
      };

      stats.totals.sets++;
      stats.totals.reps     += mark.reps;
      stats.totals.duration += mark.duration;
      stats.totals.distance += mark.distance;
      stats.totals.volume   += volume;
      day.volume            += volume;

      for (const type of types) {
        if (type !== 'volume') day[type] = Math.max(day[type], values[type]);
        offer(type, values[type], mark);
      }

      if (mode === 'weight') {
        for (let n = 1; n <= Math.min(Math.floor(mark.reps), REP_MAX_ROWS); n++) {
          const held = bestAtReps[n];
          if (!held || mark.weight > held.weight || (mark.weight === held.weight && mark.reps > held.reps)) {
            bestAtReps[n] = { ...mark, value: mark.weight, date, sessionId: session.id };
          }
        }
      }
    }

    day.volume = Math.round(day.volume * 10) / 10;
    for (const type of types) {
      if (day[type] > 0) stats.series[type].push({ x: date, y: day[type] });
    }

    stats.entries.push({
      session,
      sets,
      bestSet: computeBestSet(sets, category),
      notes: blocks.map((block) => block.note).filter(Boolean),
    });
    stats.lastTime = date;
  }

  stats.totals.sessions = stats.entries.length;
  stats.totals.volume   = Math.round(stats.totals.volume * 10) / 10;
  stats.totals.distance = Math.round(stats.totals.distance * 100) / 100;

  if (mode === 'weight') {
    const bestE1rm = stats.records.e1rm?.value ?? 0;
    for (let n = 1; n <= REP_MAX_ROWS; n++) {
      stats.repMaxes.push({ reps: n, best: bestAtReps[n], predicted: predictRepMax(bestE1rm, n) });
    }
  }

  return stats;
}

// ── Formatage ────────────────────────────────────────────────────────────────

/** Valeur d'un record, d'un point de courbe ou d'un total, selon son type. */
function formatByType(type, value, mode = 'weight') {
  switch (type) {
    case 'reps':     return tn('set.reps', value, { n: formatNumber(value) });
    case 'duration': return formatClock(value);
    case 'distance': return `${formatNumber(value)} ${t('set.unit_km')}`;
    case 'weight':   return mode === 'bodyweight' ? `+${formatWeight(value)}` : formatWeight(value);
    default:         return formatWeight(value);
  }
}

/** Série à l'origine d'un record : « 85 kg × 8 », « × 1 », « 40 kg »… ('' si sans objet). */
function recordDetail(type, mark, category) {
  const mode = fieldMode(category);
  switch (type) {
    case 'e1rm':
    case 'volume':
      return formatSet(mark, category);
    case 'weight':
      return `× ${formatNumber(mark.reps)}`;
    case 'reps':
      return mark.weight > 0 && (mode === 'weight' || mode === 'bodyweight') ? formatSet(mark, category) : '';
    case 'distance':
      return mark.duration > 0 ? formatClock(mark.duration) : '';
    case 'duration':
      return mode === 'cardio' && mark.distance > 0 ? formatByType('distance', mark.distance) : '';
    default:
      return '';
  }
}

/** « 2:00 », « 0:45 ». */
function formatRest(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Numéro de jour calendaire local (les jours de 23 h ou 25 h comptent pour un). */
function dayIndex(timestamp) {
  const d = new Date(timestamp);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** « Aujourd'hui », « Hier », « Il y a 3 jours », « Il y a 2 semaines »… */
export function relativeDay(timestamp, now = Date.now()) {
  const days = dayIndex(timestamp) - dayIndex(now); // négatif dans le passé
  const abs  = Math.abs(days);
  let text;
  try {
    const rtf = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' });
    if (abs < 14)       text = rtf.format(days, 'day');
    else if (abs < 60)  text = rtf.format(Math.round(days / 7), 'week');
    else if (abs < 730) text = rtf.format(Math.round(days / 30.44), 'month');
    else                text = rtf.format(Math.round(days / 365.25), 'year');
  } catch {
    text = formatDateShort(timestamp);
  }
  return text.charAt(0).toLocaleUpperCase(getLocale()) + text.slice(1);
}

/** Début de la période choisie pour les courbes (0 = pas de limite). */
function periodStart(period, now = Date.now()) {
  const months = PERIODS.find((p) => p.value === period)?.months ?? 0;
  if (!months) return 0;
  const d = new Date(now);
  d.setMonth(d.getMonth() - months);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const SET_TYPE_LABEL = {
  warmup:    'session.set_type_warmup',
  drop:      'session.set_type_drop',
  failure:   'session.set_type_failure',
  positive:  'session.set_type_positive',
  negative:  'session.set_type_negative',
  isometric: 'session.set_type_isometric',
  tempo:     'session.set_type_tempo',
};

const RECORD_LABEL = {
  e1rm:     'exercises.detail_e1rm',
  weight:   'exercises.detail_heaviest',
  volume:   'exercises.rec_volume',
  reps:     'exercises.rec_reps',
  duration: 'exercises.rec_duration',
  distance: 'exercises.rec_distance',
};

/** `data-record` des tuiles (noms historiques conservés pour e1rm et heaviest). */
const RECORD_TILE_ID = {
  e1rm: 'e1rm', weight: 'heaviest', volume: 'volume', reps: 'reps', duration: 'duration', distance: 'distance',
};

const CHART_LABEL = {
  e1rm:     'exercises.chart_e1rm',
  weight:   'exercises.chart_weight',
  volume:   'exercises.chart_volume',
  reps:     'exercises.chart_reps',
  duration: 'exercises.chart_duration',
  distance: 'exercises.chart_distance',
};

/** Libellés propres au poids du corps : `weight` y est le lest. */
const ADDED_LABEL = { record: 'exercises.rec_added', chart: 'exercises.chart_added', short: 'exercises.rec_short_added' };

const REST_LABEL = {
  work:   'exercises.rest_work',
  warmup: 'exercises.rest_warmup',
  drop:   'exercises.rest_drop',
};

// ── Vue ──────────────────────────────────────────────────────────────────────

export default class ExerciceFiche {
  /**
   * @param {HTMLElement} container
   * @param {object}  opts
   * @param {string}  opts.id - id de l'exercice
   * @param {boolean} [opts.fromList=false] - la fiche vient d'être ouverte
   *   depuis la liste : l'entrée d'historique précédente est `#exercices`
   */
  constructor(container, { id, fromList = false } = {}) {
    this.container = container;
    this._id       = id;
    this._fromList = fromList;

    this._exercise     = null;
    this._stats        = null;
    this._historyShown = HISTORY_PAGE;
    this._tab          = lastTab.id === id && TABS.includes(lastTab.tab) ? lastTab.tab : 'about';
    this._period       = 'all';
    this._recordType   = null; // type affiché dans l'historique des records
    this._instructions = null; // { id, lang, steps } une fois chargées

    this._noteTimer   = null;  // enregistrement différé de la note
    this._noteDirty   = false;
    this._noteSaving  = Promise.resolve();

    this._destroyed   = false;
    this._renderToken = 0;
    this._listeners   = null;
    this._form        = null;
  }

  async render() {
    const token = ++this._renderToken;
    // Une note en cours de frappe est enregistrée avant de relire la base :
    // le nouveau rendu ne doit pas afficher l'ancien texte.
    await this._flushNote();
    const [exercise, sessions] = await Promise.all([
      dbGet('exercises', this._id),
      dbGetAllSessions(),
    ]);
    if (this._destroyed || token !== this._renderToken) return;

    this._exercise = exercise ?? null;
    this._stats    = exercise ? computeExerciseStats(this._id, sessions, exercise.category) : null;

    this.container.innerHTML = exercise ? this._html() : this._notFoundHtml();
    this._bindEvents();
    if (exercise && this._tab === 'about') this._fillInstructions();
  }

  /** Relit la base et redessine la fiche (après une modification, une fin de séance). */
  refresh() {
    return this.render();
  }

  destroy() {
    this._flushNote();
    this._destroyed = true;
    this._listeners?.abort();
    this._listeners = null;
    this._form?.close();
    this._form = null;
  }

  // ── Rendu ───────────────────────────────────────────────────────────────────

  _barHtml() {
    return `
      <div class="ex-fiche__bar">
        <button type="button" class="ex-fiche__back" data-action="fiche-back"
                aria-label="${escapeHtml(t('action.back'))}">
          <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
        </button>
      </div>`;
  }

  _notFoundHtml() {
    return `
      <div class="page ex-fiche" id="ex-fiche" data-state="not-found">
        ${this._barHtml()}
        <div class="empty-state">
          <i class="fa-solid fa-triangle-exclamation empty-state__icon" aria-hidden="true"></i>
          <h1 class="empty-state__title">${escapeHtml(t('exercises.detail_not_found'))}</h1>
          <p class="empty-state__text">${escapeHtml(t('exercises.detail_not_found_sub'))}</p>
          <button type="button" class="btn btn--secondary ex-fiche__empty-btn" data-action="fiche-all">
            ${escapeHtml(t('exercises.detail_all'))}
          </button>
        </div>
      </div>`;
  }

  _html() {
    const ex       = this._exercise;
    const stats    = this._stats;
    const isCustom = ex.isCustom === true;
    const archived = ex.isArchived === true;
    const name     = String(ex.name ?? '');
    const meta     = [categoryLabel(ex.category), muscleLabel(ex.muscleGroup)].filter(Boolean).join(' · ');

    const badges = [
      isCustom ? `<span class="badge badge--accent">${escapeHtml(t('exercises.detail_custom'))}</span>` : '',
      archived
        ? `<span class="badge badge--muted" data-badge="archived">
             <i class="fa-solid fa-box-archive" aria-hidden="true"></i>
             ${escapeHtml(t('exercises.detail_archived'))}
           </span>`
        : '',
    ].join('');

    const tabs = TABS.map((tab) => {
      const selected = tab === this._tab;
      return `
        <button type="button" role="tab" class="ex-tab${selected ? ' ex-tab--active' : ''}"
                id="ex-tab-${tab}" data-action="fiche-tab" data-tab="${tab}"
                aria-selected="${selected}" aria-controls="ex-fiche-panel"
                tabindex="${selected ? '0' : '-1'}">
          ${escapeHtml(t(`exercises.tab_${tab}`))}
        </button>`;
    }).join('');

    return `
      <div class="page ex-fiche" id="ex-fiche"
           data-state="${stats.entries.length ? 'ready' : 'empty'}" data-tab="${this._tab}">
        ${this._barHtml()}

        <header class="ex-fiche__head">
          <div class="ex-fiche__identity">
            <h1 class="ex-fiche__name">${escapeHtml(name)}</h1>
            ${meta ? `<p class="ex-fiche__meta">${escapeHtml(meta)}</p>` : ''}
            ${badges ? `<p class="ex-fiche__badges">${badges}</p>` : ''}
          </div>
        </header>

        <div class="ex-tabs" role="tablist" aria-label="${escapeHtml(t('exercises.tabs_aria'))}">
          ${tabs}
        </div>

        <div class="ex-fiche__panel" id="ex-fiche-panel" role="tabpanel"
             aria-labelledby="ex-tab-${this._tab}">
          ${this._panelHtml()}
        </div>
      </div>`;
  }

  _panelHtml() {
    if (this._tab === 'about') return this._aboutHtml();
    if (this._stats.entries.length === 0) return this._emptyHtml();
    switch (this._tab) {
      case 'history': return `<section class="ex-fiche__section" id="ex-fiche-history">${this._historyHtml()}</section>`;
      case 'charts':  return this._chartsHtml();
      default:        return this._recordsHtml();
    }
  }

  _emptyHtml() {
    return `
      <div class="empty-state ex-fiche__empty">
        <i class="fa-solid fa-chart-line empty-state__icon" aria-hidden="true"></i>
        <p class="empty-state__title">${escapeHtml(t('exercises.detail_empty'))}</p>
        <p class="empty-state__text">${escapeHtml(t('exercises.detail_empty_sub'))}</p>
      </div>`;
  }

  // ── Onglet « À propos » ──────────────────────────────────────────────────────

  _aboutHtml() {
    const ex       = this._exercise;
    const isCustom = ex.isCustom === true;
    const archived = ex.isArchived === true;

    const action = (name, icon, label, cls = 'btn--secondary') => `
      <button type="button" class="btn ${cls} ex-fiche__action" data-action="${name}">
        <i class="fa-solid ${icon}" aria-hidden="true"></i>
        <span>${escapeHtml(label)}</span>
      </button>`;

    const hints = [
      archived ? t('exercises.detail_archived_hint') : '',
      isCustom ? '' : t('exercises.detail_catalog_hint'),
    ].filter(Boolean);

    return `
      <section class="ex-fiche__section">
        <h2 class="section-title"><label for="ex-fiche-note">${escapeHtml(t('exercises.note_title'))}</label></h2>
        <textarea class="input ex-fiche__note" id="ex-fiche-note" rows="3"
                  maxlength="${NOTE_MAX_LENGTH}"
                  placeholder="${escapeHtml(t('exercises.note_ph'))}"
                  aria-describedby="ex-fiche-note-status">${escapeHtml(ex.note ?? '')}</textarea>
        <p class="ex-fiche__note-status" id="ex-fiche-note-status" role="status"></p>
      </section>

      ${isCustom ? '' : `
        <section class="ex-fiche__section" id="ex-fiche-instructions" hidden>${this._instructionsHtml()}</section>`}

      <section class="ex-fiche__section" id="ex-fiche-rest">${this._restHtml()}</section>

      <section class="ex-fiche__section">
        <h2 class="section-title">${escapeHtml(t('exercises.actions_title'))}</h2>
        <div class="ex-fiche__actions">
          ${isCustom ? action('fiche-edit', 'fa-pen', t('action.edit')) : ''}
          ${archived
            ? action('fiche-restore', 'fa-box-archive', t('action.restore'))
            : action('fiche-archive', 'fa-box-archive', t('action.archive'))}
          ${isCustom ? action('fiche-delete', 'fa-trash', t('action.delete'), 'btn--danger') : ''}
        </div>
        ${hints.map((hint) => `<p class="ex-fiche__hint">${escapeHtml(hint)}</p>`).join('')}
      </section>`;
  }

  /** Contenu de la rubrique « Instructions » une fois les étapes chargées ('' sinon). */
  _instructionsHtml() {
    const steps = this._instructions?.id === this._id ? this._instructions.steps : [];
    if (steps.length === 0) return '';
    return `
      <h2 class="section-title">${escapeHtml(t('exercises.instructions'))}</h2>
      <ol class="ex-steps">
        ${steps.map((step) => `<li class="ex-steps__item">${escapeHtml(step)}</li>`).join('')}
      </ol>`;
  }

  /**
   * Charge les étapes de l'exercice (import dynamique du fichier de la langue,
   * une fois par langue) puis remplit la rubrique, si l'onglet « À propos »
   * est toujours affiché. Rien ne s'affiche pour un exercice sans instructions.
   */
  async _fillInstructions() {
    if (!this._exercise || this._exercise.isCustom === true) return;
    const lang = instructionLang(getLocale());
    if (this._instructions?.id !== this._id || this._instructions.lang !== lang) {
      const steps = await loadExerciseInstructions(this._id, lang);
      if (this._destroyed) return;
      this._instructions = { id: this._id, lang, steps };
    }
    const section = document.getElementById('ex-fiche-instructions');
    if (!section || !this.container.contains(section)) return;
    section.innerHTML = this._instructionsHtml();
    section.hidden = this._instructions.steps.length === 0;
  }

  /** Libellé d'une durée de repos de l'exercice : « 2:00 », « Aucun », « Par défaut ». */
  _restLabel(kind) {
    const value = this._exercise?.rest?.[kind];
    if (value === undefined || value === null || !Number.isFinite(Number(value))) return t('exercises.rest_default');
    return Number(value) > 0 ? formatRest(value) : t('exercises.rest_none');
  }

  _restHtml() {
    const rows = REST_KINDS.map((kind) => `
      <div class="ex-pref">
        <span class="ex-pref__label" id="ex-rest-label-${kind}">${escapeHtml(t(REST_LABEL[kind]))}</span>
        <button type="button" class="select-btn ex-pref__btn" data-action="fiche-rest" data-kind="${kind}"
                aria-haspopup="dialog" aria-labelledby="ex-rest-label-${kind} ex-rest-value-${kind}">
          <span id="ex-rest-value-${kind}">${escapeHtml(this._restLabel(kind))}</span>
          <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
        </button>
      </div>`).join('');

    return `
      <h2 class="section-title">${escapeHtml(t('exercises.rest_title'))}</h2>
      <div class="ex-prefs">${rows}</div>
      <p class="ex-fiche__hint">${escapeHtml(t('exercises.rest_hint'))}</p>`;
  }

  // ── Onglet « Historique » ────────────────────────────────────────────────────

  _historyHtml() {
    // Du plus récent au plus ancien
    const entries = [...this._stats.entries].reverse();
    const shown   = entries.slice(0, this._historyShown);
    const hidden  = entries.length - shown.length;

    return `
      <h2 class="section-title">
        ${escapeHtml(t('exercises.detail_history'))}
        <span class="ex-fiche__count">${escapeHtml(tn('exercises.usage_count', entries.length))}</span>
      </h2>
      <div class="ex-history">
        ${shown.map((entry) => this._sessionHtml(entry)).join('')}
      </div>
      ${hidden > 0 ? `
        <button type="button" class="btn btn--secondary btn--full ex-fiche__more" data-action="fiche-more">
          ${escapeHtml(tn('exercises.detail_more', Math.min(hidden, HISTORY_PAGE)))}
        </button>` : ''}`;
  }

  _sessionHtml({ session, sets, bestSet, notes }) {
    const category = this._exercise?.category;
    const weightMode = fieldMode(category) === 'weight';
    let number = 0; // les séries normales sont numérotées, les autres portent leur lettre
    const rows = sets.map((set) => {
      const abbr = isNumberedSet(set) ? '' : setTypeAbbr(set.type);
      const typeLabel = abbr && SET_TYPE_LABEL[set.type] ? t(SET_TYPE_LABEL[set.type]) : '';
      const typeHtml = abbr
        ? `<span class="ex-set__type ex-set__type--${escapeHtml(set.type)}" title="${escapeHtml(typeLabel)}">
             <span aria-hidden="true">${abbr}</span><span class="sr-only">${escapeHtml(typeLabel)}</span>
           </span>`
        : `<span class="ex-set__type">${++number}</span>`;

      const isPR = set.isPR === true && set.completed;
      const e1rm = weightMode ? setEstimated1RM(set) : 0;
      const mark = isPR
        ? `<span class="ex-set__pr"><i class="fa-solid fa-trophy" aria-hidden="true"></i> ${escapeHtml(t('exercises.detail_pr'))}</span>`
        : set.completed
          ? ''
          : `<span class="ex-set__skipped">${escapeHtml(t('exercises.detail_set_incomplete'))}</span>`;

      return `
        <li class="ex-set${isPR ? ' ex-set--pr' : ''}${set.completed ? '' : ' ex-set--incomplete'}">
          ${typeHtml}
          <span class="ex-set__value">${escapeHtml([[formatSet(set, category) || '—', formatRpe(set)].filter(Boolean).join(' '), formatTempo(set)].filter(Boolean).join(' · '))}</span>
          ${mark}
          ${e1rm > 0 ? `<span class="ex-set__e1rm">${escapeHtml(t('exercises.set_e1rm', { v: formatNumber(e1rm) }))}</span>` : ''}
        </li>`;
    }).join('');

    const dateText = formatDate(session.startTime, { weekday: 'short', month: 'short' });

    return `
      <article class="ex-session" data-session-id="${escapeHtml(session.id)}">
        <button type="button" class="ex-session__head" data-action="fiche-open-session"
                data-session-id="${escapeHtml(session.id)}"
                aria-label="${escapeHtml(t('exercises.open_session_aria', { date: dateText }))}">
          <span class="ex-session__title">
            <span class="ex-session__date">${escapeHtml(dateText)}</span>
            ${session.name ? `<span class="ex-session__name">${escapeHtml(session.name)}</span>` : ''}
          </span>
          ${bestSet
            ? `<span class="ex-session__e1rm">${escapeHtml(weightMode
                ? t('exercises.detail_session_e1rm', { v: formatWeight(bestSet.estimated1RM) })
                : t('exercises.detail_session_best', { v: formatSet(bestSet, category) }))}</span>`
            : ''}
          <i class="fa-solid fa-chevron-right ex-session__arrow" aria-hidden="true"></i>
        </button>
        ${notes.map((note) => `<p class="ex-session__note">${escapeHtml(note)}</p>`).join('')}
        <ul class="ex-sets">${rows}</ul>
      </article>`;
  }

  // ── Onglet « Graphiques » ────────────────────────────────────────────────────

  /** Boutons à choix unique (période des courbes, type de l'historique des records). */
  _segmentHtml({ action, label, options, current }) {
    return `
      <div class="ex-seg" role="group" aria-label="${escapeHtml(label)}">
        ${options.map((opt) => `
          <button type="button" class="ex-seg__btn${opt.value === current ? ' ex-seg__btn--active' : ''}"
                  data-action="${action}" data-value="${escapeHtml(opt.value)}"
                  aria-pressed="${opt.value === current}">${escapeHtml(opt.label)}</button>`).join('')}
      </div>`;
  }

  _chartsHtml() {
    const { series } = this._stats;
    const mode = fieldMode(this._exercise.category);
    // Une courbe demande deux séances : les mesures qui n'en ont pas assez sur
    // tout l'historique ne sont pas proposées.
    const types = this._stats.types.filter((type) => series[type].length >= 2);
    if (types.length === 0) {
      return `
        <section class="ex-fiche__section">
          <p class="ex-fiche__hint ex-fiche__hint--box" data-chart="none">${escapeHtml(t('exercises.detail_progress_hint'))}</p>
        </section>`;
    }

    const from = periodStart(this._period);
    const charts = types.map((type) => {
      const points = series[type].filter((p) => p.x >= from);
      const title  = this._typeLabel(type, 'chart');
      const body = points.length >= 2
        ? `<div class="ex-chart" data-chart="${type}">${lineChart(points, {
            height:      150,
            formatValue: (v) => formatByType(type, v, mode),
            formatTick:  (v) => (type === 'duration' ? formatClock(v) : formatNumber(v)),
            ariaLabel:   tn('exercises.chart_aria', points.length, {
              title,
              first: formatByType(type, points[0].y, mode),
              last:  formatByType(type, points[points.length - 1].y, mode),
            }),
          })}</div>`
        : `<p class="ex-fiche__hint ex-fiche__hint--box" data-chart-empty="${type}">${escapeHtml(t('exercises.chart_period_empty'))}</p>`;
      return `
        <section class="ex-fiche__section">
          <h2 class="section-title">${escapeHtml(title)}</h2>
          ${body}
        </section>`;
    }).join('');

    return `
      <div class="ex-fiche__section">
        ${this._segmentHtml({
          action:  'fiche-period',
          label:   t('exercises.charts_period'),
          options: PERIODS.map((p) => ({ value: p.value, label: t(p.key) })),
          current: this._period,
        })}
      </div>
      ${charts}`;
  }

  // ── Onglet « Records » ───────────────────────────────────────────────────────

  _recordsHtml() {
    const { types, records, recordHistory, repMaxes, totals, lastTime } = this._stats;
    const category = this._exercise.category;
    const mode     = fieldMode(category);

    const tile = (id, label, value, sub = '', wide = false) => `
      <div class="ex-record${wide ? ' ex-record--wide' : ''}" data-record="${id}">
        <dt class="ex-record__label">${escapeHtml(label)}</dt>
        <dd class="ex-record__value">${escapeHtml(value)}</dd>
        ${sub ? `<dd class="ex-record__sub">${escapeHtml(sub)}</dd>` : ''}
      </div>`;

    const held = types.filter((type) => records[type]);
    const recordTiles = held.map((type) => {
      const mark = records[type];
      const sub  = [recordDetail(type, mark, category), formatDateShort(mark.date)].filter(Boolean).join(' · ');
      return tile(RECORD_TILE_ID[type], this._typeLabel(type, 'record'), formatByType(type, mark.value, mode), sub);
    });

    // Historique des records : un type à la fois
    const withHistory = types.filter((type) => recordHistory[type].length > 0);
    if (!withHistory.includes(this._recordType)) this._recordType = withHistory[0] ?? null;
    const type = this._recordType;
    const historyHtml = type ? `
      <section class="ex-fiche__section" id="ex-fiche-rec-history">
        <h2 class="section-title">${escapeHtml(t('exercises.rec_history'))}</h2>
        ${withHistory.length > 1 ? this._segmentHtml({
          action:  'fiche-rec-type',
          label:   t('exercises.rec_history_aria'),
          options: withHistory.map((value) => ({ value, label: this._typeLabel(value, 'short') })),
          current: type,
        }) : ''}
        <ol class="ex-rec-list" data-rec-type="${type}">
          ${[...recordHistory[type]].reverse().map((mark) => `
            <li class="ex-rec-row">
              <span class="ex-rec-row__date">${escapeHtml(formatDateShort(mark.date))}</span>
              <span class="ex-rec-row__detail">${escapeHtml(recordDetail(type, mark, category))}</span>
              <span class="ex-rec-row__value">${escapeHtml(formatByType(type, mark.value, mode))}</span>
            </li>`).join('')}
        </ol>
      </section>` : '';

    // Tableau 1 à 12 répétitions : seulement pour un exercice avec charge
    const rmHtml = records.e1rm && repMaxes.length ? `
      <section class="ex-fiche__section" id="ex-fiche-rm">
        <h2 class="section-title">${escapeHtml(t('exercises.rm_title'))}</h2>
        <div class="ex-rm-wrap">
          <table class="ex-rm">
            <thead>
              <tr>
                <th scope="col">${escapeHtml(t('exercises.rm_col_reps'))}</th>
                <th scope="col">${escapeHtml(t('exercises.rm_col_best'))}</th>
                <th scope="col" class="ex-rm__num">${escapeHtml(t('exercises.rm_col_predicted'))}</th>
              </tr>
            </thead>
            <tbody>
              ${repMaxes.map(({ reps, best, predicted }) => `
                <tr data-rm="${reps}">
                  <th scope="row">${reps}</th>
                  <td>${best
                    ? `<span class="ex-rm__best">${escapeHtml(`${formatWeight(best.weight)} (×${formatNumber(best.reps)})`)}</span>
                       <span class="ex-rm__date">${escapeHtml(formatDateShort(best.date))}</span>`
                    : '<span class="ex-rm__none">—</span>'}</td>
                  <td class="ex-rm__num">${escapeHtml(formatWeight(predicted))}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        <p class="ex-fiche__hint">${escapeHtml(t('exercises.rm_hint'))}</p>
      </section>` : '';

    const totalTiles = [
      tile('sessions', t('exercises.detail_sessions'), formatNumber(totals.sessions)),
      tile('sets', t('exercises.total_sets'), formatNumber(totals.sets)),
      totals.reps > 0 ? tile('total-reps', t('exercises.total_reps'), formatNumber(totals.reps)) : '',
      totals.volume > 0 ? tile('total-volume', t('exercises.total_volume'), formatWeight(Math.round(totals.volume))) : '',
      totals.duration > 0 ? tile('total-duration', t('exercises.total_duration'), formatClock(totals.duration)) : '',
      totals.distance > 0 ? tile('total-distance', t('exercises.total_distance'), formatByType('distance', totals.distance)) : '',
      tile('last', t('exercises.detail_last'), relativeDay(lastTime), formatDate(lastTime), true),
    ];

    return `
      ${recordTiles.length ? `
        <section class="ex-fiche__section">
          <h2 class="section-title">${escapeHtml(t('exercises.rec_personal'))}</h2>
          <dl class="ex-records">${recordTiles.join('')}</dl>
        </section>` : ''}
      ${historyHtml}
      ${rmHtml}
      <section class="ex-fiche__section">
        <h2 class="section-title">${escapeHtml(t('exercises.totals'))}</h2>
        <dl class="ex-records">${totalTiles.join('')}</dl>
      </section>`;
  }

  /**
   * Libellé d'un type de record : tuile (« record »), courbe (« chart ») ou
   * bouton de l'historique des records (« short »). En poids du corps, le
   * poids est le lest : « Lest max ».
   */
  _typeLabel(type, kind) {
    if (type === 'weight' && fieldMode(this._exercise?.category) === 'bodyweight') return t(ADDED_LABEL[kind]);
    if (kind === 'chart') return t(CHART_LABEL[type]);
    if (kind === 'short') return t(`exercises.rec_short_${type}`);
    return t(RECORD_LABEL[type]);
  }

  // ── Écouteurs ────────────────────────────────────────────────────────────────

  _bindEvents() {
    // Rendu rejouable (refresh) : un seul jeu d'écouteurs à la fois.
    this._listeners?.abort();
    this._listeners = new AbortController();
    const { signal } = this._listeners;
    const on = (type, handler) => this.container.addEventListener(type, handler, { signal });

    on('click', (e) => this._onClick(e));

    // Note : enregistrée peu après la dernière frappe, et tout de suite en
    // quittant le champ.
    on('input', (e) => {
      if (e.target.id !== 'ex-fiche-note') return;
      this._noteDirty = true;
      this._setNoteStatus('');
      clearTimeout(this._noteTimer);
      this._noteTimer = setTimeout(() => this._flushNote(), NOTE_SAVE_DELAY);
    });
    on('change', (e) => {
      if (e.target.id === 'ex-fiche-note') this._flushNote();
    });

    // Onglets au clavier : les flèches passent de l'un à l'autre
    on('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const tab = e.target.closest?.('.ex-tab');
      if (!tab) return;
      e.preventDefault();
      const index = TABS.indexOf(tab.dataset.tab);
      const next  = TABS[(index + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length];
      this._showTab(next, { focus: true });
    });
  }

  _onClick(e) {
    const target = e.target.closest('[data-action]');
    if (!target || !this.container.contains(target)) return;

    switch (target.dataset.action) {
      case 'fiche-back':
        this._goBack();
        break;
      case 'fiche-all':
        navigate('exercices');
        break;
      case 'fiche-tab':
        this._showTab(target.dataset.tab);
        break;
      case 'fiche-edit':
        this._edit();
        break;
      case 'fiche-archive':
        this._setArchived(true);
        break;
      case 'fiche-restore':
        this._setArchived(false);
        break;
      case 'fiche-delete':
        this._delete();
        break;
      case 'fiche-rest':
        this._pickRest(target.dataset.kind);
        break;
      case 'fiche-more':
        this._showMore();
        break;
      case 'fiche-open-session':
        this._openSession(target.dataset.sessionId);
        break;
      case 'fiche-period':
        this._period = target.dataset.value;
        this._renderPanel();
        this.container.querySelector(`[data-action="fiche-period"][data-value="${this._period}"]`)
          ?.focus({ preventScroll: true });
        break;
      case 'fiche-rec-type':
        this._recordType = target.dataset.value;
        this._renderPanel();
        this.container.querySelector(`[data-action="fiche-rec-type"][data-value="${this._recordType}"]`)
          ?.focus({ preventScroll: true });
        break;
    }
  }

  // ── Onglets ──────────────────────────────────────────────────────────────────

  _showTab(tab, { focus = false } = {}) {
    if (!TABS.includes(tab) || !this._exercise) return;
    if (tab !== this._tab) {
      this._flushNote();
      this._tab = tab;
      lastTab.id  = this._id;
      lastTab.tab = tab;

      const root = document.getElementById('ex-fiche');
      root?.setAttribute('data-tab', tab);
      for (const btn of this.container.querySelectorAll('.ex-tab')) {
        const selected = btn.dataset.tab === tab;
        btn.classList.toggle('ex-tab--active', selected);
        btn.setAttribute('aria-selected', String(selected));
        btn.tabIndex = selected ? 0 : -1;
      }
      document.getElementById('ex-fiche-panel')?.setAttribute('aria-labelledby', `ex-tab-${tab}`);
      this._renderPanel();
    }
    if (focus) document.getElementById(`ex-tab-${tab}`)?.focus({ preventScroll: true });
  }

  /** Redessine le contenu de l'onglet courant, sans toucher à l'en-tête. */
  _renderPanel() {
    const panel = document.getElementById('ex-fiche-panel');
    if (panel && this._exercise) panel.innerHTML = this._panelHtml();
    if (this._tab === 'about') this._fillInstructions();
  }

  // ── Note ─────────────────────────────────────────────────────────────────────

  _setNoteStatus(message, isError = false) {
    const status = document.getElementById('ex-fiche-note-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('ex-fiche__note-status--error', isError);
  }

  /**
   * Enregistre la note si elle a changé. Les enregistrements se suivent dans
   * l'ordre : le dernier texte saisi est toujours le dernier écrit.
   * @returns {Promise<void>} tenue quand la note est en base (jamais rejetée)
   */
  _flushNote() {
    clearTimeout(this._noteTimer);
    this._noteTimer = null;
    const field = document.getElementById('ex-fiche-note');
    if (!this._noteDirty || !field || !this._exercise) return this._noteSaving;
    this._noteDirty = false;
    const note = field.value;

    this._noteSaving = this._noteSaving.then(async () => {
      try {
        const saved = await updateExerciseExtras(this._id, { note });
        if (saved && this._exercise) this._exercise.note = saved.note;
        if (!this._noteDirty) this._setNoteStatus(t('exercises.note_saved'));
      } catch (err) {
        console.error('[Exercices] Note non enregistrée :', err);
        this._noteDirty = true; // retentée à la prochaine occasion
        this._setNoteStatus(t('exercises.note_error'), true);
      }
    });
    return this._noteSaving;
  }

  // ── Actions ──────────────────────────────────────────────────────────────────

  /** Retour à la liste (voir l'en-tête du fichier). */
  _goBack() {
    if (this._fromList) {
      // Attendre que js/back.js ait retiré l'entrée d'une modale tout juste
      // fermée : deux history.back() rapprochés se marcheraient dessus.
      afterBackSettled(() => history.back());
    } else {
      navigate('exercices');
    }
  }

  /** Détail de la séance, dans l'onglet Historique de l'appli. */
  _openSession(sessionId) {
    if (!sessionId) return;
    lastTab.id  = this._id;
    lastTab.tab = this._tab;
    navigate('historique', sessionId);
  }

  _edit() {
    if (!this._exercise) return;
    this._form = openExerciseForm({
      exercise: this._exercise,
      // Pas de message : le nouveau nom s'affiche dans l'en-tête de la fiche
      onSaved: () => {
        if (!this._destroyed) this.refresh();
      },
    });
  }

  async _setArchived(archived) {
    // Pas de message : la pastille « Archivé » et le bouton changent sous les
    // yeux, et un message en haut de l'écran couvrirait le bouton « ← ».
    await this._flushNote();
    await setExerciseArchived(this._id, archived);
    if (!this._destroyed) await this.refresh();
  }

  async _delete() {
    if (!this._exercise) return;
    const deleted = await confirmAndDeleteExercise(this._exercise);
    if (deleted && !this._destroyed) {
      this._noteDirty = false; // plus rien à enregistrer
      this._goBack();
    }
  }

  /** Choix d'une durée de repos de l'exercice (travail, échauffement, dégressive). */
  _pickRest(kind) {
    if (!REST_KINDS.includes(kind) || !this._exercise) return;
    const stored  = this._exercise.rest?.[kind];
    const hasOwn  = stored !== undefined && stored !== null && Number.isFinite(Number(stored));
    const current = hasOwn ? String(Math.round(Number(stored))) : 'default';
    // Une durée posée ailleurs (écran de séance) et absente de la liste y figure quand même
    const seconds = [...new Set([...REST_CHOICES, ...(hasOwn && Number(stored) > 0 ? [Math.round(Number(stored))] : [])])]
      .sort((a, b) => a - b);
    const refocus = () => this.container
      .querySelector(`[data-action="fiche-rest"][data-kind="${kind}"]`)?.focus({ preventScroll: true });

    openOptionPicker({
      title:   t(REST_LABEL[kind]),
      options: [
        { value: 'default', label: t('exercises.rest_default') },
        { value: '0', label: t('exercises.rest_none') },
        ...seconds.map((s) => ({ value: String(s), label: formatRest(s) })),
      ],
      current,
      onCancel: refocus,
      onPick: async (value) => {
        try {
          const saved = await updateExerciseExtras(this._id, {
            rest: { [kind]: value === 'default' ? null : Number(value) },
          });
          if (this._destroyed) return;
          if (saved) this._exercise = { ...this._exercise, rest: saved.rest };
        } catch (err) {
          console.error('[Exercices] Repos non enregistré :', err);
          showToast(t('exercises.rest_error'), 'error', { duration: 5000 });
        }
        const section = document.getElementById('ex-fiche-rest');
        if (section) section.innerHTML = this._restHtml();
        refocus();
      },
    });
  }

  _showMore() {
    this._historyShown += HISTORY_PAGE;
    const section = document.getElementById('ex-fiche-history');
    if (section) section.innerHTML = this._historyHtml();
  }
}
