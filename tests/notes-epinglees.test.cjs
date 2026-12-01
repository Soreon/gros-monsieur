/**
 * notes-epinglees.test.cjs — Notes épinglées (parité Strong, « Pin note ») :
 * la note de la fiche d'un exercice s'affiche et se modifie à chaque séance
 * où il figure ; « Épingler une note » / « Désépingler la note » depuis le
 * menu de l'exercice.
 */
const assert = require('node:assert');

const BENCH = 'ex_bench_press_barbell';
const SQUAT = 'ex_squat_barbell';

const settle = (page, ms = 250) => page.waitForTimeout(ms);

async function startSession(h, routine) {
  await h.page.evaluate((r) => {
    document.getElementById('app').dispatchEvent(new CustomEvent('start-session', { bubbles: true, detail: { routine: r } }));
  }, routine);
  await h.page.waitForSelector('#session-overlay.visible [data-action="finish"]');
  await settle(h.page, 450);
}

async function menu(page, exIdx, label) {
  await page.click(`#session-ex-${exIdx} [data-action="open-ex-menu"]`);
  await page.waitForSelector('#modal-overlay .dialog__choice');
  await page.click(`#modal-overlay .dialog__choice:has-text("${label}")`);
  await settle(page, 400);
}

const routine = (ids) => ({
  name: 'Test', exercises: ids.map((exerciseId) => ({ exerciseId, note: '', sets: [{ type: 'normal', weight: 0, reps: 0 }] })),
});

const pinned = (page, exIdx) => page.locator(`#session-ex-${exIdx} [data-action="pinned-input"]`);
const exerciseNote = async (h, id) => (await h.dbCall('dbGet', 'exercises', id))?.note;

module.exports = [
  {
    name: 'note épinglée : affichée à chaque séance, modifiable, reprise par les autres blocs du même exercice',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await page.evaluate(async (id) => {
        const { updateExerciseExtras } = await import('./js/pages/exercice-form.js');
        await updateExerciseExtras(id, { note: 'Prise serrée, banc cran 3' });
      }, BENCH);

      await startSession(h, routine([BENCH, SQUAT, BENCH]));
      assert.strictEqual(await pinned(page, 0).inputValue(), 'Prise serrée, banc cran 3');
      assert.strictEqual(await pinned(page, 1).count(), 0, 'pas de note épinglée pour le squat');
      await h.shot('note-epinglee-seance');

      await pinned(page, 0).fill('Prise serrée, banc cran 4');
      assert.strictEqual(await pinned(page, 2).inputValue(), 'Prise serrée, banc cran 4', 'second bloc du même exercice');
      await page.locator(`#session-ex-0 .session-exercise__note`).focus();   // sortie du champ → enregistrée
      await settle(page, 300);
      assert.strictEqual(await exerciseNote(h, BENCH), 'Prise serrée, banc cran 4');
    },
  },

  {
    name: 'épingler la note de séance, la retrouver à la séance suivante, puis la désépingler',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, routine([SQUAT]));

      // La note de séance devient la note épinglée de l'exercice
      await page.fill('#session-ex-0 .session-exercise__note', 'Talonnettes, pieds écartés');
      await menu(page, 0, 'Épingler une note');
      assert.strictEqual(await pinned(page, 0).inputValue(), 'Talonnettes, pieds écartés');
      assert.strictEqual(await page.inputValue('#session-ex-0 .session-exercise__note'), '', 'note de séance vidée');
      assert.strictEqual(await exerciseNote(h, SQUAT), 'Talonnettes, pieds écartés');

      // Séance suivante : la note est là
      await page.click('#session-overlay [data-action="cancel-session"]');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await settle(page, 500);
      await startSession(h, routine([SQUAT]));
      assert.strictEqual(await pinned(page, 0).inputValue(), 'Talonnettes, pieds écartés');

      // Désépinglée : plus sur l'exercice, gardée pour cette séance
      await menu(page, 0, 'Désépingler la note');
      assert.strictEqual(await pinned(page, 0).count(), 0);
      assert.strictEqual(await page.inputValue('#session-ex-0 .session-exercise__note'), 'Talonnettes, pieds écartés');
      assert.strictEqual(await exerciseNote(h, SQUAT), undefined);

      // Épingler sans note de séance : un champ vide s'ouvre, prêt à écrire
      await page.fill('#session-ex-0 .session-exercise__note', '');
      await menu(page, 0, 'Épingler une note');
      assert.strictEqual(await pinned(page, 0).count(), 1);
      assert.ok(await pinned(page, 0).evaluate((el) => el === document.activeElement), 'champ prêt à la saisie');
    },
  },
];
