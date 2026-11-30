/**
 * export.js — Export / Import des données de l'application
 * Gros Monsieur PWA
 *
 * Format d'échange JSON (version 2) :
 * {
 *   version: 2,
 *   exportedAt: <timestamp ms>,
 *   profile: { ... },
 *   exercises: [ ...exercices personnalisés uniquement... ],
 *   exerciseStates: [ { id, isArchived, usageCount }, ... ],
 *   routines: [ ... ],
 *   sessions: [ ... ],
 *   measurements: [ ... ]
 * }
 *
 * Les exercices du catalogue de base (isCustom !== true) ne sont pas exportés
 * en entier : ils se rechargent au démarrage. Seul ce que l'utilisateur y a
 * changé l'est, dans `exerciseStates` (archivage, compteur d'utilisation) —
 * et seulement pour les exercices qui s'écartent de l'état d'origine.
 *
 * Version 1 (anciens fichiers) : identique sans `exerciseStates`. Toujours
 * importable ; l'état des exercices de base est alors laissé tel quel.
 *
 * Toutes les fonctions renvoient un résultat structuré
 * `{ success, code, message, ... }` et ne lèvent pas d'exception : l'appelant
 * décide quoi afficher d'après `code`, sans comparer de textes.
 */

import {
  dbGetProfile,
  dbGetAllExercises,
  dbGetAllRoutines,
  dbGetAllSessions,
  dbGetAllMeasurements,
  dbTransaction,
} from '../db.js';
import { t, getLocale } from '../i18n.js';

/** Version courante du format d'export. Incrémenter si la structure change. */
const EXPORT_VERSION = 2;

/** Champs de premier niveau obligatoires dans un fichier d'import. */
const REQUIRED_FIELDS = ['version', 'exportedAt', 'exercises', 'routines', 'sessions', 'measurements'];

/** Brouillon de la séance en cours (écrit par js/pages/session.js). */
const DRAFT_KEY = 'gm-active-session';

/** Timestamp (ms) du dernier export réussi. */
const LAST_EXPORT_KEY = 'gm-last-export';

/**
 * @typedef {Object} ExportResult
 * @property {boolean} success            - true si le fichier a été produit
 * @property {'ok'|'cancelled'|'error'} code
 *   - `ok`        : fichier enregistré (APK) ou téléchargement déclenché (navigateur)
 *   - `cancelled` : l'utilisateur a fermé le sélecteur de documents (APK uniquement)
 *   - `error`     : échec ; détail dans `message`
 * @property {string} message             - texte traduit, affichable tel quel
 * @property {string} [fileName]          - nom du fichier (si `ok`)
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
 * @property {string} message       - texte traduit, affichable tel quel
 * @property {ImportInfo} [info]    - contenu du fichier (si `ok` ou `cancelled`)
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
 * - Dans le navigateur : téléchargement classique par lien.
 *
 * En cas de succès, mémorise la date (voir {@link getLastExportTime}).
 *
 * @returns {Promise<ExportResult>} ne rejette jamais
 */
export function exportData() {
  if (!_exportPending) {
    _exportPending = _exportData().finally(() => { _exportPending = null; });
  }
  return _exportPending;
}

async function _exportData() {
  try {
    const payload = await _buildExportPayload();
    const json = JSON.stringify(payload, null, 2);
    let fileName = `gros-monsieur-${_fileDate(payload.exportedAt)}.json`;

    const saver = window.Capacitor?.Plugins?.FileSaver;
    if (saver) {
      const res = await saver.saveText({ fileName, mimeType: 'application/json', text: json });
      if (res?.status === 'cancelled') {
        return _result('cancelled', t('export.export_cancelled'));
      }
      if (res?.status !== 'saved') {
        throw new Error(res?.message || 'FileSaver');
      }
      // Le système peut avoir renommé le fichier (« nom (1).json »)
      if (res.name) fileName = res.name;
    } else {
      _downloadViaLink(json, fileName);
    }

    _rememberExport(payload.exportedAt);
    return _result('ok', t('export.export_done', { file: fileName }), { fileName });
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
async function _buildExportPayload() {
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
    .filter((ex) => ex.isCustom !== true && (ex.isArchived === true || _usage(ex.usageCount) > 0))
    .map((ex) => ({
      id: ex.id,
      isArchived: ex.isArchived === true,
      usageCount: _usage(ex.usageCount),
    }));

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

/** Téléchargement navigateur : Blob + lien `<a download>` cliqué. */
function _downloadViaLink(json, fileName) {
  const blob = new Blob([json], { type: 'application/json' });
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

function _rememberExport(timestamp) {
  try {
    localStorage.setItem(LAST_EXPORT_KEY, String(timestamp));
  } catch {
    // Stockage indisponible : l'export a réussi, seul le rappel de sauvegarde en pâtit
  }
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

  // 3. Lecture et validation
  let data;
  try {
    const text = await _readFileAsText(file);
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
        const cursorReq = exercisesStore.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            const ex = cursor.value;
            if (ex?.isCustom === true) {
              cursor.delete();
            } else if (baseStates && ex) {
              const state = baseStates.get(ex.id);
              const isArchived = state?.isArchived === true;
              const usageCount = _usage(state?.usageCount);
              if ((ex.isArchived === true) !== isArchived || _usage(ex.usageCount) !== usageCount) {
                cursor.update({ ...ex, isArchived, usageCount });
              }
            }
            cursor.continue();
          } else {
            // Personnalisés existants supprimés : on insère ceux importés.
            for (const custom of customExercises) {
              exercisesStore.put(custom);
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

    return _result('ok', t('export.import_done'), { info });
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

/** Compteur d'utilisation normalisé (entier ≥ 0, quelle que soit l'entrée). */
function _usage(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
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
