/**
 * routines-categories.test.cjs — Séries d'une routine selon la catégorie de
 * l'exercice (js/utils/set-fields.js).
 *
 * Couvre : colonnes de l'éditeur de séries (KG / +KG / −KG, RÉPS, DURÉE en
 * mm:ss, KM), saisie d'une durée chiffre par chiffre, recopie des valeurs à
 * l'ajout d'une série, aperçu des séries dans le détail (formatSet), partage
 * et import du texte avec durée et distance, et le démarrage d'une séance qui
 * reprend durée et distance des séries de la routine.
 */
const assert = require('node:assert');

const DRAFT_KEY = 'gm-active-session';

const BENCH  = 'ex_bench_press_barbell';   // barre
const DIPS   = 'ex_dips';                  // poids du corps (lest)
const ASSIST = 'ex_pullup_assisted';       // poids du corps assisté
const BOX    = 'ex_box_jump';              // répétitions seules
const PLANK  = 'ex_plank_duration';        // durée
const RUN    = 'ex_treadmill_cardio';      // cardio

const settle = (page, ms = 150) => page.waitForTimeout(ms);

async function shot(h, name) {
  await h.page.waitForTimeout(450);
  return h.shot(name);
}

async function setTheme(page, theme) {
  await page.evaluate(async (th) => (await import('./js/theme.js')).setTheme(th), theme);
}

const set = (fields = {}, type = 'normal') => ({ type, weight: 0, reps: 0, ...fields });
const entry = (exerciseId, sets) => ({ exerciseId, sets, note: '' });

function routine(id, name, exercises) {
  return { id, name, exercises, createdAt: 1000, updatedAt: 1000, lastUsedAt: null };
}

/** Une routine par catégorie de saisie, valeurs cibles comprises. */
const ALL_CATEGORIES = routine('r-cat', 'Catégories', [
  entry(BENCH,  [set({ weight: 60, reps: 8 }), set({ weight: 40, reps: 10 }, 'warmup')]),
  entry(DIPS,   [set({ weight: 10, reps: 8 })]),
  entry(ASSIST, [set({ weight: 20, reps: 6 })]),
  entry(BOX,    [set({ reps: 12 })]),
  entry(PLANK,  [set({ duration: 60 }), { type: 'timer', duration: 45, weight: 0, reps: 0 }]),
  entry(RUN,    [set({ distance: 5, duration: 1500 })]),
]);

async function openWith(h, routines) {
  await h.goto('profil');
  for (const r of routines) await h.dbCall('dbPutRoutine', r);
  await h.goto('entrainement');
  await h.page.waitForSelector('#wk-routine-list');
}

const getRoutine = async (h, id) => (await h.dbCall('dbGetAllRoutines')).find((r) => r.id === id);

async function choose(page, label) {
  await page.waitForSelector('#modal-overlay .dialog--choices');
  await page.locator('#modal-overlay .dialog__choice', { hasText: label }).click();
}

async function openEditor(page, id) {
  await page.locator(`.routine-card[data-id="${id}"] .routine-card__menu`).click();
  await choose(page, 'Modifier la routine');
  await page.waitForSelector('#wk-name-input');
}

async function openSetsEditor(page, idx) {
  await page.click(`[data-action="open-sets-editor"][data-idx="${idx}"]`);
  await page.waitForSelector('.sets-editor');
  await settle(page, 300);
}

const headers = async (page) =>
  (await page.locator('.sets-editor__cols-header .sets-editor__col-value').allInnerTexts()).map((s) => s.trim());
const setRows = (page) => page.locator('.sets-editor__set-row:not(.sets-editor__set-row--timer)');
const fieldsOf = (page, n) => setRows(page).nth(n).locator('input[data-field]')
  .evaluateAll((els) => els.map((el) => el.dataset.field));
const field = (page, n, name) => setRows(page).nth(n).locator(`input[data-field="${name}"]`);

async function closeSetsEditor(page) {
  await page.click('[data-action="close-sets-editor"]');
  await settle(page);
}

module.exports = [
  {
    name: 'éditeur de séries : colonnes selon la catégorie (KG, +KG, −KG, RÉPS, DURÉE, KM), valeurs de la routine affichées',
    async run(h) {
      const { page } = h;
      await openWith(h, [ALL_CATEGORIES]);
      await openEditor(page, 'r-cat');

      const CASES = [
        { idx: 0, cols: ['KG', 'RÉPS'],  fields: ['weight', 'reps'],       values: { weight: '60', reps: '8' } },
        { idx: 1, cols: ['+KG', 'RÉPS'], fields: ['weight', 'reps'],       values: { weight: '10', reps: '8' } },
        { idx: 2, cols: ['−KG', 'RÉPS'], fields: ['weight', 'reps'],       values: { weight: '20', reps: '6' } },
        { idx: 3, cols: ['RÉPS'],        fields: ['reps'],                 values: { reps: '12' } },
        { idx: 4, cols: ['DURÉE'],       fields: ['duration'],             values: { duration: '1:00' } },
        { idx: 5, cols: ['KM', 'DURÉE'], fields: ['distance', 'duration'], values: { distance: '5', duration: '25:00' } },
      ];
      for (const c of CASES) {
        await openSetsEditor(page, c.idx);
        assert.deepStrictEqual(await headers(page), c.cols, `en-têtes de l'exercice ${c.idx}`);
        assert.deepStrictEqual(await fieldsOf(page, 0), c.fields, `champs de l'exercice ${c.idx}`);
        for (const [name, value] of Object.entries(c.values)) {
          assert.strictEqual(await field(page, 0, name).inputValue(), value, `${name} de l'exercice ${c.idx}`);
        }
        await closeSetsEditor(page);
      }

      // Libellés accessibles : ceux de set-fields.js, avec le numéro de la série
      await openSetsEditor(page, 1);
      assert.strictEqual(await field(page, 0, 'weight').getAttribute('aria-label'), 'Lest de la série 1, en kg (facultatif)');
      await closeSetsEditor(page);
      // Échauffement : la lettre du type, comme sur l'écran de séance
      await openSetsEditor(page, 0);
      assert.deepStrictEqual(
        (await page.locator('.sets-editor__set-type').allInnerTexts()).map((s) => s.trim()), ['1', 'W']);
      // Décimales à la française dans un champ texte
      await field(page, 0, 'weight').fill('62.5');
      await closeSetsEditor(page);
      await openSetsEditor(page, 0);
      assert.strictEqual(await field(page, 0, 'weight').inputValue(), '62,5');
      await closeSetsEditor(page);

      // Aucun changement de forme : l'enregistrement garde les séries telles quelles
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-card');
      const saved = await getRoutine(h, 'r-cat');
      assert.deepStrictEqual(saved.exercises[0].sets[0], set({ weight: 62.5, reps: 8 }));
      assert.deepStrictEqual(saved.exercises.slice(1), ALL_CATEGORIES.exercises.slice(1));
    },
  },

  {
    name: 'éditeur de séries : durée tapée chiffre par chiffre (mm:ss), recopiée à l\'ajout, enregistrée en secondes ; distance du cardio',
    async run(h) {
      const { page } = h;
      await openWith(h, [routine('r-plank', 'Gainage', [entry(PLANK, [set()]), entry(RUN, [set()])])]);
      await openEditor(page, 'r-plank');
      await openSetsEditor(page, 0);
      assert.deepStrictEqual(await headers(page), ['DURÉE']);

      // 1, 3, 0 → 1:30 pendant la frappe
      const d0 = field(page, 0, 'duration');
      assert.strictEqual(await d0.inputValue(), '');
      await d0.pressSequentially('130');
      assert.strictEqual(await d0.inputValue(), '1:30');

      // Série ajoutée : elle reprend la durée de la précédente
      await page.click('[data-action="add-set"]');
      assert.strictEqual(await setRows(page).count(), 2);
      assert.strictEqual(await field(page, 1, 'duration').inputValue(), '1:30');

      // « 90 » tapé s'affiche 0:90 puis devient 1:30 à la sortie du champ
      const d1 = field(page, 1, 'duration');
      await d1.fill('');
      await d1.pressSequentially('45');
      assert.strictEqual(await d1.inputValue(), '0:45');
      await d0.focus();
      await d0.fill('');
      await d0.pressSequentially('90');
      assert.strictEqual(await d0.inputValue(), '0:90');
      await d1.focus();
      assert.strictEqual(await d0.inputValue(), '1:30', 'normalisée à la sortie du champ');

      // Minuteur : toujours en secondes, distinct de la durée de la série
      await page.locator('.sets-editor__set-type').first().tap();
      await page.locator('.set-type-menu [data-menu="timer"]').tap();
      await settle(page);
      assert.strictEqual(await page.locator('.sets-editor__set-row--timer input[data-field="duration"]').inputValue(), '90');

      await shot(h, 'routines-categories-duree-sombre');
      await setTheme(page, 'light');
      await shot(h, 'routines-categories-duree-clair');
      await setTheme(page, 'dark');
      await closeSetsEditor(page);
      assert.match(await page.locator('.editor-exercise-item__sets').first().innerText(), /2 séries/);

      // Cardio : distance décimale (virgule ou point) et durée
      await openSetsEditor(page, 1);
      assert.deepStrictEqual(await headers(page), ['KM', 'DURÉE']);
      await field(page, 0, 'distance').pressSequentially('5,2');
      await field(page, 0, 'duration').pressSequentially('2500');
      assert.strictEqual(await field(page, 0, 'duration').inputValue(), '25:00');
      await closeSetsEditor(page);

      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-card');
      const saved = await getRoutine(h, 'r-plank');
      assert.deepStrictEqual(saved.exercises[0].sets, [
        set({ duration: 90 }),
        { type: 'timer', duration: 90, reps: 0, weight: 0 },
        set({ duration: 45 }),
      ]);
      assert.deepStrictEqual(saved.exercises[1].sets, [set({ distance: 5.2, duration: 1500 })]);

      // Champ de durée vidé : la durée disparaît de la série
      await openEditor(page, 'r-plank');
      await openSetsEditor(page, 0);
      await field(page, 0, 'duration').fill('');
      await closeSetsEditor(page);
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-card');
      assert.deepStrictEqual((await getRoutine(h, 'r-plank')).exercises[0].sets[0], set());
    },
  },

  {
    name: 'détail : aperçu des séries selon la catégorie (formatSet) ; partage et import gardent durée et distance',
    async run(h) {
      const { page } = h;
      await openWith(h, [ALL_CATEGORIES]);
      await page.locator('.routine-card[data-id="r-cat"] .routine-card__main').click();
      await page.waitForSelector('.routine-detail');

      assert.deepStrictEqual(
        (await page.locator('.routine-detail__exercise-values').allInnerTexts()).map((s) => s.trim()),
        ['60 kg × 8 · W 40 kg × 10', '+10 kg × 8', '−20 kg × 6', '12 réps', '1:00', '5 km en 25:00']);
      // Le nombre de séries reste au-dessus (le minuteur n'en est pas une)
      assert.deepStrictEqual(
        (await page.locator('.routine-detail__exercise-sets').allInnerTexts()).map((s) => s.trim()),
        ['2 séries', '1 série', '1 série', '1 série', '1 série', '1 série']);
      await shot(h, 'routines-categories-detail');

      // Texte de partage : mêmes formes que l'aperçu
      const text = await page.evaluate(async (r) => {
        const m = await import('./js/pages/entrainement.js');
        const db = await import('./js/db.js');
        const byId = new Map((await db.dbGetAllExercises()).map((e) => [e.id, e]));
        return m.routineToText(r, (id) => byId.get(id)?.name ?? null, (id) => byId.get(id)?.category);
      }, ALL_CATEGORIES);
      for (const line of ['- 60 kg × 8', '- [W] 40 kg × 10', '- +10 kg × 8', '- −20 kg × 6', '- 12 réps',
                          '- 1:00', '- repos 45 s', '- 5 km en 25:00']) {
        assert.ok(text.includes(line), `ligne « ${line} » dans :\n${text}`);
      }

      // Relu : séries identiques, durée et distance comprises
      const parsed = await page.evaluate(async (t) => (await import('./js/pages/entrainement.js')).parseRoutineText(t), text);
      assert.deepStrictEqual(parsed.exercises.map((e) => e.sets), ALL_CATEGORIES.exercises.map((e) => e.sets));
      // Formes anglaises et durées longues
      const en = await page.evaluate(async () => (await import('./js/pages/entrainement.js')).parseRoutineText(
        'Cardio\n1. Run\n- 10 km in 1:02:03\n- 2:30\n- 12 reps'));
      assert.deepStrictEqual(en.exercises[0].sets, [
        set({ distance: 10, duration: 3723 }), set({ duration: 150 }), set({ reps: 12 }),
      ]);
    },
  },

  {
    name: 'démarrage : une séance lancée depuis la routine reprend poids, répétitions, durée et distance',
    async run(h) {
      const { page } = h;
      await openWith(h, [ALL_CATEGORIES]);
      await page.locator('.routine-card[data-id="r-cat"] .routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      await page.click('[data-action="start-routine"]');
      await page.waitForSelector('#session-overlay .session-set-row input[data-field="duration"]');

      const value = (exIdx, name) => page
        .locator(`#session-sets-${exIdx} .session-set-row:not(.session-set-row--timer)`).first()
        .locator(`input[data-field="${name}"]`).inputValue();
      assert.strictEqual(await value(0, 'weight'), '60');
      assert.strictEqual(await value(0, 'reps'), '8');
      assert.strictEqual(await value(1, 'weight'), '10');
      assert.strictEqual(await value(3, 'reps'), '12');
      assert.strictEqual(await value(4, 'duration'), '1:00');
      assert.strictEqual(await value(5, 'distance'), '5');
      assert.strictEqual(await value(5, 'duration'), '25:00');

      // Le brouillon de la séance porte les mêmes valeurs
      await page.waitForFunction((k) => !!localStorage.getItem(k), DRAFT_KEY);
      const draft = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), DRAFT_KEY);
      const pick = (s) => Object.fromEntries(['type', 'weight', 'reps', 'duration', 'distance']
        .filter((f) => s[f] !== undefined && s[f] !== 0).map((f) => [f, s[f]]));
      assert.deepStrictEqual(draft.exercises[4].sets.map(pick), [
        { type: 'normal', duration: 60 }, { type: 'timer', duration: 45 },
      ]);
      assert.deepStrictEqual(pick(draft.exercises[5].sets[0]), { type: 'normal', distance: 5, duration: 1500 });
    },
  },
];
