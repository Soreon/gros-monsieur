/**
 * set-fields.js — Ce qu'on saisit et ce qu'on affiche pour une série, selon la
 * catégorie de l'exercice. Gros Monsieur PWA
 *
 * Module PUR (ni DOM, ni base) et PARTAGÉ : l'écran de séance s'en sert, et
 * toute page qui affiche ou fait saisir une série doit passer par lui plutôt
 * que d'écrire « poids kg × réps » à la main.
 *
 * ── Champs d'une série ──────────────────────────────────────────────────────
 * Tous optionnels, absents ou à 0 quand ils ne sont pas renseignés :
 *   weight    kg (charge, lest ajouté, ou assistance selon la catégorie)
 *   reps      répétitions
 *   duration  secondes
 *   distance  kilomètres
 * (Une ligne de minuteur, `type: 'timer'`, porte aussi un `duration` : c'est la
 * durée du repos, pas une série. Ce module ne traite que les vraies séries.)
 *
 * ── Catégories (`exercise.category`) et mode de saisie ──────────────────────
 *   barbell, dumbbell, machine, autre ou absente → 'weight'      KG, RÉPS
 *   bodyweight                                    → 'bodyweight'  (+KG) facultatif, RÉPS
 *   assisted_bw                                   → 'assisted'    (−KG) facultatif, RÉPS
 *   reps_only                                     → 'reps'        RÉPS
 *   duration                                      → 'duration'    DURÉE (mm:ss)
 *   cardio                                        → 'cardio'      KM, DURÉE — l'un des deux suffit
 *
 * ── API ─────────────────────────────────────────────────────────────────────
 *   SET_FIELDS                         ['weight', 'reps', 'duration', 'distance']
 *   fieldMode(category) → string       mode de saisie (voir tableau)
 *   setColumns(category) → Column[]    colonnes à afficher, dans l'ordre :
 *       { field, kind, label, aria(n), step, inputmode, required }
 *       kind : 'decimal' | 'integer' | 'duration' (champ texte mm:ss)
 *       label : en-tête traduit (« KG », « +KG », « RÉPS »…)
 *       aria(n) : libellé accessible du champ de la série n
 *   requiredFields(category) → { all: string[], any: string[] }
 *   isSetFilled(set, category) → boolean      la série porte le minimum requis
 *   fieldValue(set, field) → number           valeur positive du champ, sinon 0
 *   formatFieldValue(field, value) → string   valeur seule, telle qu'on la met dans un champ
 *   parseFieldValue(field, text) → number     texte d'un champ → valeur (0 si vide ou invalide)
 *   formatSet(set, category, { compact }) → string
 *       « 60 kg × 8 », « +10 kg × 8 », « −20 kg × 8 », « 12 réps », « 1:30 »,
 *       « 5 km en 25:00 » ; '' si la série ne porte rien.
 *       compact : forme serrée pour une colonne étroite (« 60kg×8 »).
 *   parseDuration(text) → number|null  « 1:30 », « 90 », « 1:02:03 » → secondes
 *   durationFromDigits(digits) → number  chiffres tapés, remplis par la droite :
 *       « 253 » → 2:53 → 173 s (saisie façon Strong)
 *   formatClock(seconds) → string      « 1:30 », « 1:02:03 »
 *   typingClock(text) → string         affichage pendant la frappe (« 253 » → « 2:53 »)
 *   setTypeAbbr(type) → string         abréviation traduite d'un type de série
 *       ('' pour une série normale)
 *   isNumberedSet(set) → boolean       la série consomme un numéro (ni
 *       minuteur, ni échauffement, ni dégressive, ni échec, ni à durée)
 *   Séries à exécution contrôlée (positive, negative, isometric, tempo) :
 *   tempoPhases, isTempoType, normalizeTempo, suggestTempo, applySetType,
 *   formatTempo (« 5 s », « P3 I1 N3 »), formatTempoShort (« 5s », « 3·1·3 »)
 *   computeWarmupSets(working, { bar, step }) → [{ weight, reps }]  séries
 *       d'échauffement pour une charge de travail (barre × 10, 40/60/80 %)
 *   RPE (`set.rpe`, effort ressenti de 1 à 10) : RPE_VALUES (choix proposés),
 *   normalizeRpe(value) → number|null, formatRpe(set) → « @8 » ou ''
 *   REST_KINDS, NOTE_MAX_LENGTH : réglages portés par l'exercice lui-même
 *       (`exercise.rest`, `exercise.note`)
 *
 * Textes : clés `set.*` des fichiers de langue.
 */

import { t, tn } from '../i18n.js';
import { formatNumber } from './helpers.js';

/** Champs chiffrés qu'une série peut porter. */
export const SET_FIELDS = ['weight', 'reps', 'duration', 'distance'];

/** Types de série qui ont leur durée de repos (clés de `exercise.rest`). */
export const REST_KINDS = ['work', 'warmup', 'drop'];

/** Longueur maximale de la note d'un exercice (`exercise.note`). */
export const NOTE_MAX_LENGTH = 2000;

/** Catégorie → mode de saisie. Toute autre valeur vaut 'weight'. */
const MODES = {
  bodyweight:  'bodyweight',
  assisted_bw: 'assisted',
  reps_only:   'reps',
  duration:    'duration',
  cardio:      'cardio',
};

/**
 * Mode de saisie d'une catégorie d'exercice.
 * @param {string} [category]
 * @returns {'weight'|'bodyweight'|'assisted'|'reps'|'duration'|'cardio'}
 */
export function fieldMode(category) {
  return MODES[category] ?? 'weight';
}

/** Champs requis par mode : `all` doivent tous être > 0, `any` au moins un. */
const REQUIRED = {
  weight:     { all: ['weight', 'reps'], any: [] },
  bodyweight: { all: ['reps'],           any: [] },
  assisted:   { all: ['reps'],           any: [] },
  reps:       { all: ['reps'],           any: [] },
  duration:   { all: ['duration'],       any: [] },
  cardio:     { all: [],                 any: ['distance', 'duration'] },
};

/**
 * Champs qu'une série doit porter pour être « renseignée ».
 * @param {string} [category]
 * @returns {{ all: string[], any: string[] }}
 */
export function requiredFields(category) {
  return REQUIRED[fieldMode(category)];
}

/**
 * Valeur d'un champ de série : nombre strictement positif, sinon 0.
 * @param {object} set
 * @param {string} field
 * @returns {number}
 */
export function fieldValue(set, field) {
  const v = Number(set?.[field]);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/**
 * Une série est « renseignée » quand elle porte ce que sa catégorie exige :
 * poids ET répétitions pour une charge, les répétitions seules au poids du
 * corps (le lest ou l'assistance sont facultatifs), une durée, ou — en cardio —
 * une distance ou une durée.
 * @param {object} set
 * @param {string} [category]
 * @returns {boolean}
 */
export function isSetFilled(set, category) {
  if (!set) return false;
  const { all, any } = requiredFields(category);
  if (!all.every((f) => fieldValue(set, f) > 0)) return false;
  return any.length === 0 || any.some((f) => fieldValue(set, f) > 0);
}

/** Définition des colonnes par champ (hors libellés, qui dépendent du mode). */
const FIELD_INPUT = {
  weight:   { kind: 'decimal',  step: 0.5, inputmode: 'decimal' },
  reps:     { kind: 'integer',  step: 1,   inputmode: 'numeric' },
  duration: { kind: 'duration', step: 1,   inputmode: 'numeric' },
  distance: { kind: 'decimal',  step: 0.1, inputmode: 'decimal' },
};

/** Colonnes par mode : champ, clé d'en-tête, clé du libellé accessible. */
const COLUMNS = {
  weight:     [['weight', 'set.col_kg', 'set.aria_weight'],          ['reps', 'set.col_reps', 'set.aria_reps']],
  bodyweight: [['weight', 'set.col_added_kg', 'set.aria_added'],     ['reps', 'set.col_reps', 'set.aria_reps']],
  assisted:   [['weight', 'set.col_assist_kg', 'set.aria_assist'],   ['reps', 'set.col_reps', 'set.aria_reps']],
  reps:       [['reps', 'set.col_reps', 'set.aria_reps']],
  duration:   [['duration', 'set.col_duration', 'set.aria_duration']],
  cardio:     [['distance', 'set.col_km', 'set.aria_distance'],      ['duration', 'set.col_duration', 'set.aria_duration']],
};

/**
 * Colonnes de saisie d'une catégorie, dans l'ordre d'affichage.
 * @param {string} [category]
 * @returns {{
 *   field: string, kind: 'decimal'|'integer'|'duration', label: string,
 *   aria: (n: number|string) => string, step: number, inputmode: string, required: boolean,
 * }[]}
 */
export function setColumns(category) {
  const mode = fieldMode(category);
  const { all, any } = REQUIRED[mode];
  return COLUMNS[mode].map(([field, labelKey, ariaKey]) => ({
    field,
    ...FIELD_INPUT[field],
    label: t(labelKey),
    aria: (n) => t(ariaKey, { n }),
    required: all.includes(field) || any.includes(field),
  }));
}

// ── Durées ────────────────────────────────────────────────────

/**
 * Durée en horloge : « 0:05 », « 1:30 », « 1:02:03 ».
 * @param {number} seconds
 * @returns {string}
 */
export function formatClock(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Découpe des chiffres tapés en [heures, minutes, secondes], remplis par la droite. */
function _digitParts(digits) {
  const d = String(digits ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(-6);
  if (d === '') return null;
  const s = Number(d.slice(-2));
  const m = d.length > 2 ? Number(d.slice(-4, -2)) : 0;
  const h = d.length > 4 ? Number(d.slice(0, -4)) : 0;
  return [h, m, s];
}

/**
 * Chiffres tapés à la suite, remplis par la droite comme sur un four à
 * micro-ondes : « 5 » → 0:05, « 253 » → 2:53, « 13000 » → 1:30:00. Les
 * minutes ou secondes au-delà de 59 sont acceptées (« 90 » → 90 s).
 * @param {string} digits
 * @returns {number} secondes (0 si aucun chiffre)
 */
export function durationFromDigits(digits) {
  const parts = _digitParts(digits);
  if (!parts) return 0;
  const [h, m, s] = parts;
  return h * 3600 + m * 60 + s;
}

/**
 * Texte à montrer dans le champ PENDANT la frappe : les chiffres tels que
 * tapés, avec les deux-points à leur place (« 253 » → « 2:53 », « 90 » →
 * « 0:90 »). À la sortie du champ, on affiche formatClock(durationFromDigits()).
 * @param {string} text
 * @returns {string} '' si aucun chiffre non nul (effacer le dernier chiffre vide le champ)
 */
export function typingClock(text) {
  const d = String(text ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(-6);
  if (d === '' || Number(d) === 0) return '';
  const ss = d.slice(-2).padStart(2, '0');
  const mm = d.length > 2 ? d.slice(-4, -2) : '0';
  return d.length > 4 ? `${d.slice(0, -4)}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

/**
 * Analyse une durée écrite : « 1:30 », « 01:02:03 », ou un nombre de secondes
 * (« 90 »). Tolère les espaces. Les minutes et secondes au-delà de 59 sont
 * acceptées (« 0:90 » → 90).
 * @param {string|number} text
 * @returns {number|null} secondes, ou null si le texte n'est pas une durée
 */
export function parseDuration(text) {
  if (typeof text === 'number') return Number.isFinite(text) && text >= 0 ? Math.round(text) : null;
  const str = String(text ?? '').trim();
  if (!/^\d+(\s*:\s*\d+){0,2}$/.test(str)) return null;
  return str.split(':').reduce((total, part) => total * 60 + Number(part.trim()), 0);
}

// ── Valeurs de champ ──────────────────────────────────────────

/**
 * Valeur d'un champ telle qu'on l'écrit dans son champ de saisie : nombre à
 * point décimal pour un `<input type="number">`, horloge pour une durée.
 * @param {string} field
 * @param {number} value
 * @returns {string} '' si la valeur est nulle
 */
export function formatFieldValue(field, value) {
  const v = Number(value);
  if (!(v > 0)) return '';
  return field === 'duration' ? formatClock(v) : String(v);
}

/**
 * Texte d'un champ de saisie → valeur du champ (jamais négative).
 * Durée : chiffres remplis par la droite (voir durationFromDigits).
 * @param {string} field
 * @param {string} text
 * @returns {number}
 */
export function parseFieldValue(field, text) {
  if (field === 'duration') return durationFromDigits(text);
  const v = parseFloat(String(text ?? '').replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0) return 0;
  return field === 'reps' ? Math.round(v) : v;
}

// ── Affichage d'une série ─────────────────────────────────────

/** Signe du poids selon le mode : lest ajouté, assistance retirée. */
const WEIGHT_SIGN = { bodyweight: '+', assisted: '−' };

/**
 * Série en texte, selon la catégorie de l'exercice. Ce sont les valeurs
 * présentes qui décident de la forme (une série importée « à durée » dans un
 * exercice au poids du corps s'affiche en durée) ; la catégorie ne fixe que
 * le signe du poids.
 *
 * @param {object} set
 * @param {string} [category]
 * @param {{ compact?: boolean }} [opts] - compact : sans espaces (« 60kg×8 »)
 * @returns {string} '' si la série ne porte aucune valeur
 */
export function formatSet(set, category, opts = {}) {
  const compact = !!opts.compact;
  const sp   = compact ? '' : ' ';
  const mode = fieldMode(category);
  const w  = fieldValue(set, 'weight');
  const r  = fieldValue(set, 'reps');
  const d  = fieldValue(set, 'duration');
  const km = fieldValue(set, 'distance');

  if (km > 0) {
    const dist = `${formatNumber(km)}${sp}${t('set.unit_km')}`;
    return d > 0 ? t(compact ? 'set.distance_in_compact' : 'set.distance_in', { dist, time: formatClock(d) }) : dist;
  }
  if (w > 0 || r > 0) {
    const weight = w > 0 ? `${WEIGHT_SIGN[mode] ?? ''}${formatNumber(w)}${sp}${t('set.unit_kg')}` : '';
    if (w > 0 && r > 0) return `${weight}${sp}×${sp}${formatNumber(r)}`;
    if (w > 0) return weight;
    return tn('set.reps', r, { n: formatNumber(r) });
  }
  return d > 0 ? formatClock(d) : '';
}

// ── Types de série ────────────────────────────────────────────

const TYPE_ABBR_KEYS = {
  warmup:    'set.abbr_warmup',
  drop:      'set.abbr_drop',
  failure:   'set.abbr_failure',
  positive:  'set.abbr_positive',
  negative:  'set.abbr_negative',
  isometric: 'set.abbr_isometric',
  tempo:     'set.abbr_tempo',
};

// ── Séries à exécution contrôlée (tempo) ──────────────────────
//
// Quatre types de série portent des durées, en secondes entières, dans
// `set.tempo` = { pos, hold, neg } (seules les phases du type sont gardées) :
//   positive   phase concentrique ralentie (le muscle se contracte)  → pos
//   negative   phase excentrique freinée (le muscle s'allonge)       → neg
//   isometric  maintien sous tension, sans mouvement                 → hold
//   tempo      mixte : les trois phases, dans l'ordre du mouvement   → pos, hold, neg
// Ces séries comptent comme des séries de travail (records, repos).

/** Phases d'un mouvement, dans l'ordre d'exécution. */
export const TEMPO_PHASES = ['pos', 'hold', 'neg'];

const TEMPO_TYPE_PHASES = {
  positive:  ['pos'],
  negative:  ['neg'],
  isometric: ['hold'],
  tempo:     ['pos', 'hold', 'neg'],
};

/** Durées proposées au choix du type, faute de mieux (secondes). */
const DEFAULT_TEMPO = {
  positive:  { pos: 5 },
  negative:  { neg: 5 },
  isometric: { hold: 10 },
  tempo:     { pos: 3, hold: 1, neg: 3 },
};

/** Durée maximale d'une phase (secondes). */
export const TEMPO_MAX = 120;

/** Abréviation des phases (affichage du mixte : « P3 I1 N3 »). */
const PHASE_ABBR_KEYS = { pos: 'set.abbr_positive', hold: 'set.abbr_isometric', neg: 'set.abbr_negative' };

/**
 * Phases réglables d'un type de série.
 * @param {string} type
 * @returns {string[]} [] si le type ne porte pas de durée
 */
export function tempoPhases(type) {
  return TEMPO_TYPE_PHASES[type] ?? [];
}

/** Le type de série porte-t-il des durées (positive, négative, isométrique, mixte) ? */
export function isTempoType(type) {
  return Boolean(TEMPO_TYPE_PHASES[type]);
}

/**
 * Durées d'une série ramenées aux phases de son type : entiers bornés à
 * [0, TEMPO_MAX]. Une phase absente prend la durée par défaut du type.
 * @param {string} type
 * @param {object} [tempo]
 * @returns {object|null} null si le type ne porte pas de durée
 */
export function normalizeTempo(type, tempo) {
  const phases = tempoPhases(type);
  if (phases.length === 0) return null;
  const out = {};
  for (const phase of phases) {
    const raw = Number(tempo?.[phase]);
    const value = Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : DEFAULT_TEMPO[type][phase];
    out[phase] = Math.min(TEMPO_MAX, value);
  }
  return out;
}

/**
 * Durées à proposer quand une série prend un type à durée : celles de la
 * première série candidate du même type (dernière fois, série voisine…),
 * sinon celles par défaut.
 * @param {string} type
 * @param {Array<object|null|undefined>} [candidates] - par ordre de préférence
 * @returns {object|null}
 */
export function suggestTempo(type, candidates = []) {
  if (!isTempoType(type)) return null;
  const from = candidates.find((s) => s && s.type === type && s.tempo);
  return normalizeTempo(type, from?.tempo);
}

/**
 * Donne à une série son type, et les durées qui vont avec : gardées si elle
 * en avait déjà pour ce type, sinon proposées par suggestTempo ; retirées
 * pour un type sans durée. Modifie la série.
 * @param {object} set
 * @param {string} type
 * @param {Array<object>} [candidates] - voir suggestTempo
 */
export function applySetType(set, type, candidates = []) {
  const hadSameType = set.type === type;
  set.type = type;
  if (!isTempoType(type)) {
    delete set.tempo;
  } else {
    set.tempo = hadSameType && set.tempo
      ? normalizeTempo(type, set.tempo)
      : suggestTempo(type, candidates);
  }
}

/**
 * Durées d'une série, en texte court : « 5 s » pour une seule phase,
 * « P3 I1 N3 » pour le mixte. '' si la série n'en porte pas.
 * @param {object} set
 * @returns {string}
 */
export function formatTempo(set) {
  const tempo = set ? normalizeTempo(set.type, set.tempo) : null;
  if (!tempo) return '';
  const phases = tempoPhases(set.type);
  if (phases.length === 1) return `${formatNumber(tempo[phases[0]])} ${t('set.unit_s')}`;
  return phases.map((p) => `${t(PHASE_ABBR_KEYS[p])}${formatNumber(tempo[p])}`).join(' ');
}

/**
 * Forme la plus courte, pour le petit bouton de type : « 5s », « 3·1·3 ».
 * @param {object} set
 * @returns {string}
 */
export function formatTempoShort(set) {
  const tempo = set ? normalizeTempo(set.type, set.tempo) : null;
  if (!tempo) return '';
  const phases = tempoPhases(set.type);
  if (phases.length === 1) return `${tempo[phases[0]]}${t('set.unit_s')}`;
  return phases.map((p) => tempo[p]).join('·');
}

/**
 * Abréviation traduite d'un type de série (badge à la place du numéro).
 * @param {string} type
 * @returns {string} '' pour une série normale (elle porte son numéro)
 */
export function setTypeAbbr(type) {
  return TYPE_ABBR_KEYS[type] ? t(TYPE_ABBR_KEYS[type]) : '';
}

// ── Séries d'échauffement ─────────────────────────────────────

/** Montée en charge : part de la charge de travail et répétitions. */
const WARMUP_RAMP = [[0.4, 5], [0.6, 3], [0.8, 2]];

/**
 * Séries d'échauffement pour une charge de travail (calculateur façon
 * Strong) : barre à vide × 10 (exercice à la barre), puis 40 % × 5,
 * 60 % × 3 et 80 % × 2, arrondis au pas de charge (2,5 kg). Une valeur qui
 * ne monte pas par rapport à la précédente, ou qui atteint la charge de
 * travail, est sautée.
 * @param {number} working - charge de la première série de travail (kg)
 * @param {{ bar?: number, step?: number }} [opts] - bar : poids de la barre
 *   (0 = pas de barre), step : pas d'arrondi
 * @returns {{ weight: number, reps: number }[]}
 */
export function computeWarmupSets(working, { bar = 0, step = 2.5 } = {}) {
  const w = Number(working);
  if (!(w > 0)) return [];
  const out = [];
  if (bar > 0 && w >= bar * 1.5) out.push({ weight: bar, reps: 10 });
  for (const [pct, reps] of WARMUP_RAMP) {
    let weight = Math.round((w * pct) / step) * step;
    if (bar > 0) weight = Math.max(weight, bar);
    weight = Math.round(weight * 100) / 100;
    const last = out.length ? out[out.length - 1].weight : 0;
    if (weight <= 0 || weight <= last || weight >= w) continue;
    out.push({ weight, reps });
  }
  return out;
}

// ── RPE (effort ressenti) ─────────────────────────────────────

/**
 * Valeurs proposées par le sélecteur de RPE (comme Strong : 6 à 10 par
 * demi-point). Un RPE importé hors de cette liste reste accepté s'il est
 * entre 1 et 10 (voir normalizeRpe).
 */
export const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

/**
 * RPE valide : nombre de 1 à 10 arrondi au demi-point, sinon null.
 * @param {*} value
 * @returns {number|null}
 */
export function normalizeRpe(value) {
  const n = Number(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 1 || n > 10) return null;
  return Math.round(n * 2) / 2;
}

/**
 * RPE d'une série en texte court : « @8 », « @8,5 » ; '' si elle n'en a pas.
 * @param {object} set
 * @returns {string}
 */
export function formatRpe(set) {
  const rpe = normalizeRpe(set?.rpe);
  return rpe === null ? '' : `@${formatNumber(rpe)}`;
}

/**
 * La série consomme-t-elle un numéro ? Comme dans Strong, seules les séries
 * normales sont numérotées : échauffement, dégressive et échec affichent leur
 * lettre, et une ligne de minuteur n'est pas une série (1, D, 2, 3).
 * @param {object} set
 * @returns {boolean}
 */
export function isNumberedSet(set) {
  return Boolean(set) && (set.type === 'normal' || !set.type);
}
