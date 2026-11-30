/**
 * export-csv.test.cjs — Ajouts de js/utils/export.js : export CSV des séances
 * au format de Strong (et aller-retour par l'import Strong), export CSV des
 * mesures, événement `profile-changed` après un import JSON, et import d'un
 * exercice personnalisé qui porte le nom d'un exercice du catalogue.
 *
 * Comme export.test.cjs, les tests appellent le module directement dans la
 * page : c'est son contrat qui est vérifié.
 */
const assert = require('node:assert');
const fs = require('node:fs');

const BENCH = 'ex_bench_press_barbell';
const SQUAT = 'ex_squat_barbell';
const PLANK = 'ex_test_gainage';

function exp(page, name, ...args) {
  return page.evaluate(
    async ([n, a]) => {
      const m = await import('./js/utils/export.js');
      return m[n](...a);
    },
    [name, args]
  );
}

/** Lance un export dans le navigateur, capte le téléchargement et le relit. */
async function download(h, fn) {
  const [file, result] = await Promise.all([h.page.waitForEvent('download'), exp(h.page, fn)]);
  return { result, fileName: file.suggestedFilename(), text: fs.readFileSync(await file.path(), 'utf8') };
}

const recompute = (h) =>
  h.page.evaluate(async () => (await import('./js/utils/stats.js')).recomputeDerived());

const set = (weight, reps, extra = {}) => ({
  type: 'normal', weight, reps, completed: true, isPR: false, ...extra,
});

const timer = (duration = 90) => ({
  type: 'timer', duration, completed: true, weight: 0, reps: 0, isPR: false,
});

function makeSession(id, startTime, duration, exercises, extra = {}) {
  return {
    id, routineId: null, name: `Séance ${id}`, startTime, endTime: startTime + duration * 1000,
    duration, exercises, totalVolume: 0, prCount: 0, createdAt: startTime, ...extra,
  };
}

const exo = (exerciseId, exerciseName, sets, note = '') => ({
  exerciseId, exerciseName, sets, note, bestSet: null,
});

/** Ce qu'une séance garde d'un aller-retour par le format de Strong. */
function comparable(session) {
  return {
    name: session.name,
    startTime: session.startTime,
    endTime: session.endTime,
    duration: session.duration,
    totalVolume: session.totalVolume,
    prCount: session.prCount,
    exercises: session.exercises
      // Exercice sans série cochée : absent du CSV
      .filter((ex) => ex.sets.some((s) => s.type !== 'timer' && s.completed))
      .map((ex) => ({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        note: ex.note,
        bestSet: ex.bestSet,
        sets: ex.sets
          .filter((s) => s.type === 'timer' || s.completed)
          .map((s) => ({
            type: s.type, weight: s.weight, reps: s.reps, completed: s.completed, isPR: s.isPR,
            duration: s.duration ?? null,
          })),
      })),
  };
}

/** Import « à la main » d'un JSON (même mécanique que export.test.cjs). */
async function importJson(h, content) {
  const [, out] = await Promise.all([
    h.page.waitForEvent('filechooser').then((chooser) => chooser.setFiles([{
      name: 'sauvegarde.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)),
    }])),
    h.page.evaluate(async () => {
      const m = await import('./js/utils/export.js');
      const events = [];
      const onChange = (e) => events.push(e.detail?.profile?.name ?? null);
      document.addEventListener('profile-changed', onChange);
      const result = await m.importData({ confirm: async () => true });
      document.removeEventListener('profile-changed', onChange);
      return { result, events };
    }),
  ]);
  return out;
}

module.exports = [
  {
    name: 'export CSV des séances : format de Strong, et aller-retour par l\'import Strong',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      const names = Object.fromEntries(
        (await h.dbCall('dbGetAllExercises')).map((e) => [e.id, e.name])
      );
      await h.dbCall('dbPutExercise', {
        id: PLANK, name: 'Gainage "planche"; perso', category: 'bodyweight', muscleGroup: 'core',
        isCustom: true, isArchived: false, usageCount: 0, createdAt: 1,
      });

      const t1 = new Date(2026, 0, 5, 18, 0, 42).getTime();
      const t2 = new Date(2026, 0, 7, 7, 30, 0).getTime();
      await h.dbCall('dbPutSession', makeSession('s2', t2, 2700, [
        exo(SQUAT, 'ancien nom du squat', [set(102.5, 5), set(102.5, 5)]),
      ], { name: 'Jambes' }));
      await h.dbCall('dbPutSession', makeSession('s1', t1, 3725, [
        exo(BENCH, names[BENCH], [
          set(60, 10, { type: 'warmup' }), set(100, 5), timer(120), set(100, 5),
          set(80, 12, { type: 'drop' }), set(70, 8, { type: 'failure' }),
          set(110, 3, { completed: false }),               // non cochée : pas exportée
        ], 'coudes "serrés" ; pause en bas\nligne 2'),
        exo(SQUAT, names[SQUAT], [set(60, 5, { completed: false })]),   // rien de fait : pas exporté
        exo(PLANK, 'Gainage "planche"; perso', [set(0, 0, { duration: 45 }), timer(60), set(0, 0, { duration: 50 })]),
      ], { name: 'Push "lourd"; bras' }));
      await recompute(h);
      const before = (await h.dbCall('dbGetAllSessions')).sort((a, b) => a.startTime - b.startTime);

      const { result, fileName, text } = await download(h, 'exportCsv');
      assert.strictEqual(result.code, 'ok', result.message);
      assert.strictEqual(result.count, 2);
      assert.match(fileName, /^gros-monsieur-seances-\d{4}-\d{2}-\d{2}\.csv$/);
      assert.strictEqual(result.fileName, fileName);
      assert.strictEqual(result.message, `2 séances exportées : ${fileName}`);
      assert.strictEqual(await exp(page, 'getLastExportTime'), null, 'un CSV n\'est pas une sauvegarde complète');

      // Le texte, ligne par ligne (le champ de note contient un retour à la ligne)
      const q = (s) => `"${s.replace(/"/g, '""')}"`;
      const head1 = `1;"2026-01-05 18:00:42";"Push ""lourd""; bras";3725`;
      const head2 = `2;"2026-01-07 07:30:00";"Jambes";2700`;
      const bench = q(names[BENCH]);
      const plank = '"Gainage ""planche""; perso"';
      assert.strictEqual(text, [
        'Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes',
        `${head1};${bench};"Note";0;0;;0;0;"coudes ""serrés"" ; pause en bas\nligne 2";""`,
        `${head1};${bench};"W";60;10;;0;0;"";""`,
        `${head1};${bench};1;100;5;;0;0;"";""`,
        `${head1};${bench};"Rest Timer";0;0;;0;120;"";""`,
        `${head1};${bench};2;100;5;;0;0;"";""`,
        `${head1};${bench};"D";80;12;;0;0;"";""`,
        `${head1};${bench};"F";70;8;;0;0;"";""`,
        `${head1};${plank};1;0;0;;0;45;"";""`,
        `${head1};${plank};"Rest Timer";0;0;;0;60;"";""`,
        `${head1};${plank};2;0;0;;0;50;"";""`,
        // Nom ACTUEL de l'exercice, pas la copie gardée dans la séance
        `${head2};${q(names[SQUAT])};1;102.5;5;;0;0;"";""`,
        `${head2};${q(names[SQUAT])};2;102.5;5;;0;0;"";""`,
        '',
      ].join('\n'));

      // Aller-retour : on vide l'historique, puis on réimporte le fichier par
      // l'import Strong, avec les correspondances qu'il propose lui-même.
      await h.dbCall('dbClearSessions');
      await recompute(h);
      const report = await page.evaluate(async (csv) => {
        const strong = await import('./js/utils/strong-import.js');
        const db = await import('./js/db.js');
        const parsed = strong.parseStrongCsv(csv);
        const exercises = await db.dbGetAllExercises();
        const mapping = strong.suggestMatches(parsed.exerciseNames, exercises);
        const unmatched = [...mapping].filter(([, id]) => !id).map(([name]) => name);
        const outcome = await strong.runImport({
          workouts: parsed.workouts, mapping, existingSessions: [], existingExercises: exercises,
        });
        return { unmatched, outcome, workouts: parsed.workouts.length };
      }, text);
      assert.deepStrictEqual(report.unmatched, [], 'chaque exercice retrouve le sien par son nom');
      assert.deepStrictEqual(report.outcome, { imported: 2, skipped: 0, createdExercises: 0 });

      const after = (await h.dbCall('dbGetAllSessions')).sort((a, b) => a.startTime - b.startTime);
      // Seule perte attendue : la copie périmée du nom du squat, remplacée par le nom actuel
      const expected = before.map(comparable);
      expected[1].exercises[0].exerciseName = names[SQUAT];
      assert.deepStrictEqual(after.map(comparable), expected);
      assert.strictEqual(after[0].exercises.length, 2, 'l\'exercice sans série cochée n\'est pas revenu');
      assert.strictEqual(after[0].exercises[0].sets.length, 6, 'la série non cochée non plus');

      // Réimporté une seconde fois : les séances, reconnues à leur début, sont ignorées
      const again = await page.evaluate(async (csv) => {
        const strong = await import('./js/utils/strong-import.js');
        const db = await import('./js/db.js');
        const parsed = strong.parseStrongCsv(csv);
        const exercises = await db.dbGetAllExercises();
        return strong.runImport({
          workouts: parsed.workouts,
          mapping: strong.suggestMatches(parsed.exerciseNames, exercises),
          existingSessions: await db.dbGetAllSessions(),
          existingExercises: exercises,
        });
      }, text);
      assert.deepStrictEqual(again, { imported: 0, skipped: 2, createdExercises: 0 });
    },
  },

  {
    name: 'export CSV : rien à exporter, plugin FileSaver de l\'APK, export des mesures',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      let downloads = 0;
      page.on('download', () => { downloads++; });

      // Rien en base : pas de fichier
      let result = await exp(page, 'exportCsv');
      assert.deepStrictEqual(
        [result.code, result.success, result.message], ['empty', false, 'Aucune séance à exporter.']
      );
      result = await exp(page, 'exportMeasurementsCsv');
      assert.deepStrictEqual(
        [result.code, result.success, result.message], ['empty', false, 'Aucune mesure à exporter.']
      );
      // Une séance où rien n'est coché ne contient rien à exporter
      const t = new Date(2026, 0, 5, 18).getTime();
      await h.dbCall('dbPutSession', makeSession('vide', t, 600, [
        exo(BENCH, 'Bench', [set(100, 5, { completed: false })]),
      ]));
      assert.strictEqual((await exp(page, 'exportCsv')).code, 'empty');
      assert.strictEqual(downloads, 0);

      await h.dbCall('dbPutSession', makeSession('s1', t + 86_400_000, 600, [exo(BENCH, 'Bench', [set(100, 5)])]));
      const day = (d) => new Date(2026, 5, d).getTime();
      await h.dbCall('dbPutMeasurement', { id: 'm2', type: 'weight', value: 82.5, unit: 'kg', date: day(16), createdAt: day(16) + 1 });
      await h.dbCall('dbPutMeasurement', { id: 'm1', type: 'waist', value: 90, unit: 'cm', date: day(14), createdAt: day(14) });
      await h.dbCall('dbPutMeasurement', { id: 'm3', type: 'body_fat', value: 18.25, unit: '%', date: day(16), createdAt: day(16) + 2 });

      // Mesures : téléchargement dans le navigateur
      const measures = await download(h, 'exportMeasurementsCsv');
      assert.strictEqual(measures.result.code, 'ok', measures.result.message);
      assert.strictEqual(measures.result.count, 3);
      assert.match(measures.fileName, /^gros-monsieur-mesures-\d{4}-\d{2}-\d{2}\.csv$/);
      assert.strictEqual(measures.result.message, `3 mesures exportées : ${measures.fileName}`);
      assert.strictEqual(measures.text, [
        'Date;Measurement;Value;Unit',
        '"2026-06-14 00:00:00";"waist";90;"cm"',
        '"2026-06-16 00:00:00";"weight";82.5;"kg"',
        '"2026-06-16 00:00:00";"body_fat";18.25;"%"',
        '',
      ].join('\n'));
      downloads = 0;

      // Dans l'APK : même plugin natif que la sauvegarde JSON
      await page.evaluate(() => {
        window.__saved = [];
        window.__answer = { status: 'saved', name: 'seances (1).csv' };
        window.Capacitor = {
          Plugins: {
            FileSaver: {
              saveText: async (options) => {
                window.__saved.push(options);
                await new Promise((r) => setTimeout(r, 50));
                return window.__answer;
              },
            },
          },
        };
      });
      // Double appui : un seul enregistrement
      const [first, second] = await page.evaluate(async () => {
        const m = await import('./js/utils/export.js');
        return Promise.all([m.exportCsv(), m.exportCsv()]);
      });
      assert.strictEqual(first.code, 'ok');
      assert.deepStrictEqual(second, first);
      assert.strictEqual(first.fileName, 'seances (1).csv', 'nom réellement attribué par le système');
      assert.strictEqual(first.count, 1);
      assert.strictEqual(first.message, '1 séance exportée : seances (1).csv');
      let saved = await page.evaluate(() => window.__saved);
      assert.strictEqual(saved.length, 1);
      assert.match(saved[0].fileName, /^gros-monsieur-seances-\d{4}-\d{2}-\d{2}\.csv$/);
      assert.strictEqual(saved[0].mimeType, 'text/csv');
      assert.strictEqual(saved[0].text.split('\n').length, 3, 'en-tête, une série, fin de fichier');
      assert.match(saved[0].text, /^Workout #;Date;/);

      // Sélecteur de documents fermé : annulé
      await page.evaluate(() => { window.__answer = { status: 'cancelled' }; });
      const cancelled = await exp(page, 'exportMeasurementsCsv');
      assert.deepStrictEqual([cancelled.code, cancelled.success], ['cancelled', false]);
      saved = await page.evaluate(() => window.__saved);
      assert.match(saved[1].fileName, /^gros-monsieur-mesures-/);

      assert.strictEqual(downloads, 0, 'aucun téléchargement par lien quand le plugin existe');
      assert.strictEqual(await exp(page, 'getLastExportTime'), null);
    },
  },

  {
    name: 'export CSV dans l\'APK : un échec d\'écriture donne le code error',
    allowErrors: true, // l'échec est journalisé par console.error, c'est voulu
    async run(h) {
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('s1', new Date(2026, 0, 5, 18).getTime(), 600, [
        exo(BENCH, 'Bench', [set(100, 5)]),
      ]));
      await h.page.evaluate(() => {
        window.Capacitor = {
          Plugins: { FileSaver: { saveText: async () => ({ status: 'error', message: 'disque plein' }) } },
        };
      });
      const result = await exp(h.page, 'exportCsv');
      assert.strictEqual(result.code, 'error');
      assert.strictEqual(result.success, false);
      assert.match(result.message, /disque plein/);
      assert.deepStrictEqual(h.errors.filter((e) => !e.includes('[export.js]')), []);
    },
  },

  {
    name: 'import JSON : émet profile-changed avec le profil importé',
    async run(h) {
      await h.goto('profil');
      const file = {
        version: 2,
        exportedAt: 1700000000000,
        profile: { id: 'singleton', name: 'Profil importé', settings: { firstDayOfWeek: 0 } },
        exercises: [], exerciseStates: [], routines: [], sessions: [], measurements: [],
      };
      const { result, events } = await importJson(h, file);
      assert.strictEqual(result.code, 'ok', result.message);
      assert.deepStrictEqual(events, ['Profil importé'], 'un événement, qui porte le profil enregistré');
      assert.deepStrictEqual(result.renamed, []);
      assert.strictEqual(result.message, 'Données importées avec succès.');

      const profile = await h.dbCall('dbGetProfile');
      assert.strictEqual(profile.settings.firstDayOfWeek, 0);
      assert.ok(profile.settings.restTimer, 'les réglages absents du fichier sont conservés');

      // Fichier sans profil : les données ont changé, les écrans sont prévenus quand même
      const second = await importJson(h, { ...file, profile: null });
      assert.strictEqual(second.result.code, 'ok');
      assert.deepStrictEqual(second.events, ['Profil importé']);
    },
  },

  {
    name: 'import JSON : un exercice personnalisé homonyme d\'un exercice du catalogue est renommé, rien n\'échoue',
    async run(h) {
      await h.goto('profil');
      const all = await h.dbCall('dbGetAllExercises');
      const squat = all.find((e) => e.id === SQUAT);
      const bench = all.find((e) => e.id === BENCH);
      await h.dbCall('dbPutRoutine', { id: 'r_avant', name: 'À remplacer', exercises: [], createdAt: 1 });

      const custom = (id, name) => ({
        id, name, category: 'barbell', muscleGroup: 'legs', isCustom: true, isArchived: false,
        usageCount: 1, createdAt: 1,
      });
      const start = new Date(2026, 0, 5, 18).getTime();
      const file = {
        version: 2,
        exportedAt: 1700000000000,
        profile: null,
        exercises: [
          custom('ex_perso_squat', squat.name),              // nom du catalogue
          custom('ex_perso_autre', `${squat.name} (perso)`), // … et le nom de repli est pris aussi
          custom('ex_perso_bench', bench.name),
          custom('ex_perso_libre', 'Tirage maison'),         // pas de collision
        ],
        exerciseStates: [{ id: SQUAT, isArchived: true, usageCount: 4 }],
        routines: [{ id: 'r1', name: 'Routine', exercises: [{ exerciseId: 'ex_perso_squat', sets: [] }], createdAt: 1 }],
        sessions: [makeSession('s1', start, 600, [exo('ex_perso_squat', squat.name, [set(100, 5)])])],
        measurements: [],
      };

      const { result } = await importJson(h, file);
      assert.strictEqual(result.code, 'ok', result.message);
      assert.strictEqual(result.success, true);
      assert.deepStrictEqual(result.renamed, [
        { id: 'ex_perso_squat', from: squat.name, to: `${squat.name} (perso 2)` },
        { id: 'ex_perso_bench', from: bench.name, to: `${bench.name} (perso)` },
      ]);
      assert.ok(
        result.message.includes('2 exercices personnalisés portaient le nom d\'un exercice du catalogue'),
        result.message
      );
      assert.ok(result.message.includes(`« ${bench.name} » → « ${bench.name} (perso) »`), result.message);

      const after = await h.dbCall('dbGetAllExercises');
      const byId = (id) => after.find((e) => e.id === id);
      assert.strictEqual(byId('ex_perso_squat').name, `${squat.name} (perso 2)`);
      assert.strictEqual(byId('ex_perso_squat').usageCount, 1, 'le reste de l\'exercice est intact');
      assert.strictEqual(byId('ex_perso_autre').name, `${squat.name} (perso)`);
      assert.strictEqual(byId('ex_perso_bench').name, `${bench.name} (perso)`);
      assert.strictEqual(byId('ex_perso_libre').name, 'Tirage maison');
      // Le catalogue garde ses noms, et son état importé est appliqué
      assert.strictEqual(byId(SQUAT).name, squat.name);
      assert.strictEqual(byId(SQUAT).isArchived, true);
      assert.strictEqual(byId(SQUAT).usageCount, 4);
      assert.strictEqual(after.length, all.length + 4);

      // Tout le reste de la transaction a abouti : séances et routines remplacées
      assert.deepStrictEqual((await h.dbCall('dbGetAllRoutines')).map((r) => r.id), ['r1']);
      const sessions = await h.dbCall('dbGetAllSessions');
      assert.strictEqual(sessions.length, 1);
      assert.strictEqual(sessions[0].exercises[0].exerciseId, 'ex_perso_squat', 'la séance désigne toujours son exercice');

      // L'historique affiche la séance sous le nouveau nom de l'exercice
      await h.goto('historique');
      await h.page.waitForSelector('.hist-card');
      assert.match(await h.page.locator('.hist-card__exercise').innerText(), /\(perso 2\)$/);

      // En anglais : suffixe et message traduits
      await h.page.evaluate(async () => (await import('./js/i18n.js')).setLocale('en'));
      const en = await importJson(h, { ...file, exercises: [custom('ex_perso_bench', bench.name)], sessions: [], routines: [] });
      assert.strictEqual(en.result.code, 'ok', en.result.message);
      assert.deepStrictEqual(en.result.renamed, [{ id: 'ex_perso_bench', from: bench.name, to: `${bench.name} (custom)` }]);
      assert.match(en.result.message, /1 custom exercise had the same name as a catalog exercise and was renamed/);
    },
  },
];
