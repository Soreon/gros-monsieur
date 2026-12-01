/**
 * donnees.test.cjs — Couche de données et utilitaires :
 * catalogue d'exercices (synchronisation versionnée), profil par défaut,
 * valeurs dérivées des séances (records, compteurs), dates calendaires,
 * formatage des nombres, pluriels, suggestions de l'import Strong.
 *
 * Les modules de l'appli sont importés dans la page
 * (`page.evaluate(() => import('./js/…'))`) : ils s'exécutent donc dans le
 * vrai navigateur, sur la vraie base IndexedDB du contexte de test.
 */
const assert = require('node:assert');

/**
 * Version et empreinte attendues du catalogue. Si l'empreinte ne correspond
 * plus, le catalogue a été modifié : il faut incrémenter
 * EXERCISES_SEED_VERSION (sinon la modification n'arrive jamais chez les
 * utilisateurs existants), puis reporter ici la version et l'empreinte.
 */
const CATALOG_VERSION = 3;
const CATALOG_FINGERPRINT = '293-46c019df';

/** Recharge la page : l'appli redémarre et relance initDB(). */
async function restart(h) {
  await h.page.reload();
  await h.page.waitForSelector('#page-container .page');
}

/** Lit un exercice par id. */
const getExercise = (h, id) => h.dbCall('dbGet', 'exercises', id);

/** État de synchronisation du catalogue (enregistrement technique du store profile). */
const getCatalogMeta = (h) => h.dbCall('dbGet', 'profile', 'catalog');

/** Fabrique une séance enregistrée, telle que l'écrit la fin de séance. */
function makeSession(id, day, exercises, extra = {}) {
  const startTime = new Date(2026, 0, day, 18, 0, 0).getTime();
  return {
    id,
    routineId: null,
    name: `Séance ${id}`,
    startTime,
    endTime: startTime + 3600_000,
    duration: 3600,
    exercises,
    totalVolume: 0,
    prCount: 0,
    createdAt: startTime,
    ...extra,
  };
}

/** Série cochée. */
const set = (weight, reps, isPR = false, extra = {}) => ({
  type: 'normal', weight, reps, completed: true, isPR, ...extra,
});

const BENCH = 'ex_bench_press_barbell';
const SQUAT = 'ex_squat_barbell';

module.exports = [
  // ── Catalogue d'exercices ──────────────────────────────────────────────────

  {
    name: 'catalogue : premier lancement complet, versionné, noms harmonisés',
    async run(h) {
      await h.goto('exercices');

      const { seed, version, fingerprint } = await h.page.evaluate(async () => {
        const mod = await import('./js/data/exercises-seed.js');
        const text = JSON.stringify(
          mod.EXERCISES_SEED.map((e) => [e.id, e.name, e.category, e.muscleGroup])
        );
        let hash = 5381;
        for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
        return {
          seed: mod.EXERCISES_SEED,
          version: mod.EXERCISES_SEED_VERSION,
          fingerprint: `${mod.EXERCISES_SEED.length}-${hash.toString(16)}`,
        };
      });

      assert.strictEqual(
        `v${version} ${fingerprint}`,
        `v${CATALOG_VERSION} ${CATALOG_FINGERPRINT}`,
        'le catalogue a changé : incrémenter EXERCISES_SEED_VERSION, puis mettre à jour ' +
        'CATALOG_VERSION et CATALOG_FINGERPRINT dans ce test'
      );

      const exercises = await h.dbCall('dbGetAllExercises');
      assert.strictEqual(exercises.length, seed.length, 'tout le catalogue est inséré');
      assert.deepStrictEqual(
        exercises.map((e) => e.name).sort(),
        seed.map((e) => e.name).sort()
      );
      assert.strictEqual(new Set(seed.map((e) => e.name)).size, seed.length, 'noms uniques');
      assert.strictEqual(new Set(seed.map((e) => e.id)).size, seed.length, 'ids uniques');

      const english = seed.filter((e) => /\((Barbell|Dumbbell|Bodyweight|Haltères)\)/.test(e.name));
      assert.deepStrictEqual(english.map((e) => e.name), [], 'suffixes de matériel en français, au singulier');
      assert.strictEqual((await getExercise(h, BENCH)).name, 'Bench Press (Barre)');
      assert.strictEqual((await getExercise(h, 'ex_lunges_dumbbell')).name, 'Lunges (Haltère)');

      const meta = await getCatalogMeta(h);
      assert.strictEqual(meta.version, version, 'la version synchronisée est enregistrée');
      assert.deepStrictEqual(meta.pending, []);

      // Un second démarrage n'a rien à faire.
      const again = await h.dbCall('syncExerciseCatalog');
      assert.strictEqual(again.synced, false);
    },
  },

  {
    name: 'catalogue : un premier lancement interrompu est complété au suivant',
    async run(h) {
      await h.goto('exercices');
      const total = (await h.dbCall('dbGetAllExercises')).length;

      // État laissé par l'ancien code interrompu en route : une partie du
      // catalogue seulement, et aucune version enregistrée.
      await h.page.evaluate(async () => {
        const db = await import('./js/db.js');
        const all = await db.dbGetAllExercises();
        for (const ex of all.slice(30)) await db.dbDelete('exercises', ex.id);
        await db.dbDelete('profile', 'catalog');
      });
      assert.strictEqual((await h.dbCall('dbGetAllExercises')).length, 30);

      await restart(h);
      assert.strictEqual((await h.dbCall('dbGetAllExercises')).length, total, 'catalogue complété');
      assert.strictEqual((await getCatalogMeta(h)).version, CATALOG_VERSION);
    },
  },

  {
    name: 'catalogue : un utilisateur existant reçoit les renommages sans perdre ses compteurs',
    async run(h) {
      await h.goto('exercices');

      // Base d'avant l'harmonisation : anciens noms, pas de version, des
      // compteurs, une archive, et une séance qui a recopié l'ancien nom.
      await h.page.evaluate(async ([bench, squat]) => {
        const db = await import('./js/db.js');
        const put = async (id, changes) =>
          db.dbPutExercise({ ...(await db.dbGet('exercises', id)), ...changes });
        await put(bench, { name: 'Bench Press (Barbell)', usageCount: 7 });
        await put(squat, { name: 'Squat (Barbell)', isArchived: true, usageCount: 2 });
        await put('ex_lunges_dumbbell', { name: 'Lunges (Haltères)' });
        // Exercice de base sorti du catalogue depuis : il doit rester.
        await db.dbPutExercise({
          id: 'ex_disparu', name: 'Exercice retiré du catalogue', category: 'machine',
          muscleGroup: 'legs', isCustom: false, isArchived: false, usageCount: 4, createdAt: 0,
        });
        await db.dbPutExercise({
          id: 'perso-1', name: 'Mon exercice', category: 'barbell',
          muscleGroup: 'chest', isCustom: true, isArchived: false, usageCount: 1, createdAt: 1,
        });
        await db.dbPutSession({
          id: 's-ancien', name: 'Avant', startTime: 1, endTime: 2, duration: 1,
          totalVolume: 0, prCount: 0, createdAt: 1,
          exercises: [
            { exerciseId: bench, exerciseName: 'Bench Press (Barbell)', sets: [], note: '', bestSet: null },
            { exerciseId: 'perso-1', exerciseName: 'Mon exercice', sets: [], note: '', bestSet: null },
          ],
        });
        await db.dbDelete('profile', 'catalog');
      }, [BENCH, SQUAT]);

      await restart(h);

      const bench = await getExercise(h, BENCH);
      assert.strictEqual(bench.name, 'Bench Press (Barre)');
      assert.strictEqual(bench.usageCount, 7, 'usageCount conservé');

      const squat = await getExercise(h, SQUAT);
      assert.strictEqual(squat.name, 'Squat (Barre)');
      assert.strictEqual(squat.isArchived, true, 'isArchived conservé');
      assert.strictEqual(squat.usageCount, 2);

      assert.strictEqual((await getExercise(h, 'ex_lunges_dumbbell')).name, 'Lunges (Haltère)');
      assert.strictEqual((await getExercise(h, 'ex_disparu')).usageCount, 4, 'exercice retiré du catalogue conservé');
      assert.strictEqual((await getExercise(h, 'perso-1')).name, 'Mon exercice', 'exercice personnalisé intact');

      const [session] = await h.dbCall('dbGetAllSessions');
      assert.strictEqual(session.exercises[0].exerciseName, 'Bench Press (Barre)', 'le nom recopié dans la séance suit');
      assert.strictEqual(session.exercises[1].exerciseName, 'Mon exercice');

      assert.strictEqual((await getCatalogMeta(h)).version, CATALOG_VERSION);

      // Visible dans l'historique
      await h.goto('historique');
      await h.page.waitForSelector('.hist-card');
    },
  },

  {
    name: 'catalogue : montée de version (ajout, renommage, échange de noms, retrait)',
    async run(h) {
      await h.goto('exercices');

      const out = await h.page.evaluate(async ([bench, squat]) => {
        const db = await import('./js/db.js');
        const { EXERCISES_SEED, EXERCISES_SEED_VERSION } = await import('./js/data/exercises-seed.js');
        const before = (await db.dbGetAllExercises()).length;

        // L'utilisateur a utilisé et archivé des exercices de base.
        await db.dbPutExercise({ ...(await db.dbGet('exercises', bench)), usageCount: 12, isArchived: true });

        const benchName = EXERCISES_SEED.find((e) => e.id === bench).name;
        const squatName = EXERCISES_SEED.find((e) => e.id === squat).name;
        const next = EXERCISES_SEED
          // retrait d'un exercice du catalogue
          .filter((e) => e.id !== 'ex_dips')
          .map((e) => {
            // échange de noms entre deux exercices : aucun ordre d'écriture
            // naïf ne passe l'index unique sur `name`
            if (e.id === bench) return { ...e, name: squatName, muscleGroup: 'triceps' };
            if (e.id === squat) return { ...e, name: benchName };
            if (e.id === 'ex_pushup') return { ...e, name: 'Pompes' };
            return e;
          })
          .concat([{
            id: 'ex_nouveau', name: 'Nouvel exercice (Barre)', category: 'barbell',
            muscleGroup: 'back', isCustom: false, isArchived: false, usageCount: 0, createdAt: 0,
          }]);

        const result = await db.syncExerciseCatalog({ seed: next, version: EXERCISES_SEED_VERSION + 1 });
        const again  = await db.syncExerciseCatalog({ seed: next, version: EXERCISES_SEED_VERSION + 1 });
        return {
          before, result, again, benchName, squatName,
          after: (await db.dbGetAllExercises()).length,
          bench: await db.dbGet('exercises', bench),
          squat: await db.dbGet('exercises', squat),
          pushup: await db.dbGet('exercises', 'ex_pushup'),
          dips: await db.dbGet('exercises', 'ex_dips'),
          nouveau: await db.dbGet('exercises', 'ex_nouveau'),
          meta: await db.dbGet('profile', 'catalog'),
          expectedVersion: EXERCISES_SEED_VERSION + 1,
        };
      }, [BENCH, SQUAT]);

      assert.strictEqual(out.result.synced, true);
      assert.strictEqual(out.result.added, 1);
      assert.strictEqual(out.result.updated, 3);
      assert.strictEqual(out.result.renamed, 3);
      assert.deepStrictEqual(out.result.skipped, []);
      assert.strictEqual(out.after, out.before + 1, 'un ajout, aucun retrait');

      assert.strictEqual(out.bench.name, out.squatName, 'noms échangés');
      assert.strictEqual(out.squat.name, out.benchName);
      assert.strictEqual(out.bench.muscleGroup, 'triceps', 'champ du catalogue mis à jour');
      assert.strictEqual(out.bench.usageCount, 12, 'usageCount conservé');
      assert.strictEqual(out.bench.isArchived, true, 'isArchived conservé');
      assert.strictEqual(out.pushup.name, 'Pompes');
      assert.ok(out.dips, 'un exercice retiré du catalogue reste chez l\'utilisateur');
      assert.strictEqual(out.nouveau.name, 'Nouvel exercice (Barre)');
      assert.strictEqual(out.meta.version, out.expectedVersion);

      assert.strictEqual(out.again.synced, false, 'même version : rien à refaire');
    },
  },

  {
    name: 'catalogue : un homonyme personnalisé ne fait pas échouer le démarrage',
    async run(h) {
      await h.goto('exercices');

      // Ancienne base, où l'utilisateur a créé un exercice personnalisé qui
      // porte déjà le futur nom d'un exercice de base.
      await h.page.evaluate(async (bench) => {
        const db = await import('./js/db.js');
        await db.dbPutExercise({ ...(await db.dbGet('exercises', bench)), name: 'Bench Press (Barbell)', usageCount: 3 });
        await db.dbPutExercise({ ...(await db.dbGet('exercises', 'ex_squat_barbell')), name: 'Squat (Barbell)' });
        await db.dbPutExercise({
          id: 'perso-homonyme', name: 'Bench Press (Barre)', category: 'barbell',
          muscleGroup: 'chest', isCustom: true, isArchived: false, usageCount: 5, createdAt: 1,
        });
        await db.dbDelete('profile', 'catalog');
      }, BENCH);

      await restart(h); // l'appli démarre (sinon waitForSelector échoue), sans erreur JS

      assert.strictEqual((await getExercise(h, BENCH)).name, 'Bench Press (Barbell)', 'exercice de base ignoré, ancien nom gardé');
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 3);
      const custom = await getExercise(h, 'perso-homonyme');
      assert.strictEqual(custom.name, 'Bench Press (Barre)', 'exercice personnalisé intact');
      assert.strictEqual(custom.usageCount, 5);
      assert.strictEqual((await getExercise(h, SQUAT)).name, 'Squat (Barre)', 'les autres renommages passent');
      assert.deepStrictEqual((await getCatalogMeta(h)).pending, [BENCH], 'la collision est retenue pour être retentée');

      // Même chose pour un AJOUT du catalogue dont le nom est déjà pris.
      const added = await h.page.evaluate(async () => {
        const db = await import('./js/db.js');
        const { EXERCISES_SEED, EXERCISES_SEED_VERSION } = await import('./js/data/exercises-seed.js');
        await db.dbPutExercise({
          id: 'perso-2', name: 'Tirage visage', category: 'machine',
          muscleGroup: 'back', isCustom: true, isArchived: false, usageCount: 0, createdAt: 2,
        });
        const seed = EXERCISES_SEED.concat([{
          id: 'ex_tirage_visage', name: 'Tirage visage', category: 'machine',
          muscleGroup: 'shoulders', isCustom: false, isArchived: false, usageCount: 0, createdAt: 0,
        }]);
        const result = await db.syncExerciseCatalog({ seed, version: EXERCISES_SEED_VERSION + 1 });
        return { result, added: await db.dbGet('exercises', 'ex_tirage_visage') };
      });
      assert.strictEqual(added.result.synced, true);
      assert.deepStrictEqual(added.result.skipped.map((s) => s.id).sort(), [BENCH, 'ex_tirage_visage'].sort());
      assert.strictEqual(added.added, undefined, 'l\'exercice en collision n\'est pas ajouté');

      // L'utilisateur renomme son exercice : le renommage en attente passe
      // au démarrage suivant, sans attendre une nouvelle version du catalogue.
      await h.page.evaluate(async () => {
        const db = await import('./js/db.js');
        await db.dbPutExercise({ ...(await db.dbGet('exercises', 'perso-homonyme')), name: 'Mon développé couché' });
      });
      await restart(h);
      assert.strictEqual((await getExercise(h, BENCH)).name, 'Bench Press (Barre)');
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 3);
    },
  },

  // ── Profil par défaut ──────────────────────────────────────────────────────

  {
    name: 'profil par défaut : une seule fabrique, sans champs morts',
    async run(h) {
      await h.goto('profil');

      const stored = await h.dbCall('dbGetProfile');
      const fresh  = await h.dbCall('defaultProfile');
      const strip  = ({ createdAt, updatedAt, ...rest }) => rest;
      assert.deepStrictEqual(strip(stored), strip(fresh), 'initDB enregistre defaultProfile()');

      assert.deepStrictEqual(stored.settings.restTimer, { defaultSeconds: 90, customDurations: [] });
      assert.strictEqual(stored.settings.plateCalc.barWeight, 20);
      for (const dead of ['availableBars', 'availablePlates']) {
        assert.ok(!(dead in stored.settings), `${dead} retiré`);
      }
      assert.ok(!('totalWorkouts' in stored), 'totalWorkouts retiré');

      // Un profil d'avant (anciens champs, pas de customDurations) n'est ni
      // migré ni cassé.
      const old = {
        ...stored,
        totalWorkouts: 42,
        settings: {
          ...stored.settings,
          availableBars: [{ name: 'Olympique', weight: 20 }],
          restTimer: { simpleTimers: false, defaultSeconds: 120 },
        },
      };
      await h.dbCall('dbSaveProfile', old);
      await restart(h);
      assert.deepStrictEqual(await h.dbCall('dbGetProfile'), old);
    },
  },

  // ── Valeurs dérivées ───────────────────────────────────────────────────────

  {
    name: 'recomputeDerived : le record passe à la séance suivante quand on supprime celle qui le portait',
    async run(h) {
      await h.goto('historique');

      const ex = (exerciseId, sets, bestSet) => ({ exerciseId, exerciseName: exerciseId, sets, note: '', bestSet });
      // Historique cohérent, tel que l'appli l'a écrit séance après séance.
      const s1 = makeSession('s1', 5, [
        ex(BENCH, [set(100, 5, true)], { weight: 100, reps: 5, estimated1RM: 116.5 }),
      ], { totalVolume: 500, prCount: 1 });
      const s2 = makeSession('s2', 6, [
        ex(BENCH, [
          set(90, 5),
          { type: 'timer', duration: 90, completed: true, weight: 0, reps: 0, isPR: false },
          set(200, 5, false, { completed: false }), // série non cochée : ne compte pas
        ], { weight: 90, reps: 5, estimated1RM: 105 }),
        ex(SQUAT, [set(80, 5, true)], { weight: 80, reps: 5, estimated1RM: 93.5 }),
      ], { totalVolume: 850, prCount: 1 });
      const s3 = makeSession('s3', 7, [
        ex(BENCH, [set(95, 5), set(95, 5)], { weight: 95, reps: 5, estimated1RM: 111 }),
        // exercice ouvert mais aucune série cochée : pas « pratiqué »
        ex(SQUAT, [set(60, 5, false, { completed: false })], null),
      ], { totalVolume: 950, prCount: 0 });

      await h.page.evaluate(async ({ sessions, bench, squat }) => {
        const db = await import('./js/db.js');
        for (const s of sessions) await db.dbPutSession(s);
        await db.dbPutExercise({ ...(await db.dbGet('exercises', bench)), usageCount: 3 });
        await db.dbPutExercise({ ...(await db.dbGet('exercises', squat)), usageCount: 1 });
      }, { sessions: [s3, s1, s2], bench: BENCH, squat: SQUAT });

      const recompute = () => h.page.evaluate(async () => {
        const { recomputeDerived } = await import('./js/utils/stats.js');
        return recomputeDerived();
      });

      // Rien à corriger : rien n'est réécrit.
      assert.deepStrictEqual(await recompute(), {
        sessions: 3, sessionsUpdated: 0, exercisesUpdated: 0, prCount: 2,
      });

      // Suppression de la séance qui portait le record du développé couché.
      await h.dbCall('dbDelete', 'sessions', 's1');
      assert.deepStrictEqual(await recompute(), {
        sessions: 2, sessionsUpdated: 2, exercisesUpdated: 1, prCount: 3,
      });

      const byId = Object.fromEntries((await h.dbCall('dbGetAllSessions')).map((s) => [s.id, s]));
      const s2Bench = byId.s2.exercises[0].sets;
      assert.strictEqual(s2Bench[0].isPR, true, 'la série 90 × 5 devient le record');
      assert.strictEqual(s2Bench[1].isPR, false, 'ligne de minuteur jamais record');
      assert.strictEqual(s2Bench[2].isPR, false, 'série non cochée jamais record');
      assert.strictEqual(byId.s2.prCount, 2);
      assert.strictEqual(byId.s2.totalVolume, 850);

      const s3Bench = byId.s3.exercises[0].sets;
      assert.strictEqual(s3Bench[0].isPR, true, '95 × 5 bat 90 × 5');
      assert.strictEqual(s3Bench[1].isPR, false, 'égalité : pas un record (strictement supérieur)');
      assert.strictEqual(byId.s3.prCount, 1);

      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 2, 'compteur d\'utilisation recalculé');
      assert.strictEqual((await getExercise(h, SQUAT)).usageCount, 1, 'séance sans série cochée non comptée');

      // Second passage : tout est juste, aucune écriture.
      assert.deepStrictEqual(await recompute(), {
        sessions: 2, sessionsUpdated: 0, exercisesUpdated: 0, prCount: 3,
      });

      // bestSet et totalVolume faux sont corrigés eux aussi.
      await h.dbCall('dbPutSession', {
        ...byId.s3,
        totalVolume: 1,
        exercises: [{ ...byId.s3.exercises[0], bestSet: null }, byId.s3.exercises[1]],
      });
      assert.strictEqual((await recompute()).sessionsUpdated, 1);
      const fixed = (await h.dbCall('dbGetAllSessions')).find((s) => s.id === 's3');
      assert.strictEqual(fixed.totalVolume, 950);
      assert.deepStrictEqual(fixed.exercises[0].bestSet, { weight: 95, reps: 5, estimated1RM: 111 });

      // Plus aucune séance : tous les compteurs retombent à zéro.
      await h.dbCall('dbClearSessions');
      const empty = await recompute();
      assert.strictEqual(empty.sessions, 0);
      assert.strictEqual(empty.exercisesUpdated, 2);
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 0);

      // L'historique s'affiche toujours.
      await restart(h);
    },
  },

  {
    name: 'stats : même règle que la fin de séance (séance réelle puis recalcul sans écriture)',
    async run(h) {
      const { page } = h;

      // Une vraie séance, enregistrée par l'écran de séance.
      await h.goto('entrainement');
      await page.click('[data-action="new-routine"]');
      await page.fill('#wk-name-input', 'Règle');
      await page.click('[data-action="open-picker"]');
      await page.waitForSelector('#modal-overlay .exercise-item');
      await page.locator('#modal-overlay .exercise-item').first().click();
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-card');
      assert.match(await page.locator('.routine-card__meta').first().innerText(), /1 exercice(?!\()/);

      await page.locator('.routine-card').first().click();
      await page.click('[data-action="start-routine"]');
      await page.waitForSelector('#session-overlay .session-set-row');
      const row = page.locator('#session-overlay .session-set-row').first();
      await row.locator('input[data-field="weight"]').fill('62.5');
      await row.locator('input[data-field="reps"]').fill('8');
      await page.locator('#session-overlay [data-action="toggle-set"]').first().click();
      await page.click('#session-overlay [data-action="finish"]');
      await page.click('#modal-overlay [data-dialog="confirm"]'); // « Terminer la séance ? »
      await page.waitForSelector('.session-summary');
      await page.click('[data-action="close-summary"]');

      // Ce que la fin de séance a écrit est exactement ce que stats.js calcule.
      const report = await page.evaluate(async () => {
        const { recomputeDerived } = await import('./js/utils/stats.js');
        return recomputeDerived();
      });
      assert.deepStrictEqual(report, { sessions: 1, sessionsUpdated: 0, exercisesUpdated: 0, prCount: 1 });
    },
  },

  // ── Dates et nombres ───────────────────────────────────────────────────────

  {
    name: 'semaines : lundis à minuit de part et d\'autre du passage à l\'heure d\'été',
    options: { timezoneId: 'Europe/Paris' },
    async run(h) {
      // Mercredi 8 avril 2026, 12:00 à Paris. L'heure d'été a commencé le
      // dimanche 29 mars : avec des pas de 7 × 24 h, les semaines d'avant
      // commençaient le dimanche à 23:00.
      await h.page.clock.setFixedTime(new Date('2026-04-08T10:00:00Z'));
      await h.goto('profil');

      const out = await h.page.evaluate(async () => {
        const { getLastWeeks, getLast8Weeks, startOfWeek, addDays } = await import('./js/utils/helpers.js');
        const weeks = getLastWeeks();
        const describe = (ts) => {
          const d = new Date(ts);
          return { day: d.getDay(), hours: d.getHours(), minutes: d.getMinutes(),
            label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}` };
        };
        // Séances autour de minuit, la nuit du changement d'heure et la suivante.
        const sundayLate  = new Date(2026, 2, 29, 23, 30).getTime(); // dimanche 29 mars 23:30
        const mondayEarly = new Date(2026, 2, 30, 0, 15).getTime();  // lundi 30 mars 00:15
        const weekOf = (t) => weeks.findIndex((w) => w.start <= t && t < w.end);
        return {
          starts: weeks.map((w) => describe(w.start)),
          contiguous: weeks.every((w, i) => i === 0 || weeks[i - 1].end === w.start),
          hours: weeks.map((w) => (w.end - w.start) / 3600000),
          legacy: getLast8Weeks(),
          startsRaw: weeks.map((w) => w.start),
          currentIsLast: weeks[7].start === startOfWeek(Date.now()),
          nowInLast: weeks[7].start <= Date.now() && Date.now() < weeks[7].end,
          weekOfSundayLate: weekOf(sundayLate),
          weekOfMondayEarly: weekOf(mondayEarly),
          addDays: describe(addDays(new Date(2026, 2, 28, 0, 0).getTime(), 2)),
          twelve: getLastWeeks(12).length,
        };
      });

      assert.deepStrictEqual(
        out.starts.map((s) => s.label),
        ['16/02', '23/02', '02/03', '09/03', '16/03', '23/03', '30/03', '06/04']
      );
      for (const s of out.starts) {
        assert.deepStrictEqual([s.day, s.hours, s.minutes], [1, 0, 0], `lundi 00:00 attendu pour ${s.label}`);
      }
      assert.ok(out.contiguous, 'la fin d\'une semaine est le début de la suivante');
      assert.deepStrictEqual(out.hours, [168, 168, 168, 168, 168, 167, 168, 168], 'la semaine du changement d\'heure dure 167 h');
      assert.deepStrictEqual(out.legacy, out.startsRaw, 'getLast8Weeks donne les mêmes débuts');
      assert.ok(out.currentIsLast && out.nowInLast);
      assert.strictEqual(out.weekOfSundayLate, 5, 'dimanche 23:30 reste dans la semaine du 23/03');
      assert.strictEqual(out.weekOfMondayEarly, 6, 'lundi 00:15 est dans la semaine du 30/03');
      assert.deepStrictEqual(out.addDays, { day: 1, hours: 0, minutes: 0, label: '30/03' }, 'addDays garde minuit à travers le changement d\'heure');
      assert.strictEqual(out.twelve, 12);

      // Le widget du tableau de bord affiche bien des lundis.
      const labels = await h.page.locator('.widget-bar__label').allInnerTexts();
      assert.deepStrictEqual(labels, ['16/02', '23/02', '02/03', '09/03', '16/03', '23/03', '30/03', '06/04']);
    },
  },

  {
    name: 'semaines : lundis à minuit après le retour à l\'heure d\'hiver',
    options: { timezoneId: 'Europe/Paris' },
    async run(h) {
      // Mercredi 4 novembre 2026. Retour à l'heure d'hiver le dimanche 25
      // octobre : avec des pas de 7 × 24 h, les semaines d'avant commençaient
      // le lundi à 01:00.
      await h.page.clock.setFixedTime(new Date('2026-11-04T11:00:00Z'));
      await h.goto('profil');

      const out = await h.page.evaluate(async () => {
        const { getLastWeeks } = await import('./js/utils/helpers.js');
        return getLastWeeks().map((w) => {
          const d = new Date(w.start);
          return { day: d.getDay(), hours: d.getHours(), date: d.getDate(), month: d.getMonth() + 1,
            length: (w.end - w.start) / 3600000 };
        });
      });
      assert.deepStrictEqual(out.map((w) => `${w.date}/${w.month}`),
        ['14/9', '21/9', '28/9', '5/10', '12/10', '19/10', '26/10', '2/11']);
      for (const w of out) assert.deepStrictEqual([w.day, w.hours], [1, 0]);
      assert.deepStrictEqual(out.map((w) => w.length), [168, 168, 168, 168, 168, 169, 168, 168]);
    },
  },

  {
    name: 'dates locales : champ date juste après minuit (Paris)',
    options: { timezoneId: 'Europe/Paris' },
    async run(h) {
      // 16 juin 2026 à 00:30 à Paris = 15 juin 22:30 UTC.
      await h.page.clock.setFixedTime(new Date('2026-06-15T22:30:00Z'));
      await h.goto('mesurer');

      const out = await h.page.evaluate(async () => {
        const { toDateInputValue, fromDateInputValue } = await import('./js/utils/helpers.js');
        const ts = fromDateInputValue('2026-06-16');
        const d  = new Date(ts);
        return {
          today: toDateInputValue(),
          utcToday: new Date().toISOString().slice(0, 10),
          parts: [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()],
          expected: new Date(2026, 5, 16).getTime(),
          ts,
          roundTrip: toDateInputValue(ts),
          lateEvening: toDateInputValue(new Date(2026, 5, 16, 23, 59).getTime()),
          invalid: [fromDateInputValue(''), fromDateInputValue('2026-02-31'), fromDateInputValue('16/06/2026'), fromDateInputValue(null)],
          dstDay: toDateInputValue(fromDateInputValue('2026-03-29')),
        };
      });

      assert.strictEqual(out.utcToday, '2026-06-15', 'la date UTC est encore la veille (le défaut corrigé)');
      assert.strictEqual(out.today, '2026-06-16', 'aujourd\'hui en heure locale');
      assert.deepStrictEqual(out.parts, [2026, 6, 16, 0, 0], 'minuit local');
      assert.strictEqual(out.ts, out.expected);
      assert.strictEqual(out.roundTrip, '2026-06-16');
      assert.strictEqual(out.lateEvening, '2026-06-16');
      assert.deepStrictEqual(out.invalid, [null, null, null, null]);
      assert.strictEqual(out.dstDay, '2026-03-29');
    },
  },

  {
    name: 'dates locales : à l\'ouest de Greenwich, le jour saisi reste le bon',
    options: { timezoneId: 'America/Los_Angeles' },
    async run(h) {
      await h.goto('mesurer');
      const out = await h.page.evaluate(async () => {
        const { toDateInputValue, fromDateInputValue } = await import('./js/utils/helpers.js');
        return {
          local: toDateInputValue(fromDateInputValue('2026-06-16')),
          naive: toDateInputValue(new Date('2026-06-16').getTime()),
          hours: new Date(fromDateInputValue('2026-06-16')).getHours(),
        };
      });
      assert.strictEqual(out.naive, '2026-06-15', 'new Date(\'AAAA-MM-JJ\') tombe la veille (le défaut corrigé)');
      assert.strictEqual(out.local, '2026-06-16');
      assert.strictEqual(out.hours, 0);
    },
  },

  {
    name: 'formatNumber suit la locale active',
    async run(h) {
      await h.goto('profil');
      const out = await h.page.evaluate(async () => {
        const { formatNumber, formatWeight } = await import('./js/utils/helpers.js');
        const { initI18n } = await import('./js/i18n.js');
        const sample = () => [
          formatNumber(22.5), formatNumber(100), formatNumber(1234.567, 1), formatNumber(0.126),
          formatNumber('62.5'), formatNumber(7.25, 0), formatWeight(22.5),
        ];
        const fr = sample();
        await initI18n('en');
        const en = sample();
        await initI18n('fr');
        return { fr, en, empty: [formatNumber(null), formatNumber(undefined), formatNumber(''), formatNumber(NaN), formatNumber('abc')] };
      });

      const spaces = (s) => s.replace(/[\u202f\u00a0]/g, ' ');
      assert.deepStrictEqual(out.fr.map(spaces), ['22,5', '100', '1 234,6', '0,13', '62,5', '7', '22,5 kg']);
      assert.deepStrictEqual(out.en, ['22.5', '100', '1,234.6', '0.13', '62.5', '7', '22.5 kg']);
      assert.deepStrictEqual(out.empty, ['', '', '', '', '']);
    },
  },

  // ── Pluriels ───────────────────────────────────────────────────────────────

  {
    name: 'pluriels : tn() choisit la forme selon la langue',
    async run(h) {
      await h.goto('entrainement');
      const out = await h.page.evaluate(async () => {
        const { t, tn, initI18n } = await import('./js/i18n.js');
        const fr = (await import('./js/data/locales/fr.js')).default;
        const en = (await import('./js/data/locales/en.js')).default;
        const sample = () => ({
          sets: [0, 1, 2, 12].map((n) => tn('workout.sets_count', n)),
          week: [0, 1, 3].map((n) => tn('widget.workouts_this_week', n)),
          prs: [1, 2].map((n) => tn('history.prs', n)),
          done: t('strong.done', {
            sessions: tn('strong.done_sessions', 1),
            exercises: tn('strong.done_exercises', 0),
            duplicates: tn('strong.done_duplicates', 2),
          }),
          formatted: tn('workout.sets_count', 1500, { n: '1 500' }),
          notPlural: tn('nav.profile', 3),
          unknown: tn('cle.inconnue', 2),
        });
        const french = sample();
        await initI18n('en');
        const english = sample();
        await initI18n('fr');

        // Une clé est plurielle si elle a une forme `.one` (`muscle.other`,
        // « Autre », est une clé ordinaire) : il lui faut alors sa forme `.other`.
        const plural = (dict) => Object.keys(dict).filter((k) => k.endsWith('.one'));
        return {
          french, english,
          sameKeys: JSON.stringify(Object.keys(fr).sort()) === JSON.stringify(Object.keys(en).sort()),
          orphans: [fr, en].flatMap((dict) => plural(dict).filter(
            (k) => !(k.replace(/\.one$/, '.other') in dict)
          )),
          pluralCount: plural(fr).length,
          leftovers: [fr, en].flatMap((dict) => Object.entries(dict)
            .filter(([, v]) => /\(s\)/.test(v)).map(([k]) => k)),
          ensembles: Object.entries(fr).filter(([, v]) => /ensemble/i.test(v)).map(([k]) => k),
          lockSets: fr['settings.lock_sets'],
        };
      });

      assert.deepStrictEqual(out.french.sets, ['0 série', '1 série', '2 séries', '12 séries']);
      assert.deepStrictEqual(out.french.week, [
        '0 entraînement cette semaine', '1 entraînement cette semaine', '3 entraînements cette semaine',
      ]);
      assert.deepStrictEqual(out.french.prs, ['1 PR', '2 PRs']);
      assert.strictEqual(out.french.done, '1 séance importée, 0 exercice créé, 2 doublons ignorés');
      assert.strictEqual(out.french.formatted, '1 500 séries', 'n peut être fourni déjà formaté');
      assert.strictEqual(out.french.notPlural, 'Profil', 'repli sur la clé simple');
      assert.strictEqual(out.french.unknown, 'cle.inconnue');

      assert.deepStrictEqual(out.english.sets, ['0 sets', '1 set', '2 sets', '12 sets'], 'en anglais, 0 est un pluriel');
      assert.deepStrictEqual(out.english.week, ['0 workouts this week', '1 workout this week', '3 workouts this week']);
      assert.strictEqual(out.english.done, '1 workout imported, 0 exercises created, 2 duplicates skipped');

      assert.ok(out.sameKeys, 'fr.js et en.js ont exactement les mêmes clés');
      assert.deepStrictEqual(out.orphans, [], 'chaque clé plurielle a ses deux formes');
      assert.ok(out.pluralCount >= 13, 'les clés à nombre sont converties');
      assert.deepStrictEqual(out.leftovers, [], 'plus aucun « (s) » dans les libellés');
      assert.deepStrictEqual(out.ensembles, [], 'les réglages parlent de séries, pas d\'ensembles');
      assert.strictEqual(out.lockSets, 'Verrouiller les séries complétées');
    },
  },

  {
    name: 'pluriels : libellés à l\'écran (routines, historique, tableau de bord)',
    async run(h) {
      await h.goto('profil');
      assert.match(await h.page.locator('.widget-stat__label').first().innerText(), /^0 entraînement cette semaine$/);

      const ex = (sets) => ({ exerciseId: BENCH, exerciseName: 'Bench Press (Barre)', sets, note: '', bestSet: null });
      await h.page.evaluate(async ({ routines, session }) => {
        const db = await import('./js/db.js');
        for (const r of routines) await db.dbPutRoutine(r);
        await db.dbPutSession(session);
      }, {
        routines: [
          { id: 'r1', name: 'Une', exercises: [{ exerciseId: BENCH, sets: [{ type: 'normal', weight: 0, reps: 0 }] }], createdAt: 2, updatedAt: 2, lastUsedAt: null },
          { id: 'r2', name: 'Deux', exercises: [
            { exerciseId: BENCH, sets: [{ type: 'normal', weight: 0, reps: 0 }, { type: 'normal', weight: 0, reps: 0 }] },
            { exerciseId: SQUAT, sets: [] },
          ], createdAt: 1, updatedAt: 1, lastUsedAt: null },
        ],
        session: makeSession('s1', 5, [ex([set(100, 5, true)])], { totalVolume: 500, prCount: 1, startTime: Date.now() }),
      });

      await h.goto('entrainement');
      await h.page.waitForSelector('.routine-card');
      const metas = (await h.page.locator('.routine-card__meta').allInnerTexts()).join(' | ');
      assert.match(metas, /1 exercice(?![s(])/);
      assert.match(metas, /2 exercices/);
      assert.doesNotMatch(metas, /\(s\)/);

      await h.goto('historique');
      await h.page.waitForSelector('.hist-card');
      assert.match(await h.page.locator('.hist-card__pr-badge').first().innerText(), /^\s*1 PR\s*$/);
      assert.match(await h.page.locator('.hist-month__label').first().innerText(), /\b1 entraînement(?!s)/i);

      await h.goto('profil');
      assert.match(await h.page.locator('.widget-stat__label').first().innerText(), /^1 entraînement cette semaine$/);
      await h.shot('donnees-pluriels-profil');
    },
  },

  // ── Import Strong ──────────────────────────────────────────────────────────

  {
    name: 'import Strong : les suggestions retrouvent le catalogue renommé',
    async run(h) {
      await h.goto('profil');
      const out = await h.page.evaluate(async () => {
        const { suggestMatches } = await import('./js/utils/strong-import.js');
        const { EXERCISES_SEED } = await import('./js/data/exercises-seed.js');

        // Noms tels que Strong les exporte : suffixes de matériel en anglais.
        const toStrong = (name) => name
          .replace('(Barre)', '(Barbell)')
          .replace('(Haltère)', '(Dumbbell)')
          .replace('(Poids corporel)', '(Bodyweight)');
        const strongNames = EXERCISES_SEED.map((e) => toStrong(e.name));
        const suggested = suggestMatches(strongNames, EXERCISES_SEED);
        const misses = EXERCISES_SEED
          .filter((e, i) => suggested.get(strongNames[i]) !== e.id)
          .map((e) => e.name);

        // Base pas encore synchronisée (ou renommage bloqué) : anciens noms.
        const legacy = EXERCISES_SEED.map((e) => ({
          ...e,
          name: e.name.replace('(Barre)', '(Barbell)')
            .replace(/^(Romanian Deadlift|Lunges|Shoulder Press) \(Haltère\)$/, '$1 (Haltères)'),
        }));
        const onLegacy = suggestMatches(strongNames, legacy);
        const legacyMisses = legacy
          .filter((e, i) => onLegacy.get(strongNames[i]) !== e.id)
          .map((e) => e.name);

        const pick = suggestMatches([
          'Bench Press (Barbell)', 'bench press (barbell)', 'Romanian Deadlift (Dumbbell)',
          'Cable Fly (Cable)', 'Squat (Bodyweight)', 'Leg Press (Machine)', 'Bench Press (Barre)',
          { name: '  Bicep Curl (Dumbbell)  ' }, 'Exercice inconnu (Barbell)',
        ], EXERCISES_SEED);

        return {
          misses, legacyMisses,
          renamedCount: strongNames.filter((n, i) => n !== EXERCISES_SEED[i].name).length,
          pick: Object.fromEntries(pick),
        };
      });

      assert.deepStrictEqual(out.misses, [], 'chaque exercice du catalogue est retrouvé depuis son nom Strong');
      assert.deepStrictEqual(out.legacyMisses, [], 'et aussi sur une base aux anciens noms');
      assert.ok(out.renamedCount > 40, 'le test couvre bien les suffixes traduits');
      assert.deepStrictEqual(out.pick, {
        'Bench Press (Barbell)': 'ex_bench_press_barbell',
        'bench press (barbell)': 'ex_bench_press_barbell',
        'Romanian Deadlift (Dumbbell)': 'ex_romanian_deadlift_dumbbell',
        'Cable Fly (Cable)': 'ex_cable_fly_machine',
        'Squat (Bodyweight)': 'ex_squat_bodyweight',
        'Leg Press (Machine)': 'ex_leg_press_machine',
        'Bench Press (Barre)': 'ex_bench_press_barbell',
        'Bicep Curl (Dumbbell)': 'ex_bicep_curl_dumbbell',
        'Exercice inconnu (Barbell)': null,
      });
    },
  },

  {
    name: 'import Strong : parcours à l\'écran, libellés accordés',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.click('[data-action="open-settings"]');

      const csv = [
        'Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes',
        '1;"2026-01-10 18:00:00";"Push";3600;"Bench Press (Barbell)";1;100;5;;;;"";""',
      ].join('\n');
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.click('[data-action="import-strong"]'),
      ]);
      await chooser.setFiles({ name: 'strong.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });

      await page.waitForSelector('.strong-map__sub');
      assert.strictEqual(
        (await page.locator('.strong-map__sub').innerText()).trim(),
        '1 séance, 1 exercice à faire correspondre'
      );
      assert.strictEqual((await page.locator('.strong-map__count').first().innerText()).trim(), '×1 séance');
      assert.strictEqual((await page.locator('[data-action="strong-confirm"]').innerText()).trim(), 'Importer 1 séance');
      // Le nom Strong en anglais est rapproché de l'exercice renommé du catalogue.
      assert.strictEqual(await page.locator('.strong-map__select').first().inputValue(), BENCH);
      await h.shot('donnees-import-strong');

      await page.click('[data-action="strong-confirm"]');
      await page.waitForFunction(() => !document.querySelector('.strong-map__sub'));

      const sessions = await h.dbCall('dbGetAllSessions');
      assert.strictEqual(sessions.length, 1);
      assert.strictEqual(sessions[0].exercises[0].exerciseId, BENCH);
      assert.strictEqual(sessions[0].prCount, 1);
      assert.strictEqual(sessions[0].totalVolume, 500);

      // Le bilan s'affiche dans un dialogue de l'appli (plus d'alerte native).
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(
        (await page.locator('.dialog__message').innerText()).trim(),
        '1 séance importée, 0 exercice créé, 0 doublon ignoré'
      );
      assert.deepStrictEqual(h.dialogs, [], 'aucune alerte native');
    },
  },

  {
    name: 'import Strong : une séance plus ancienne reprend le record aux séances existantes',
    async run(h) {
      await h.goto('profil');

      const existing = makeSession('s-existante', 20, [{
        exerciseId: BENCH, exerciseName: 'Bench Press (Barre)', note: '',
        sets: [set(100, 5, true)], bestSet: { weight: 100, reps: 5, estimated1RM: 116.5 },
      }], { totalVolume: 500, prCount: 1 });

      const out = await h.page.evaluate(async ({ existing, bench }) => {
        const db = await import('./js/db.js');
        const { parseStrongCsv, suggestMatches, runImport } = await import('./js/utils/strong-import.js');
        await db.dbPutSession(existing);
        await db.dbPutExercise({ ...(await db.dbGet('exercises', bench)), usageCount: 1 });

        const header = 'Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes';
        const row = (n, date, exercise, order, weight, reps, seconds = '') =>
          `${n};"${date}";"Push";3600;"${exercise}";${order};${weight};${reps};;;${seconds};"";""`;
        const csv = [
          header,
          // 10 janvier : avant la séance existante (20 janvier)
          row(1, '2026-01-10 18:00:00', 'Bench Press (Barbell)', 1, 120, 5),
          row(1, '2026-01-10 18:00:00', 'Bench Press (Barbell)', 'Rest Timer', 0, 0, 90),
          row(1, '2026-01-10 18:00:00', 'Bench Press (Barbell)', 2, 110, 5),
          row(1, '2026-01-10 18:00:00', 'Tirage maison', 1, 40, 10),
          // 25 janvier : après
          row(2, '2026-01-25 18:00:00', 'Bench Press (Barbell)', 1, 122.5, 5),
        ].join('\n');

        const parsed = parseStrongCsv(csv);
        const [sessions, exercises] = [await db.dbGetAllSessions(), await db.dbGetAllExercises()];
        const suggestions = suggestMatches(parsed.exerciseNames, exercises);
        const mapping = new Map(parsed.exerciseNames.map((e) => [e.name, suggestions.get(e.name) ?? 'create']));
        const snapshot = JSON.stringify(sessions);
        const result = await runImport({ workouts: parsed.workouts, mapping, existingSessions: sessions, existingExercises: exercises });

        const all = (await db.dbGetAllSessions()).sort((a, b) => a.startTime - b.startTime);
        const { recomputeDerived } = await import('./js/utils/stats.js');
        return {
          result,
          suggestion: suggestions.get('Bench Press (Barbell)'),
          inputUntouched: JSON.stringify(sessions) === snapshot,
          all,
          bench: await db.dbGet('exercises', bench),
          created: (await db.dbGetAllExercises()).find((e) => e.name === 'Tirage maison'),
          recheck: await recomputeDerived(),
        };
      }, { existing, bench: BENCH });

      assert.strictEqual(out.suggestion, BENCH);
      assert.deepStrictEqual(out.result, { imported: 2, skipped: 0, createdExercises: 1 });
      assert.ok(out.inputUntouched, 'runImport ne modifie pas les objets reçus');

      const [first, middle, last] = out.all;
      assert.strictEqual(first.exercises[0].exerciseName, 'Bench Press (Barre)');
      assert.deepStrictEqual(first.exercises[0].sets.map((s) => s.isPR), [true, false, false]);
      assert.deepStrictEqual(first.exercises[0].bestSet, { weight: 120, reps: 5, estimated1RM: 140 });
      assert.strictEqual(first.totalVolume, 120 * 5 + 110 * 5 + 40 * 10);
      assert.strictEqual(first.prCount, 2, 'développé couché + tirage');

      assert.strictEqual(middle.id, 's-existante');
      assert.strictEqual(middle.exercises[0].sets[0].isPR, false, 'la séance existante perd son record');
      assert.strictEqual(middle.prCount, 0);

      assert.strictEqual(last.exercises[0].sets[0].isPR, true);
      assert.strictEqual(last.prCount, 1);

      assert.strictEqual(out.bench.usageCount, 3);
      assert.strictEqual(out.created.isCustom, true);
      assert.strictEqual(out.created.usageCount, 1);

      assert.deepStrictEqual(out.recheck, { sessions: 3, sessionsUpdated: 0, exercisesUpdated: 0, prCount: 3 },
        'après import, la base est déjà cohérente avec recomputeDerived');
    },
  },

  {
    name: 'import Strong : export 2026 (virgules, fuseau, repos et note en colonnes)',
    async run(h) {
      await h.goto('profil');

      const out = await h.page.evaluate(async () => {
        const { parseStrongCsv } = await import('./js/utils/strong-import.js');
        const csv = [
          '﻿Date,Timezone,Workout,Workout Duration (s),Group,Exercise,Set,Weight (kg),Reps,RPE,Distance (m),Duration (s),Rest Timer (s),Workout Notes,Exercise Notes',
          '2024-06-24 18:22:29,Europe/Paris (+02:00) [device],Pecs & Triceps,4262,,Bench Press (Barbell),1,120,8,,,,90,,',
          '2024-06-24 18:22:29,Europe/Paris (+02:00) [device],Pecs & Triceps,4262,,Bench Press (Barbell),2,120,6,,,,0,,',
          '2024-06-24 18:22:29,Europe/Paris (+02:00) [device],Pecs & Triceps,4262,A,"Chest Fly, Cable",1,45,8,,,,,,"20°, prise large"',
          '2024-06-24 18:22:29,Europe/Paris (+02:00) [device],Pecs & Triceps,4262,A,"Chest Fly, Cable",D,30,10,,,,,,"20°, prise large"',
          '2024-06-24 18:22:29,Europe/Paris (+02:00) [device],Pecs & Triceps,4262,,Plank,1,,,,,60,,,',
          '2024-12-02 07:05:00,Europe/Paris (+01:00),Cardio,1800,,Running,1,,,,5000,1500,,,',
        ].join('\r\n');
        const { workouts, exerciseNames } = parseStrongCsv(csv);
        return { workouts, names: exerciseNames };
      });

      assert.strictEqual(out.workouts.length, 2);
      const [push, cardio] = out.workouts;
      assert.strictEqual(push.name, 'Pecs & Triceps');
      assert.strictEqual(push.startTime, Date.UTC(2024, 5, 24, 16, 22, 29), 'heure de Paris en été (+02:00)');
      assert.strictEqual(push.durationSec, 4262);
      assert.strictEqual(cardio.startTime, Date.UTC(2024, 11, 2, 6, 5, 0), 'heure de Paris en hiver (+01:00)');

      const [bench, fly, plank] = push.exercises;
      assert.deepStrictEqual(bench.sets.map((s) => s.type), ['normal', 'timer', 'normal'],
        'le repos de la série 1 devient un minuteur à sa suite ; 0 est ignoré');
      assert.strictEqual(bench.sets[1].duration, 90);
      assert.strictEqual(fly.name, 'Chest Fly, Cable', 'virgule entre guillemets');
      assert.strictEqual(fly.note, '20°, prise large', 'note répétée sur chaque série, reprise une fois');
      assert.deepStrictEqual(fly.sets.map((s) => [s.type, s.weight, s.reps]), [['normal', 45, 8], ['drop', 30, 10]]);
      assert.strictEqual(plank.sets[0].duration, 60);
      assert.strictEqual(cardio.exercises[0].sets[0].distance, 5);
      assert.strictEqual(cardio.exercises[0].sets[0].duration, 1500);

      assert.deepStrictEqual(out.names.map((n) => [n.name, n.workoutCount]),
        [['Bench Press (Barbell)', 1], ['Chest Fly, Cable', 1], ['Plank', 1], ['Running', 1]]);
    },
  },
];
