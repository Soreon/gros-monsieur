/**
 * historique.test.cjs — Page Historique : carte de séance, détail, suppression
 * et modification d'une séance (valeurs dérivées recalculées), abandon de
 * l'éditeur, lien vers la fiche d'un exercice, bouton retour, fin de séance
 * avec une sous-vue ouverte, tirer pour rafraîchir.
 *
 * Les séances sont écrites directement en base (dbPutSession), puis
 * recomputeDerived() met records et compteurs d'aplomb, comme après une vraie
 * fin de séance.
 */
const assert = require('node:assert');

const BENCH = 'ex_bench_press_barbell';
const SQUAT = 'ex_squat_barbell';

/** Laisse passer les microtâches et les traversées d'historique en cours. */
const settle = (page, ms = 150) => page.waitForTimeout(ms);

/** « Retour » du navigateur (équivalent du bouton matériel Android). */
async function back(page) {
  await page.goBack();
  await settle(page);
}

const hash = (page) => page.evaluate(() => location.hash);

/** Série cochée. */
const set = (weight, reps, extra = {}) => ({
  type: 'normal', weight, reps, completed: true, isPR: false, ...extra,
});

/** Ligne de minuteur telle que l'écran de séance l'enregistre. */
const timer = (duration = 90) => ({
  type: 'timer', duration, completed: true, weight: 0, reps: 0, isPR: false,
});

/** Séance enregistrée, telle que l'écrit la fin de séance (janvier 2026, 18 h). */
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

const exo = (exerciseId, sets, extra = {}) => ({
  exerciseId, exerciseName: `copie de ${exerciseId}`, sets, note: '', bestSet: null, ...extra,
});

const recompute = (h) =>
  h.page.evaluate(async () => (await import('./js/utils/stats.js')).recomputeDerived());

/** Démarre l'appli, écrit les séances, recalcule, puis ouvre l'historique. */
async function seed(h, sessions) {
  await h.goto('profil');
  for (const s of sessions) await h.dbCall('dbPutSession', s);
  await recompute(h);
  await h.goto('historique');
  if (sessions.length) await h.page.waitForSelector('.hist-card');
}

const getSession = (h, id) => h.dbCall('dbGet', 'sessions', id);
const getExercise = (h, id) => h.dbCall('dbGet', 'exercises', id);

async function setTheme(page, theme) {
  await page.evaluate(async (th) => (await import('./js/theme.js')).setTheme(th), theme);
}

/** Capture prise une fois les animations terminées. */
async function shot(h, name) {
  await h.page.waitForTimeout(400);
  return h.shot(name);
}

/** Ouvre le détail de la séance `id` depuis la liste. */
async function openDetail(page, id) {
  await page.click(`.hist-card[data-session-id="${id}"]`);
  await page.waitForSelector('#hist-edit-btn');
}

async function openEditor(page, id) {
  await openDetail(page, id);
  await page.click('#hist-edit-btn');
  await page.waitForSelector('.hist-edit-page');
}

const input = (field, ex, si) => `.hist-edit-page [data-field="${field}"][data-ex="${ex}"][data-si="${si}"]`;
const editBtn = (action, ex, si) => `.hist-edit-page [data-edit="${action}"][data-ex="${ex}"][data-si="${si}"]`;

/** Vérifie qu'aucun bouton visible de la page n'est sous 44 px. */
async function assertTargets(page, scope) {
  const small = await page.evaluate((sel) => {
    return [...document.querySelectorAll(`${sel} button`)]
      .map((b) => ({ r: b.getBoundingClientRect(), label: b.className }))
      .filter(({ r }) => r.width > 0 && (r.width < 44 || r.height < 44))
      .map(({ r, label }) => `${label} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }, scope);
  assert.deepStrictEqual(small, [], 'boutons de moins de 44 px');
}

module.exports = [
  {
    name: 'liste et détail : résumé des exercices, noms actuels, heure et nombres en français',
    async run(h) {
      const { page } = h;
      await h.goto('profil');

      const ids = (await h.dbCall('dbGetAllExercises')).slice(0, 8).map((e) => e.id)
        .filter((id) => id !== BENCH && id !== SQUAT).slice(0, 4);
      const benchName = (await getExercise(h, BENCH)).name;

      await seed(h, [
        makeSession('longue', 12, [
          exo(BENCH, [set(22.5, 8), timer(), set(22.5, 8), set(25, 6), set(30, 5, { completed: false })]),
          exo(SQUAT, [set(100, 5), set(100, 5)]),
          exo('ex_supprime', [set(10, 10)], { exerciseName: 'Exercice disparu' }),
          ...ids.map((id) => exo(id, [set(40, 10)])),
          exo(ids[0], [set(40, 10, { completed: false })]),   // rien de coché : pas pratiqué
        ], { name: 'Haut du corps' }),
        makeSession('courte', 14, [exo(SQUAT, [set(1000, 1)])]),
      ]);

      const card = page.locator('.hist-card[data-session-id="longue"]');
      const lines = await card.locator('.hist-card__exercise').allInnerTexts();
      assert.strictEqual(lines.length, 4, 'quatre exercices listés');
      assert.strictEqual(lines[0], `3 × ${benchName}`, 'séries cochées seulement, nom actuel de l\'exercice');
      assert.strictEqual(lines[2], '1 × Exercice disparu', 'exercice supprimé : copie gardée dans la séance');
      assert.strictEqual(await card.locator('.hist-card__more').innerText(), '+ 3 autres');
      assert.match(await card.locator('.hist-card__date').innerText(), /12\/01\/2026 · 18:00/);

      // Volume en français : séparateur de milliers et virgule
      const stats = await page.locator('.hist-card[data-session-id="courte"] .hist-card__stats').innerText();
      assert.match(stats.replace(/\s/g, ' '), /1 000 kg/);
      assert.strictEqual(await page.locator('.hist-card[data-session-id="courte"] .hist-card__exercise').count(), 1);

      // La carte est un vrai bouton
      assert.strictEqual(await card.evaluate((el) => el.tagName), 'BUTTON');
      await shot(h, 'historique-liste-sombre');

      // Détail
      await openDetail(page, 'longue');
      const values = await page.locator('.hist-exercise').first().locator('.hist-set-row__value').allInnerTexts();
      assert.deepStrictEqual(values.map((v) => v.replace(/\s/g, ' ')),
        ['22,5 kg × 8', '22,5 kg × 8', '25 kg × 6', '30 kg × 5'], 'minuteur masqué, virgule décimale');
      assert.match(await page.locator('.hist-exercise__best-set').first().innerText(), /25 kg × 6/);
      assert.match(await page.locator('.hist-detail__date').innerText(), /lundi 12 janvier 2026 · 18:00/);
      assert.strictEqual(await page.locator('.hist-exercise__link').first().innerText(), benchName);
      // L'exercice supprimé n'a pas de fiche : pas de lien
      const gone = page.locator('.hist-exercise', { hasText: 'Exercice disparu' });
      assert.strictEqual(await gone.locator('.hist-exercise__link').count(), 0);
      await assertTargets(page, '#page-container');
      await shot(h, 'historique-detail-sombre');

      await setTheme(page, 'light');
      await shot(h, 'historique-detail-clair');
      await page.click('#hist-back-btn');
      await page.waitForSelector('.hist-card');
      await shot(h, 'historique-liste-clair');
    },
  },

  {
    name: 'heure et nombres suivent la langue de l\'appli (anglais)',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.evaluate(() => localStorage.setItem('gm-locale', 'en'));
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await seed(h, [makeSession('a', 12, [exo(BENCH, [set(22.5, 8)])])]);

      assert.match(await page.locator('.hist-card__date').innerText(), /06:00 PM/);
      await openDetail(page, 'a');
      assert.strictEqual(await page.locator('.hist-set-row__value').first().innerText(), '22.5 kg × 8');
    },
  },

  {
    name: 'suppression : le record passe à la séance suivante, compteurs recalculés',
    async run(h) {
      const { page } = h;
      await seed(h, [
        makeSession('s1', 5, [exo(BENCH, [set(100, 5)])]),
        makeSession('s2', 7, [exo(BENCH, [set(100, 5)])]),
      ]);
      assert.strictEqual((await getSession(h, 's1')).prCount, 1);
      assert.strictEqual((await getSession(h, 's2')).prCount, 0, 'égalité : pas de record');
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 2);

      // Appui long sur une carte : même confirmation, que l'on annule
      const box = await page.locator('.hist-card[data-session-id="s2"]').boundingBox();
      await page.mouse.move(box.x + 40, box.y + 20);
      await page.mouse.down();
      await page.waitForSelector('#modal-overlay .dialog');
      await page.mouse.up();
      assert.match(await page.locator('#modal-overlay .dialog__message').innerText(), /« Séance s2 » du 07\/01\/2026/);
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await settle(page);
      assert.strictEqual((await h.dbCall('dbGetAllSessions')).length, 2, 'annuler ne supprime rien');
      assert.strictEqual(await page.locator('#hist-edit-btn').count(), 0, 'l\'appui long n\'ouvre pas le détail');

      // Suppression depuis le détail
      await openDetail(page, 's1');
      await page.click('#hist-delete-btn');
      await page.waitForSelector('#modal-overlay .dialog');
      await shot(h, 'historique-suppression');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.hist-card');

      assert.strictEqual(await page.locator('.hist-card').count(), 1, 'retour à la liste, une séance');
      assert.strictEqual(await getSession(h, 's1'), undefined);
      const s2 = await getSession(h, 's2');
      assert.strictEqual(s2.prCount, 1, 'le record revient à la séance suivante');
      assert.strictEqual(s2.exercises[0].sets[0].isPR, true);
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 1);
      assert.strictEqual(await page.locator('.hist-card__pr-badge').count(), 1, 'la carte affiche le record');

      // La couche du détail est refermée : « retour » ne rouvre rien
      const layers = await page.evaluate(async () => (await import('./js/back.js')).layerCount());
      assert.strictEqual(layers, 0);
    },
  },

  {
    name: 'modification : volume, records et compteurs recalculés, minuteurs conservés',
    async run(h) {
      const { page } = h;
      const start = new Date(2026, 0, 5, 18, 0, 42).getTime();   // secondes : doivent survivre
      await seed(h, [
        makeSession('s1', 5, [
          exo(BENCH, [set(100, 5), timer(120), set(100, 5), set(0, 0, { duration: 45 })], { note: 'ancienne note' }),
          exo(SQUAT, [set(60, 5, { completed: false })]),
        ], { startTime: start, endTime: start + 3725_000, duration: 3725 }),
        makeSession('s2', 7, [exo(BENCH, [set(105, 5)])]),
      ]);
      assert.strictEqual((await getSession(h, 's2')).prCount, 1, 'avant : 105 kg est un record');
      assert.strictEqual((await getExercise(h, SQUAT)).usageCount, 0);

      await openEditor(page, 's1');
      assert.strictEqual(await page.locator('.hist-edit-set').count(), 4, 'le minuteur n\'est pas affiché');
      assert.strictEqual(await page.inputValue('#hist-edit-hours'), '1');
      assert.strictEqual(await page.inputValue('#hist-edit-minutes'), '2');
      assert.strictEqual(await page.inputValue('#hist-edit-time'), '18:00');
      // Série à durée dans un exercice à charge : colonne DURÉE ajoutée, modifiable
      assert.strictEqual(await page.inputValue(input('duration', 0, 3)), '0:45');
      await assertTargets(page, '.hist-edit-page');
      await shot(h, 'historique-editeur-sombre');

      // Seul le nom change : début et durée gardent leurs secondes
      await page.fill('#hist-edit-name', 'Push corrigé');
      await page.click('.hist-edit__save');
      await page.waitForSelector('#hist-edit-btn');
      let s1 = await getSession(h, 's1');
      assert.strictEqual(s1.name, 'Push corrigé');
      assert.deepStrictEqual([s1.startTime, s1.duration, s1.endTime], [start, 3725, start + 3725_000]);
      assert.strictEqual(await page.locator('.hist-detail__title').innerText(), 'Push corrigé');

      // Corrections de séries (les indices data-si comptent le minuteur)
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      await page.fill(input('weight', 0, 0), '110');          // 100 → 110 kg
      await page.click(editBtn('set-type', 0, 2));            // 2e série → échauffement
      await page.click('.set-type-menu [data-type="warmup"]');
      assert.strictEqual((await page.locator(editBtn('set-type', 0, 2)).innerText()).trim(), 'W');
      await page.click(editBtn('toggle-set', 1, 0));          // squat : série cochée
      assert.strictEqual(await page.locator(editBtn('toggle-set', 1, 0)).getAttribute('aria-pressed'), 'true');
      await page.click('.hist-edit-page [data-edit="add-set"][data-ex="1"]');
      assert.strictEqual(await page.inputValue(input('weight', 1, 1)), '60', 'nouvelle série : valeurs de la précédente');
      await page.fill(input('reps', 1, 1), '3');
      await page.click('.hist-edit-page [data-edit="add-set"][data-ex="1"]');
      await page.click(editBtn('delete-set', 1, 2));          // … et suppression de la dernière
      assert.strictEqual(await page.locator('.hist-edit-sets[data-sets="1"] .hist-edit-set').count(), 2);
      await page.fill('#hist-edit-note-0', 'note corrigée');
      await page.fill('#hist-edit-date', '2026-01-04');
      await page.fill('#hist-edit-time', '07:30');
      await page.fill('#hist-edit-hours', '0');
      await page.fill('#hist-edit-minutes', '45');
      await setTheme(page, 'light');
      await shot(h, 'historique-editeur-clair');
      await setTheme(page, 'dark');
      await page.click('.hist-edit__save');
      await page.waitForSelector('#hist-edit-btn');

      s1 = await getSession(h, 's1');
      const newStart = new Date(2026, 0, 4, 7, 30, 0).getTime();
      assert.deepStrictEqual([s1.startTime, s1.duration, s1.endTime], [newStart, 2700, newStart + 2700_000]);
      const bench = s1.exercises[0];
      assert.deepStrictEqual(bench.sets[1], timer(120), 'minuteur intact, à sa place');
      assert.deepStrictEqual(
        bench.sets.map((s) => [s.type, s.weight, s.reps, s.completed]),
        [['normal', 110, 5, true], ['timer', 0, 0, true], ['warmup', 100, 5, true], ['normal', 0, 0, true]]
      );
      assert.strictEqual(bench.sets[3].duration, 45, 'série à durée conservée');
      assert.strictEqual(bench.note, 'note corrigée');
      assert.strictEqual(bench.sets[0].isPR, true);
      assert.deepStrictEqual(bench.bestSet, { weight: 110, reps: 5, estimated1RM: 128.5 });
      assert.deepStrictEqual(
        s1.exercises[1].sets.map((s) => [s.weight, s.reps, s.completed]),
        [[60, 5, true], [60, 3, true]]
      );
      // L'échauffement 100×5 ne compte pas dans le volume (règle Strong)
      assert.strictEqual(s1.totalVolume, 110 * 5 + 60 * 5 + 60 * 3);
      assert.strictEqual(s1.prCount, 2, 'records : bench 110 kg et squat 60 kg');

      const s2 = await getSession(h, 's2');
      assert.strictEqual(s2.prCount, 0, 'le record de la séance suivante tombe');
      assert.strictEqual(s2.exercises[0].sets[0].isPR, false);
      assert.strictEqual((await getExercise(h, SQUAT)).usageCount, 1);
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 2);

      // Le détail affiche la séance corrigée
      const volume = await page.locator('.hist-detail__stat-value').nth(1).innerText();
      assert.strictEqual(volume.replace(/\s/g, ' '), '1 030 kg');
      assert.match(await page.locator('.hist-detail__date').innerText(), /dimanche 4 janvier 2026 · 07:30/);
      assert.match(await page.locator('.hist-exercise__note').innerText(), /note corrigée/);

      // Enregistrer sans rien changer n'écrit rien
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      await page.click('.hist-edit__save');
      await page.waitForSelector('#hist-edit-btn');
      assert.deepStrictEqual(await getSession(h, 's1'), s1);

      // Retour : détail → liste, la séance corrigée est passée avant l'autre
      await back(page);
      assert.deepStrictEqual(
        await page.locator('.hist-card').evaluateAll((els) => els.map((e) => e.dataset.sessionId)),
        ['s2', 's1']
      );
    },
  },

  {
    name: 'éditeur : saisie invalide signalée, rien n\'est écrit',
    async run(h) {
      const { page } = h;
      await seed(h, [makeSession('s1', 5, [exo(BENCH, [set(100, 5)])])]);
      const before = await getSession(h, 's1');
      await openEditor(page, 's1');

      await page.fill('#hist-edit-name', '   ');
      await page.click('.hist-edit__save');
      assert.strictEqual(await page.locator('#hist-edit-error').innerText(), 'Donnez un nom à la séance.');
      assert.strictEqual(await page.locator('#hist-edit-name').getAttribute('aria-invalid'), 'true');

      await page.fill('#hist-edit-name', 'Nom');
      await page.fill(input('reps', 0, 0), '7.5');
      await page.click('.hist-edit__save');
      assert.match(await page.locator('#hist-edit-error').innerText(), /répétitions entières/);

      await page.fill(input('reps', 0, 0), '7');
      await page.fill('#hist-edit-minutes', '75');
      await page.click('.hist-edit__save');
      assert.match(await page.locator('#hist-edit-error').innerText(), /durée/i);

      await page.fill('#hist-edit-minutes', '0');
      await page.fill('#hist-edit-date', '2026-01-06');
      await page.evaluate(() => {
        // Date du jour + 1 an : le champ la refuse au clavier (max), pas au script
        const el = document.querySelector('#hist-edit-date');
        el.value = `${new Date().getFullYear() + 1}-01-01`;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.click('.hist-edit__save');
      assert.match(await page.locator('#hist-edit-error').innerText(), /futur/);
      await shot(h, 'historique-editeur-erreur');

      assert.strictEqual(await page.locator('.hist-edit-page').count(), 1, 'l\'éditeur reste ouvert');
      assert.deepStrictEqual(await getSession(h, 's1'), before);
    },
  },

  {
    name: 'éditeur : quitter avec des modifications demande confirmation (bouton, retour, onglet)',
    async run(h) {
      const { page } = h;
      await seed(h, [makeSession('s1', 5, [exo(BENCH, [set(100, 5)])])]);
      const before = await getSession(h, 's1');

      // Sans modification : fermeture directe
      await openEditor(page, 's1');
      await page.click('.hist-edit-page [data-edit="back"]');
      await page.waitForSelector('#hist-edit-btn');
      assert.strictEqual(await page.locator('#modal-overlay .dialog').count(), 0);

      // Avec modification : bouton « ← » → confirmation ; « Continuer » garde la saisie
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      await page.fill(input('weight', 0, 0), '120');
      await page.click('.hist-edit-page [data-edit="back"]');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await page.locator('#modal-overlay .dialog__title').innerText(), 'Quitter sans enregistrer ?');
      await shot(h, 'historique-editeur-abandon');
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await settle(page);
      assert.strictEqual(await page.inputValue(input('weight', 0, 0)), '120', 'la saisie est conservée');

      // Changement d'onglet retenu de la même façon
      await page.click('.bottom-nav__item[data-route="profil"]');
      await page.waitForSelector('#modal-overlay .dialog');
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await settle(page);
      assert.strictEqual(await hash(page), '#historique');
      assert.strictEqual(await page.locator('.hist-edit-page').count(), 1);

      // Bouton retour : confirmation ; un second retour ferme la question, pas l'éditeur
      await back(page);
      await page.waitForSelector('#modal-overlay .dialog');
      await back(page);
      assert.strictEqual(await page.locator('#modal-overlay .dialog').count(), 0);
      assert.strictEqual(await page.locator('.hist-edit-page').count(), 1, 'toujours dans l\'éditeur');
      assert.strictEqual(await page.inputValue(input('weight', 0, 0)), '120');

      // Retour puis « Quitter » : détail, rien d'écrit
      await back(page);
      await page.waitForSelector('#modal-overlay .dialog');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('#hist-edit-btn');
      assert.match(await page.locator('.hist-set-row__value').first().innerText(), /100 kg × 5/);
      assert.deepStrictEqual(await getSession(h, 's1'), before);

      // Retour : liste ; l'onglet n'a jamais changé
      await back(page);
      await page.waitForSelector('.hist-card');
      assert.strictEqual(await hash(page), '#historique');

      // Quitter par un onglet en abandonnant les modifications
      await openEditor(page, 's1');
      await page.fill('#hist-edit-name', 'Abandonné');
      await page.click('.bottom-nav__item[data-route="profil"]');
      await page.waitForSelector('#modal-overlay .dialog');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.bottom-nav__item.active[data-route="profil"]');
      assert.strictEqual(await hash(page), '#profil');
      assert.deepStrictEqual(await getSession(h, 's1'), before);
    },
  },

  {
    name: 'le nom d\'un exercice mène à sa fiche ; retour ramène au détail, puis à la liste',
    async run(h) {
      const { page } = h;
      await seed(h, [
        makeSession('s1', 5, [exo(SQUAT, [set(100, 5)])]),
        makeSession('s2', 7, [exo(BENCH, [set(100, 5)])]),
      ]);

      await openDetail(page, 's1');
      await page.click('.hist-exercise__link');
      await page.waitForFunction((id) => location.hash === `#exercices/${id}`, SQUAT);
      await page.waitForSelector('.bottom-nav__item.active[data-route="exercices"]');
      await settle(page);

      await back(page);
      await page.waitForSelector('#hist-edit-btn');
      assert.strictEqual(await hash(page), '#historique');
      assert.strictEqual(await page.locator('.hist-detail__title').innerText(), 'Séance s1', 'on retrouve le détail quitté');

      await back(page);
      await page.waitForSelector('.hist-card');
      assert.strictEqual(await page.locator('.hist-card').count(), 2);
      assert.strictEqual(await hash(page), '#historique');
    },
  },

  {
    name: 'retour : détail → liste (défilement retrouvé), sans quitter l\'onglet',
    async run(h) {
      const { page } = h;
      const sessions = [];
      for (let day = 1; day <= 20; day++) {
        sessions.push(makeSession(`s${day}`, day, [exo(BENCH, [set(50 + day, 5)])]));
      }
      await h.goto('profil');
      await page.click('.bottom-nav__item[data-route="historique"]');   // vraie entrée d'historique sous l'onglet
      await page.waitForSelector('.bottom-nav__item.active[data-route="historique"]');
      for (const s of sessions) await h.dbCall('dbPutSession', s);
      await recompute(h);
      await page.evaluate(async () => (await import('./js/router.js')).refreshCurrentPage());
      await page.waitForSelector('.hist-card');

      // On amène la carte à l'écran avant de relever le défilement : le clic
      // de Playwright ferait défiler la liste lui-même.
      await page.locator('.hist-card[data-session-id="s8"]').scrollIntoViewIfNeeded();
      const scrolled = await page.evaluate(() => document.getElementById('page-container').scrollTop);
      assert.ok(scrolled > 300, 'la liste défile');

      await openDetail(page, 's8');
      assert.strictEqual(await page.evaluate(() => document.getElementById('page-container').scrollTop), 0);
      await back(page);
      await page.waitForSelector('.hist-card');
      assert.strictEqual(await hash(page), '#historique');
      assert.strictEqual(await page.evaluate(() => document.getElementById('page-container').scrollTop), scrolled);

      // Bouton « ← » à l'écran : même chemin, et l'entrée d'historique est retirée
      await openDetail(page, 's8');
      await page.click('#hist-back-btn');
      await page.waitForSelector('.hist-card');
      await settle(page);
      await back(page);
      assert.strictEqual(await hash(page), '#profil', 'plus de couche : retour change d\'onglet');
    },
  },

  {
    name: 'fin de séance : la liste se recharge sans fermer un détail ou un éditeur ouvert',
    async run(h) {
      const { page } = h;
      await seed(h, [makeSession('s1', 5, [exo(BENCH, [set(100, 5)])])]);
      const finish = async (id, day) => {
        await h.dbCall('dbPutSession', makeSession(id, day, [exo(BENCH, [set(80, 5)])]));
        await recompute(h);
        await page.evaluate(() => document.dispatchEvent(new CustomEvent('session-complete', { bubbles: true })));
        await settle(page, 300);
      };

      // Liste affichée : la nouvelle séance apparaît
      await finish('s2', 6);
      assert.strictEqual(await page.locator('.hist-card').count(), 2);

      // Détail ouvert : il reste ouvert
      await openDetail(page, 's1');
      await finish('s3', 7);
      assert.strictEqual(await page.locator('.hist-detail__title').innerText(), 'Séance s1');

      // Éditeur ouvert, saisie en cours : rien n'est perdu
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      await page.fill('#hist-edit-name', 'En cours de saisie');
      await page.fill(input('weight', 0, 0), '102.5');
      await finish('s4', 8);
      assert.strictEqual(await page.inputValue('#hist-edit-name'), 'En cours de saisie');
      assert.strictEqual(await page.inputValue(input('weight', 0, 0)), '102.5');

      // L'enregistrement fonctionne toujours, puis retour à une liste à jour
      await page.click('.hist-edit__save');
      await page.waitForSelector('#hist-edit-btn');
      const s1 = await getSession(h, 's1');
      assert.strictEqual(s1.name, 'En cours de saisie');
      assert.strictEqual(s1.exercises[0].sets[0].weight, 102.5);
      await back(page);
      await page.waitForSelector('.hist-card');
      assert.strictEqual(await page.locator('.hist-card').count(), 4);
      assert.strictEqual(await hash(page), '#historique');
    },
  },

  {
    name: 'tirer pour rafraîchir recharge la liste, et seulement la liste',
    async run(h) {
      const { page } = h;
      await seed(h, [makeSession('s1', 5, [exo(BENCH, [set(100, 5)])])]);
      const cdp = await h.context.newCDPSession(page);
      const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }],
      });
      const pull = async () => {
        await touch('touchStart', 60);
        await touch('touchMove', 100);
        await touch('touchMove', 160);
        await page.waitForTimeout(50);
      };

      // Une séance arrive en base sans que la page le sache
      await h.dbCall('dbPutSession', makeSession('s2', 6, [exo(BENCH, [set(80, 5)])]));
      await pull();
      assert.ok(await page.locator('#ptr-indicator.ptr-indicator--ready').count(), 'indicateur prêt');
      await touch('touchEnd');
      await page.waitForFunction(() => document.querySelectorAll('.hist-card').length === 2);

      // Après le rechargement, le geste fonctionne encore
      await h.dbCall('dbPutSession', makeSession('s3', 7, [exo(BENCH, [set(80, 5)])]));
      await pull();
      await touch('touchEnd');
      await page.waitForFunction(() => document.querySelectorAll('.hist-card').length === 3);

      // Dans l'éditeur, le même geste ne recharge ni ne redessine rien
      await openEditor(page, 's1');
      await page.fill('#hist-edit-name', 'Saisie');
      await pull();
      await touch('touchEnd');
      await settle(page, 300);
      assert.strictEqual(await page.inputValue('#hist-edit-name'), 'Saisie');
      assert.strictEqual(await page.locator('.hist-edit-page').count(), 1);
    },
  },
];
