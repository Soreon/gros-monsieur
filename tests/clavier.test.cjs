/**
 * clavier.test.cjs — Clavier numérique de l'appli (parité Strong) : chiffres,
 * virgule, effacer, − / + selon le champ, « Suivant » / « OK », masquer ;
 * clavier du téléphone quand le réglage est coupé.
 */
const assert = require('node:assert');

const BENCH = 'ex_bench_press_barbell';
const PLANK = 'ex_plank_duration';
const settle = (page, ms = 200) => page.waitForTimeout(ms);

async function startSession(h, exerciseId, sets) {
  await h.page.evaluate(([id, s]) => {
    document.getElementById('app').dispatchEvent(new CustomEvent('start-session', {
      bubbles: true, detail: { routine: { name: 'Clavier', exercises: [{ exerciseId: id, note: '', sets: s }] } },
    }));
  }, [exerciseId, sets]);
  await h.page.waitForSelector('#session-overlay.visible [data-action="finish"]');
  await settle(h.page, 450);
}

const input = (page, si, field) => page.locator(`#session-sets-0 input[data-field="${field}"][data-si="${si}"]`);
const tap = (page, ...keys) => keys.reduce((p, k) => p.then(() => page.click(`.numpad [data-key="${k}"]`)), Promise.resolve());
const padShown = (page) => page.evaluate(() => {
  const pad = document.querySelector('.numpad');
  return !!pad && !pad.hidden;
});
const active = (page) => page.evaluate(() => `${document.activeElement.dataset.field}${document.activeElement.dataset.si}`);
const draftSet = (page, si) => page.evaluate((i) => JSON.parse(localStorage.getItem('gm-active-session')).exercises[0].sets[i], si);

module.exports = [
  {
    name: 'clavier : chiffres, virgule, effacer, − / +, Suivant puis OK qui le referme',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, BENCH, [{ type: 'normal', weight: 0, reps: 0 }, { type: 'normal', weight: 0, reps: 0 }]);

      await input(page, 0, 'weight').click();
      assert.ok(await padShown(page), 'clavier ouvert au toucher du champ');
      assert.strictEqual(await input(page, 0, 'weight').getAttribute('inputmode'), 'none', 'clavier du téléphone fermé');
      await h.shot('clavier-appli');

      await tap(page, '6', '2', 'sep', '5', '5', 'back');
      assert.strictEqual(await input(page, 0, 'weight').inputValue(), '62,5');
      await tap(page, 'plus');
      assert.strictEqual(await input(page, 0, 'weight').inputValue(), '65');
      await tap(page, 'minus', 'minus');
      assert.strictEqual(await input(page, 0, 'weight').inputValue(), '60');
      await settle(page, 400);
      assert.strictEqual((await draftSet(page, 0)).weight, 60);

      // Suivant : répétitions (sans virgule), puis la série suivante
      await tap(page, 'next');
      assert.strictEqual(await active(page), 'reps0');
      assert.strictEqual(await page.locator('.numpad [data-key="sep"]').isDisabled(), true);
      await tap(page, '8', 'plus');
      assert.strictEqual(await input(page, 0, 'reps').inputValue(), '9');
      await tap(page, 'next');
      assert.strictEqual(await active(page), 'weight1');
      await tap(page, 'next');
      assert.strictEqual(await active(page), 'reps1');
      assert.strictEqual((await page.locator('.numpad [data-key="next"]').innerText()).trim().toUpperCase(), 'OK');

      // « − » sur un champ vide part de la valeur proposée en gris (9 répétitions)
      await tap(page, 'minus');
      assert.strictEqual(await input(page, 1, 'reps').inputValue(), '8');

      await tap(page, 'next');
      await settle(page);
      assert.strictEqual(await padShown(page), false, 'OK sur le dernier champ referme le clavier');

      // Masquer
      await input(page, 0, 'reps').click();
      assert.ok(await padShown(page));
      await tap(page, 'hide');
      await settle(page);
      assert.strictEqual(await padShown(page), false);
    },
  },

  {
    name: 'clavier : durée tapée chiffre par chiffre, + de 5 s',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, PLANK, [{ type: 'normal', weight: 0, reps: 0 }]);
      await input(page, 0, 'duration').click();
      await tap(page, '1', '3', '0');
      assert.strictEqual(await input(page, 0, 'duration').inputValue(), '1:30');
      await tap(page, 'plus');
      assert.strictEqual(await input(page, 0, 'duration').inputValue(), '1:35');
      await settle(page, 400);
      assert.strictEqual((await draftSet(page, 0)).duration, 95);
    },
  },

  {
    name: 'clavier : réglage coupé, retour au clavier du téléphone',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.click('[data-action="open-settings"]');
      await page.waitForSelector('.settings-page');
      assert.strictEqual(await page.locator('[data-setting="customKeypad"]').isChecked(), true, 'actif par défaut');
      await page.click('label.settings-row--toggle:has([data-setting="customKeypad"])');
      await settle(page, 300);
      assert.strictEqual((await h.dbCall('dbGetProfile')).settings.customKeypad, false);

      await h.goto('entrainement');
      await startSession(h, BENCH, [{ type: 'normal', weight: 0, reps: 0 }]);
      assert.strictEqual(await input(page, 0, 'weight').getAttribute('inputmode'), 'decimal');
      await input(page, 0, 'weight').click();
      await settle(page);
      assert.strictEqual(await padShown(page), false);
    },
  },
];
