/**
 * series-tempo.test.cjs — Séries à exécution contrôlée : positive
 * (concentrique), négative (excentrique), sous tension (isométrique) et
 * mixte, avec leurs durées en secondes (js/utils/set-fields.js,
 * js/components/set-type-menu.js).
 *
 * Couvre : choix du type et réglage des durées dans l'éditeur de séries d'une
 * routine (qui est une modale : le réglage ne doit pas la remplacer), aperçu
 * et texte de partage relu ; séance lancée depuis la routine (durées
 * préremplies, modifiables), enregistrement, affichage dans l'historique ;
 * éditeur de séance de l'historique.
 */
const assert = require('node:assert');

const DRAFT_KEY = 'gm-active-session';
const BENCH = 'ex_bench_press_barbell';
const CURL  = 'ex_leg_curl_machine';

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
const routine = (id, name, exercises) =>
  ({ id, name, exercises, createdAt: 1000, updatedAt: 1000, lastUsedAt: null });

async function openWith(h, routines) {
  await h.goto('profil');
  for (const r of routines) await h.dbCall('dbPutRoutine', r);
  await h.goto('entrainement');
  await h.page.waitForSelector('#wk-routine-list');
}

const getRoutine = async (h, id) => (await h.dbCall('dbGetAllRoutines')).find((r) => r.id === id);

async function openEditor(page, id) {
  await page.locator(`.routine-card[data-id="${id}"] .routine-card__menu`).click();
  await page.waitForSelector('#modal-overlay .dialog--choices');
  await page.locator('#modal-overlay .dialog__choice', { hasText: 'Modifier la routine' }).click();
  await page.waitForSelector('#wk-name-input');
}

/** Valeurs affichées par l'éditeur de durées, phase par phase. */
const tempoValues = (page) => page.locator('.tempo-editor .tempo-editor__value').allInnerTexts();
const tempoStep = (page, phase, dir) =>
  page.locator(`.tempo-editor [data-phase="${phase}"][data-step="${dir}"]`).tap();

module.exports = [
  {
    name: 'routine : types positive / négative / isométrique / mixte, durées réglées, aperçu et partage relu',
    async run(h) {
      const { page } = h;
      await openWith(h, [routine('r-t', 'Ischios', [
        entry(CURL, [set({ weight: 40, reps: 8 }), set({ weight: 40, reps: 8 }), set({ weight: 40, reps: 8 })]),
      ])]);
      await openEditor(page, 'r-t');
      await page.click('[data-action="open-sets-editor"][data-idx="0"]');
      await page.waitForSelector('.sets-editor');
      await settle(page, 300);
      const types = page.locator('.sets-editor__set-type');

      // Le menu propose les quatre nouveaux types, avec leur lettre
      await types.nth(1).tap();
      assert.deepStrictEqual(
        (await page.locator('.set-type-menu [data-menu="type"] .session-type-popup__abbr').allInnerTexts()).map((s) => s.trim()),
        ['2', 'W', 'D', 'F', 'P', 'N', 'I', 'M']);
      // Une couleur par type : les sept pastilles colorées sont toutes différentes
      const colors = await page.locator('.set-type-menu [data-menu="type"]:not([data-type="normal"]) .session-type-popup__abbr')
        .evaluateAll((els) => els.map((el) => getComputedStyle(el).color));
      assert.strictEqual(new Set(colors).size, 7, colors.join(' | '));
      await shot(h, 'series-tempo-menu');
      await page.locator('.set-type-menu [data-type="negative"]').tap();

      // Négative : le réglage s'ouvre aussitôt, 5 s par défaut, au-dessus de la feuille
      await page.waitForSelector('.tempo-editor');
      assert.deepStrictEqual(await tempoValues(page), ['5']);
      await tempoStep(page, 'neg', 1);
      assert.deepStrictEqual(await tempoValues(page), ['6']);
      assert.ok(await page.locator('.sets-editor').isVisible(), 'la feuille de séries reste ouverte');
      assert.strictEqual((await types.nth(1).innerText()).replace(/\s+/g, ' ').trim(), 'N 6s');
      await shot(h, 'series-tempo-routine-reglage');
      await page.locator('.tempo-editor [data-done]').tap();
      await settle(page);
      assert.strictEqual(await page.locator('.tempo-editor').count(), 0);

      // Le menu d'une série à durée propose d'y revenir
      await types.nth(1).tap();
      assert.strictEqual((await page.locator('.set-type-menu [data-menu="tempo"]').innerText()).trim(), 'Durées : 6 s');
      await page.keyboard.press('Escape');

      // Mixte : trois phases, 3 / 1 / 3 par défaut ; le maintien peut descendre à 0
      await types.nth(0).tap();
      await page.locator('.set-type-menu [data-type="tempo"]').tap();
      await page.waitForSelector('.tempo-editor');
      assert.deepStrictEqual(await tempoValues(page), ['3', '1', '3']);
      await tempoStep(page, 'hold', -1);
      await tempoStep(page, 'hold', -1);
      await tempoStep(page, 'pos', 1);
      assert.deepStrictEqual(await tempoValues(page), ['4', '0', '3']);
      await page.keyboard.press('Escape');

      // Isométrique, puis retour à une normale : les durées disparaissent
      await types.nth(2).tap();
      await page.locator('.set-type-menu [data-type="isometric"]').tap();
      await page.waitForSelector('.tempo-editor');
      assert.deepStrictEqual(await tempoValues(page), ['10']);
      await page.keyboard.press('Escape');
      await shot(h, 'series-tempo-routine-sombre');
      await setTheme(page, 'light');
      await shot(h, 'series-tempo-routine-clair');
      await setTheme(page, 'dark');
      await types.nth(2).tap();
      await page.locator('.set-type-menu [data-type="normal"]').tap();
      await settle(page);
      assert.strictEqual(await page.locator('.tempo-editor').count(), 0, 'pas de réglage pour une normale');

      await page.click('[data-action="close-sets-editor"]');
      await settle(page);
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-card');
      const saved = await getRoutine(h, 'r-t');
      assert.deepStrictEqual(saved.exercises[0].sets, [
        set({ weight: 40, reps: 8, tempo: { pos: 4, hold: 0, neg: 3 } }, 'tempo'),
        set({ weight: 40, reps: 8, tempo: { neg: 6 } }, 'negative'),
        set({ weight: 40, reps: 8 }),
      ]);

      // Aperçu du détail : lettre, valeurs, durées
      await page.locator('.routine-card[data-id="r-t"] .routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      assert.strictEqual((await page.locator('.routine-detail__exercise-values').innerText()).trim(),
        'M 40 kg × 8 (P4 I0 N3) · N 40 kg × 8 (6 s) · 40 kg × 8');

      // Texte de partage, relu à l'identique
      const text = await page.evaluate(async (r) => {
        const m = await import('./js/pages/entrainement.js');
        const db = await import('./js/db.js');
        const byId = new Map((await db.dbGetAllExercises()).map((e) => [e.id, e]));
        return m.routineToText(r, (id) => byId.get(id)?.name ?? null, (id) => byId.get(id)?.category);
      }, saved);
      for (const line of ['- [M4-0-3] 40 kg × 8', '- [N6] 40 kg × 8']) {
        assert.ok(text.includes(line), `ligne « ${line} » dans :\n${text}`);
      }
      const parsed = await page.evaluate(async (t) => (await import('./js/pages/entrainement.js')).parseRoutineText(t), text);
      assert.deepStrictEqual(parsed.exercises[0].sets, saved.exercises[0].sets);
      // Étiquette sans secondes : durées par défaut ; « [P 8s] » toléré
      const loose = await page.evaluate(async () => (await import('./js/pages/entrainement.js'))
        .parseRoutineText('R\n1. Curl\n- [I] 20 kg × 1\n- [P 8s] 30 kg × 6'));
      assert.deepStrictEqual(loose.exercises[0].sets, [
        set({ weight: 20, reps: 1, tempo: { hold: 10 } }, 'isometric'),
        set({ weight: 30, reps: 6, tempo: { pos: 8 } }, 'positive'),
      ]);
    },
  },

  {
    name: 'séance : durées préremplies depuis la routine, modifiables, enregistrées et affichées dans l\'historique',
    async run(h) {
      const { page } = h;
      await openWith(h, [routine('r-s', 'Pecs lents', [
        entry(BENCH, [
          set({ weight: 60, reps: 8, tempo: { neg: 4 } }, 'negative'),
          set({ weight: 60, reps: 8 }),
        ]),
      ])]);
      await page.locator('.routine-card[data-id="r-s"] .routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      await page.click('[data-action="start-routine"]');
      await page.waitForSelector('#session-overlay .session-set-row');
      await settle(page, 400);

      const typeBtn = (n) => page.locator('#session-sets-0 .session-set-row__type').nth(n);
      const label = async (n) => (await typeBtn(n).innerText()).replace(/\s+/g, ' ').trim();
      // Négative de la routine : lettre et durée ; la normale garde son numéro
      assert.strictEqual(await label(0), 'N 4s');
      assert.strictEqual(await label(1), '1');

      // La 2e série devient positive : réglage ouvert, 5 s par défaut, ramenées à 3 s
      await typeBtn(1).tap();
      await page.locator('.set-type-menu [data-type="positive"]').tap();
      await page.waitForSelector('.tempo-editor');
      assert.deepStrictEqual(await tempoValues(page), ['5']);
      await tempoStep(page, 'pos', -1);
      await tempoStep(page, 'pos', -1);
      assert.strictEqual(await label(1), 'P 3s');
      await shot(h, 'series-tempo-seance-reglage');
      await page.locator('.tempo-editor [data-done]').tap();

      // La durée de la négative se change aussi pendant la séance
      await typeBtn(0).tap();
      await page.locator('.set-type-menu [data-menu="tempo"]').tap();
      await page.waitForSelector('.tempo-editor');
      assert.deepStrictEqual(await tempoValues(page), ['4']);
      await tempoStep(page, 'neg', 1);
      await page.keyboard.press('Escape');
      assert.strictEqual(await label(0), 'N 5s');

      const draft = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), DRAFT_KEY);
      assert.deepStrictEqual(draft.exercises[0].sets.map((s) => [s.type, s.tempo]),
        [['negative', { neg: 5 }], ['positive', { pos: 3 }]]);
      await shot(h, 'series-tempo-seance');

      // Cocher, terminer : les durées sont dans l'historique ; ces séries comptent pour les records
      for (const n of [0, 1]) {
        await page.locator('#session-sets-0 .session-set-row [data-action="toggle-set"]').nth(n).click();
        await settle(page);
      }
      const skip = page.locator('[data-action="skip-rest"], [data-action="rest-skip"]').first();
      if (await skip.count()) await skip.click().catch(() => {});
      await page.click('#session-overlay [data-action="finish"]');
      await page.waitForSelector('#modal-overlay .dialog');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.session-summary');

      const [session] = await h.dbCall('dbGetAllSessions');
      assert.deepStrictEqual(session.exercises[0].sets.map((s) => [s.type, s.tempo, s.isPR]),
        [['negative', { neg: 5 }, true], ['positive', { pos: 3 }, false]]);

      // Détail de l'historique : la durée suit la valeur
      await page.evaluate(() => { location.hash = '#historique'; });
      await page.waitForSelector('.hist-card');
      await page.click('.hist-card');
      await page.waitForSelector('#hist-edit-btn');
      const rows = (await page.locator('.hist-set-row').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim());
      assert.ok(rows.some((r) => r.includes('60 kg × 8 · 5 s')), rows.join(' | '));
      assert.ok(rows.some((r) => r.includes('60 kg × 8 · 3 s')), rows.join(' | '));
      await shot(h, 'series-tempo-historique');

      // Éditeur de la séance : la positive devient isométrique (10 s), enregistrée
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      const editType = page.locator('.hist-edit-set__type').nth(1);
      assert.strictEqual((await editType.innerText()).replace(/\s+/g, ' ').trim(), 'P 3s');
      await editType.tap();
      await page.locator('.set-type-menu [data-type="isometric"]').tap();
      await page.waitForSelector('.tempo-editor');
      await tempoStep(page, 'hold', 1);
      await page.locator('.tempo-editor [data-done]').tap();
      await page.click('.hist-edit__save');
      await page.waitForSelector('#hist-edit-btn');
      const edited = await h.dbCall('dbGet', 'sessions', session.id);
      assert.deepStrictEqual(edited.exercises[0].sets.map((s) => [s.type, s.tempo]),
        [['negative', { neg: 5 }], ['isometric', { hold: 11 }]]);
    },
  },
];
