/**
 * seance.test.cjs — Écran de séance (js/pages/session.js) :
 * fin de séance fiable (transaction unique, panne d'écriture, confirmation,
 * séries non cochées, séance vide), records, exercices archivés ou
 * introuvables, démarrage en double, réglages relus, fenêtre du minuteur,
 * bouton retour, chemins visibles des gestes, cibles tactiles, traductions.
 *
 * Les séances sont démarrées par l'événement `start-session` (celui des pages)
 * avec une routine éphémère, ou depuis une routine écrite en base.
 */
const assert = require('node:assert');

const DRAFT_KEY  = 'gm-active-session';
const TIMERS_KEY = 'gm-active-timers';

const BENCH = 'ex_bench_press_barbell';
const SQUAT = 'ex_squat_barbell';

/** Laisse passer les microtâches et les traversées d'historique en cours. */
const settle = (page, ms = 150) => page.waitForTimeout(ms);

/** « Retour » du navigateur (équivalent du bouton matériel Android). */
async function back(page) {
  await page.goBack();
  await settle(page);
}

/** Capture prise une fois les animations terminées. */
async function shot(h, name) {
  await h.page.waitForTimeout(450);
  return h.shot(name);
}

/** Série à faire (telle qu'une routine la décrit). */
const todo = (weight = 0, reps = 0, type = 'normal') => ({ type, weight, reps });
/** Ligne de minuteur d'une routine. */
const rest = (duration) => ({ type: 'timer', duration, weight: 0, reps: 0 });

/** Démarre une séance : routine éphémère (objet), id de routine (chaîne), ou séance libre (null). */
async function startSession(h, routine = null) {
  await h.page.evaluate((r) => {
    const detail = r === null ? {} : (typeof r === 'string' ? { routineId: r } : { routine: r });
    document.getElementById('app').dispatchEvent(new CustomEvent('start-session', { bubbles: true, detail }));
  }, routine);
  await h.page.waitForSelector('#session-overlay.visible [data-action="finish"]');
  await settle(h.page, 450); // fin de l'animation d'ouverture
}

/** Modifie les réglages comme le font les écrans (dbUpdateProfile → profile-changed). */
const updateSettings = (page, patch) => page.evaluate(async (p) => {
  const db = await import('./js/db.js');
  await db.dbUpdateProfile((profile) => {
    for (const [key, value] of Object.entries(p)) profile.settings[key] = value;
  });
}, patch);

const recompute = (page) => page.evaluate(async () => {
  const { recomputeDerived } = await import('./js/utils/stats.js');
  return recomputeDerived();
});

const getProfile  = (h) => h.dbCall('dbGetProfile');
const getSessions = (h) => h.dbCall('dbGetAllSessions');
const getExercise = (h, id) => h.dbCall('dbGet', 'exercises', id);
const getDraft  = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), DRAFT_KEY);
const getTimers = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), TIMERS_KEY);

/** Lignes de série (hors minuteurs) du bloc d'exercice n° exIdx. */
const rows = (page, exIdx = 0) =>
  page.locator(`#session-sets-${exIdx} .session-set-row:not(.session-set-row--timer)`);

/** Saisit poids et répétitions d'une série. */
async function fillSet(page, exIdx, n, weight, reps) {
  const row = rows(page, exIdx).nth(n);
  if (weight !== null) await row.locator('input[data-field="weight"]').fill(String(weight));
  if (reps !== null)   await row.locator('input[data-field="reps"]').fill(String(reps));
}

const checkSet = (page, exIdx, n) =>
  rows(page, exIdx).nth(n).locator('[data-action="toggle-set"]').click();

const hasBadge = async (page, exIdx, n) =>
  (await rows(page, exIdx).nth(n).locator('.session-set-row__pr').count()) > 0;

/** Appuie sur « Terminer » et attend le dialogue de l'appli. */
async function tapFinish(page) {
  await page.click('#session-overlay [data-action="finish"]');
  await page.waitForSelector('#modal-overlay .dialog');
}

/** Termine une séance dont le dialogue est une simple confirmation, puis ferme le résumé. */
async function finishAndClose(page) {
  await tapFinish(page);
  await page.click('#modal-overlay [data-dialog="confirm"]');
  await page.waitForSelector('.session-summary');
  await page.click('[data-action="close-summary"]');
  await settle(page, 500);
}

const dialogTitle = (page) => page.locator('#modal-overlay .dialog__title').innerText();
const modalOpen = (page) =>
  page.evaluate(() => !document.getElementById('modal-overlay').classList.contains('hidden'));
const sessionShown = (page) =>
  page.evaluate(() => document.getElementById('session-overlay').classList.contains('visible'));
const barShown = (page) =>
  page.evaluate(() => !document.getElementById('session-bar').classList.contains('hidden'));
const hash = (page) => page.evaluate(() => location.hash);

/** Ouvre le menu « ⋮ » d'un bloc d'exercice et renvoie les libellés proposés. */
async function openExerciseMenu(page, exIdx) {
  await page.click(`#session-ex-${exIdx} [data-action="open-ex-menu"]`);
  await page.waitForSelector('#modal-overlay .dialog--choices');
  return page.locator('#modal-overlay .dialog__choice-label').allInnerTexts();
}

const pickChoice = async (page, label) => {
  await page.locator('#modal-overlay .dialog__choice', { hasText: label }).click();
  await settle(page);
};

async function openTimer(page) {
  await page.click('#session-overlay [data-action="open-timer-modal"]');
  await page.waitForSelector('#session-timer-modal');
}

/** Fait échouer l'écriture dans un magasin IndexedDB (panne simulée). */
const breakStore = (page, store) => page.evaluate((name) => {
  if (!window.__origPut) window.__origPut = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...args) {
    if (this.name === name) throw new DOMException('Quota dépassé (panne simulée)', 'QuotaExceededError');
    return window.__origPut.apply(this, args);
  };
}, store);

const repairStores = (page) => page.evaluate(() => {
  if (window.__origPut) IDBObjectStore.prototype.put = window.__origPut;
});

/** Séance enregistrée dans l'historique (hier), telle que l'écrit la fin de séance. */
function pastSession(id, exerciseId, weight, reps) {
  const startTime = Date.now() - 24 * 3600_000;
  // Même formule que estimate1RM (helpers.js) : la séance est écrite « juste »
  const estimated1RM = reps === 1 ? weight : Math.round(weight * (1 + reps / 30) * 2) / 2;
  return {
    id, routineId: null, name: 'Avant', startTime, endTime: startTime + 3600_000, duration: 3600,
    exercises: [{
      exerciseId, exerciseName: 'Avant', note: '',
      sets: [{ type: 'normal', weight, reps, completed: true, isPR: true }],
      bestSet: { weight, reps, estimated1RM },
    }],
    totalVolume: weight * reps, prCount: 1, createdAt: startTime,
  };
}

/** Début d'un appui long sur le nom d'un exercice (événement tactile synthétique). */
const touchStartOnName = (page, exIdx) => page.evaluate((i) => {
  const el = document.querySelector(`#session-ex-${i} .session-exercise__name`);
  const r = el.getBoundingClientRect();
  const touch = new Touch({ identifier: 1, target: el, clientX: r.x + 10, clientY: r.y + 5 });
  el.dispatchEvent(new TouchEvent('touchstart', {
    bubbles: true, cancelable: true, touches: [touch], targetTouches: [touch], changedTouches: [touch],
  }));
}, exIdx);

const exerciseOrder = (page) =>
  page.locator('#session-overlay .session-exercise__name').allInnerTexts();

module.exports = [
  // ── A1. Fin de séance : écriture fiable ────────────────────────────────────

  {
    name: 'fin : séance, compteurs et routine écrits ensemble ; le profil n\'est pas touché',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await h.dbCall('dbPutRoutine', {
        id: 'r-fin', name: 'Routine fin', createdAt: 1, lastUsedAt: null,
        exercises: [
          { exerciseId: BENCH, sets: [todo(60, 8)] },
          { exerciseId: BENCH, sets: [todo(50, 8)] }, // même exercice, deuxième bloc
          { exerciseId: SQUAT, sets: [todo(80, 5)] }, // pas pratiqué
        ],
      });
      await updateSettings(page, { manageIncompleteSets: 'keep' });
      const profileBefore = await getProfile(h);

      await startSession(h, 'r-fin');
      await checkSet(page, 0, 0);
      await checkSet(page, 1, 0);

      await tapFinish(page);
      assert.strictEqual(await dialogTitle(page), 'Terminer la séance ?');
      assert.strictEqual(
        await page.locator('#modal-overlay .dialog__message').innerText(),
        '1 série non cochée sera conservée dans la séance.'
      );
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.session-summary');

      const sessions = await getSessions(h);
      assert.strictEqual(sessions.length, 1);
      assert.strictEqual(sessions[0].totalVolume, 60 * 8 + 50 * 8);
      assert.strictEqual(sessions[0].exercises.length, 3, 'réglage « conserver » : le bloc non pratiqué reste');
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 1, 'une fois par séance, même en deux blocs');
      assert.strictEqual((await getExercise(h, SQUAT)).usageCount, 0, 'exercice sans série cochée : pas compté');
      const routine = await h.dbCall('dbGet', 'routines', 'r-fin');
      assert.strictEqual(routine.lastUsedAt, sessions[0].endTime);

      // Le profil n'est plus réécrit par la fin de séance (plus de totalWorkouts).
      assert.deepStrictEqual(await getProfile(h), profileBefore);
      assert.strictEqual(profileBefore.totalWorkouts, undefined);

      // Ce qui est écrit est exactement ce que calcule stats.js.
      assert.deepStrictEqual(await recompute(page), {
        sessions: 1, sessionsUpdated: 0, exercisesUpdated: 0, prCount: sessions[0].prCount,
      });

      assert.strictEqual(await getDraft(page), null, 'brouillon effacé après succès');
      await page.click('[data-action="close-summary"]');
      await settle(page, 500);
      assert.strictEqual(await sessionShown(page), false);
      assert.strictEqual(await barShown(page), false);
      assert.strictEqual(h.dialogs.length, 0, 'aucun dialogue natif');
    },
  },

  {
    name: 'fin : une panne d\'écriture ne perd rien (message, séance intacte, nouvel essai)',
    allowErrors: true, // la panne est journalisée (console.error) et lève dans la transaction
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await h.dbCall('dbPutRoutine', {
        id: 'r-panne', name: 'Routine panne', createdAt: 1, lastUsedAt: null,
        exercises: [{ exerciseId: BENCH, sets: [todo(60, 8), todo(60, 8)] }],
      });
      await startSession(h, 'r-panne');
      await checkSet(page, 0, 0);
      await checkSet(page, 0, 1);
      // Un minuteur tourne : il doit survivre à l'échec.
      await openTimer(page);
      await page.click('#session-timer-modal [data-action="timer-preset"][data-seconds="240"]');
      await page.click('#session-timer-modal [data-action="timer-modal-close"]');
      const draftBefore = await getDraft(page);

      // 1) L'écriture de la routine échoue : la séance, écrite juste avant
      //    dans la même transaction, ne doit pas rester en base.
      await breakStore(page, 'routines');
      await tapFinish(page);
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction(() =>
        document.querySelector('#modal-overlay .dialog__title')?.textContent.includes('pas pu être enregistrée'));
      assert.match(await page.locator('#modal-overlay .dialog__message').innerText(), /Rien n'est perdu/);
      assert.strictEqual((await getSessions(h)).length, 0, 'transaction annulée en entier');
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 0);
      assert.strictEqual((await h.dbCall('dbGet', 'routines', 'r-panne')).lastUsedAt, null);
      assert.deepStrictEqual(await getDraft(page), draftBefore, 'brouillon intact');
      assert.ok((await getTimers(page))?.global, 'minuteur toujours en cours');

      // On renonce : la séance est là, telle quelle.
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await settle(page);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await sessionShown(page), true);
      assert.strictEqual(await page.locator('#session-overlay .session-set-row__check--checked').count(), 2);
      assert.strictEqual(await page.locator('#session-overlay .session__btn-timer--running').count(), 1);
      const chrono = await page.locator('#session-timer').innerText();
      await page.waitForFunction(
        (before) => document.getElementById('session-timer').textContent !== before, chrono);

      // 2) L'écriture de la séance elle-même échoue (quota) → on répare → « Réessayer ».
      await repairStores(page);
      await breakStore(page, 'sessions');
      await tapFinish(page);
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction(() =>
        document.querySelector('#modal-overlay .dialog__title')?.textContent.includes('pas pu être enregistrée'));
      assert.strictEqual((await getSessions(h)).length, 0);
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 0, 'compteur non incrémenté par l\'essai raté');
      assert.ok(await getDraft(page), 'brouillon toujours là');

      await repairStores(page);
      await page.click('#modal-overlay [data-dialog="confirm"]'); // Réessayer
      await page.waitForSelector('.session-summary');
      const sessions = await getSessions(h);
      assert.strictEqual(sessions.length, 1);
      assert.strictEqual(sessions[0].id, draftBefore.id);
      assert.strictEqual(sessions[0].totalVolume, 960);
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 1, 'compté une seule fois malgré les essais');
      assert.strictEqual((await h.dbCall('dbGet', 'routines', 'r-panne')).lastUsedAt, sessions[0].endTime);
      assert.strictEqual(await getDraft(page), null);
      assert.strictEqual(await getTimers(page), null, 'minuteurs arrêtés une fois la séance enregistrée');
    },
  },

  {
    name: 'fin : un exercice archivé, renommé ou supprimé pendant la séance le reste après la fin',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      // Un exercice personnalisé (supprimable), en plus de deux exercices de base
      await h.dbCall('dbPutExercise', {
        id: 'ex_perso', name: 'Exercice perso', muscleGroup: 'other', category: 'other',
        isCustom: true, isArchived: false, usageCount: 0,
      });
      await startSession(h, {
        name: 'Pendant',
        exercises: [
          { exerciseId: BENCH, sets: [todo(60, 8)] },
          { exerciseId: SQUAT, sets: [todo(80, 5)] },
          { exerciseId: 'ex_perso', sets: [todo(10, 10)] },
        ],
      });
      for (const exIdx of [0, 1, 2]) await checkSet(page, exIdx, 0);

      // Pendant la séance (écran réduit, onglet Exercices) : archivage,
      // renommage, suppression. L'écran de séance garde ses copies du début.
      const bench = await getExercise(h, BENCH);
      const squat = await getExercise(h, SQUAT);
      await h.dbCall('dbPutExercise', { ...bench, isArchived: true });
      await h.dbCall('dbPutExercise', { ...squat, name: 'Squat renommé', usageCount: 7 });
      await h.dbCall('dbDelete', 'exercises', 'ex_perso');

      await finishAndClose(page);
      assert.strictEqual((await getSessions(h)).length, 1);

      const benchAfter = await getExercise(h, BENCH);
      assert.strictEqual(benchAfter.isArchived, true, 'toujours archivé');
      assert.strictEqual(benchAfter.usageCount, 1);
      assert.deepStrictEqual({ ...benchAfter, usageCount: 0 }, { ...bench, isArchived: true }, 'seul le compteur a changé');

      const squatAfter = await getExercise(h, SQUAT);
      assert.strictEqual(squatAfter.name, 'Squat renommé', 'renommage conservé');
      assert.strictEqual(squatAfter.usageCount, 8, 'compteur relu en base, puis incrémenté');

      assert.strictEqual(await getExercise(h, 'ex_perso'), undefined, 'exercice supprimé non ressuscité');
    },
  },

  {
    name: 'fin : un brouillon dont la séance est déjà en base n\'est pas repris',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, { name: 'Doublon', exercises: [{ exerciseId: BENCH, sets: [todo(60, 8)] }] });
      await checkSet(page, 0, 0);
      const draft = await getDraft(page);
      // Comme si l'appli avait été fermée entre l'écriture et l'effacement du brouillon
      await h.dbCall('dbPutSession', { ...draft, endTime: Date.now(), duration: 1, totalVolume: 480, prCount: 1, createdAt: Date.now() });
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await settle(page, 400);
      assert.strictEqual(await barShown(page), false, 'pas de séance reprise');
      assert.strictEqual(await getDraft(page), null);
      assert.strictEqual((await getSessions(h)).length, 1);
    },
  },

  // ── A2. Confirmation, séries non cochées, séance vide ──────────────────────

  {
    name: 'fin : « demander » propose conserver ou retirer, et l\'on peut renoncer sans rien changer',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      const routine = {
        name: 'Incomplète',
        exercises: [
          { exerciseId: BENCH, sets: [todo(60, 8), rest(45), todo(60, 8), todo(60, 8)] },
          { exerciseId: SQUAT, sets: [todo(80, 5)] },
        ],
      };

      // ── Renoncer : par « Continuer la séance », puis par le bouton retour
      await startSession(h, routine);
      await checkSet(page, 0, 0); // lance le repos planifié (ligne de minuteur suivante)
      await page.waitForSelector('#session-rest-timer');
      const draftBefore = await getDraft(page);

      await tapFinish(page);
      assert.strictEqual(await page.locator('#modal-overlay .dialog--choices').count(), 1);
      assert.strictEqual(
        await page.locator('#modal-overlay .dialog__message').innerText(),
        '3 séries ne sont pas cochées.',
        'la ligne de minuteur ne compte pas comme série non cochée'
      );
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .dialog__choice-label').allInnerTexts(),
        ['Terminer et conserver les séries non cochées', 'Terminer et retirer les séries non cochées']
      );
      // Rien n'est arrêté ni modifié tant que l'on n'a pas choisi
      assert.strictEqual(await page.locator('#session-rest-timer').count(), 1, 'repos toujours en cours');
      assert.ok((await getTimers(page))?.rest);
      assert.deepStrictEqual(await getDraft(page), draftBefore);
      await shot(h, 'seance-fin-choix');

      await page.click('#modal-overlay [data-dialog="cancel"]');
      await settle(page);
      assert.strictEqual(await sessionShown(page), true);
      assert.strictEqual(await page.locator('#session-rest-timer').count(), 1);

      await tapFinish(page);
      await back(page);
      assert.strictEqual(await modalOpen(page), false, 'retour ferme le dialogue');
      assert.strictEqual(await sessionShown(page), true, '… sans réduire la séance');
      assert.strictEqual((await getSessions(h)).length, 0);
      assert.deepStrictEqual(await getDraft(page), draftBefore);

      // ── Retirer
      await tapFinish(page);
      await pickChoice(page, 'retirer');
      await page.waitForSelector('.session-summary');
      let sessions = await getSessions(h);
      assert.strictEqual(sessions.length, 1);
      assert.strictEqual(sessions[0].exercises.length, 1, 'bloc sans série cochée retiré');
      assert.deepStrictEqual(
        sessions[0].exercises[0].sets.map(s => [s.type, s.completed]),
        [['normal', true], ['timer', false]],
        'la série cochée et son minuteur restent ; les minuteurs orphelins partent'
      );
      await page.click('[data-action="close-summary"]');
      await settle(page, 500);

      // ── Conserver
      await startSession(h, routine);
      await checkSet(page, 0, 0);
      await tapFinish(page);
      await pickChoice(page, 'conserver');
      await page.waitForSelector('.session-summary');
      sessions = await getSessions(h);
      assert.strictEqual(sessions.length, 2);
      const kept = sessions.find(s => s.exercises.length === 2);
      assert.ok(kept, 'tous les blocs conservés');
      assert.deepStrictEqual(kept.exercises[0].sets.map(s => s.type), ['normal', 'timer', 'normal', 'normal']);
      assert.deepStrictEqual(kept.exercises[0].sets.map(s => s.completed), [true, false, false, false]);
      assert.strictEqual(h.dialogs.length, 0, 'plus de confirm() natif');
    },
  },

  {
    name: 'fin : réglages « toujours conserver » et « toujours supprimer » respectés, avec confirmation',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      const routine = { name: 'Réglage', exercises: [{ exerciseId: BENCH, sets: [todo(60, 8), todo(60, 8)] }] };

      for (const [mode, expected, wording] of [['keep', 2, /sera conservée/], ['delete', 1, /sera retirée/]]) {
        await updateSettings(page, { manageIncompleteSets: mode });
        await startSession(h, routine);
        await checkSet(page, 0, 0);
        await tapFinish(page);
        assert.strictEqual(await page.locator('#modal-overlay .dialog--choices').count(), 0, `${mode} : pas de question`);
        assert.match(await page.locator('#modal-overlay .dialog__message').innerText(), wording);
        // On peut toujours renoncer
        await page.click('#modal-overlay [data-dialog="cancel"]');
        await settle(page);
        assert.strictEqual(await sessionShown(page), true);
        assert.strictEqual((await getDraft(page)).exercises[0].sets.length, 2, 'séries intactes après renoncement');

        await finishAndClose(page);
        const sessions = await getSessions(h);
        const last = sessions.sort((a, b) => b.createdAt - a.createdAt)[0];
        assert.strictEqual(last.exercises[0].sets.length, expected, `${mode} : séries enregistrées`);
      }
    },
  },

  {
    name: 'fin : un minuteur non lancé ne déclenche pas la question',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, { name: 'Minuteur', exercises: [{ exerciseId: BENCH, sets: [todo(60, 8), rest(60)] }] });
      await checkSet(page, 0, 0);
      await page.click('#session-rest-timer [data-action="rest-skip"]'); // repos ignoré : ligne non cochée
      await page.waitForSelector('.session-set-row--timer [data-action="start-timer-row"]');

      await tapFinish(page);
      assert.strictEqual(await page.locator('#modal-overlay .dialog--choices').count(), 0);
      assert.strictEqual(await page.locator('#modal-overlay .dialog__message').count(), 0, 'aucune série non cochée annoncée');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.session-summary');
      const [session] = await getSessions(h);
      assert.deepStrictEqual(session.exercises[0].sets.map(s => s.type), ['normal', 'timer']);
    },
  },

  {
    name: 'fin : une séance sans série cochée n\'est pas enregistrée (abandonner ou continuer)',
    async run(h) {
      const { page } = h;
      await h.goto('historique');

      // Séance libre, vide
      await startSession(h, null);
      await tapFinish(page);
      assert.strictEqual(await dialogTitle(page), 'Aucune série cochée');
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .dialog__btn').allInnerTexts(),
        ['Continuer la séance', 'Abandonner la séance']
      );
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await settle(page);
      assert.strictEqual(await sessionShown(page), true, 'continuer : la séance reste ouverte');
      assert.ok(await getDraft(page));

      // Un exercice ajouté mais aucune série cochée : toujours rien à enregistrer
      await page.click('#session-overlay [data-action="add-exercise"]');
      await page.waitForSelector(`#modal-overlay .exercise-item[data-id="${BENCH}"]`);
      await page.click(`#modal-overlay .exercise-item[data-id="${BENCH}"]`);
      await page.waitForSelector('#session-ex-0');
      await fillSet(page, 0, 0, 60, 8);
      await tapFinish(page);
      assert.strictEqual(await dialogTitle(page), 'Aucune série cochée');
      await page.click('#modal-overlay [data-dialog="confirm"]'); // Abandonner
      await settle(page, 500);
      assert.strictEqual(await sessionShown(page), false);
      assert.strictEqual(await barShown(page), false);
      assert.strictEqual(await getDraft(page), null);
      assert.strictEqual((await getSessions(h)).length, 0, 'aucune séance vide dans l\'historique');
      assert.strictEqual(await page.locator('.hist-card').count(), 0);
    },
  },

  // ── A3. Records ─────────────────────────────────────────────────────────────

  {
    name: 'records : recalculés quand on modifie une série déjà cochée (badge et enregistrement)',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      // Historique : 62,5 kg × 8 → 1RM estimé 79
      await h.dbCall('dbPutSession', pastSession('h1', BENCH, 62.5, 8));
      await recompute(page); // compteur d'utilisation de l'exercice aligné sur cet historique (1)
      await startSession(h, { name: 'Records', exercises: [{ exerciseId: BENCH, sets: [todo(50, 5), todo(50, 5)] }] });
      assert.match(await rows(page, 0).nth(0).locator('.session-set-row__prev').innerText(), /62,5kg×8/, 'décimale à la française');

      await checkSet(page, 0, 0);
      assert.strictEqual(await hasBadge(page, 0, 0), false, '50 × 5 ne bat pas l\'historique');

      // Série cochée portée à 100 kg : record
      await fillSet(page, 0, 0, 100, null);
      assert.strictEqual(await hasBadge(page, 0, 0), true, 'badge apparu sans recocher');
      await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).exercises[0].sets[0].isPR === true, DRAFT_KEY);

      // Deuxième série identique : égalité, pas un record
      await fillSet(page, 0, 1, 100, 5);
      await checkSet(page, 0, 1);
      assert.strictEqual(await hasBadge(page, 0, 1), false);

      // La première redescend sous l'historique : le record passe à la deuxième
      await fillSet(page, 0, 0, 40, null);
      assert.strictEqual(await hasBadge(page, 0, 0), false, 'badge retiré');
      assert.strictEqual(await hasBadge(page, 0, 1), true, 'record reporté sur la série suivante');

      // Décocher la deuxième : plus aucun record
      await checkSet(page, 0, 1);
      assert.strictEqual(await page.locator('#session-overlay .session-set-row__pr').count(), 0);
      await checkSet(page, 0, 1);
      assert.strictEqual(await hasBadge(page, 0, 1), true);

      await finishAndClose(page);
      const session = (await getSessions(h)).find(s => s.id !== 'h1');
      assert.deepStrictEqual(session.exercises[0].sets.map(s => s.isPR), [false, true]);
      assert.strictEqual(session.prCount, 1);
      assert.deepStrictEqual(session.exercises[0].bestSet, { weight: 100, reps: 5, estimated1RM: 116.5 });
      assert.strictEqual(session.totalVolume, 40 * 5 + 100 * 5);

      // Même règle que stats.js : un recalcul complet ne change rien.
      const report = await recompute(page);
      assert.strictEqual(report.sessionsUpdated, 0);
      assert.strictEqual(report.exercisesUpdated, 0);
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 2);
      assert.strictEqual((await getProfile(h)).totalWorkouts, undefined);
    },
  },

  // ── B4. Exercices archivés ou introuvables ──────────────────────────────────

  {
    name: 'exercices : archivé utilisable, introuvable signalé et retirable, sélecteur sans archivés',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      const squat = await getExercise(h, SQUAT);
      await h.dbCall('dbPutExercise', { ...squat, isArchived: true });

      await startSession(h, {
        name: 'Fantômes',
        exercises: [
          { exerciseId: SQUAT, sets: [todo(80, 5)] },
          { exerciseId: 'ex_fantome', sets: [todo(10, 10)] },
        ],
      });
      assert.strictEqual(await page.locator('#session-overlay .session-exercise').count(), 2, 'aucun bloc invisible');
      assert.strictEqual(await page.locator('#session-ex-0 .session-exercise__name').innerText(), squat.name);
      assert.strictEqual(await page.locator('#session-ex-0 .session-exercise__tag').innerText(), 'Archivé');
      assert.strictEqual(await page.locator('#session-ex-0.session-exercise--missing').count(), 0);
      assert.strictEqual(await page.locator('#session-ex-1 .session-exercise__name').innerText(), 'Exercice inconnu');
      assert.match(await page.locator('#session-ex-1 .session-exercise__missing').innerText(), /n'existe plus/);
      await shot(h, 'seance-exercice-introuvable');

      // Le sélecteur d'ajout ne propose pas l'exercice archivé
      await page.click('#session-overlay [data-action="add-exercise"]');
      await page.waitForSelector(`#modal-overlay .exercise-item[data-id="${BENCH}"]`);
      assert.strictEqual(await page.locator(`#modal-overlay .exercise-item[data-id="${SQUAT}"]`).count(), 0);
      await page.click('#modal-overlay [data-action="close-picker"]');
      await settle(page);

      // Remplacer l'introuvable : les séries sont conservées
      await page.click('#session-ex-1 .session-exercise__missing [data-action="replace-ex"]');
      await page.waitForSelector(`#modal-overlay .exercise-item[data-id="${BENCH}"]`);
      await page.click(`#modal-overlay .exercise-item[data-id="${BENCH}"]`);
      await page.waitForFunction(() => !document.querySelector('.session-exercise--missing'));
      assert.strictEqual(await rows(page, 1).nth(0).locator('input[data-field="weight"]').inputValue(), '10');
      assert.strictEqual((await getDraft(page)).exercises[1].exerciseId, BENCH);

      // Retirer un introuvable par son bouton
      await page.evaluate((k) => { // un autre fantôme, glissé dans le brouillon puis repris
        const d = JSON.parse(localStorage.getItem(k));
        d.exercises.push({ exerciseId: 'ex_fantome_2', exerciseName: 'Ancien exercice', sets: [], note: '' });
        localStorage.setItem(k, JSON.stringify(d));
      }, DRAFT_KEY);
      await page.reload();
      await page.waitForSelector('#session-bar:not(.hidden)');
      await page.click('#session-bar');
      await page.waitForSelector('#session-overlay.visible #session-ex-2');
      assert.strictEqual(await page.locator('#session-ex-2 .session-exercise__name').innerText(), 'Ancien exercice');
      await settle(page, 450);
      await page.click('#session-ex-2 .session-exercise__missing [data-action="remove-ex"]');
      await page.waitForFunction(() => !document.getElementById('session-ex-2'));
      assert.strictEqual((await getDraft(page)).exercises.length, 2);

      // L'exercice archivé se pratique et s'enregistre normalement
      await checkSet(page, 0, 0);
      await updateSettings(page, { manageIncompleteSets: 'delete' });
      await finishAndClose(page);
      const [session] = await getSessions(h);
      assert.deepStrictEqual(session.exercises.map(e => [e.exerciseId, e.exerciseName]), [[SQUAT, squat.name]]);
      assert.strictEqual((await getExercise(h, SQUAT)).usageCount, 1);
      assert.strictEqual((await getExercise(h, SQUAT)).isArchived, true, 'toujours archivé');
    },
  },

  // ── B5. Démarrage alors qu'une séance est en cours ──────────────────────────

  {
    name: 'démarrage : une séance déjà en cours est signalée et ramenée à l\'écran',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, { name: 'Première', exercises: [{ exerciseId: BENCH, sets: [todo(60, 8)] }] });
      const first = await getDraft(page);
      await page.click('#session-overlay [data-action="minimize"]');
      await settle(page, 500);
      assert.strictEqual(await sessionShown(page), false);
      assert.strictEqual(await barShown(page), true);

      await startSession(h, { name: 'Seconde', exercises: [{ exerciseId: SQUAT, sets: [todo(80, 5)] }] });
      assert.match((await page.locator('#toast-container .toast').allInnerTexts()).join('|'), /déjà en cours/);
      assert.strictEqual(await sessionShown(page), true, 'la séance en cours revient à l\'écran');
      assert.strictEqual(await barShown(page), false);
      assert.strictEqual(await page.locator('#session-overlay .session__name').innerText(), 'Première');
      assert.strictEqual((await getDraft(page)).id, first.id, 'séance en cours inchangée');
    },
  },

  // ── B6. Réglages relus pendant la séance ────────────────────────────────────

  {
    name: 'réglages : relus sur profile-changed, et écrits sans écraser les autres',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, { name: 'Réglages', exercises: [{ exerciseId: BENCH, sets: [todo(60, 8)] }] });
      await checkSet(page, 0, 0);
      const weight = rows(page, 0).nth(0).locator('input[data-field="weight"]');
      assert.strictEqual(await weight.isDisabled(), false);

      // Verrouillage des séries cochées activé pendant la séance
      await updateSettings(page, { lockCompletedSets: true });
      assert.strictEqual(await weight.isDisabled(), true);
      assert.strictEqual(await rows(page, 0).nth(0).locator('[data-action="show-type-picker"]').isDisabled(), false,
        'le menu de la série (suppression) reste accessible');

      // Repos par défaut changé : nouvelle ligne de minuteur et fenêtre du minuteur suivent
      await updateSettings(page, { restTimer: { defaultSeconds: 45 } });
      await rows(page, 0).nth(0).locator('[data-action="show-type-picker"]').click();
      assert.strictEqual(await page.locator('.set-type-menu [data-menu="type"]').count(), 0, 'série verrouillée : type figé');
      await page.click('.set-type-menu [data-menu="timer"]');
      assert.strictEqual(await page.locator('.session-set-row__timer-duration').innerText(), '0:45');
      await openTimer(page);
      assert.strictEqual(await page.locator('.timer-modal__preset--default').innerText(), '0:45');

      // Réglage modifié fenêtre ouverte : la liste suit sans la refermer
      await updateSettings(page, { restTimer: { defaultSeconds: 100, customDurations: [150] } });
      assert.strictEqual(await page.locator('.timer-modal__preset--default').innerText(), '1:40');
      assert.strictEqual(await page.locator('.timer-modal__custom').count(), 1);
      await page.click('#session-timer-modal [data-action="timer-modal-close"]');

      // Le calculateur de disques enregistre sa barre sans écraser le reste
      await openExerciseMenu(page, 0);
      await pickChoice(page, 'Calculateur de disques');
      await page.waitForSelector('#modal-overlay .plate-calc');
      await page.click('#modal-overlay [data-action="plate-bar"][data-bar="15"]');
      await page.waitForFunction(async () => {
        const db = await import('./js/db.js');
        return (await db.dbGetProfile()).settings.plateCalc?.barWeight === 15;
      });
      const { settings } = await getProfile(h);
      assert.strictEqual(settings.lockCompletedSets, true);
      assert.deepStrictEqual(settings.restTimer, { defaultSeconds: 100, customDurations: [150] });
      assert.match(await page.locator('#plate-calc-total').innerText(), /^55 kg$/, 'barre de 15 + 2 × 20 (série de 60 kg sur barre de 20)');
    },
  },

  // ── Routines : durée des minuteurs et numérotation des séries ───────────────

  {
    name: 'routine : la durée d\'un minuteur réglée dans la routine est reprise au démarrage',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await h.dbCall('dbPutRoutine', {
        id: 'r-min', name: 'Routine minuteur', createdAt: 1, lastUsedAt: null,
        exercises: [{ exerciseId: BENCH, sets: [todo(60, 8), rest(75), todo(60, 8), { type: 'timer', weight: 0, reps: 0 }] }],
      });
      await startSession(h, 'r-min');
      assert.deepStrictEqual(
        await page.locator('.session-set-row__timer-duration').allInnerTexts(),
        ['1:15', '1:30'],
        'durée de la routine ; à défaut, repos par défaut du profil (90 s)'
      );
      assert.strictEqual((await getDraft(page)).exercises[0].sets[1].duration, 75);

      // Cocher la série lance le repos sur cette durée
      await checkSet(page, 0, 0);
      await page.waitForSelector('#session-rest-timer');
      assert.strictEqual((await getTimers(page)).rest.total, 75);
    },
  },

  {
    name: 'séries : les minuteurs intercalés ne comptent pas dans la numérotation',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, {
        name: 'Numéros',
        exercises: [{ exerciseId: BENCH, sets: [todo(60, 8), rest(60), todo(60, 8), rest(60), todo(60, 8)] }],
      });
      const labels = () => page.locator('#session-sets-0 .session-set-row__type').allInnerTexts();
      assert.deepStrictEqual((await labels()).map(s => s.trim()), ['1', '2', '3']);
      assert.strictEqual(
        await rows(page, 0).nth(1).locator('.session-set-row__type').getAttribute('aria-label'),
        'Série 2 : type et actions'
      );

      // Le menu annonce le même numéro
      await rows(page, 0).nth(2).locator('.session-set-row__type').click();
      assert.strictEqual(
        (await page.locator('.set-type-menu [data-type="normal"] .session-type-popup__abbr').innerText()).trim(), '3');
      await page.click('.set-type-menu [data-type="warmup"]');
      assert.deepStrictEqual((await labels()).map(s => s.trim()), ['1', '2', 'W']);

      // Série ajoutée après un minuteur final : l'échauffement n'a pas consommé de
      // numéro ; la série est vide et propose en gris les valeurs de la série normale d'au-dessus
      await page.click('#session-ex-0 [data-action="add-set"]');
      assert.deepStrictEqual((await labels()).map(s => s.trim()), ['1', '2', 'W', '3']);
      const added = rows(page, 0).nth(3).locator('input[data-field="weight"]');
      assert.strictEqual(await added.inputValue(), '');
      assert.strictEqual(await added.getAttribute('placeholder'), '60');
    },
  },

  // ── C7. Fenêtre du minuteur ─────────────────────────────────────────────────

  {
    name: 'minuteur : repos par défaut du profil, durées personnalisées enregistrées et supprimables',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await updateSettings(page, { restTimer: { defaultSeconds: 120 } }); // profil d'avant : pas de customDurations
      await startSession(h, { name: 'Minuteur', exercises: [{ exerciseId: BENCH, sets: [todo(60, 8)] }] });
      const custom = async () => (await getProfile(h)).settings.restTimer.customDurations ?? [];
      const waitCustom = (expected) => page.waitForFunction(async (exp) => {
        const db = await import('./js/db.js');
        const list = (await db.dbGetProfile()).settings.restTimer?.customDurations ?? [];
        return JSON.stringify(list) === exp;
      }, JSON.stringify(expected));

      await openTimer(page);
      const text = await page.locator('#session-timer-modal').innerText();
      assert.doesNotMatch(text, /prochaine fois/, 'plus de promesse non tenue');
      assert.strictEqual(await page.locator('#session-timer-modal .fa-circle-question').count(), 0, 'plus de « ? » inerte');
      assert.strictEqual(await page.locator('.timer-modal__preset--default').innerText(), '2:00', 'repos par défaut du profil');
      assert.deepStrictEqual(
        (await page.locator('#session-timer-modal [data-action="timer-preset"]').allInnerTexts()).map(s => s.trim()),
        ['2:00', '1:00', '3:00', '4:00'],
        'le repos par défaut n\'est pas répété dans les durées courantes'
      );
      await shot(h, 'seance-minuteur-choix');

      // Saisie invalide : message, pas de décompte
      await page.click('#session-timer-modal [data-action="timer-custom-start"]');
      assert.strictEqual(await page.locator('#timer-custom-error').isVisible(), true);
      assert.match(await page.locator('#timer-custom-error').innerText(), /entre 5 secondes et 60 minutes/);
      assert.strictEqual(await page.locator('#timer-modal-time').count(), 0);

      // 2 min 30 : démarre et s'enregistre
      await page.fill('#timer-custom-min', '2');
      await page.fill('#timer-custom-sec', '30');
      await page.click('#session-timer-modal [data-action="timer-custom-start"]');
      await page.waitForSelector('#timer-modal-time');
      assert.match(await page.locator('.timer-modal__total').innerText(), /2:30/);
      await waitCustom([150]);
      await shot(h, 'seance-minuteur-decompte');
      await page.click('#session-timer-modal [data-action="timer-skip"]');
      assert.strictEqual(await page.locator('#session-timer-modal').count(), 0);

      // Proposée la fois suivante, à côté des autres
      await openTimer(page);
      assert.deepStrictEqual(
        (await page.locator('.timer-modal__custom [data-action="timer-preset"]').allInnerTexts()).map(s => s.trim()),
        ['2:30']
      );

      // Pas de doublon ; une durée déjà proposée (1:00) ou égale au repos par défaut n'est pas enregistrée
      for (const [min, sec] of [['2', '30'], ['1', '0'], ['2', '']]) {
        await page.fill('#timer-custom-min', min);
        await page.fill('#timer-custom-sec', sec);
        await page.press('#timer-custom-sec', 'Enter'); // Entrée vaut « Démarrer »
        await page.waitForSelector('#timer-modal-time');
        await page.click('#session-timer-modal [data-action="timer-skip"]');
        await openTimer(page);
      }
      await settle(page, 300);
      assert.deepStrictEqual(await custom(), [150]);

      // Case décochée : la durée sert une fois, sans être enregistrée
      await page.fill('#timer-custom-sec', '20');
      await page.uncheck('#timer-custom-save');
      await page.click('#session-timer-modal [data-action="timer-custom-start"]');
      await page.waitForSelector('#timer-modal-time');
      assert.match(await page.locator('.timer-modal__total').innerText(), /0:20/);
      await page.click('#session-timer-modal [data-action="timer-skip"]');
      await settle(page, 300);
      assert.deepStrictEqual(await custom(), [150]);

      // Nombre limité : une fois pleine, la liste le dit et n'enregistre plus
      await updateSettings(page, { restTimer: { defaultSeconds: 120, customDurations: [10, 20, 30, 40, 50, 70, 80, 150] } });
      await openTimer(page);
      assert.strictEqual(await page.locator('.timer-modal__custom').count(), 8);
      assert.strictEqual(await page.locator('#timer-custom-save').count(), 0);
      assert.match(await page.locator('.timer-modal__note').innerText(), /8 au maximum/);

      // Suppression
      await page.click('.timer-modal__custom [data-action="timer-custom-remove"][data-seconds="150"]');
      await waitCustom([10, 20, 30, 40, 50, 70, 80]);
      await page.waitForFunction(() => document.querySelectorAll('.timer-modal__custom').length === 7);
      assert.strictEqual(await page.locator('#timer-custom-save').count(), 1, 'de nouveau de la place');
      assert.strictEqual((await getProfile(h)).settings.restTimer.defaultSeconds, 120, 'le reste du réglage est intact');
    },
  },

  {
    name: 'minuteur : la fenêtre s\'ouvre à l\'écran même quand la séance est déroulée vers le bas',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      const sets = Array.from({ length: 8 }, () => todo(60, 8));
      await startSession(h, {
        name: 'Longue',
        exercises: [{ exerciseId: BENCH, sets }, { exerciseId: SQUAT, sets }],
      });
      await page.evaluate(() => { document.getElementById('session-overlay').scrollTop = 600; });
      await settle(page);
      // L'en-tête est collant : le bouton du minuteur reste accessible
      await openTimer(page);
      const box = await page.locator('#session-timer-modal').boundingBox();
      assert.ok(Math.abs(box.y) < 1 && Math.abs(box.height - 844) < 1, `fenêtre plein écran (y=${box.y}, h=${box.height})`);
      assert.strictEqual(await page.locator('#session-timer-modal [data-action="timer-modal-close"]').isVisible(), true);
      await page.click('#session-timer-modal [data-action="timer-modal-close"]');
      assert.strictEqual(await page.evaluate(() => document.getElementById('session-overlay').scrollTop), 600,
        'la séance retrouve sa position');
    },
  },

  // ── D8. Bouton retour ───────────────────────────────────────────────────────

  {
    name: 'retour : réduit la séance ; ferme minuteur, confirmation et réordonnancement',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, {
        name: 'Retour',
        exercises: [
          { exerciseId: BENCH, sets: [todo(60, 8), todo(60, 8)] },
          { exerciseId: SQUAT, sets: [todo(80, 5)] },
        ],
      });
      const order = await exerciseOrder(page);

      // Séance agrandie → retour = réduire (on reste sur l'onglet)
      await back(page);
      await settle(page, 450);
      assert.strictEqual(await sessionShown(page), false);
      assert.strictEqual(await barShown(page), true);
      assert.strictEqual(await hash(page), '#entrainement');
      assert.ok(await getDraft(page), 'la séance continue');

      await page.click('#session-bar');
      await page.waitForSelector('#session-overlay.visible');
      await settle(page, 450);

      // Fenêtre du minuteur
      await openTimer(page);
      await back(page);
      assert.strictEqual(await page.locator('#session-timer-modal').count(), 0);
      assert.strictEqual(await sessionShown(page), true, 'un retour = une couche');

      // Confirmation de suppression de série
      await rows(page, 0).nth(1).locator('[data-action="show-type-picker"]').click();
      await page.click('.set-type-menu [data-menu="delete"]');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await dialogTitle(page), 'Supprimer la série ?');
      await back(page);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await rows(page, 0).count(), 2, 'série non supprimée');
      assert.strictEqual(await sessionShown(page), true);

      // Mode réordonnancement (appui long sur le nom d'un exercice)
      await touchStartOnName(page, 0);
      await page.waitForSelector('#session-reorder');
      await back(page);
      assert.strictEqual(await page.locator('#session-reorder').count(), 0);
      assert.deepStrictEqual(await exerciseOrder(page), order, 'ordre inchangé');
      assert.strictEqual(await sessionShown(page), true);

      // Et le retour suivant réduit de nouveau la séance
      await back(page);
      await settle(page, 450);
      assert.strictEqual(await sessionShown(page), false);
      assert.strictEqual(await hash(page), '#entrainement');
    },
  },

  // ── D9. Chemins visibles des gestes ─────────────────────────────────────────

  {
    name: 'gestes : supprimer une série et réordonner les exercices sans glissement ni appui long',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, {
        name: 'Gestes',
        exercises: [
          { exerciseId: BENCH, sets: [todo(60, 8), todo(70, 6)] },
          { exerciseId: SQUAT, sets: [todo(80, 5)] },
        ],
      });
      const [first, second] = await exerciseOrder(page);

      // Supprimer la série 2 par le menu de type (clic simple), avec confirmation
      await rows(page, 0).nth(1).locator('[data-action="show-type-picker"]').click();
      await page.click('.set-type-menu [data-menu="delete"]');
      await page.waitForSelector('#modal-overlay .dialog');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction(() =>
        document.querySelectorAll('#session-sets-0 .session-set-row:not(.session-set-row--timer)').length === 1);
      assert.deepStrictEqual((await getDraft(page)).exercises[0].sets.map(s => s.weight), [60]);

      // Réglage « sans confirmation » : suppression directe
      await updateSettings(page, { confirmDeleteSet: false });
      await page.click('#session-ex-0 [data-action="add-set"]');
      await rows(page, 0).nth(1).locator('[data-action="show-type-picker"]').click();
      await page.click('.set-type-menu [data-menu="delete"]');
      await settle(page);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await rows(page, 0).count(), 1);

      // Monter / Descendre dans le menu de l'exercice
      let labels = await openExerciseMenu(page, 1);
      assert.ok(labels.includes('Monter') && !labels.includes('Descendre'), 'dernier bloc : seulement « Monter »');
      await shot(h, 'seance-menu-exercice');
      await pickChoice(page, 'Monter');
      assert.deepStrictEqual(await exerciseOrder(page), [second, first]);
      assert.deepStrictEqual((await getDraft(page)).exercises.map(e => e.exerciseId), [SQUAT, BENCH]);

      labels = await openExerciseMenu(page, 0);
      assert.ok(labels.includes('Descendre') && !labels.includes('Monter'), 'premier bloc : seulement « Descendre »');
      await pickChoice(page, 'Descendre');
      assert.deepStrictEqual(await exerciseOrder(page), [first, second]);
      assert.deepStrictEqual((await getDraft(page)).exercises.map(e => e.exerciseId), [BENCH, SQUAT]);
    },
  },

  {
    name: 'gestes : le glissement (supprimer) et l\'appui long (réordonner) fonctionnent toujours',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, {
        name: 'Gestes tactiles',
        exercises: [
          { exerciseId: BENCH, sets: [todo(60, 8), todo(70, 6)] },
          { exerciseId: SQUAT, sets: [todo(80, 5)] },
        ],
      });
      const [first, second] = await exerciseOrder(page);

      // Vrais appuis tactiles (protocole de débogage du navigateur), pas des
      // événements fabriqués dans la page : le mode réordonnancement redessine
      // l'écran sous le doigt, seul le navigateur sait où vont alors les événements.
      const cdp = await h.context.newCDPSession(page);
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(y) }],
      });
      const center = async (sel) => {
        const box = await page.locator(sel).boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };

      // Glissement vers la gauche sur la série 2 → confirmation → supprimée
      let pt = await center('#session-sets-0 .session-set-row[data-si="1"] .session-set-row__prev');
      await touch('touchStart', pt.x, pt.y);
      for (const dx of [-10, -30, -50, -70]) await touch('touchMove', pt.x + dx, pt.y);
      await touch('touchEnd');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await dialogTitle(page), 'Supprimer la série ?');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction(() =>
        document.querySelectorAll('#session-sets-0 .session-set-row:not(.session-set-row--timer)').length === 1);
      assert.deepStrictEqual((await getDraft(page)).exercises[0].sets.map(s => s.weight), [60]);

      // Appui long sur le nom du premier exercice, glissé sous le second → ordre inversé
      pt = await center('#session-ex-0 .session-exercise__name');
      await touch('touchStart', pt.x, pt.y);
      await page.waitForSelector('#session-reorder');
      for (const dy of [40, 120, 200, 300]) await touch('touchMove', pt.x, pt.y + dy);
      await touch('touchEnd');
      await page.waitForSelector('#session-ex-0');
      assert.deepStrictEqual(await exerciseOrder(page), [second, first]);
      assert.deepStrictEqual((await getDraft(page)).exercises.map(e => e.exerciseId), [SQUAT, BENCH]);
      // Le mode réordonnancement a rendu sa couche : un seul retour réduit la séance
      await back(page);
      await settle(page, 450);
      assert.strictEqual(await sessionShown(page), false);
      assert.strictEqual(await barShown(page), true);
    },
  },

  // ── D11. Cibles tactiles ────────────────────────────────────────────────────

  {
    name: 'cibles tactiles : 44 px au moins, sans débordement à 390 px (thèmes clair et sombre)',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await h.dbCall('dbPutSession', pastSession('h1', BENCH, 102.5, 12));
      // Repos réglé sur le banc : la barre de repos doit être à l'écran à la fin
      // (sans durée réglée ni ligne de minuteur, aucun repos ne se lance)
      await h.dbCall('dbPutExercise', { ...(await h.dbCall('dbGet', 'exercises', BENCH)), rest: { work: 90 } });
      await startSession(h, {
        name: 'Cibles tactiles',
        exercises: [
          { exerciseId: BENCH, sets: [todo(102.5, 12), rest(90), todo(102.5, 12, 'warmup'), rest(60), todo(110, 10)] },
          { exerciseId: SQUAT, sets: [todo(80, 5)] },
        ],
      });
      await checkSet(page, 0, 0);          // repos en cours (barre)
      await fillSet(page, 0, 2, 120, 12);
      await checkSet(page, 0, 2);          // record : badge « PR » à côté de la coche
      assert.strictEqual(await hasBadge(page, 0, 2), true);

      const selectors = [
        '.session__btn-minimize', '.session__btn-timer', '.session__btn-finish',
        '.session-exercise__menu', '.session-set-row__type', '.session-set-row__input',
        '.session-set-row__check', '.session-set-row__timer-start', '.session-set-row__timer-remove',
        '.session-rest-bar__btn', '.session-add-set', '.session-add-exercise', '.session-cancel',
      ];
      const sizes = await page.evaluate((list) => {
        const out = [];
        for (const sel of list) {
          const els = [...document.querySelectorAll(`#session-overlay ${sel}`)];
          if (els.length === 0) out.push({ sel, missing: true });
          for (const el of els) {
            const r = el.getBoundingClientRect();
            out.push({ sel, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 });
          }
        }
        return out;
      }, selectors);
      for (const s of sizes) {
        assert.ok(!s.missing, `${s.sel} absent de l'écran`);
        assert.ok(s.h >= 44, `${s.sel} : ${s.h} px de haut`);
        assert.ok(s.w >= 44, `${s.sel} : ${s.w} px de large`);
      }

      // Rien ne déborde : ni l'écran, ni une ligne de série
      const overflow = await page.evaluate(() => {
        const overlay = document.getElementById('session-overlay');
        const wide = [...overlay.querySelectorAll('.session-set-row, .session-sets__header, .session-exercise__header')]
          .filter(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > 390.5).length;
        return { scrollWidth: overlay.scrollWidth, wide };
      });
      assert.ok(overflow.scrollWidth <= 390, `défilement horizontal (${overflow.scrollWidth} px)`);
      assert.strictEqual(overflow.wide, 0, 'ligne plus large que l\'écran');

      await shot(h, 'seance-sombre');
      await page.evaluate(async () => (await import('./js/theme.js')).setTheme('light'));
      await shot(h, 'seance-clair');
      await openTimer(page);
      await shot(h, 'seance-minuteur-clair');

      const timerSizes = await page.evaluate(() =>
        [...document.querySelectorAll('#session-timer-modal button, #session-timer-modal .timer-modal__input, #session-timer-modal .timer-modal__save')]
          .map(el => { const r = el.getBoundingClientRect(); return { c: el.className, w: r.width, h: r.height }; }));
      for (const s of timerSizes) {
        assert.ok(s.h >= 44 && s.w >= 44, `${s.c} : ${s.w} × ${s.h}`);
      }
    },
  },

  // ── D12. Traductions ────────────────────────────────────────────────────────

  {
    name: 'textes : l\'écran de séance et le minuteur suivent la langue',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await page.evaluate(() => localStorage.setItem('gm-locale', 'en'));
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await h.dbCall('dbPutSession', pastSession('h1', BENCH, 62.5, 8));

      await startSession(h, {
        name: 'English',
        exercises: [{ exerciseId: BENCH, sets: [todo(62.5, 8), rest(60), todo(62.5, 8)] }],
      });
      assert.match(await rows(page, 0).nth(0).locator('.session-set-row__prev').innerText(), /62\.5kg×8/);
      assert.strictEqual(await page.locator('.session__btn-minimize').getAttribute('aria-label'), 'Minimise workout');
      assert.strictEqual(await page.locator('.session__btn-timer').getAttribute('aria-label'), 'Open timer');
      assert.strictEqual(await rows(page, 0).nth(0).locator('.session-set-row__check').getAttribute('aria-label'), 'Complete set 1');
      assert.strictEqual((await page.locator('.session-set-row__timer-start').innerText()).toLowerCase(), 'start');
      assert.strictEqual(await page.locator('.session-set-row__timer-remove').getAttribute('aria-label'), 'Remove timer');

      await checkSet(page, 0, 0);
      await page.waitForSelector('#session-rest-timer');
      assert.strictEqual((await page.locator('[data-action="rest-skip"]').innerText()).toLowerCase(), 'skip');

      await openTimer(page);
      const idle = await page.locator('#session-timer-modal').innerText();
      assert.match(idle, /Timer/);
      assert.match(idle, /default rest/i);   // intitulés en capitales par le CSS
      assert.match(idle, /my durations/i);
      assert.doesNotMatch(idle, /minuteur|démarrer|durée/i);
      await page.click('#session-timer-modal [data-action="timer-preset"][data-seconds="60"]');
      const running = await page.locator('#session-timer-modal').innerText();
      assert.match(running, /skip/i);
      assert.doesNotMatch(running, /ignorer|ajustez/i);
      await page.click('#session-timer-modal [data-action="timer-skip"]');

      // Menu de la série, confirmation, fin de séance
      await rows(page, 0).nth(1).locator('[data-action="show-type-picker"]').click();
      await page.click('.set-type-menu [data-menu="delete"]');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await dialogTitle(page), 'Delete this set?');
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await settle(page);

      await tapFinish(page);
      assert.strictEqual(await dialogTitle(page), 'Finish workout?');
      assert.strictEqual(await page.locator('#modal-overlay .dialog__message').innerText(), '1 set is not checked.');
      await pickChoice(page, 'keep');
      await page.waitForSelector('.session-summary');
      assert.match(await page.locator('.session-summary__ex-best').innerText(), /62\.5 kg × 8/);
    },
  },
];
