/**
 * strong-import.js — Import de séances depuis un export CSV de l'app Strong
 * Gros Monsieur PWA
 *
 * Formats d'entrée (champs entre guillemets doubles possibles, retours à la
 * ligne permis à l'intérieur des champs) :
 *  - ancien export Strong, séparateur ';' :
 *      Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;
 *      Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes
 *  - export Strong 2026, séparateur ',' :
 *      Date,Timezone,Workout,Workout Duration (s),Group,Exercise,Set,
 *      Weight (kg),Reps,RPE,Distance (m),Duration (s),Rest Timer (s),
 *      Workout Notes,Exercise Notes
 *
 * Flux : pickCsvFile() → parseStrongCsv() → suggestMatches() → runImport().
 * Les sessions produites suivent EXACTEMENT le schéma de _finishSession()
 * (js/pages/session.js) pour s'afficher parfaitement dans l'historique.
 */

import { t } from '../i18n.js';
import { uid, normalize } from './helpers.js';
import { computeDerived } from './stats.js';
import { normalizeRpe } from './set-fields.js';
import { dbTransaction } from '../db.js';

/** En-tête exact de l'ancien export CSV Strong (13 colonnes, séparateur ';').
 *  C'est aussi le format de l'export CSV de Gros Monsieur (export.js). */
const STRONG_HEADER = [
  'Workout #', 'Date', 'Workout Name', 'Duration (sec)', 'Exercise Name',
  'Set Order', 'Weight (kg)', 'Reps', 'RPE', 'Distance (meters)',
  'Seconds', 'Notes', 'Workout Notes',
];

/** Index des colonnes (voir STRONG_HEADER). */
const COL = {
  workout: 0, date: 1, name: 2, duration: 3, exercise: 4,
  order: 5, weight: 6, reps: 7, rpe: 8, distance: 9,
  seconds: 10, notes: 11, workoutNotes: 12,
};

/**
 * En-tête du nouvel export CSV Strong (2026 : 15 colonnes, séparateur ',').
 * Plus de « Workout # » : une séance se reconnaît à sa date et à son nom.
 * Le minuteur de repos et la note d'exercice ne sont plus des lignes à part
 * mais des colonnes de chaque série (la note y est répétée). « Group » est la
 * lettre de superset (sans équivalent ici, ignorée).
 */
const STRONG_HEADER_2026 = [
  'Date', 'Timezone', 'Workout', 'Workout Duration (s)', 'Group', 'Exercise',
  'Set', 'Weight (kg)', 'Reps', 'RPE', 'Distance (m)', 'Duration (s)',
  'Rest Timer (s)', 'Workout Notes', 'Exercise Notes',
];

/** Index des colonnes (voir STRONG_HEADER_2026). */
const COL_2026 = {
  date: 0, timezone: 1, name: 2, duration: 3, group: 4, exercise: 5,
  order: 6, weight: 7, reps: 8, rpe: 9, distance: 10, seconds: 11,
  rest: 12, workoutNotes: 13, notes: 14,
};

/**
 * Table d'équivalence des suffixes de matériel Strong (en anglais) → catalogue
 * (en français, voir exercises-seed.js) :
 *   (Barbell)        → (Barre)
 *   (Dumbbell)       → (Haltère)
 *   (Cable)          → (Poulie), à défaut (Machine) (Cable Fly/Row/Curl (Machine)
 *                      du catalogue d'origine)
 *   (Bodyweight)     → (Poids corporel)
 *   (Smith Machine)  → (Barre guidée)
 *   (Band)           → (Élastique)
 *   (Assisted)       → (Assisté) / (Assistée)
 *   (Plate)          → (Disque)
 *   (Stability Ball) → (Ballon)
 *   (Machine), (Kettlebell) → identiques (aucune traduction)
 * « (Haltères) » reste accepté : c'était le suffixe de certains exercices
 * avant l'harmonisation du catalogue, et un exercice de base dont le
 * renommage a été bloqué par un homonyme personnalisé le porte encore. Pour
 * la même raison un nom resté en « (Barbell) » se retrouve par égalité stricte.
 * Les motifs et variantes sont exprimés en forme normalisée (normalize()).
 */
const STRONG_SUFFIX_VARIANTS = [
  [/\(barbell\)/,        ['(barre)']],
  [/\(dumbbell\)/,       ['(haltere)', '(halteres)']],
  [/\(cable\)/,          ['(poulie)', '(machine)']],
  [/\(bodyweight\)/,     ['(poids corporel)']],
  [/\(smith machine\)/,  ['(barre guidee)']],
  [/\(band\)/,           ['(elastique)']],
  [/\(assisted\)/,       ['(assiste)', '(assistee)']],
  [/\(plate\)/,          ['(disque)']],
  [/\(stability ball\)/, ['(ballon)']],
];

/**
 * Noms de Strong qui diffèrent de ceux du catalogue au-delà du suffixe
 * (nom français, autre libellé, autre suffixe) → id de l'exercice du catalogue.
 * Clés en forme normalisée (normalize()). Consultée après l'égalité de nom :
 * un exercice existant qui porte exactement le nom importé l'emporte toujours.
 */
const STRONG_NAME_ALIASES = {
  // Poids du corps
  'pull up':                      'ex_pullup',
  'chin up':                      'ex_chinup',
  'wide pull up':                 'ex_pullup_wide',
  'pull up (assisted)':           'ex_pullup_assisted',
  'chin up (assisted)':           'ex_chinup_assisted',
  'triceps dip':                  'ex_dips',
  'triceps dip (assisted)':       'ex_dips_assisted',
  'bench dip':                    'ex_dips_bench',
  'push up':                      'ex_pushup',
  'push up (knees)':              'ex_pushup_knees',
  'plank':                        'ex_plank_duration',
  'reverse plank':                'ex_reverse_plank_duration',
  'burpee':                       'ex_burpees',
  'mountain climber':             'ex_mountain_climbers',
  'bicycle crunch':               'ex_bicycle_crunch',
  'flat leg raise':               'ex_leg_raise',
  'lunge (bodyweight)':           'ex_lunges_bodyweight',
  // Charges
  'lunge (dumbbell)':             'ex_lunges_dumbbell',
  'chest fly':                    'ex_pec_deck_machine',
  'straight arm pulldown':        'ex_straight_arm_pulldown_cable',
  'straight arm pulldows':        'ex_straight_arm_pulldown_cable',   // faute de frappe courante dans Strong
  'bench press (dumbbell)':       'ex_dumbbell_press',
  'incline bench press (dumbbell)': 'ex_incline_dumbbell_press',
  'overhead press (dumbbell)':    'ex_shoulder_press_dumbbell',
  'triceps extension (dumbbell)': 'ex_tricep_overhead_extension_dumbbell',
  'bent over one arm row (dumbbell)': 'ex_dumbbell_row',
  'bulgarian split squat':        'ex_bulgarian_split_squat_dumbbell',
  'front squat (barbell)':        'ex_front_squat_barbell',
  'strict military press (barbell)': 'ex_military_press_barbell',
  'bench press - close grip (barbell)': 'ex_close_grip_bench_press_barbell',
  'push press':                   'ex_push_press_barbell',
  'hack squat':                   'ex_hack_squat_machine',
  'leg press':                    'ex_leg_press_machine',
  'hip abductor (machine)':       'ex_hip_abduction_machine',
  'lying leg curl (machine)':     'ex_leg_curl_machine',
  'seated calf raise (plate loaded)': 'ex_seated_calf_raise_machine',
  'shoulder press (plate loaded)':    'ex_shoulder_press_machine',
  'seated row (cable)':           'ex_cable_row_machine',
  'bicep curl (cable)':           'ex_cable_curl_machine',
  'triceps pushdown (cable - straight bar)': 'ex_tricep_pushdown_machine',
  'cable crossover':              'ex_cable_fly_machine',
  'lat pulldown (single arm)':    'ex_lat_pulldown_single_arm_cable',
  // Cardio et durée
  'running':                      'ex_running_cardio',
  'running (treadmill)':          'ex_treadmill_cardio',
  'walking':                      'ex_walking_cardio',
  'hiking':                       'ex_hiking_cardio',
  'cycling':                      'ex_cycling_cardio',
  'cycling (indoor)':             'ex_stationary_bike_cardio',
  'swimming':                     'ex_swimming_cardio',
  'rowing (machine)':             'ex_rowing_machine_cardio',
  'elliptical machine':           'ex_elliptical_cardio',
  'jump rope':                    'ex_jump_rope_cardio',
  'climbing':                     'ex_climbing_cardio',
  'skating':                      'ex_skating_cardio',
  'skiing':                       'ex_skiing_cardio',
  'stretching':                   'ex_stretching_duration',
  'yoga':                         'ex_yoga_duration',
  'aerobics':                     'ex_aerobics_duration',
};

// ── Sélection + lecture du fichier ────────────────────────────

/**
 * Répare un texte UTF-8 doublement encodé (mojibake « Ã© », « Ã¨ », « Ã® »…).
 * Détection : « Ã » suivi d'un caractère U+0080–U+00BF. Réparation :
 * ré-encodage latin1 → UTF-8. La version réparée n'est conservée que si
 * elle contient strictement moins de « Ã » que l'originale.
 * @param {string} text
 * @returns {string} Texte réparé, ou l'original si la réparation n'apporte rien
 */
export function repairMojibake(text) {
  if (!/\u00C3[\u0080-\u00BF]/.test(text)) return text;

  let repaired;
  try {
    repaired = new TextDecoder('utf-8').decode(
      Uint8Array.from(text, (c) => c.charCodeAt(0) & 0xff)
    );
  } catch {
    return text;
  }

  const countA = (s) => (s.match(/Ã/g) || []).length;
  return countA(repaired) < countA(text) ? repaired : text;
}

/**
 * Ouvre un sélecteur de fichier CSV, lit le fichier choisi en ArrayBuffer,
 * le décode en UTF-8 et répare un éventuel double encodage (mojibake).
 *
 * Même pattern robuste que le sélecteur d'export.js : résolution unique,
 * événement "cancel" (Chrome 113+) + fallback focus avec re-vérification
 * de input.files (l'événement "change" peut être différé sur iOS).
 *
 * @returns {Promise<string|null>} Contenu texte du CSV, ou null si annulé
 */
export function pickCsvFile() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv';

    let resolved = false;

    const done = (file) => {
      if (resolved) return;
      resolved = true;
      document.body.removeChild(input);

      if (!file) {
        resolve(null);
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const text = new TextDecoder('utf-8').decode(e.target.result);
          resolve(repairMojibake(text));
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
      reader.readAsArrayBuffer(file);
    };

    input.addEventListener('change', () => done(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => done(null));

    // Fallback : résolution après que la fenêtre reprend le focus
    // (l'utilisateur a fermé le dialogue sans choisir).
    window.addEventListener(
      'focus',
      () => {
        // Délai généreux pour laisser l'événement "change" passer en premier.
        setTimeout(() => {
          done(input.files?.[0] ?? null);
        }, 1000);
      },
      { once: true }
    );

    input.style.display = 'none';
    document.body.appendChild(input);
    input.click();
  });
}

// ── Parsing CSV ───────────────────────────────────────────────

/**
 * Découpe un texte CSV en lignes de champs.
 * Petit automate : gère les champs entre guillemets, les guillemets
 * échappés ("") et les retours à la ligne à l'intérieur des champs.
 * Les lignes entièrement vides sont ignorées.
 * @param {string} text
 * @param {string} [sep=';'] - Séparateur de champs
 * @returns {string[][]}
 */
function _parseCsvRows(text, sep = ';') {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  const pushField = () => { row.push(field); field = ''; };
  const pushRow   = () => { pushField(); rows.push(row); row = []; };

  while (i < text.length) {
    const c = text[i];

    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; } // "" échappé
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }

    if (c === '"')  { inQuotes = true; i++; continue; }
    if (c === sep)  { pushField(); i++; continue; }
    if (c === '\r') { if (text[i + 1] === '\n') i++; pushRow(); i++; continue; }
    if (c === '\n') { pushRow(); i++; continue; }

    field += c; i++;
  }

  // Dernière ligne sans retour final
  if (field !== '' || row.length > 0) pushRow();

  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ''));
}

/**
 * Parse un timestamp local depuis "YYYY-MM-DD HH:MM:SS" (heure locale).
 * @param {string} str
 * @returns {number} Timestamp ms, ou 0 si non parsable
 */
function _parseLocalDate(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(str);
  if (m) {
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime();
  }
  const ts = new Date(str.replace(' ', 'T')).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

/**
 * Parse une date de l'export Strong 2026 : heure locale du fuseau indiqué
 * dans la colonne Timezone (« Europe/Paris (+02:00) [device] »). Le décalage
 * donne l'instant exact ; sans décalage lisible, heure locale de l'appareil.
 * @param {string} dateStr - "YYYY-MM-DD HH:MM:SS"
 * @param {string} tzStr
 * @returns {number} Timestamp ms, ou 0 si non parsable
 */
function _parseZonedDate(dateStr, tzStr) {
  const d   = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(dateStr);
  const off = /\(([+-])(\d{2}):(\d{2})\)/.exec(tzStr || '');
  if (!d || !off) return _parseLocalDate(dateStr);
  const offsetMin = (off[1] === '-' ? -1 : 1) * (+off[2] * 60 + +off[3]);
  return Date.UTC(+d[1], +d[2] - 1, +d[3], +d[4], +d[5], +(d[6] || 0)) - offsetMin * 60000;
}

/** Vrai si `header` (trimé) est exactement `expected`. */
function _headerIs(header, expected) {
  return header.length === expected.length && expected.every((h, i) => header[i] === h);
}

/**
 * Ramène chaque ligne d'un export Strong, ancien ou 2026, à une forme commune.
 * @param {string} text
 * @returns {{
 *   key: string, name: string, startTime: number, durationSec: number,
 *   exercise: string, order: string, weight: string, reps: string,
 *   seconds: string, distance: string, note: string, rest: string|null,
 * }[]}
 *   `order` vaut un numéro, W/D/F, ou (ancien format) 'Rest Timer' / 'Note'.
 *   `rest` (2026) : repos programmé après la série, en secondes ; null avant.
 * @throws {Error} Si l'en-tête ne correspond à aucun export Strong connu
 */
function _readStrongRecords(text) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0];

  // Ancien format (';')
  let rows = _parseCsvRows(clean, ';');
  if (rows.length > 0 && _headerIs(rows[0].map((h) => h.trim()), STRONG_HEADER)) {
    return rows.slice(1)
      .filter((row) => row.length >= STRONG_HEADER.length && row[COL.workout].trim())
      .map((row) => ({
        key:         row[COL.workout].trim(),
        name:        row[COL.name].trim(),
        startTime:   _parseLocalDate(row[COL.date].trim()),
        durationSec: parseInt(row[COL.duration], 10) || 0,
        exercise:    row[COL.exercise].trim(),
        order:       row[COL.order].trim(),
        weight:      row[COL.weight],
        reps:        row[COL.reps],
        rpe:         row[COL.rpe],
        seconds:     row[COL.seconds],
        distance:    row[COL.distance],
        note:        row[COL.notes].trim(),
        rest:        null,
      }));
  }

  // Format 2026 (',')
  if (firstLine.includes(',')) {
    rows = _parseCsvRows(clean, ',');
    if (rows.length > 0 && _headerIs(rows[0].map((h) => h.trim()), STRONG_HEADER_2026)) {
      const C = COL_2026;
      return rows.slice(1)
        .filter((row) => row.length >= STRONG_HEADER_2026.length && row[C.date].trim())
        .map((row) => ({
          key:         `${row[C.date].trim()}|${row[C.name].trim()}`,
          name:        row[C.name].trim(),
          startTime:   _parseZonedDate(row[C.date].trim(), row[C.timezone]),
          durationSec: parseInt(row[C.duration], 10) || 0,
          exercise:    row[C.exercise].trim(),
          order:       row[C.order].trim(),
          weight:      row[C.weight],
          reps:        row[C.reps],
          rpe:         row[C.rpe],
          seconds:     row[C.seconds],
          distance:    row[C.distance],
          note:        row[C.notes].trim(),
          rest:        row[C.rest],
        }));
    }
  }

  throw new Error(t('strong.invalid'));
}

/** Set 'timer' (minuteur de repos) d'une séance importée. */
function _timerSet(duration) {
  return { type: 'timer', duration, completed: true, weight: 0, reps: 0, isPR: false };
}

/**
 * Parse le contenu d'un export CSV Strong (ancien format ou format 2026).
 *
 * @param {string} text - Contenu du fichier (déjà décodé/réparé)
 * @returns {{
 *   workouts: {
 *     name: string,
 *     startTime: number,
 *     durationSec: number,
 *     exercises: { name: string, note: string, sets: object[] }[],
 *   }[],
 *   exerciseNames: { name: string, workoutCount: number }[],
 * }}
 * - workouts : groupés par « Workout # » (ancien format) ou par date + nom
 *   (format 2026), ordre des lignes préservé. Les blocs
 *   d'un même exercice (même nom réapparaissant plus loin dans la séance)
 *   sont fusionnés à la suite dans le même exercice.
 * - exerciseNames : noms distincts (trimés) dans l'ordre de première
 *   apparition, avec le nombre de séances où chacun apparaît.
 * @throws {Error} Si l'en-tête ne correspond pas à un export Strong
 */
export function parseStrongCsv(text) {
  const records = _readStrongRecords(text);

  const workoutsByKey = new Map(); // clé de séance → workout (+ index _byName)
  const namesOrder    = [];        // noms distincts, ordre de première apparition
  const nameWorkouts  = new Map(); // nom → Set(clé de séance)

  for (const rec of records) {
    const key = rec.key;

    let workout = workoutsByKey.get(key);
    if (!workout) {
      workout = {
        name:        rec.name,
        startTime:   rec.startTime,
        durationSec: rec.durationSec,
        exercises:   [],
        _byName:     new Map(), // fusion des blocs d'un même exercice
      };
      workoutsByKey.set(key, workout);
    }

    const exName = rec.exercise;
    if (!exName) continue;

    let exercise = workout._byName.get(exName);
    if (!exercise) {
      exercise = { name: exName, note: '', sets: [] };
      workout._byName.set(exName, exercise);
      workout.exercises.push(exercise);
    }

    if (!nameWorkouts.has(exName)) {
      nameWorkouts.set(exName, new Set());
      namesOrder.push(exName);
    }
    nameWorkouts.get(exName).add(key);

    const order   = rec.order;
    const seconds = Math.round(parseFloat(rec.seconds) || 0);

    // Ancien format : minuteur de repos → set 'timer' à sa place (ignoré si vide/0)
    if (order === 'Rest Timer') {
      if (seconds > 0) exercise.sets.push(_timerSet(seconds));
      continue;
    }

    // Ancien format : note d'exercice → concaténée à la note (' — ' si plusieurs)
    if (order === 'Note') {
      if (rec.note) {
        exercise.note = exercise.note ? `${exercise.note} — ${rec.note}` : rec.note;
      }
      continue;
    }

    // Série : numérique = normale, D = dégressive, F = échec, W = échauffement
    let type = null;
    if (/^\d+$/.test(order))   type = 'normal';
    else if (order === 'D')    type = 'drop';
    else if (order === 'F')    type = 'failure';
    else if (order === 'W')    type = 'warmup';
    if (!type) continue; // valeur inconnue : ignorée (défensif)

    // Format 2026 : la note d'exercice est répétée sur chaque série,
    // elle n'est reprise qu'une fois.
    if (rec.rest !== null && rec.note && !exercise.note.split(' — ').includes(rec.note)) {
      exercise.note = exercise.note ? `${exercise.note} — ${rec.note}` : rec.note;
    }

    const set = {
      type,
      weight:    parseFloat(rec.weight) || 0,
      reps:      parseInt(rec.reps, 10) || 0,
      completed: true,
      isPR:      false,
    };
    // Exercice à durée (type Plank) : Seconds sans reps → duration
    if (seconds > 0 && set.reps <= 0) set.duration = seconds;
    // Distance en mètres → kilomètres (champ 'distance' des exercices cardio)
    const meters = parseFloat(rec.distance) || 0;
    if (meters > 0) set.distance = Math.round(meters) / 1000;
    // RPE noté dans Strong (colonne vide le plus souvent)
    const rpe = normalizeRpe(rec.rpe);
    if (rpe !== null) set.rpe = rpe;

    exercise.sets.push(set);

    // Format 2026 : repos programmé après la série → set 'timer' à la suite
    const rest = Math.round(parseFloat(rec.rest) || 0);
    if (rest > 0) exercise.sets.push(_timerSet(rest));
  }

  const workouts = [...workoutsByKey.values()];
  for (const w of workouts) delete w._byName;

  const exerciseNames = namesOrder.map((name) => ({
    name,
    workoutCount: nameWorkouts.get(name).size,
  }));

  return { workouts, exerciseNames };
}

// ── Suggestion de correspondances ─────────────────────────────

/**
 * Suggère, pour chaque nom d'exercice importé, l'exercice existant
 * correspondant :
 *  1. égalité exacte (après trim) ;
 *  2. égalité en forme normalisée (minuscules, sans accents) ;
 *  3. table des noms Strong qui diffèrent du catalogue (STRONG_NAME_ALIASES) :
 *     « Pull Up » retrouve « Traction », si cet exercice est présent ; elle
 *     passe avant les suffixes, plus généraux (« Seated Row (Cable) » est la
 *     « Cable Row (Machine) » du catalogue, pas la « Seated Row (Machine) ») ;
 *  4. égalité après traduction des suffixes de matériel Strong → catalogue
 *     (voir STRONG_SUFFIX_VARIANTS) : « Bench Press (Barbell) » retrouve
 *     « Bench Press (Barre) ».
 *
 * @param {({name: string}|string)[]} exerciseNames - Noms importés
 * @param {object[]} existingExercises - Exercices existants (seed + persos)
 * @returns {Map<string, string|null>} nom importé → id existant suggéré ou null
 */
export function suggestMatches(exerciseNames, existingExercises) {
  const byExact  = new Map();
  const byNorm   = new Map();
  const knownIds = new Set();
  for (const ex of existingExercises) {
    if (!ex || typeof ex.name !== 'string') continue;
    knownIds.add(ex.id);
    const nameTrim = ex.name.trim();
    if (!byExact.has(nameTrim)) byExact.set(nameTrim, ex.id);
    const norm = normalize(nameTrim);
    if (!byNorm.has(norm)) byNorm.set(norm, ex.id);
  }

  const result = new Map();
  for (const entry of exerciseNames) {
    const name = String(typeof entry === 'string' ? entry : entry.name).trim();

    // 1. Exact
    let id = byExact.get(name) ?? null;

    // 2. Normalisé
    if (!id) id = byNorm.get(normalize(name)) ?? null;

    // 3. Table des noms Strong qui diffèrent du catalogue
    if (!id) {
      const alias = STRONG_NAME_ALIASES[normalize(name)];
      if (alias && knownIds.has(alias)) id = alias;
    }

    // 4. Traduction des suffixes Strong → seed (en forme normalisée)
    if (!id) {
      const norm = normalize(name);
      outer:
      for (const [pattern, variants] of STRONG_SUFFIX_VARIANTS) {
        if (!pattern.test(norm)) continue;
        for (const variant of variants) {
          const candidate = byNorm.get(norm.replace(pattern, variant));
          if (candidate) { id = candidate; break outer; }
        }
      }
    }

    result.set(name, id);
  }
  return result;
}

// ── Import ────────────────────────────────────────────────────

/**
 * Importe les workouts parsés dans IndexedDB.
 *
 * - `mapping` : nom importé → id d'exercice existant, ou 'create' pour créer
 *   un exercice personnalisé (défauts du formulaire de création :
 *   category 'barbell', muscleGroup ''). Si un exercice existant porte déjà
 *   ce nom (index unique `name`), il est réutilisé au lieu d'être créé.
 * - Déduplication : un workout est ignoré si une session existante — ou déjà
 *   importée dans ce lot — a exactement le même startTime (ms).
 * - Valeurs dérivées (records, bestSet, totalVolume, prCount, usageCount) :
 *   calculées par computeDerived() (stats.js, la règle unique de l'appli) sur
 *   l'historique fusionné, existant + importé. Importer des séances plus
 *   ANCIENNES que celles déjà en base peut déplacer un record : les séances
 *   existantes dont une valeur change sont donc réécrites elles aussi, et
 *   `usageCount` est recompté sur tout l'historique.
 * - Écriture : UNE SEULE transaction ['exercises','sessions'] — atomique,
 *   toute erreur = rien d'écrit.
 *
 * Les tableaux et objets reçus ne sont pas modifiés.
 *
 * @param {object} params
 * @param {object[]} params.workouts - Workouts issus de parseStrongCsv
 * @param {Map<string, string>} params.mapping - nom importé → exerciseId | 'create'
 * @param {object[]} params.existingSessions - Sessions déjà en base
 * @param {object[]} params.existingExercises - Exercices déjà en base
 * @returns {Promise<{imported: number, skipped: number, createdExercises: number}>}
 */
export async function runImport({ workouts, mapping, existingSessions, existingExercises }) {
  const map = mapping instanceof Map ? mapping : new Map();

  // ── Étape 1 : résolution du mapping / exercices à créer (hors transaction)
  const existingById = new Map();
  const byExactName  = new Map(); // nom exact → objet exercice (index unique `name`)
  for (const ex of existingExercises) {
    if (!ex || !ex.id) continue;
    existingById.set(ex.id, ex);
    if (typeof ex.name === 'string' && !byExactName.has(ex.name)) {
      byExactName.set(ex.name, ex);
    }
  }

  const created     = [];        // nouveaux exercices personnalisés à insérer
  const resolvedIds = new Map(); // nom importé → exerciseId final
  const nameById    = new Map(); // id → nom (pour exerciseName des sessions)

  /** Résout (ou crée) l'exercice cible d'un nom importé. */
  const resolveId = (name) => {
    if (resolvedIds.has(name)) return resolvedIds.get(name);

    const target = map.get(name);
    let exObj = (target && target !== 'create') ? (existingById.get(target) ?? null) : null;

    if (!exObj) {
      // 'create' (ou id introuvable) : réutilise un exercice du même nom
      // si l'index unique `name` en contient déjà un, sinon crée.
      exObj = byExactName.get(name) ?? null;
      if (!exObj) {
        exObj = {
          id:          uid(),
          name,
          category:    'barbell', // défauts du formulaire de création (exercices.js)
          muscleGroup: '',
          isCustom:    true,
          isArchived:  false,
          usageCount:  0,
          createdAt:   Date.now(),
        };
        created.push(exObj);
        byExactName.set(name, exObj); // pas de doublon au sein du lot
      }
    }

    resolvedIds.set(name, exObj.id);
    nameById.set(exObj.id, exObj.name);
    return exObj.id;
  };

  for (const name of map.keys()) resolveId(name);

  // ── Déduplication sur startTime (existantes + déjà importées dans ce lot)
  const seenTimes = new Set(existingSessions.map((s) => s.startTime));
  const toImport  = [];
  let skipped     = 0;
  for (const w of workouts) {
    if (seenTimes.has(w.startTime)) { skipped++; continue; }
    seenTimes.add(w.startTime);
    toImport.push(w);
  }

  // ── Étape 2 : construction des sessions (schéma exact de _finishSession).
  //    Les valeurs dérivées sont posées à l'étape 3.
  const now = Date.now();
  const sessions = toImport.map((w) => ({
    id:          uid(),
    routineId:   null,
    name:        w.name || t('session.free_name'),
    startTime:   w.startTime,
    endTime:     w.startTime + w.durationSec * 1000,
    duration:    w.durationSec,
    exercises:   w.exercises.map((we) => {
      const exerciseId = resolveId(we.name);
      return {
        exerciseId,
        exerciseName: nameById.get(exerciseId) ?? we.name,
        sets:         we.sets.map((s) => ({ ...s })),
        note:         we.note || '',
        bestSet:      null,
      };
    }),
    totalVolume: 0,
    prCount:     0,
    createdAt:   now,
  }));

  // ── Étape 3 : valeurs dérivées sur l'historique fusionné. computeDerived
  //    ne renvoie que les enregistrements à corriger : les séances importées
  //    qu'il ne renvoie pas (aucune série chiffrée) s'écrivent telles quelles,
  //    et les séances existantes qu'il renvoie sont réécrites.
  const derived = computeDerived(
    [...existingSessions, ...sessions],
    [...existingById.values(), ...created]
  );
  const fixedSessions  = new Map(derived.sessions.map((s) => [s.id, s]));
  const fixedExercises = new Map(derived.exercises.map((ex) => [ex.id, ex]));
  const importedIds    = new Set(sessions.map((s) => s.id));
  const createdIds     = new Set(created.map((ex) => ex.id));

  const sessionsToPut = [
    ...sessions.map((s) => fixedSessions.get(s.id) ?? s),
    ...derived.sessions.filter((s) => !importedIds.has(s.id)),
  ];
  const exercisesToPut = [
    ...created.map((ex) => fixedExercises.get(ex.id) ?? ex),
    ...derived.exercises.filter((ex) => !createdIds.has(ex.id)),
  ];

  // ── Étape 4 : écriture atomique (une seule transaction multi-stores)
  await dbTransaction(['exercises', 'sessions'], 'readwrite', (tx) => {
    const exStore   = tx.objectStore('exercises');
    const sessStore = tx.objectStore('sessions');
    for (const ex of exercisesToPut)     exStore.put(ex);
    for (const session of sessionsToPut) sessStore.put(session);
  });

  return {
    imported:         sessions.length,
    skipped,
    createdExercises: created.length,
  };
}
