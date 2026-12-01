/**
 * rpe.test.cjs — RPE par série (parité Strong) : noté depuis le menu de la
 * série pendant la séance (« @8 » sous la lettre), enregistré, affiché dans
 * l'historique, modifiable dans l'éditeur, lu à l'import Strong et écrit à
 * l'export CSV.
 */
const assert = require('node:assert');

const BENCH = 'ex_bench_press_barbell';
const settle = (page, ms = 250) => page.waitForTimeout(ms);

async function startSession(h) {
  await h.page.evaluate((id) => {
    document.getElementById('app').dispatchEvent(new CustomEvent('start-session', {
      bubbles: true,
      detail: { routine: { name: 'RPE', exercises: [{ exerciseId: id, note: '', sets: [
        { type: 'normal', weight: 100, reps: 5 }, { type: 'normal', weight: 100, reps: 5 }] }] } },
    }));
  }, BENCH);
  await h.page.waitForSelector('#session-overlay.visible [data-action="finish"]');
  await settle(h.page, 450);
}

const typeBtn = (page, n) => page.locator('#session-sets-0 .session-set-row__type').nth(n);

module.exports = [
  {
    name: 'RPE : noté pendant la séance, enregistré, affiché et modifiable dans l\'historique',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await page.evaluate(async () => (await import('./js/db.js'))
        .dbUpdateProfile((p) => { p.settings.manageIncompleteSets = 'keep'; }));
      await startSession(h);

      await typeBtn(page, 0).click();
      await page.click('.set-type-menu [data-menu="rpe"]');
      await page.waitForSelector('.rpe-picker');
      await h.shot('rpe-choix');
      await page.click('.rpe-picker [data-rpe="8.5"]');
      await settle(page);
      assert.strictEqual((await typeBtn(page, 0).innerText()).replace(/\s+/g, ' ').trim(), '1 @8,5');

      // Le menu annonce la valeur, « Effacer » la retire
      await typeBtn(page, 1).click();
      await page.click('.set-type-menu [data-menu="rpe"]');
      await page.click('.rpe-picker [data-rpe="9"]');
      await settle(page);
      await typeBtn(page, 1).click();
      assert.match(await page.locator('.set-type-menu [data-menu="rpe"]').innerText(), /RPE : 9/);
      await page.click('.set-type-menu [data-menu="rpe"]');
      await page.click('.rpe-picker .rpe-picker__clear');
      await settle(page);
      assert.strictEqual((await typeBtn(page, 1).innerText()).trim(), '2');

      const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('gm-active-session')));
      assert.deepStrictEqual(draft.exercises[0].sets.map((s) => s.rpe ?? null), [8.5, null]);

      // Fin de séance : RPE enregistré, affiché dans le détail de l'historique
      for (const n of [0, 1]) await page.locator('#session-sets-0 [data-action="toggle-set"]').nth(n).click();
      await page.click('#session-overlay [data-action="finish"]');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.session-summary');
      const [session] = await h.dbCall('dbGetAllSessions');
      assert.strictEqual(session.exercises[0].sets[0].rpe, 8.5);
      await page.click('[data-action="close-summary"]');
      await settle(page, 500);

      await h.goto('historique');
      await page.click(`.hist-card[data-session-id="${session.id}"]`);
      await page.waitForSelector('#hist-edit-btn');
      assert.deepStrictEqual(await page.locator('.hist-set-row__value').allInnerTexts(),
        ['100 kg × 5 @8,5', '100 kg × 5']);

      // Éditeur : RPE de la 2e série ajouté
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      await page.click('.hist-edit-page [data-edit="set-type"][data-ex="0"][data-si="1"]');
      await page.click('.set-type-menu [data-menu="rpe"]');
      await page.click('.rpe-picker [data-rpe="10"]');
      await page.click('.hist-edit__save');
      await page.waitForSelector('#hist-edit-btn');
      const saved = await h.dbCall('dbGet', 'sessions', session.id);
      assert.deepStrictEqual(saved.exercises[0].sets.map((s) => s.rpe ?? null), [8.5, 10]);
    },
  },

  {
    name: 'RPE : écrit à l\'export CSV (format Strong) et relu à l\'import',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      const start = new Date(2026, 0, 5, 18).getTime();
      const result = await page.evaluate(async ([id, start]) => {
        const { buildStrongCsv } = await import('./js/utils/export.js');
        const { parseStrongCsv } = await import('./js/utils/strong-import.js');
        const session = {
          id: 's1', name: 'Push', startTime: start, endTime: start + 3600_000, duration: 3600,
          exercises: [{ exerciseId: id, exerciseName: 'Bench', note: '', sets: [
            { type: 'normal', weight: 100, reps: 5, rpe: 8.5, completed: true },
            { type: 'normal', weight: 100, reps: 5, completed: true },
          ] }],
        };
        const { text } = buildStrongCsv([session], []);
        const parsed = parseStrongCsv(text);
        return { line: text.split('\n')[1], parsed: JSON.stringify(parsed) };
      }, [BENCH, start]);
      const cells = result.line.split(';');
      assert.strictEqual(cells[8], '8.5', `colonne RPE : ${result.line}`);
      assert.match(result.parsed, /"rpe":8\.5/, 'RPE relu par l\'import');
    },
  },
];
