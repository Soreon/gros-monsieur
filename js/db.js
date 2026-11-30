/**
 * db.js — Wrapper IndexedDB pour Gros Monsieur
 *
 * API Promise-based, connexion singleton, rouverte automatiquement si fermée.
 *
 * Object stores :
 *   - exercises    (keyPath: id)
 *   - routines     (keyPath: id)
 *   - sessions     (keyPath: id)
 *   - measurements (keyPath: id)
 *   - profile      (keyPath: id) : le profil (id='singleton') et un
 *                    enregistrement technique (id='catalog') qui retient la
 *                    version du catalogue d'exercices déjà synchronisée. Il vit
 *                    ici plutôt que dans un store dédié pour ne pas monter
 *                    DB_VERSION : une ancienne version de l'appli encore servie
 *                    par le cache ne saurait plus ouvrir une base plus récente.
 */

const DB_NAME    = 'gros-monsieur-db';
const DB_VERSION = 1;

/** Référence singleton vers la connexion IDBDatabase ouverte. */
let _db = null;

// ---------------------------------------------------------------------------
// Ouverture / initialisation
// ---------------------------------------------------------------------------

/**
 * Ouvre (ou retourne) la connexion IndexedDB.
 * Crée les object stores et les index lors de la première ouverture (ou upgrade).
 *
 * @returns {Promise<IDBDatabase>}
 */
export async function openDB() {
  // Retourner la connexion existante si elle est encore ouverte
  if (_db) return _db;

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    // -----------------------------------------------------------------------
    // Création / migration du schéma
    // -----------------------------------------------------------------------
    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // --- exercises --------------------------------------------------------
      if (!db.objectStoreNames.contains('exercises')) {
        const exercises = db.createObjectStore('exercises', { keyPath: 'id' });
        exercises.createIndex('name',        'name',        { unique: true });
        exercises.createIndex('muscleGroup', 'muscleGroup', { unique: false });
        exercises.createIndex('isArchived',  'isArchived',  { unique: false });
        exercises.createIndex('category',    'category',    { unique: false });
      }

      // --- routines ---------------------------------------------------------
      if (!db.objectStoreNames.contains('routines')) {
        const routines = db.createObjectStore('routines', { keyPath: 'id' });
        routines.createIndex('lastUsedAt', 'lastUsedAt', { unique: false });
      }

      // --- sessions ---------------------------------------------------------
      if (!db.objectStoreNames.contains('sessions')) {
        const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
        sessions.createIndex('startTime', 'startTime', { unique: false });
        sessions.createIndex('routineId', 'routineId', { unique: false });
      }

      // --- measurements -----------------------------------------------------
      if (!db.objectStoreNames.contains('measurements')) {
        const measurements = db.createObjectStore('measurements', { keyPath: 'id' });
        measurements.createIndex('type',        'type',             { unique: false });
        measurements.createIndex('date',        'date',             { unique: false });
        measurements.createIndex('[type, date]', ['type', 'date'],  { unique: false });
      }

      // --- profile (singleton, id = 'singleton') ----------------------------
      if (!db.objectStoreNames.contains('profile')) {
        db.createObjectStore('profile', { keyPath: 'id' });
        // Pas d'index — accès direct par id
      }
    };

    // -----------------------------------------------------------------------
    // Connexion réussie
    // -----------------------------------------------------------------------
    request.onsuccess = (event) => {
      _db = event.target.result;

      // Si la connexion est fermée de l'extérieur (ex. versionchange), on réinitialise
      _db.onclose = () => { _db = null; };
      _db.onversionchange = () => {
        _db.close();
        _db = null;
      };

      resolve(_db);
    };

    request.onerror = (event) => {
      reject(new Error(`[db] Échec d'ouverture : ${event.target.error}`));
    };

    request.onblocked = () => {
      console.warn('[db] Ouverture bloquée — une autre connexion est ouverte.');
    };
  });
}

// ---------------------------------------------------------------------------
// Helpers internes
// ---------------------------------------------------------------------------

/**
 * Retourne un object store dans une transaction.
 *
 * @param {string} storeName   - Nom du store
 * @param {'readonly'|'readwrite'} mode
 * @returns {Promise<IDBObjectStore>}
 */
async function _getStore(storeName, mode = 'readonly') {
  const db = await openDB();
  const tx = db.transaction(storeName, mode);
  return tx.objectStore(storeName);
}

/**
 * Encapsule une requête IDB dans une Promise.
 *
 * @param {IDBRequest} request
 * @returns {Promise<any>}
 */
function _wrapRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror   = () => reject(request.error);
  });
}

// ---------------------------------------------------------------------------
// API publique
// ---------------------------------------------------------------------------

/**
 * Récupère un enregistrement par son id.
 *
 * @param {string} store - Nom du store
 * @param {*}      id    - Clé primaire
 * @returns {Promise<any|undefined>}
 */
export async function dbGet(store, id) {
  const s = await _getStore(store, 'readonly');
  return _wrapRequest(s.get(id));
}

/**
 * Insère ou met à jour un enregistrement (upsert).
 *
 * @param {string} store - Nom du store
 * @param {object} obj   - Objet à persister (doit contenir la keyPath)
 * @returns {Promise<*>} - La clé de l'enregistrement écrit
 */
export async function dbPut(store, obj) {
  const s = await _getStore(store, 'readwrite');
  return _wrapRequest(s.put(obj));
}

/**
 * Supprime un enregistrement par son id.
 *
 * @param {string} store - Nom du store
 * @param {*}      id    - Clé primaire
 * @returns {Promise<void>}
 */
export async function dbDelete(store, id) {
  const s = await _getStore(store, 'readwrite');
  return _wrapRequest(s.delete(id));
}

/**
 * Retourne tous les enregistrements du store.
 *
 * @param {string} store - Nom du store
 * @returns {Promise<any[]>}
 */
export async function dbGetAll(store) {
  const s = await _getStore(store, 'readonly');
  return _wrapRequest(s.getAll());
}

/**
 * Retourne tous les enregistrements dont l'index correspond à la valeur donnée.
 *
 * @param {string} store     - Nom du store
 * @param {string} indexName - Nom de l'index
 * @param {*}      value     - Valeur recherchée
 * @returns {Promise<any[]>}
 */
export async function dbGetByIndex(store, indexName, value) {
  const s     = await _getStore(store, 'readonly');
  const index = s.index(indexName);
  return _wrapRequest(index.getAll(value));
}

/**
 * Retourne tous les enregistrements dont la valeur d'index est comprise
 * dans l'intervalle [lower, upper] (bornes incluses).
 *
 * @param {string} store     - Nom du store
 * @param {string} indexName - Nom de l'index
 * @param {*}      lower     - Borne inférieure (inclusive)
 * @param {*}      upper     - Borne supérieure (inclusive)
 * @returns {Promise<any[]>}
 */
export async function dbGetAllByRange(store, indexName, lower, upper) {
  const s     = await _getStore(store, 'readonly');
  const index = s.index(indexName);
  const range = IDBKeyRange.bound(lower, upper);
  return _wrapRequest(index.getAll(range));
}

/**
 * Vide entièrement un store (supprime tous les enregistrements).
 *
 * @param {string} store - Nom du store
 * @returns {Promise<void>}
 */
export async function dbClear(store) {
  const s = await _getStore(store, 'readwrite');
  return _wrapRequest(s.clear());
}

/**
 * Retourne le nombre d'enregistrements dans un store.
 *
 * @param {string} store - Nom du store
 * @returns {Promise<number>}
 */
export async function dbCount(store) {
  const s = await _getStore(store, 'readonly');
  return _wrapRequest(s.count());
}

/**
 * Exécute plusieurs opérations dans UNE SEULE transaction IndexedDB.
 *
 * Toutes les opérations effectuées via `fn(tx)` sont atomiques : si l'une
 * échoue (ou si `fn` lève une exception), la transaction est annulée et
 * aucune modification n'est appliquée.
 *
 * La promesse est résolue sur `tx.oncomplete` (avec la valeur retournée
 * par `fn`) et rejetée sur `tx.onerror` / `tx.onabort`.
 *
 * ⚠️ `fn` ne doit pas attendre de promesses externes (fetch, setTimeout…) :
 * une transaction IndexedDB s'auto-commit dès qu'il n'y a plus de requête
 * en attente. Utiliser les callbacks des requêtes IDB pour enchaîner.
 *
 * @param {string|string[]} storeNames - Store(s) concerné(s)
 * @param {'readonly'|'readwrite'} mode
 * @param {(tx: IDBTransaction) => any} fn - Opérations à exécuter dans la transaction
 * @returns {Promise<any>} - La valeur retournée par `fn`
 */
export async function dbTransaction(storeNames, mode, fn) {
  const db = await openDB();
  const tx = db.transaction(storeNames, mode);

  return new Promise((resolve, reject) => {
    let result;

    tx.oncomplete = () => resolve(result);
    tx.onerror    = () => reject(tx.error ?? new Error('[db] Transaction échouée.'));
    tx.onabort    = () => reject(tx.error ?? new Error('[db] Transaction annulée.'));

    try {
      result = fn(tx);
    } catch (err) {
      // Une exception synchrone (ex. DataError sur put sans keyPath)
      // annule toute la transaction : rien n'est appliqué.
      try { tx.abort(); } catch { /* déjà annulée/terminée */ }
      reject(err);
    }
  });
}

// ---------------------------------------------------------------------------
// Fonctions de commodité par store (utilisées par les pages et export.js)
// ---------------------------------------------------------------------------

// ── Profile ──────────────────────────────────────────────────────────────────

/** Retourne le profil utilisateur (singleton). */
export async function dbGetProfile() {
  return dbGet('profile', 'singleton');
}

/** Sauvegarde le profil utilisateur (force id='singleton'). */
export async function dbSaveProfile(profile) {
  return dbPut('profile', { ...profile, id: 'singleton' });
}

/**
 * Modifie le profil de façon atomique : relit le profil enregistré, applique
 * `mutate` dessus, puis le réécrit — le tout dans une seule transaction.
 *
 * À préférer à « dbGetProfile → modifier → dbSaveProfile » et surtout à
 * l'enregistrement d'une copie gardée en mémoire : la page Réglages et l'écran
 * de séance modifient chacun le profil (réglages, barre du calculateur, durées
 * de minuteur) et s'écraseraient mutuellement avec une copie périmée.
 *
 * Émet ensuite `profile-changed` sur `document` (detail : { profile }) pour
 * que les écrans ouverts relisent les réglages.
 *
 * @param {(profile: object) => void} mutate - modifie le profil en place (synchrone)
 * @returns {Promise<object>} le profil enregistré
 */
export async function dbUpdateProfile(mutate) {
  let saved = null;
  await dbTransaction('profile', 'readwrite', (tx) => {
    const store = tx.objectStore('profile');
    const req = store.get('singleton');
    req.onsuccess = () => {
      const profile = req.result ?? defaultProfile();
      if (!profile.settings) profile.settings = defaultProfile().settings;
      mutate(profile);
      profile.id = 'singleton';
      profile.updatedAt = Date.now();
      store.put(profile);
      saved = profile;
    };
  });
  document.dispatchEvent(new CustomEvent('profile-changed', { detail: { profile: saved } }));
  return saved;
}

// ── Exercises ────────────────────────────────────────────────────────────────

/** Retourne tous les exercices (seed + personnalisés). */
export async function dbGetAllExercises() {
  return dbGetAll('exercises');
}

/** Insère ou met à jour un exercice. */
export async function dbPutExercise(exercise) {
  return dbPut('exercises', exercise);
}

/** Supprime uniquement les exercices personnalisés (isCustom: true). */
export async function dbClearCustomExercises() {
  const all = await dbGetAll('exercises');
  const custom = all.filter(ex => ex.isCustom === true);
  await Promise.all(custom.map(ex => dbDelete('exercises', ex.id)));
}

// ── Routines ─────────────────────────────────────────────────────────────────

/** Retourne toutes les routines. */
export async function dbGetAllRoutines() {
  return dbGetAll('routines');
}

/** Insère ou met à jour une routine. */
export async function dbPutRoutine(routine) {
  return dbPut('routines', routine);
}

/** Supprime toutes les routines. */
export async function dbClearRoutines() {
  return dbClear('routines');
}

// ── Sessions ─────────────────────────────────────────────────────────────────

/** Retourne toutes les sessions d'entraînement. */
export async function dbGetAllSessions() {
  return dbGetAll('sessions');
}

/** Insère ou met à jour une session. */
export async function dbPutSession(session) {
  return dbPut('sessions', session);
}

/** Supprime toutes les sessions. */
export async function dbClearSessions() {
  return dbClear('sessions');
}

// ── Measurements ─────────────────────────────────────────────────────────────

/** Retourne toutes les mesures. */
export async function dbGetAllMeasurements() {
  return dbGetAll('measurements');
}

/** Insère ou met à jour une mesure. */
export async function dbPutMeasurement(measurement) {
  return dbPut('measurements', measurement);
}

/** Supprime toutes les mesures. */
export async function dbClearMeasurements() {
  return dbClear('measurements');
}

// ---------------------------------------------------------------------------
// Profil par défaut
// ---------------------------------------------------------------------------

/**
 * Fabrique du profil par défaut — seule définition de l'appli.
 *
 * Les profils déjà enregistrés ne sont pas migrés : un champ ajouté ici peut
 * être absent chez un utilisateur existant, il se lit donc toujours avec une
 * valeur de repli (ex. `settings.restTimer?.customDurations ?? []`).
 *
 * @returns {object} Un nouvel objet à chaque appel (jamais partagé)
 */
export function defaultProfile() {
  const now = Date.now();
  return {
    id: 'singleton',
    name: 'Utilisateur',
    avatarInitials: 'U',
    theme: 'dark',
    settings: {
      soundEffects: true,
      lockCompletedSets: false,
      confirmDeleteSet: true,
      previousSets: 'same_routine',
      manageIncompleteSets: 'ask',
      restTimer: {
        defaultSeconds: 90,   // repos proposé par défaut (secondes)
        customDurations: [],  // durées personnalisées du minuteur (secondes)
      },
      plateCalc: {
        barWeight: 20,
      },
    },
    dashboardWidgets: [
      { id: 'weekly_workouts', config: {} },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// Catalogue d'exercices de base
// ---------------------------------------------------------------------------

/** Clé, dans le store `profile`, de l'état de synchronisation du catalogue. */
const CATALOG_META_ID = 'catalog';

/**
 * Calcule ce qu'il faut écrire pour aligner les exercices de base sur le
 * catalogue. Fonction pure (aucun accès à la base).
 *
 * Le store `exercises` porte un index UNIQUE sur `name` : écrire un exercice
 * dont le nom est déjà pris par un autre enregistrement ferait échouer toute
 * la transaction. Les noms « réservés » sont ceux des enregistrements que la
 * synchronisation ne touche pas : exercices personnalisés, et exercices de
 * base sortis du catalogue. Un exercice du catalogue dont le nom est réservé
 * est ignoré ; s'il existait déjà, il garde son ancien nom, qui devient
 * réservé à son tour — d'où la boucle jusqu'à stabilité.
 *
 * @param {object[]} existing - Contenu actuel du store `exercises`
 * @param {object[]} seed     - Catalogue
 * @returns {{
 *   deletes: string[],
 *   puts: object[],
 *   renames: Map<string, {from: string, to: string}>,
 *   added: number,
 *   updated: number,
 *   skipped: {id: string, name: string, takenBy: string}[],
 * }}
 */
function _planCatalogSync(existing, seed) {
  const byId    = new Map(existing.map((ex) => [ex.id, ex]));
  const seedIds = new Set(seed.map((ex) => ex.id));

  // Un enregistrement est géré par le catalogue s'il en porte un id et n'est
  // pas marqué personnalisé (un id du catalogue n'est jamais attribué à un
  // exercice personnalisé, mais on ne parie pas dessus).
  const isManaged = (ex) => seedIds.has(ex.id) && ex.isCustom !== true;

  const reserved = new Map(); // nom → id du détenteur intouchable
  for (const ex of existing) {
    if (!isManaged(ex) && typeof ex.name === 'string') reserved.set(ex.name, ex.id);
  }

  const skippedIds = new Map(); // id du catalogue → id du détenteur du nom
  for (const entry of seed) {
    const current = byId.get(entry.id);
    if (current && current.isCustom === true) skippedIds.set(entry.id, current.id);
  }

  let stable = false;
  while (!stable) {
    stable = true;
    const taken = new Map(reserved);
    // Un exercice ignoré garde son nom actuel : personne d'autre ne peut le prendre.
    for (const id of skippedIds.keys()) {
      const current = byId.get(id);
      if (current && typeof current.name === 'string') taken.set(current.name, id);
    }
    for (const entry of seed) {
      if (skippedIds.has(entry.id)) continue;
      const holder = taken.get(entry.name);
      if (holder !== undefined && holder !== entry.id) {
        skippedIds.set(entry.id, holder);
        stable = false; // son ancien nom devient réservé : on revérifie tout
      } else {
        taken.set(entry.name, entry.id);
      }
    }
  }

  const plan = {
    deletes: [], puts: [], renames: new Map(),
    added: 0, updated: 0, skipped: [],
  };

  for (const entry of seed) {
    if (skippedIds.has(entry.id)) {
      plan.skipped.push({ id: entry.id, name: entry.name, takenBy: skippedIds.get(entry.id) });
      continue;
    }

    const current = byId.get(entry.id);
    if (!current) {
      plan.puts.push({ ...entry });
      plan.added++;
      continue;
    }

    // Le catalogue fait foi, sauf pour ce qui appartient à l'utilisateur.
    const target = {
      ...current,
      ...entry,
      usageCount: current.usageCount ?? 0,
      isArchived: current.isArchived ?? false,
    };
    const changed = Object.keys(target).some((key) => target[key] !== current[key]);
    if (!changed) continue;

    if (target.name !== current.name) {
      // Libère l'ancien nom avant toute écriture : deux exercices du catalogue
      // peuvent échanger leurs noms sans heurter l'index unique.
      plan.deletes.push(current.id);
      plan.renames.set(current.id, { from: current.name, to: target.name });
    }
    plan.puts.push(target);
    plan.updated++;
  }

  return plan;
}

/**
 * Aligne les exercices de base du store `exercises` sur le catalogue.
 *
 * Déclenchée quand la version du catalogue dépasse celle déjà synchronisée,
 * quand le store est vide (premier lancement), ou quand une synchronisation
 * précédente a dû ignorer des exercices (collision de nom) : elle les retente
 * à chaque démarrage, jusqu'à ce que l'utilisateur ait libéré le nom.
 * Un catalogue resté partiel (premier lancement interrompu avec l'ancien
 * code, qui insérait exercice par exercice) n'a pas de version enregistrée :
 * il est donc complété.
 *
 *  - Exercice du catalogue absent → ajouté.
 *  - Exercice de base existant (`isCustom !== true`) → nom, catégorie et
 *    groupe musculaire repris du catalogue ; `usageCount` et `isArchived`
 *    conservés.
 *  - Exercice de base retiré du catalogue → laissé en place (des séances
 *    peuvent s'y référer).
 *  - Nom déjà porté par un exercice personnalisé → exercice ignoré (signalé
 *    dans `skipped`), sans erreur.
 *  - Renommage → le nom recopié dans les séances (`exerciseName`, affiché par
 *    l'historique) suit, là où il valait encore l'ancien nom.
 *
 * Tout est écrit dans UNE transaction, numéro de version compris : une
 * interruption laisse la base dans l'état précédent et la synchronisation
 * recommence au lancement suivant.
 *
 * @param {object}   [opts]
 * @param {object[]} [opts.seed]    - Catalogue (défaut : EXERCISES_SEED)
 * @param {number}   [opts.version] - Version du catalogue (défaut : EXERCISES_SEED_VERSION)
 * @param {boolean}  [opts.force=false] - Synchroniser même si la version est à jour
 * @returns {Promise<{
 *   synced: boolean,
 *   fromVersion: number,
 *   toVersion: number,
 *   added: number,
 *   updated: number,
 *   renamed: number,
 *   sessionsUpdated: number,
 *   skipped: {id: string, name: string, takenBy: string}[],
 * }>} `fromVersion` vaut 0 si aucune synchronisation n'avait encore eu lieu.
 */
export async function syncExerciseCatalog({ seed, version, force = false } = {}) {
  if (!seed || version == null) {
    const mod = await import('./data/exercises-seed.js');
    seed    = seed ?? mod.EXERCISES_SEED;
    version = version ?? mod.EXERCISES_SEED_VERSION;
  }

  const [meta, count] = await Promise.all([
    dbGet('profile', CATALOG_META_ID),
    dbCount('exercises'),
  ]);
  const fromVersion = meta?.version ?? 0;
  // Jamais de retour en arrière : une ancienne version de l'appli relancée
  // par le cache ne doit pas faire croire à un catalogue plus ancien.
  const toVersion = Math.max(version, fromVersion);
  const result = {
    synced: false, fromVersion, toVersion: fromVersion,
    added: 0, updated: 0, renamed: 0, sessionsUpdated: 0, skipped: [],
  };

  const pending = Array.isArray(meta?.pending) && meta.pending.length > 0;
  if (!force && count > 0 && fromVersion >= version && !pending) return result;

  let failure = null;
  try {
    await dbTransaction(['exercises', 'sessions', 'profile'], 'readwrite', (tx) => {
      const exStore = tx.objectStore('exercises');
      const readReq = exStore.getAll();

      readReq.onsuccess = () => {
        try {
          const plan = _planCatalogSync(readReq.result, seed);

          for (const id of plan.deletes) exStore.delete(id);
          for (const ex of plan.puts)    exStore.put(ex);

          tx.objectStore('profile').put({
            id:       CATALOG_META_ID,
            version:  toVersion,
            pending:  plan.skipped.map((s) => s.id),
            syncedAt: Date.now(),
          });

          result.added   = plan.added;
          result.updated = plan.updated;
          result.renamed = plan.renames.size;
          result.skipped = plan.skipped;

          if (plan.renames.size === 0) return;

          // Le nom est recopié dans chaque séance au moment où elle est
          // enregistrée : sans cette passe, l'historique garderait l'ancien.
          const cursorReq = tx.objectStore('sessions').openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) return;
            try {
              const session = cursor.value;
              let touched = false;
              for (const ex of (Array.isArray(session.exercises) ? session.exercises : [])) {
                const rename = ex && plan.renames.get(ex.exerciseId);
                if (rename && ex.exerciseName === rename.from) {
                  ex.exerciseName = rename.to;
                  touched = true;
                }
              }
              if (touched) {
                cursor.update(session);
                result.sessionsUpdated++;
              }
              cursor.continue();
            } catch (err) {
              failure = err;
              tx.abort();
            }
          };
        } catch (err) {
          failure = err;
          tx.abort();
        }
      };
    });
  } catch (err) {
    // L'erreur d'origine est plus parlante que « transaction annulée ».
    throw failure ?? err;
  }

  result.synced    = true;
  result.toVersion = toVersion;
  return result;
}

// ---------------------------------------------------------------------------
// Initialisation au démarrage
// ---------------------------------------------------------------------------

/**
 * Initialise la base de données :
 *  - synchronise le catalogue d'exercices de base (voir syncExerciseCatalog) ;
 *  - crée le profil par défaut s'il n'existe pas.
 *
 * Doit être appelé une seule fois au démarrage de l'app.
 */
export async function initDB() {
  await openDB();

  // Catalogue d'exercices. Un échec ici ne doit jamais empêcher l'appli de
  // démarrer : elle fonctionne avec les exercices déjà présents, et la
  // synchronisation sera retentée au lancement suivant.
  try {
    const sync = await syncExerciseCatalog();
    if (sync.synced) {
      console.log(
        `[db] Catalogue d'exercices v${sync.toVersion} : ${sync.added} ajoutés, ` +
        `${sync.updated} mis à jour (dont ${sync.renamed} renommés).`
      );
    }
    for (const skipped of sync.skipped) {
      console.warn(
        `[db] Exercice de base « ${skipped.name} » (${skipped.id}) ignoré : ` +
        `ce nom est déjà porté par l'exercice ${skipped.takenBy}.`
      );
    }
  } catch (err) {
    console.warn('[db] Synchronisation du catalogue d\'exercices impossible :', err);
  }

  // Profil par défaut
  const profile = await dbGet('profile', 'singleton');
  if (!profile) {
    await dbPut('profile', defaultProfile());
    console.log('[db] Profil par défaut créé.');
  }
}
