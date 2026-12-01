/**
 * echauffement.test.cjs — Calcul des séries d'échauffement (parité Strong) :
 * fonction pure computeWarmupSets (set-fields.js) et entrée « Séries
 * d'échauffement » du menu d'un exercice pendant la séance.
 */
const assert = require('node:assert');

const BENCH    = 'ex_bench_press_barbell';
const PULLUP   = 'ex_pullup_wide';
const settle = (page, ms = 250) => page.waitForTimeout(ms);

async function startSession(h, exerciseId, sets) {
  await h.page.evaluate(([id, s]) => {
    document.getElementById('app').dispatchEvent(new CustomEvent('start-session', {
      bubbles: true, detail: { routine: { name: 'Échauffement', exercises: [{ exerciseId: id, note: '', sets: s }] } },
    }));
  }, [exerciseId, sets]);
  await h.page.waitForSelector('#session-overlay.visible [data-action="finish"]');
  await settle(h.page, 450);
}

async function openMenu(page) {
  await page.click('#session-ex-0 [data-action="open-ex-menu"]');
  await page.waitForSelector('#modal-overlay .dialog__choice');
}

const labels = async (page) =>
  (await page.locator('#session-sets-0 .session-set-row__type').allInnerTexts()).map((s) => s.trim());

module.exports = [
  {
    name: 'computeWarmupSets : barre à vide, puis 40 / 60 / 80 %, arrondis à 2,5 kg sans doublon',
    async run(h) {
      await h.goto('entrainement');
      const out = await h.page.evaluate(async () => {
        const { computeWarmupSets } = await import('./js/utils/set-fields.js');
        const f = (w, o) => computeWarmupSets(w, o).map((s) => `${s.weight}×${s.reps}`).join(' ');
        return { bench: f(100, { bar: 20 }), light: f(30, { bar: 20 }), db: f(20), none: f(0, { bar: 20 }) };
      });
      assert.strictEqual(out.bench, '20×10 40×5 60×3 80×2');
      assert.strictEqual(out.light, '20×10 25×2');
      assert.strictEqual(out.db, '7.5×5 12.5×3 15×2');
      assert.strictEqual(out.none, '');
    },
  },

  {
    name: 'séance : « Séries d\'échauffement » insère la montée avant la première série de travail',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, BENCH, [
        { type: 'warmup', weight: 30, reps: 10 },              // échauffement pas fait : remplacé
        { type: 'normal', weight: 100, reps: 5 },
        { type: 'normal', weight: 100, reps: 5 },
      ]);
      await openMenu(page);
      await page.click('#modal-overlay .dialog__choice:has-text("Séries d\'échauffement")');
      await settle(page);

      assert.deepStrictEqual(await labels(page), ['W', 'W', 'W', 'W', '1', '2']);
      const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('gm-active-session')));
      assert.deepStrictEqual(draft.exercises[0].sets.map((s) => `${s.type[0]}${s.weight}×${s.reps}`),
        ['w20×10', 'w40×5', 'w60×3', 'w80×2', 'n100×5', 'n100×5']);
      assert.match(await page.locator('.toast').last().innerText(), /4 séries d'échauffement ajoutées : 20 × 10, 40 × 5/);

      // Exercice au poids du corps : pas de calcul proposé
      await page.click('#session-overlay [data-action="cancel-session"]');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await settle(page, 500);
      await startSession(h, PULLUP, [{ type: 'normal', weight: 0, reps: 8 }]);
      await openMenu(page);
      assert.strictEqual(await page.locator('#modal-overlay .dialog__choice:has-text("Séries d\'échauffement")').count(), 0);
    },
  },

  {
    name: 'séance : sans charge de travail, un message dit quoi faire',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, BENCH, [{ type: 'normal', weight: 0, reps: 0 }]);
      await openMenu(page);
      await page.click('#modal-overlay .dialog__choice:has-text("Séries d\'échauffement")');
      await page.waitForSelector('.toast');
      assert.match(await page.locator('.toast').last().innerText(), /charge de la première série de travail/);
      assert.deepStrictEqual(await labels(page), ['1']);
    },
  },
];
