/**
 * export.js — Export / Import des données de l'application
 * Gros Monsieur PWA
 *
 * Format d'échange JSON (version 3) :
 * {
 *   version: 3,
 *   exportedAt: <timestamp ms>,
 *   profile: { ... },
 *   exercises: [ ...exercices personnalisés uniquement... ],
 *   exerciseStates: [ { id, isArchived, usageCount, note?, rest? }, ... ],
 *   routines: [ ... ],
 *   sessions: [ ... ],
 *   measurements: [ ... ]
 * }
 *
 * Les exercices du catalogue de base (isCustom !== true) ne sont pas exportés
 * en entier : ils se rechargent au démarrage. Seul ce que l'utilisateur y a
 * changé l'est, dans `exerciseStates` (archivage, compteur d'utilisation, note,
 * durées de repos) — et seulement pour les exercices qui s'écartent de l'état
 * d'origine.
 *
 * Version 2 : sans `note` ni `rest` dans `exerciseStates`. Toujours
 * importable ; comme le fichier ne dit rien des notes et des repos des
 * exercices de base, ceux déjà enregistrés sont laissés tels quels.
 *
 * Version 1 (anciens fichiers) : identique sans `exerciseStates`. Toujours
 * importable ; l'état des exercices de base est alors laissé tel quel.
 *
 * Toutes les fonctions renvoient un résultat structuré
 * `{ success, code, message, ... }` et ne lèvent pas d'exception : l'appelant
 * décide quoi afficher d'après `code`, sans comparer de textes.
 *
 * Exports CSV (lisibles dans un tableur, en plus de la sauvegarde JSON) :
 *
 *   exportCsv()             → toutes les séances, au format de l'export CSV de
 *                             l'appli Strong (voir buildStrongCsv). Le fichier
 *                             se réimporte par « Import Strong »
 *                             (js/utils/strong-import.js).
 *   exportMeasurementsCsv() → toutes les mesures (voir buildMeasurementsCsv).
 *
 * Toutes deux renvoient un ExportResult et s'enregistrent comme l'export JSON
 * (plugin natif FileSaver dans l'APK, lien de téléchargement ailleurs). Elles
 * doivent être appelées depuis un geste de l'utilisateur. Un CSV n'est PAS une
 * sauvegarde complète (ni routines, ni profil, ni séries non cochées) : il ne
 * met pas à jour la date du dernier export (getLastExportTime).
 */

import {
  dbGetProfile,
  dbGetAllExercises,
  dbGetAllRoutines,
  dbGetAllSessions,
  dbGetAllMeasurements,
  dbTransaction,
} from '../db.js';
import { t, tn, getLocale } from '../i18n.js';
import { normalizeRpe, NOTE_MAX_LENGTH, REST_KINDS } from './set-fields.js';

/** Version courante du format d'export. Incrémenter si la structure change. */
const EXPORT_VERSION = 3;

/** Première version dont `exerciseStates` porte aussi la note et les repos. */
const EXTRAS_SINCE_VERSION = 3;

/** Champs de premier niveau obligatoires dans un fichier d'import. */
const REQUIRED_FIELDS = ['version', 'exportedAt', 'exercises', 'routines', 'sessions', 'measurements'];

/** Brouillon de la séance en cours (écrit par js/pages/session.js). */
const DRAFT_KEY = 'gm-active-session';

/** Timestamp (ms) du dernier export réussi. */
const LAST_EXPORT_KEY = 'gm-last-export';

/**
 * @typedef {Object} ExportResult
 * @property {boolean} success            - true si le fichier a été produit
 * @property {'ok'|'cancelled'|'empty'|'error'} code
 *   - `ok`        : fichier enregistré (APK) ou téléchargement déclenché (navigateur)
 *   - `cancelled` : l'utilisateur a fermé le sélecteur de documents (APK uniquement)
 *   - `empty`     : rien à exporter (exports CSV uniquement) ; aucun fichier produit
 *   - `error`     : échec ; détail dans `message`
 * @property {string} message             - texte traduit, affichable tel quel
 * @property {string} [fileName]          - nom du fichier (si `ok`)
 * @property {number} [count]             - exports CSV : nombre de séances ou de mesures écrites (si `ok`)
 */

/**
 * @typedef {Object} ImportInfo — ce que reçoit la fonction de confirmation
 * @property {number} exportedAt    - timestamp (ms) de l'export importé
 * @property {string} dateLabel     - même date, formatée dans la langue active
 * @property {number} version       - version du format du fichier
 * @property {number} sessions      - nombre de séances du fichier
 * @property {number} routines      - nombre de routines
 * @property {number} measurements  - nombre de mesures
 * @property {number} exercises     - nombre d'exercices personnalisés
 */

/**
 * @typedef {Object} ImportResult
 * @property {boolean} success
 * @property {'ok'|'no_file'|'cancelled'|'invalid'|'session_active'|'error'} code
 *   - `ok`             : données remplacées
 *   - `no_file`        : sélecteur de fichiers fermé sans choix
 *   - `cancelled`      : confirmation refusée
 *   - `invalid`        : fichier illisible, mal formé ou d'une version trop récente
 *   - `session_active` : une séance est en cours, import refusé
 *   - `error`          : échec de l'écriture (les données existantes sont intactes)
 * @property {string} message       - texte traduit, affichable tel quel ; si des
 *   exercices ont dû être renommés (voir `renamed`), il le dit
 * @property {ImportInfo} [info]    - contenu du fichier (si `ok` ou `cancelled`)
 * @property {{id: string, from: string, to: string}[]} [renamed] - si `ok` :
 *   exercices personnalisés du fichier renommés parce que leur nom était déjà
 *   porté par un exercice du catalogue (tableau vide le plus souvent)
 */

// ── Export ────────────────────────────────────────────────────

/** Export en cours : un second appel (double appui) le rejoint. */
let _exportPending = null;

/**
 * Exporte toutes les données de l'application dans un fichier JSON.
 *
 * - Dans l'APK (plugin natif `FileSaver`) : l'utilisateur choisit
 *   l'emplacement avec le sélecteur de documents d'Android. Un lien
 *   `<a download>` n'y produirait rien : la WebView ignore les téléchargements.
 * - Dans le navigateur : téléchargement classique par lien, ou, avec
 *   `share: true` quand {@link canShareBackup} le permet, la feuille de
 *   partage du système (Drive, Gmail…) : la sauvegarde quitte alors le
 *   téléphone en un geste.
 *
 * En cas de succès, mémorise la date (voir {@link getLastExportTime}).
 *
 * @param {{ share?: boolean }} [options]
 * @returns {Promise<ExportResult>} ne rejette jamais
 */
export function exportData({ share = false } = {}) {
  if (!_exportPending) {
    _exportPending = _exportData(share).finally(() => { _exportPending = null; });
  }
  return _exportPending;
}

async function _exportData(share) {
  try {
    const payload = await buildBackupPayload();
    const json = JSON.stringify(payload, null, 2);

    const saved = await _saveTextFile({
      fileName: `gros-monsieur-${_fileDate(payload.exportedAt)}.json`,
      mimeType: 'application/json',
      text:     json,
      share,
    });
    if (saved.cancelled) {
      return _result('cancelled', t('export.export_cancelled'));
    }

    rememberExport(payload.exportedAt);
    return _result('ok', t('export.export_done', { file: saved.fileName }), { fileName: saved.fileName });
  } catch (err) {
    console.error('[export.js] Erreur lors de l\'export :', err);
    return _result('error', t('export.export_error', { error: err?.message ?? String(err) }));
  }
}

/**
 * Date du dernier export réussi sur cet appareil.
 * @returns {number|null} timestamp en millisecondes, ou null si aucun export
 */
export function getLastExportTime() {
  try {
    const value = Number(localStorage.getItem(LAST_EXPORT_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Collecte les données depuis IndexedDB et construit l'objet d'export. */
export async function buildBackupPayload() {
  const [profile, allExercises, routines, sessions, measurements] = await Promise.all([
    dbGetProfile(),
    dbGetAllExercises(),
    dbGetAllRoutines(),
    dbGetAllSessions(),
    dbGetAllMeasurements(),
  ]);

  // Exercices personnalisés : exportés en entier
  const customExercises = allExercises.filter((ex) => ex.isCustom === true);

  // Exercices de base : seulement ce que l'utilisateur y a changé, et
  // seulement s'il y a changé quelque chose (l'absence vaut « état d'origine »)
  const exerciseStates = allExercises
    .filter((ex) => ex.isCustom !== true)
    .map((ex) => ({
      id: ex.id,
      isArchived: ex.isArchived === true,
      usageCount: _usage(ex.usageCount),
      ..._extras(ex),
    }))
    .filter((state) => state.isArchived || state.usageCount > 0 || state.note || state.rest);

  return {
    version: EXPORT_VERSION,
    exportedAt: Date.now(),
    profile: profile ?? null,
    exercises: customExercises,
    exerciseStates,
    routines,
    sessions,
    measurements,
  };
}

/**
 * Enregistre un fichier texte — mécanique commune à tous les exports.
 *
 * - Dans l'APK (plugin natif `FileSaver`) : l'utilisateur choisit
 *   l'emplacement avec le sélecteur de documents d'Android.
 * - Dans le navigateur : téléchargement par lien.
 *
 * @param {{ fileName: string, mimeType: string, text: string, share?: boolean }} file
 *   `share` : passer par la feuille de partage du système (navigateur seulement)
 * @returns {Promise<{ cancelled: boolean, fileName: string }>} `fileName` est
 *   le nom réellement attribué (le système peut l'avoir changé en « nom (1) »)
 * @throws {Error} si l'enregistrement échoue
 */
async function _saveTextFile({ fileName, mimeType, text, share = false }) {
  const saver = window.Capacitor?.Plugins?.FileSaver;
  if (!saver) {
    if (share && canShareBackup()) {
      try {
        await navigator.share({ files: [new File([text], fileName, { type: mimeType })], title: fileName });
        return { cancelled: false, fileName };
      } catch (err) {
        // Feuille fermée sans choisir : rien n'a été sauvegardé.
        if (err?.name === 'AbortError') return { cancelled: true, fileName };
        // Autre refus (le partage exige un geste récent de l'utilisateur) :
        // on retombe sur le téléchargement plutôt que de perdre l'export.
        console.warn('[export.js] Partage impossible, téléchargement à la place :', err);
      }
    }
    _downloadViaLink(text, fileName, mimeType);
    return { cancelled: false, fileName };
  }

  const res = await saver.saveText({ fileName, mimeType, text });
  if (res?.status === 'cancelled') return { cancelled: true, fileName };
  if (res?.status !== 'saved') throw new Error(res?.message || 'FileSaver');
  return { cancelled: false, fileName: res.name || fileName };
}

/**
 * Peut-on proposer la feuille de partage du système pour la sauvegarde ?
 * Seulement sur téléphone (Android, iPhone), quand le navigateur sait partager
 * un fichier JSON : sur ordinateur, même quand le navigateur le sait (Edge sous
 * Windows), le téléchargement est plus simple. Faux aussi dans l'APK, où le
 * plugin FileSaver ouvre déjà le sélecteur de documents (Drive y figure).
 * @returns {boolean}
 */
export function canShareBackup() {
  try {
    if (window.Capacitor?.Plugins?.FileSaver) return false;
    if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return false;
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
    return navigator.canShare({ files: [new File(['{}'], 'sauvegarde.json', { type: 'application/json' })] });
  } catch {
    return false;
  }
}

/** Téléchargement navigateur : Blob + lien `<a download>` cliqué. */
function _downloadViaLink(text, fileName, mimeType) {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();

  // Nettoyage immédiat (setTimeout 0 pour laisser le temps au téléchargement)
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 0);
}

/** Mémorise la date d'une sauvegarde réussie (fichier ou Drive) : voir getLastExportTime. */
export function rememberExport(timestamp) {
  try {
    localStorage.setItem(LAST_EXPORT_KEY, String(timestamp));
  } catch {
    // Stockage indisponible : l'export a réussi, seul le rappel de sauvegarde en pâtit
  }
}

// ── Export CSV des séances (format Strong) ────────────────────

/**
 * En-tête de l'export CSV de Strong — celui que reconnaît parseStrongCsv
 * (js/utils/strong-import.js). Séparateur « ; », textes entre guillemets.
 */
const STRONG_CSV_HEADER = [
  'Workout #', 'Date', 'Workout Name', 'Duration (sec)', 'Exercise Name',
  'Set Order', 'Weight (kg)', 'Reps', 'RPE', 'Distance (meters)',
  'Seconds', 'Notes', 'Workout Notes',
];

/** Type de série → colonne « Set Order » (une série normale porte son numéro). */
const STRONG_SET_ORDER = { warmup: 'W', drop: 'D', failure: 'F' };

/** Champ texte d'un CSV : entre guillemets, guillemets doublés. */
function _csvText(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

/** Nombre d'un CSV : point décimal quelle que soit la langue, 0 si absent. */
function _csvNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? String(Math.round(n * 1000) / 1000) : '0';
}

/** « AAAA-MM-JJ HH:MM:SS » en heure locale (format des dates de Strong). */
function _csvDate(timestamp) {
  const d = new Date(timestamp);
  const pad = (n) => String(n).padStart(2, '0');
  return `${_fileDate(timestamp)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * Construit le CSV de séances au format de l'export de Strong. Fonction pure.
 *
 * Une ligne par série, dans l'ordre chronologique des séances :
 *
 *   Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;
 *   Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes
 *
 * - « Set Order » : numéro de la série normale (W, D et F ne consomment pas
 *   de numéro, comme dans Strong), « W » échauffement, « D » dégressive,
 *   « F » échec, « Rest Timer » pour une ligne de minuteur (durée dans
 *   « Seconds »), « Note » pour la note de l'exercice (texte dans « Notes »).
 * - Série à durée (gainage) : durée dans « Seconds », poids et répétitions à 0.
 * - Le nom de l'exercice est son nom ACTUEL (il a pu être renommé depuis la
 *   séance) ; à défaut, la copie gardée dans la séance.
 *
 * Ce que le format ne sait pas porter, et qui n'est donc pas exporté :
 * - les séries non cochées (Strong n'enregistre que les séries faites) — un
 *   exercice sans série cochée, ou une séance sans exercice pratiqué,
 *   n'apparaît pas ;
 * - les millisecondes de l'heure de début ;
 * (le RPE et la distance, en mètres, sont écrits dans leurs colonnes) ;
 * - les séries à exécution contrôlée (positive, négative, isométrique,
 *   mixte) : Strong ne les connaît pas, elles sortent comme des séries
 *   normales numérotées, sans leurs durées (l'export JSON les garde).
 *
 * Aller-retour : parseStrongCsv + runImport sur ce texte redonnent les mêmes
 * séances (nom, début à la seconde, durée, exercices, séries cochées,
 * minuteurs, notes). Deux blocs du même exercice dans une séance y sont
 * fusionnés par l'import.
 *
 * @param {object[]} sessions  - séances (ordre quelconque)
 * @param {object[]} [exercises] - exercices connus (pour les noms actuels)
 * @returns {{ text: string, count: number }} `count` : séances écrites
 */
export function buildStrongCsv(sessions, exercises = []) {
  const names = new Map((exercises || []).map((ex) => [ex?.id, ex?.name]));
  const lines = [STRONG_CSV_HEADER.join(';')];
  let count = 0;

  const sorted = [...(sessions || [])]
    .filter((s) => s && Number.isFinite(s.startTime))
    .sort((a, b) => a.startTime - b.startTime);

  for (const session of sorted) {
    const rows = [];
    for (const ex of (Array.isArray(session.exercises) ? session.exercises : [])) {
      const sets = Array.isArray(ex?.sets) ? ex.sets : [];
      // Exercice non pratiqué (rien de coché) : Strong n'en garderait rien.
      if (!sets.some((s) => s && s.type !== 'timer' && s.completed)) continue;

      const name = names.get(ex.exerciseId) || ex.exerciseName || '?';
      const row = (order, { weight = 0, reps = 0, rpe = null, meters = 0, seconds = 0, note = '' } = {}) => rows.push([
        _csvText(name), order, _csvNumber(weight), _csvNumber(reps), rpe === null ? '' : _csvNumber(rpe),
        _csvNumber(meters), _csvNumber(seconds), _csvText(note),
      ]);

      if (ex.note) row('"Note"', { note: ex.note });

      let number = 0;
      for (const set of sets) {
        if (!set) continue;
        if (set.type === 'timer') {
          if (set.duration > 0) row('"Rest Timer"', { seconds: set.duration });
          continue;
        }
        if (!set.completed) continue;
        const order = STRONG_SET_ORDER[set.type] ? `"${STRONG_SET_ORDER[set.type]}"` : String(++number);
        // Durée d'une série : seulement s'il n'y a pas de répétitions (c'est
        // ainsi que l'import la relit).
        const seconds = !(set.reps > 0) && set.duration > 0 ? set.duration : 0;
        row(order, {
          weight: set.weight,
          reps: Math.round(Number(set.reps) || 0),
          rpe: normalizeRpe(set.rpe),
          meters: set.distance > 0 ? Math.round(set.distance * 1000) : 0,   // km → mètres
          seconds,
        });
      }
    }
    if (rows.length === 0) continue;

    count++;
    const head = [
      String(count),
      _csvText(_csvDate(session.startTime)),
      _csvText(session.name),
      String(Math.max(0, Math.round(Number(session.duration) || 0))),
    ];
    const workoutNote = _csvText(session.note ?? '');
    for (const cells of rows) lines.push([...head, ...cells, workoutNote].join(';'));
  }

  return { text: lines.join('\n') + '\n', count };
}

/**
 * Exporte toutes les séances dans un fichier CSV au format de Strong
 * (`gros-monsieur-seances-AAAA-MM-JJ.csv`). Voir {@link buildStrongCsv} pour
 * le contenu et ses limites.
 *
 * À brancher sur un bouton des réglages :
 *   const result = await exportCsv();
 *   // result.code : 'ok' (result.fileName, result.count séances), 'cancelled',
 *   //               'empty' (aucune séance à exporter), 'error'
 *
 * @returns {Promise<ExportResult>} ne rejette jamais
 */
export function exportCsv() {
  return _exportCsvFile('seances', async () => {
    const [sessions, exercises] = await Promise.all([dbGetAllSessions(), dbGetAllExercises()]);
    return buildStrongCsv(sessions, exercises);
  }, { empty: 'export.csv_empty', done: 'export.csv_done' });
}

// ── Export CSV des mesures ────────────────────────────────────

/**
 * Construit le CSV des mesures. Fonction pure. Mêmes conventions que le CSV
 * des séances (séparateur « ; », textes entre guillemets, point décimal,
 * dates locales), une ligne par mesure, de la plus ancienne à la plus récente :
 *
 *   Date;Measurement;Value;Unit
 *   "2026-06-16 00:00:00";"weight";82.5;"kg"
 *
 * « Measurement » est l'identifiant du type (weight, body_fat, calories, neck,
 * chest, bicep_left…), stable d'une langue à l'autre. Ce fichier n'est pas
 * réimportable (Strong ne réimporte pas le sien non plus) : la sauvegarde
 * JSON reste le moyen de restaurer des mesures.
 *
 * @param {object[]} measurements
 * @returns {{ text: string, count: number }}
 */
export function buildMeasurementsCsv(measurements) {
  const sorted = [...(measurements || [])]
    .filter((m) => m && Number.isFinite(m.date) && Number.isFinite(Number(m.value)))
    .sort((a, b) => (a.date - b.date) || ((a.createdAt || 0) - (b.createdAt || 0)));

  const lines = ['Date;Measurement;Value;Unit'];
  for (const m of sorted) {
    lines.push([
      _csvText(_csvDate(m.date)),
      _csvText(m.type),
      String(Math.round(Number(m.value) * 1000) / 1000),
      _csvText(m.unit),
    ].join(';'));
  }
  return { text: lines.join('\n') + '\n', count: sorted.length };
}

/**
 * Exporte toutes les mesures dans un fichier CSV
 * (`gros-monsieur-mesures-AAAA-MM-JJ.csv`). Voir {@link buildMeasurementsCsv}.
 * Mêmes codes de résultat que {@link exportCsv}.
 *
 * @returns {Promise<ExportResult>} ne rejette jamais
 */
export function exportMeasurementsCsv() {
  return _exportCsvFile('mesures', async () => buildMeasurementsCsv(await dbGetAllMeasurements()),
    { empty: 'export.csv_measures_empty', done: 'export.csv_measures_done' });
}

/** Exports CSV en cours, par sorte : un second appel (double appui) le rejoint. */
const _csvPending = new Map();

/**
 * Déroulement commun des exports CSV.
 * @param {string} kind - sorte de fichier, reprise dans son nom
 * @param {() => Promise<{text: string, count: number}>} build
 * @param {{ empty: string, done: string }} keys - clés des messages (`done` est une clé plurielle)
 * @returns {Promise<ExportResult>}
 */
function _exportCsvFile(kind, build, keys) {
  if (_csvPending.has(kind)) return _csvPending.get(kind);

  const pending = (async () => {
    try {
      const { text, count } = await build();
      if (count === 0) return _result('empty', t(keys.empty));

      const saved = await _saveTextFile({
        fileName: `gros-monsieur-${kind}-${_fileDate(Date.now())}.csv`,
        mimeType: 'text/csv',
        text,
      });
      if (saved.cancelled) return _result('cancelled', t('export.export_cancelled'));

      return _result('ok', tn(keys.done, count, { file: saved.fileName }), { fileName: saved.fileName, count });
    } catch (err) {
      console.error('[export.js] Erreur lors de l\'export CSV :', err);
      return _result('error', t('export.export_error', { error: err?.message ?? String(err) }));
    }
  })().finally(() => { _csvPending.delete(kind); });

  _csvPending.set(kind, pending);
  return pending;
}

// ── Import ────────────────────────────────────────────────────

/**
 * Importe des données depuis un fichier JSON sélectionné par l'utilisateur.
 *
 * Déroulement :
 *  1. Refuse si une séance est en cours (son brouillon référencerait des
 *     données remplacées).
 *  2. Ouvre un <input type="file"> pour laisser l'utilisateur choisir un fichier.
 *  3. Lit, parse et valide le fichier (version, champs requis).
 *  4. Demande une confirmation avant d'écraser les données existantes.
 *  5. Remplace routines, séances, mesures et exercices personnalisés, et
 *     réapplique l'état des exercices de base (fichiers version 2+).
 *  6. Émet `profile-changed` sur `document` (detail : { profile }), comme
 *     dbUpdateProfile : les écrans ouverts relisent réglages et données.
 *
 * Nom déjà pris : le store des exercices porte un index UNIQUE sur `name`. Un
 * exercice personnalisé du fichier qui porte le nom d'un exercice du catalogue
 * (créé avant que le catalogue ne s'enrichisse du même nom, ou sur un autre
 * appareil) — ou celui d'un autre exercice du fichier — ferait échouer tout
 * l'import. Il est importé sous un nom
 * distinct — « Nom (perso) » — sans rien perdre : séances et routines le
 * désignent par son identifiant. Le résultat le signale (`renamed`, et dans
 * `message`).
 *
 * Doit être appelée directement depuis un geste de l'utilisateur (clic) :
 * le sélecteur de fichiers ne s'ouvre pas sinon.
 *
 * @param {Object} [options]
 * @param {(info: ImportInfo) => boolean|Promise<boolean>} [options.confirm]
 *   Demande la confirmation (modale de l'application…). Renvoie true pour
 *   importer. Absente : repli sur `window.confirm`.
 * @returns {Promise<ImportResult>} ne rejette jamais
 */
export async function importData({ confirm } = {}) {
  // 1. Séance en cours : vérifié avant d'ouvrir le sélecteur
  if (_hasSessionDraft()) {
    return _result('session_active', t('export.import_session_active'));
  }

  // 2. Sélection du fichier via un input temporaire
  const file = await _pickJsonFile();
  if (!file) {
    return _result('no_file', t('export.no_file'));
  }

  let text;
  try {
    text = await _readFileAsText(file);
  } catch {
    return _result('invalid', t('export.invalid_json'));
  }
  return importText(text, { confirm });
}

/**
 * Étapes 3 à 6 de {@link importData}, pour un contenu déjà lu (sauvegarde
 * téléchargée depuis Drive). Mêmes options et mêmes codes de résultat.
 * @param {string} text - contenu JSON d'un export
 * @param {Object} [options] - voir importData
 * @returns {Promise<ImportResult>} ne rejette jamais
 */
export async function importText(text, { confirm } = {}) {
  if (_hasSessionDraft()) {
    return _result('session_active', t('export.import_session_active'));
  }

  // 3. Lecture et validation
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return _result('invalid', t('export.invalid_json'));
  }

  const { valid, error } = validateExportData(data);
  if (!valid) {
    return _result('invalid', t('export.invalid_file', { error }));
  }

  // Exercices : seuls les personnalisés (isCustom: true) sont réimportés.
  const customExercises = data.exercises.filter((ex) => ex.isCustom === true);
  const routines        = data.routines;
  const sessions        = data.sessions;
  const measurements    = data.measurements;

  /** @type {ImportInfo} */
  const info = {
    exportedAt:   data.exportedAt,
    dateLabel:    new Intl.DateTimeFormat(getLocale(), { dateStyle: 'long', timeStyle: 'short' })
      .format(new Date(data.exportedAt)),
    version:      data.version,
    sessions:     sessions.length,
    routines:     routines.length,
    measurements: measurements.length,
    exercises:    customExercises.length,
  };

  // 4. Confirmation
  let confirmed;
  try {
    confirmed = typeof confirm === 'function'
      ? await confirm(info)
      : window.confirm(t('export.confirm_import', {
        date: info.dateLabel,
        sessions: info.sessions,
        routines: info.routines,
        measurements: info.measurements,
      }));
  } catch (err) {
    console.error('[export.js] Erreur dans la confirmation d\'import :', err);
    return _result('error', t('export.import_error', { error: err?.message ?? String(err) }));
  }
  if (!confirmed) {
    return _result('cancelled', t('export.import_cancelled'), { info });
  }

  // Une séance a pu démarrer pendant que la confirmation était affichée
  if (_hasSessionDraft()) {
    return _result('session_active', t('export.import_session_active'));
  }

  // 5. Import dans IndexedDB — tout (clears + puts + profil) dans UNE SEULE
  //    transaction : si quoi que ce soit échoue, IndexedDB annule l'ensemble
  //    et les données existantes restent intactes.
  try {
    // Profil : fusion avec le profil courant afin de préserver les settings
    // existants si le fichier importé en est dépourvu (import partiel).
    let profileToSave = null;
    if (data.profile) {
      const currentProfile = await dbGetProfile();
      profileToSave = {
        ...currentProfile,
        ...data.profile,
        settings: {
          ...(currentProfile?.settings ?? {}),
          ...(data.profile.settings ?? {}),
        },
        id: 'singleton',
      };
    }

    // État des exercices de base. Fichier version 1 (champ absent) : on n'y
    // touche pas. Sinon l'import remplace l'état, comme le reste : un
    // exercice de base absent de la liste revient à son état d'origine.
    const baseStates = Array.isArray(data.exerciseStates)
      ? new Map(data.exerciseStates.map((s) => [s.id, s]))
      : null;
    // Note et repos : seulement si le fichier les connaît. Un fichier
    // version 2 n'en dit rien, il ne doit pas effacer ceux en place.
    const hasExtras = data.version >= EXTRAS_SINCE_VERSION;

    /** Exercices personnalisés renommés (nom déjà pris par le catalogue). */
    const renamed = [];

    await dbTransaction(
      ['profile', 'exercises', 'routines', 'sessions', 'measurements'],
      'readwrite',
      (tx) => {
        // Profil
        if (profileToSave) {
          tx.objectStore('profile').put(profileToSave);
        }

        // Exercices : suppression des personnalisés existants (le catalogue
        // de base est conservé, seul son état utilisateur est réappliqué),
        // puis réinsertion des personnalisés importés.
        const exercisesStore = tx.objectStore('exercises');
        const takenNames = new Set();   // noms des exercices qui restent en base
        const cursorReq = exercisesStore.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            const ex = cursor.value;
            if (ex?.isCustom !== true && typeof ex?.name === 'string') takenNames.add(ex.name);
            if (ex?.isCustom === true) {
              cursor.delete();
            } else if (baseStates && ex) {
              const state = baseStates.get(ex.id);
              const isArchived = state?.isArchived === true;
              const usageCount = _usage(state?.usageCount);
              const next = { ...ex, isArchived, usageCount };
              if (hasExtras) {
                delete next.note;
                delete next.rest;
                Object.assign(next, _extras(state));
              }
              if (
                (ex.isArchived === true) !== isArchived ||
                _usage(ex.usageCount) !== usageCount ||
                JSON.stringify([next.note, next.rest]) !== JSON.stringify([ex.note, ex.rest])
              ) {
                cursor.update(next);
              }
            }
            cursor.continue();
          } else {
            // Personnalisés existants supprimés : on insère ceux importés,
            // sous un nom libre (index unique : un doublon annulerait tout).
            // D'abord ceux dont le nom est libre, qui le gardent ; ensuite
            // seulement les homonymes, pour qu'un nom de repli ne prenne pas
            // la place d'un exercice qui n'avait rien demandé.
            const clashing = [];
            for (const custom of customExercises) {
              if (typeof custom.name === 'string') {
                if (takenNames.has(custom.name)) {
                  clashing.push(custom);
                  continue;
                }
                takenNames.add(custom.name);
              }
              exercisesStore.put(custom);
            }
            for (const custom of clashing) {
              const name = _freeExerciseName(custom.name, takenNames);
              takenNames.add(name);
              renamed.push({ id: custom.id, from: custom.name, to: name });
              exercisesStore.put({ ...custom, name });
            }
          }
        };

        // Routines
        const routinesStore = tx.objectStore('routines');
        routinesStore.clear();
        for (const routine of routines) {
          routinesStore.put(routine);
        }

        // Sessions
        const sessionsStore = tx.objectStore('sessions');
        sessionsStore.clear();
        for (const session of sessions) {
          sessionsStore.put(session);
        }

        // Mesures
        const measurementsStore = tx.objectStore('measurements');
        measurementsStore.clear();
        for (const measurement of measurements) {
          measurementsStore.put(measurement);
        }
      }
    );

    // Les écrans ouverts (écran de séance, réglages…) tiennent une copie du
    // profil : ils la relisent sur cet événement, comme après dbUpdateProfile.
    try {
      const profile = await dbGetProfile();
      if (profile) {
        document.dispatchEvent(new CustomEvent('profile-changed', { detail: { profile } }));
      }
    } catch (err) {
      // L'import a réussi : un écran pas rafraîchi ne doit pas le faire passer pour un échec
      console.warn('[export.js] Profil non relu après l\'import :', err);
    }

    let message = t('export.import_done');
    if (renamed.length > 0) {
      const list = renamed.map((r) => t('export.import_renamed_item', { from: r.from, to: r.to })).join(', ');
      message += ' ' + tn('export.import_renamed', renamed.length, { list });
    }
    return _result('ok', message, { info, renamed });
  } catch (err) {
    console.error('[export.js] Erreur lors de l\'import :', err);
    return _result('error', t('export.import_error', { error: err?.message ?? String(err) }));
  }
}

// ── Validation ────────────────────────────────────────────────

/**
 * Valide la structure d'un objet d'export (versions 1 et 2).
 *
 * Vérifie :
 *  - que l'objet n'est pas null/undefined
 *  - que tous les champs obligatoires sont présents
 *  - que la version est un entier positif connu
 *  - que les collections sont bien des tableaux
 *  - que chaque enregistrement est un objet avec un `id` string non vide
 *  - que `exerciseStates` et `profile`, s'ils sont présents, sont bien formés
 *
 * @param {any} data
 * @returns {{ valid: boolean, error?: string }} `error` est traduit
 */
export function validateExportData(data) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, error: t('export.err_not_object') };
  }

  // Champs obligatoires
  for (const field of REQUIRED_FIELDS) {
    if (!(field in data)) {
      return { valid: false, error: t('export.err_missing_field', { field }) };
    }
  }

  // Version
  if (!Number.isInteger(data.version) || data.version < 1) {
    return { valid: false, error: t('export.err_bad_version', { version: String(data.version) }) };
  }
  if (data.version > EXPORT_VERSION) {
    return {
      valid: false,
      error: t('export.err_newer_version', { version: data.version, max: EXPORT_VERSION }),
    };
  }

  // exportedAt : timestamp représentant une date valide
  if (
    typeof data.exportedAt !== 'number' ||
    data.exportedAt <= 0 ||
    Number.isNaN(new Date(data.exportedAt).getTime())
  ) {
    return { valid: false, error: t('export.err_bad_date') };
  }

  // Collections : doivent être des tableaux d'objets avec un id valide.
  // exerciseStates (version 2) est facultatif : absent des fichiers version 1.
  const collections = ['exercises', 'routines', 'sessions', 'measurements'];
  if (data.exerciseStates != null) collections.push('exerciseStates');

  for (const field of collections) {
    if (!Array.isArray(data[field])) {
      return { valid: false, error: t('export.err_not_array', { field }) };
    }
    for (let i = 0; i < data[field].length; i++) {
      const item = data[field][i];
      if (item === null || typeof item !== 'object' || Array.isArray(item)) {
        return { valid: false, error: t('export.err_bad_item', { item: `${field}[${i}]` }) };
      }
      if (typeof item.id !== 'string' || item.id.trim() === '') {
        return { valid: false, error: t('export.err_bad_item_id', { item: `${field}[${i}]` }) };
      }
    }
  }

  // Profil : s'il est présent (non null), ce doit être un objet
  if (data.profile != null && (typeof data.profile !== 'object' || Array.isArray(data.profile))) {
    return { valid: false, error: t('export.err_bad_profile') };
  }

  return { valid: true };
}

// ── Helpers internes ──────────────────────────────────────────

/** Construit un résultat structuré ; `success` découle du code. */
function _result(code, message, extra = {}) {
  return { success: code === 'ok', code, message, ...extra };
}

/**
 * Nom libre pour un exercice personnalisé importé : le sien s'il n'est pas
 * pris, sinon « Nom (perso) », puis « Nom (perso 2) »…
 * @param {string} name
 * @param {Set<string>} taken - noms déjà portés (comparaison exacte, comme l'index)
 * @returns {string}
 */
function _freeExerciseName(name, taken) {
  if (!taken.has(name)) return name;
  let candidate = t('export.renamed_suffix', { name });
  for (let n = 2; taken.has(candidate); n++) {
    candidate = t('export.renamed_suffix_n', { name, n });
  }
  return candidate;
}

/** Compteur d'utilisation normalisé (entier ≥ 0, quelle que soit l'entrée). */
function _usage(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Note et durées de repos d'un exercice, telles que l'utilisateur les a posées
 * (voir updateExerciseExtras) : seules les valeurs utilisables sont gardées,
 * un champ vide est absent du résultat.
 * @param {{ note?: any, rest?: any }|undefined} source - exercice ou état importé
 * @returns {{ note?: string, rest?: { work?: number, warmup?: number, drop?: number } }}
 */
function _extras(source) {
  const extras = {};
  const note = typeof source?.note === 'string' ? source.note.trim().slice(0, NOTE_MAX_LENGTH) : '';
  if (note) extras.note = note;

  const rest = {};
  for (const kind of REST_KINDS) {
    const seconds = source?.rest?.[kind];
    if (Number.isFinite(seconds) && seconds >= 0) rest[kind] = Math.round(seconds);
  }
  if (Object.keys(rest).length > 0) extras.rest = rest;
  return extras;
}

/** Vrai si un brouillon de séance en cours existe. */
function _hasSessionDraft() {
  try {
    return localStorage.getItem(DRAFT_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Date locale au format AAAA-MM-JJ pour le nom du fichier : indépendante de
 * la langue de l'interface, et les sauvegardes se trient par nom.
 */
function _fileDate(timestamp) {
  const d = new Date(timestamp);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Ouvre un sélecteur de fichier et retourne le File sélectionné,
 * ou null si l'utilisateur annule.
 * @returns {Promise<File|null>}
 */
function _pickJsonFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';

    // Cas annulation : l'événement "change" ne se déclenche pas.
    // On utilise "cancel" (Chrome 113+) + un focus-fallback pour les autres.
    let resolved = false;

    const done = (file) => {
      if (resolved) return;
      resolved = true;
      document.body.removeChild(input);
      resolve(file ?? null);
    };

    input.addEventListener('change', () => done(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => done(null));

    // Fallback : résolution après que la fenêtre reprend le focus
    // (l'utilisateur a fermé le dialogue sans choisir).
    window.addEventListener(
      'focus',
      () => {
        // Laisse un délai généreux pour que l'événement "change" passe en
        // premier (il peut être différé sur iOS ou avec un gros fichier).
        setTimeout(() => {
          // Si un fichier a finalement été sélectionné, on le retourne
          // au lieu de résoudre null à tort.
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

/**
 * Lit un File en tant que texte via FileReader.
 * @param {File} file
 * @returns {Promise<string>}
 */
function _readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
    reader.readAsText(file, 'UTF-8');
  });
}
