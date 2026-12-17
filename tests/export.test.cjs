/**
 * export.test.cjs — Sauvegarde des données (js/utils/export.js).
 *
 * Les tests appellent le module directement dans la page (et non les boutons
 * du profil) : c'est le contrat du module qui est vérifié ici — codes de
 * résultat, format du fichier, aller-retour export → import.
 */
const assert = require('node:assert');
const fs = require('node:fs');

/** Appelle une fonction exportée de js/utils/export.js dans la page. */
function exp(page, name, ...args) {
  return page.evaluate(
    async ([n, a]) => {
      const m = await import('./js/utils/export.js');
      return m[n](...a);
    },
    [name, args]
  );
}

/** Export dans le navigateur : capte le téléchargement et le relit. */
async function exportToJson(h) {
  const [download, result] = await Promise.all([
    h.page.waitForEvent('download'),
    exp(h.page, 'exportData'),
  ]);
  const text = fs.readFileSync(await download.path(), 'utf8');
  return { result, fileName: download.suggestedFilename(), text, data: JSON.parse(text) };
}

/**
 * Import d'un contenu donné : répond au sélecteur de fichiers, puis à la
 * confirmation.
 * @param {object|string|null} content - objet (sérialisé en JSON), texte brut,
 *   ou null pour fermer le sélecteur sans fichier
 * @param {object} [opts]
 * @param {boolean} [opts.answer=true]  - réponse de la confirmation injectée
 * @param {boolean} [opts.native=false] - ne pas injecter : repli window.confirm
 * @returns {Promise<{result: object, info: object|null}>} info = ce qu'a reçu la confirmation
 */
async function importJson(h, content, { answer = true, native = false } = {}) {
  const files = content === null
    ? []
    : [{
      name: 'sauvegarde.json',
      mimeType: 'application/json',
      buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
    }];

  const [, out] = await Promise.all([
    h.page.waitForEvent('filechooser').then((chooser) => chooser.setFiles(files)),
    h.page.evaluate(
      async ([ans, nat]) => {
        const m = await import('./js/utils/export.js');
        let info = null;
        const result = await m.importData(
          nat ? undefined : { confirm: async (i) => { info = i; return ans; } }
        );
        return { result, info };
      },
      [answer, native]
    ),
  ]);
  return out;
}

async function baseExercise(h, id) {
  const all = await h.dbCall('dbGetAllExercises');
  const ex = all.find((e) => e.id === id);
  assert.ok(ex, `exercice de base ${id} présent`);
  return ex;
}

const CUSTOM = {
  id: 'ex_test_custom', name: 'Curl de test', category: 'dumbbell', muscleGroup: 'arms',
  isCustom: true, isArchived: false, usageCount: 2, createdAt: 1,
};
const ROUTINE = { id: 'rt_test', name: 'Routine sauvegardée', exercises: [], createdAt: 1 };
const SESSION = { id: 'se_test', name: 'Séance sauvegardée', startedAt: 1000, endedAt: 2000, exercises: [] };
const MEASURE = { id: 'me_test', type: 'weight', value: 80, date: 1000 };

/** Jeu de données : 1 perso, 1 routine, 1 séance, 1 mesure, 4 exercices de base modifiés. */
async function seed(h) {
  await h.dbCall('dbPutExercise', CUSTOM);
  await h.dbCall('dbPutRoutine', ROUTINE);
  await h.dbCall('dbPutSession', SESSION);
  await h.dbCall('dbPutMeasurement', MEASURE);
  const squat = await baseExercise(h, 'ex_squat_barbell');
  await h.dbCall('dbPutExercise', { ...squat, isArchived: true, usageCount: 7 });
  const front = await baseExercise(h, 'ex_front_squat_barbell');
  await h.dbCall('dbPutExercise', { ...front, usageCount: 3 });
  // Jamais utilisés, mais annotés par l'utilisateur : à sauvegarder aussi
  const curl = await baseExercise(h, 'ex_bicep_curl_barbell');
  await h.dbCall('dbPutExercise', { ...curl, note: 'Barre droite' });
  const legPress = await baseExercise(h, 'ex_leg_press_machine');
  await h.dbCall('dbPutExercise', { ...legPress, rest: { work: 120, drop: 0 } });
}

module.exports = [
  {
    name: 'export navigateur : fichier téléchargé, format v3, date du dernier export',
    async run(h) {
      await h.goto('profil');
      await seed(h);
      assert.strictEqual(await exp(h.page, 'getLastExportTime'), null, 'aucun export au départ');

      const { result, fileName, data } = await exportToJson(h);

      assert.strictEqual(result.code, 'ok');
      assert.strictEqual(result.success, true);
      assert.match(fileName, /^gros-monsieur-\d{4}-\d{2}-\d{2}\.json$/);
      assert.strictEqual(result.fileName, fileName);
      assert.ok(result.message.includes(fileName), 'le message nomme le fichier');

      assert.strictEqual(data.version, 3);
      assert.deepStrictEqual(data.exercises.map((e) => e.id), [CUSTOM.id], 'seuls les exercices perso sont exportés en entier');
      assert.deepStrictEqual(
        data.exerciseStates.sort((a, b) => a.id.localeCompare(b.id)),
        [
          { id: 'ex_bicep_curl_barbell', isArchived: false, usageCount: 0, note: 'Barre droite' },
          { id: 'ex_front_squat_barbell', isArchived: false, usageCount: 3 },
          { id: 'ex_leg_press_machine', isArchived: false, usageCount: 0, rest: { work: 120, drop: 0 } },
          { id: 'ex_squat_barbell', isArchived: true, usageCount: 7 },
        ],
        'état des seuls exercices de base modifiés'
      );
      assert.strictEqual(data.routines.length, 1);
      assert.strictEqual(data.sessions.length, 1);
      assert.strictEqual(data.measurements.length, 1);
      assert.strictEqual(data.profile.id, 'singleton');

      assert.strictEqual(await exp(h.page, 'getLastExportTime'), data.exportedAt, 'date du dernier export mémorisée');
      assert.strictEqual(
        await h.page.evaluate(() => localStorage.getItem('gm-last-export')),
        String(data.exportedAt)
      );
    },
  },

  {
    name: 'aller-retour export → import : données et état des exercices de base restaurés',
    async run(h) {
      await h.goto('profil');
      await seed(h);
      const { data } = await exportToJson(h);

      // On défait tout ce qui a été exporté, et on ajoute autre chose
      const squat = await baseExercise(h, 'ex_squat_barbell');
      await h.dbCall('dbPutExercise', { ...squat, isArchived: false, usageCount: 0 });
      const bench = await baseExercise(h, 'ex_bench_press_barbell');
      await h.dbCall('dbPutExercise', {
        ...bench, isArchived: true, usageCount: 5, note: 'Note à effacer', rest: { work: 60 },
      });
      const { note: _n, ...curl } = await baseExercise(h, 'ex_bicep_curl_barbell');
      await h.dbCall('dbPutExercise', curl);
      const legPress = await baseExercise(h, 'ex_leg_press_machine');
      await h.dbCall('dbPutExercise', { ...legPress, rest: { warmup: 30 } });
      await h.dbCall('dbPutExercise', { ...CUSTOM, id: 'ex_test_autre', name: 'Autre perso' });
      await h.dbCall('dbClearRoutines');
      await h.dbCall('dbPutRoutine', { ...ROUTINE, id: 'rt_autre', name: 'À écraser' });
      await h.dbCall('dbClearSessions');
      await h.dbCall('dbClearMeasurements');

      const { result, info } = await importJson(h, data);

      assert.strictEqual(result.code, 'ok', result.message);
      assert.strictEqual(result.success, true);
      assert.strictEqual(h.dialogs.length, 0, 'aucun dialogue natif quand la confirmation est injectée');

      // Ce que la confirmation injectée a reçu
      assert.strictEqual(info.exportedAt, data.exportedAt);
      assert.strictEqual(info.version, 3);
      assert.strictEqual(typeof info.dateLabel, 'string');
      assert.deepStrictEqual(
        [info.sessions, info.routines, info.measurements, info.exercises],
        [1, 1, 1, 1]
      );
      assert.deepStrictEqual(result.info, info);

      const all = await h.dbCall('dbGetAllExercises');
      const byId = (id) => all.find((e) => e.id === id);
      assert.deepStrictEqual(all.filter((e) => e.isCustom).map((e) => e.id), [CUSTOM.id], 'exercices perso remplacés');
      assert.strictEqual(byId('ex_squat_barbell').isArchived, true, 'archivage restauré');
      assert.strictEqual(byId('ex_squat_barbell').usageCount, 7, 'compteur restauré');
      assert.strictEqual(byId('ex_front_squat_barbell').usageCount, 3);
      assert.strictEqual(byId('ex_bench_press_barbell').isArchived, false, 'absent de l\'export : retour à l\'état d\'origine');
      assert.strictEqual(byId('ex_bench_press_barbell').usageCount, 0);
      assert.ok(!('note' in byId('ex_bench_press_barbell')), 'note absente de l\'export : retirée');
      assert.ok(!('rest' in byId('ex_bench_press_barbell')), 'repos absent de l\'export : retiré');
      assert.strictEqual(byId('ex_bicep_curl_barbell').note, 'Barre droite', 'note restaurée');
      assert.deepStrictEqual(byId('ex_leg_press_machine').rest, { work: 120, drop: 0 }, 'repos restaurés');
      assert.strictEqual(byId('ex_squat_barbell').name, squat.name, 'le reste de la fiche de base est intact');
      assert.ok(all.length > 50, 'le catalogue de base est toujours là');

      assert.deepStrictEqual(await h.dbCall('dbGetAllRoutines'), [ROUTINE]);
      assert.deepStrictEqual(await h.dbCall('dbGetAllSessions'), [SESSION]);
      assert.deepStrictEqual(await h.dbCall('dbGetAllMeasurements'), [MEASURE]);
    },
  },

  {
    name: 'import d\'un ancien fichier (version 1) : accepté, exercices de base inchangés',
    async run(h) {
      await h.goto('profil');
      const squat = await baseExercise(h, 'ex_squat_barbell');
      await h.dbCall('dbPutExercise', { ...squat, isArchived: true, usageCount: 4 });
      await h.dbCall('dbPutRoutine', { ...ROUTINE, id: 'rt_autre' });

      const v1 = {
        version: 1,
        exportedAt: 1700000000000,
        profile: { id: 'singleton', name: 'Ancien profil' },
        exercises: [CUSTOM, { ...squat, isArchived: false }], // un non-perso égaré est ignoré
        routines: [ROUTINE],
        sessions: [SESSION],
        measurements: [],
      };
      const { result, info } = await importJson(h, v1);

      assert.strictEqual(result.code, 'ok', result.message);
      assert.strictEqual(info.version, 1);
      assert.match(info.dateLabel, /14 novembre 2023/, 'date dans la langue active (fr)');

      const all = await h.dbCall('dbGetAllExercises');
      const after = all.find((e) => e.id === 'ex_squat_barbell');
      assert.strictEqual(after.isArchived, true, 'version 1 : état des exercices de base laissé tel quel');
      assert.strictEqual(after.usageCount, 4);
      assert.deepStrictEqual(all.filter((e) => e.isCustom).map((e) => e.id), [CUSTOM.id]);
      assert.deepStrictEqual(await h.dbCall('dbGetAllRoutines'), [ROUTINE]);
      assert.deepStrictEqual(await h.dbCall('dbGetAllSessions'), [SESSION]);

      const profile = await h.dbCall('dbGetProfile');
      assert.strictEqual(profile.name, 'Ancien profil');
      assert.ok(profile.settings?.restTimer, 'réglages absents du fichier conservés');
    },
  },

  {
    name: 'import refusé pendant une séance en cours',
    async run(h) {
      await h.goto('profil');
      await h.dbCall('dbPutRoutine', ROUTINE);
      let chooserOpened = false;
      h.page.on('filechooser', () => { chooserOpened = true; });

      await h.page.evaluate(() => localStorage.setItem('gm-active-session', '{"id":"brouillon"}'));
      const result = await exp(h.page, 'importData');

      assert.strictEqual(result.code, 'session_active');
      assert.strictEqual(result.success, false);
      assert.match(result.message, /séance est en cours/);
      assert.strictEqual(chooserOpened, false, 'le sélecteur de fichiers ne s\'ouvre même pas');
      assert.deepStrictEqual(await h.dbCall('dbGetAllRoutines'), [ROUTINE], 'données intactes');

      // Message dans la langue active
      await h.page.evaluate(async () => {
        const i18n = await import('./js/i18n.js');
        await i18n.setLocale('en');
      });
      const en = await exp(h.page, 'importData');
      assert.strictEqual(en.code, 'session_active');
      assert.match(en.message, /workout is in progress/);

      // Brouillon retiré : l'import redevient possible (ici, sans fichier)
      await h.page.evaluate(() => localStorage.removeItem('gm-active-session'));
      const { result: after } = await importJson(h, null);
      assert.strictEqual(after.code, 'no_file');
    },
  },

  {
    name: 'import d\'un fichier version 2 : notes et repos des exercices de base conservés',
    async run(h) {
      await h.goto('profil');
      const squat = await baseExercise(h, 'ex_squat_barbell');
      await h.dbCall('dbPutExercise', { ...squat, note: 'Cale sous les talons', rest: { work: 180 } });

      const { result } = await importJson(h, {
        version: 2,
        exportedAt: 1700000000000,
        profile: null,
        exercises: [],
        exerciseStates: [{ id: 'ex_squat_barbell', isArchived: false, usageCount: 9 }],
        routines: [],
        sessions: [],
        measurements: [],
      });

      assert.strictEqual(result.code, 'ok', result.message);
      const after = await baseExercise(h, 'ex_squat_barbell');
      assert.strictEqual(after.usageCount, 9, 'état du fichier appliqué');
      assert.strictEqual(after.note, 'Cale sous les talons', 'le fichier n\'en dit rien : note gardée');
      assert.deepStrictEqual(after.rest, { work: 180 });
    },
  },

  {
    name: 'codes de résultat de l\'import : no_file, invalid, cancelled, repli window.confirm',
    async run(h) {
      await h.goto('profil');
      await h.dbCall('dbPutRoutine', ROUTINE);
      const valid = {
        version: 2,
        exportedAt: 1700000000000,
        profile: null,
        exercises: [],
        exerciseStates: [],
        routines: [{ id: 'rt_importee', name: 'Importée' }],
        sessions: [],
        measurements: [],
      };

      // Sélecteur fermé sans fichier
      let out = await importJson(h, null);
      assert.strictEqual(out.result.code, 'no_file');
      assert.strictEqual(out.result.success, false);
      assert.strictEqual(out.result.message, 'Aucun fichier sélectionné.');

      // JSON illisible
      out = await importJson(h, 'ceci n\'est pas du JSON');
      assert.strictEqual(out.result.code, 'invalid');
      assert.strictEqual(out.info, null, 'pas de confirmation pour un fichier invalide');

      // Structure incomplète
      out = await importJson(h, { version: 2, exportedAt: 1700000000000 });
      assert.strictEqual(out.result.code, 'invalid');
      assert.match(out.result.message, /exercises/, 'le message nomme le champ manquant');

      // Enregistrement sans identifiant
      out = await importJson(h, { ...valid, exerciseStates: [{ isArchived: true }] });
      assert.strictEqual(out.result.code, 'invalid');
      assert.match(out.result.message, /exerciseStates\[0\]/);

      // Version plus récente que l'application
      out = await importJson(h, { ...valid, version: 99 });
      assert.strictEqual(out.result.code, 'invalid');
      assert.match(out.result.message, /99/);

      // Confirmation refusée : rien n'est modifié
      out = await importJson(h, valid, { answer: false });
      assert.strictEqual(out.result.code, 'cancelled');
      assert.strictEqual(out.result.success, false);
      assert.strictEqual(out.info.routines, 1);
      assert.deepStrictEqual(await h.dbCall('dbGetAllRoutines'), [ROUTINE], 'données intactes après refus');
      assert.strictEqual(h.dialogs.length, 0);

      // Sans confirmation injectée : repli sur window.confirm (accepté par le harnais)
      out = await importJson(h, valid, { native: true });
      assert.strictEqual(out.result.code, 'ok', out.result.message);
      assert.strictEqual(h.dialogs.length, 1);
      assert.strictEqual(h.dialogs[0].type, 'confirm');
      assert.match(h.dialogs[0].message, /14 novembre 2023/);
      assert.ok(
        h.dialogs[0].message.includes('séances : 0, routines : 1, mesures : 0'),
        'le repli annonce le contenu du fichier'
      );
      assert.deepStrictEqual(
        (await h.dbCall('dbGetAllRoutines')).map((r) => r.id),
        ['rt_importee']
      );

      // Date de la confirmation dans la langue active
      await h.page.evaluate(async () => {
        const i18n = await import('./js/i18n.js');
        await i18n.setLocale('en');
      });
      out = await importJson(h, valid, { answer: false });
      assert.match(out.info.dateLabel, /November 14, 2023/);
      assert.strictEqual(out.result.message, 'Import cancelled.');
    },
  },

  {
    name: 'export dans l\'APK : passe par le plugin FileSaver (simulé), sans téléchargement',
    async run(h) {
      await h.goto('profil');
      await seed(h);
      let downloads = 0;
      h.page.on('download', () => { downloads++; });

      // Plugin natif simulé : mêmes entrées/sorties que FileSaver.java
      await h.page.evaluate(() => {
        window.__saved = [];
        window.__answer = { status: 'saved', name: 'gros-monsieur (1).json', bytes: 10 };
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

      // Deux appels simultanés (double appui) : un seul enregistrement
      const [first, second] = await h.page.evaluate(async () => {
        const m = await import('./js/utils/export.js');
        return Promise.all([m.exportData(), m.exportData()]);
      });
      assert.strictEqual(first.code, 'ok');
      assert.deepStrictEqual(second, first);
      assert.strictEqual(first.fileName, 'gros-monsieur (1).json', 'nom réellement attribué par le système');

      const saved = await h.page.evaluate(() => window.__saved);
      assert.strictEqual(saved.length, 1);
      assert.match(saved[0].fileName, /^gros-monsieur-\d{4}-\d{2}-\d{2}\.json$/);
      assert.strictEqual(saved[0].mimeType, 'application/json');
      const payload = JSON.parse(saved[0].text);
      assert.strictEqual(payload.version, 3);
      assert.strictEqual(payload.exerciseStates.length, 4);
      assert.strictEqual(await exp(h.page, 'getLastExportTime'), payload.exportedAt);

      // Sélecteur de documents fermé : annulé, la date du dernier export ne bouge pas
      await h.page.evaluate(() => { window.__answer = { status: 'cancelled' }; });
      const cancelled = await exp(h.page, 'exportData');
      assert.strictEqual(cancelled.code, 'cancelled');
      assert.strictEqual(cancelled.success, false);
      assert.strictEqual(await exp(h.page, 'getLastExportTime'), payload.exportedAt);

      assert.strictEqual(downloads, 0, 'aucun téléchargement par lien quand le plugin existe');
    },
  },

  {
    name: 'export dans l\'APK : un échec d\'écriture donne le code error',
    allowErrors: true, // l'échec est journalisé par console.error, c'est voulu
    async run(h) {
      await h.goto('profil');
      await h.page.evaluate(() => {
        window.Capacitor = {
          Plugins: {
            FileSaver: { saveText: async () => ({ status: 'error', message: 'disque plein' }) },
          },
        };
      });

      const result = await exp(h.page, 'exportData');
      assert.strictEqual(result.code, 'error');
      assert.strictEqual(result.success, false);
      assert.match(result.message, /disque plein/);
      assert.strictEqual(await exp(h.page, 'getLastExportTime'), null, 'un export raté n\'est pas mémorisé');

      // Plugin qui rejette (appel natif en échec) : même code, pas d'exception
      await h.page.evaluate(() => {
        window.Capacitor.Plugins.FileSaver.saveText = () => Promise.reject(new Error('pont natif'));
      });
      const rejected = await exp(h.page, 'exportData');
      assert.strictEqual(rejected.code, 'error');
      assert.match(rejected.message, /pont natif/);

      const unexpected = h.errors.filter((e) => !e.includes('[export.js]'));
      assert.deepStrictEqual(unexpected, [], 'aucune autre erreur dans la page');
    },
  },

  {
    name: 'export par la feuille de partage (téléphone) : fichier partagé, annulation muette, repli sur le téléchargement',
    async run(h) {
      await h.goto('profil');

      // Sur ordinateur (navigateur de bureau), même avec share=true : téléchargement
      assert.strictEqual(await exp(h.page, 'canShareBackup'), false, 'pas de feuille de partage hors téléphone');

      // Chrome pour Android : sait partager un fichier ; le journal garde ce qui part
      const phone = (mode) => h.page.evaluate((m) => {
        Object.defineProperty(navigator, 'userAgent', {
          get: () => 'Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
          configurable: true,
        });
        window.__shared = [];
        Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async (data) => {
            const file = data.files[0];
            window.__shared.push({ name: file.name, type: file.type, text: await file.text() });
            if (m === 'abort') throw new DOMException('Share canceled', 'AbortError');
            if (m === 'denied') throw new DOMException('Must be handling a user gesture', 'NotAllowedError');
          },
        });
      }, mode);

      await phone('ok');
      assert.strictEqual(await exp(h.page, 'canShareBackup'), true);

      // Export ordinaire sur téléphone : toujours un téléchargement (pas de partage sans demande)
      const plain = await exportToJson(h);
      assert.strictEqual(plain.result.code, 'ok');
      assert.deepStrictEqual(await h.page.evaluate(() => window.__shared), [], 'aucun partage sans share: true');

      // Partage : le fichier JSON complet part dans la feuille de partage, la date est mémorisée
      await h.page.evaluate(() => localStorage.removeItem('gm-last-export'));
      const shared = await exp(h.page, 'exportData', { share: true });
      assert.strictEqual(shared.code, 'ok');
      const sent = await h.page.evaluate(() => window.__shared);
      assert.strictEqual(sent.length, 1);
      assert.match(sent[0].name, /^gros-monsieur-\d{4}-\d{2}-\d{2}\.json$/);
      assert.strictEqual(sent[0].type, 'application/json');
      const payload = JSON.parse(sent[0].text);
      assert.strictEqual(payload.version, 3);
      assert.strictEqual(await exp(h.page, 'getLastExportTime'), payload.exportedAt);

      // Feuille fermée sans choisir : annulé, la date ne bouge pas
      await phone('abort');
      await h.page.evaluate(() => localStorage.removeItem('gm-last-export'));
      const aborted = await exp(h.page, 'exportData', { share: true });
      assert.strictEqual(aborted.code, 'cancelled');
      assert.strictEqual(await exp(h.page, 'getLastExportTime'), null, 'un partage annulé n\'est pas mémorisé');

      // Partage refusé (geste trop ancien…) : l'export n'est pas perdu, il se télécharge
      await phone('denied');
      const [download, fallback] = await Promise.all([
        h.page.waitForEvent('download'),
        exp(h.page, 'exportData', { share: true }),
      ]);
      assert.strictEqual(fallback.code, 'ok');
      assert.match(download.suggestedFilename(), /^gros-monsieur-\d{4}-\d{2}-\d{2}\.json$/);
      assert.ok(await exp(h.page, 'getLastExportTime') > 0);

      // Dans l'APK : le sélecteur de documents suffit, pas de feuille de partage
      await phone('ok');
      await h.page.evaluate(() => { window.Capacitor = { Plugins: { FileSaver: { saveText: async () => ({ status: 'saved', name: 'x.json' }) } } }; });
      assert.strictEqual(await exp(h.page, 'canShareBackup'), false);
    },
  },
];
