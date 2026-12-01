/**
 * telephone-defauts.test.cjs — Défauts relevés sur téléphone (OnePlus 5,
 * 01/12/2026) et corrigés : répétitions entières, clavier « Suivant / OK »,
 * séparateur décimal de la langue, retour qui ferme la recherche d'exercices.
 */
const assert = require('node:assert');

/** Démarre une séance éphémère (2 séries de squat) sans passer par l'interface. */
async function startSession(page) {
  await page.evaluate(() => {
    document.getElementById('app').dispatchEvent(new CustomEvent('start-session', {
      detail: { routine: { name: 'Test', exercises: [{
        exerciseId: 'ex_squat_barbell',
        sets: [{ type: 'normal', weight: 0, reps: 0 }, { type: 'normal', weight: 0, reps: 0 }],
      }] } },
    }));
  });
  await page.waitForSelector('#session-overlay .session-set-row input[data-field="reps"]');
}

const input = (page, si, field) =>
  page.locator(`#session-overlay input[data-field="${field}"][data-si="${si}"]`).first();

module.exports = [
  {
    name: 'séance : répétitions entières, virgule décimale, Entrée passe au champ suivant puis ferme',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(page);

      // Répétitions : aucun séparateur décimal accepté
      await input(page, 0, 'reps').fill('8.4');
      assert.strictEqual(await input(page, 0, 'reps').inputValue(), '84');
      // Poids : un seul séparateur, valeur décimale enregistrée
      await input(page, 0, 'weight').fill('62,5,3');
      assert.strictEqual(await input(page, 0, 'weight').inputValue(), '62,53');
      await input(page, 0, 'weight').fill('62,5');
      await page.waitForTimeout(500); // brouillon enregistré en différé (300 ms)
      const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('gm-active-session')));
      assert.strictEqual(draft.exercises[0].sets[0].weight, 62.5);

      // Entrée : poids → répétitions → série suivante ; dernier champ → clavier fermé
      await input(page, 0, 'weight').focus();
      await page.keyboard.press('Enter');
      assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.field + document.activeElement.dataset.si), 'reps0');
      await page.keyboard.press('Enter');
      assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.field + document.activeElement.dataset.si), 'weight1');
      await input(page, 1, 'reps').focus();
      assert.strictEqual(await input(page, 1, 'reps').getAttribute('enterkeyhint'), 'done');
      await page.keyboard.press('Enter');
      assert.ok(await page.evaluate(() => !document.activeElement.classList.contains('session-set-row__input')),
        'le dernier champ ne saute pas sur la note de l\'exercice suivant');
    },
  },

  {
    name: 'exercices : le bouton retour ferme la recherche sans quitter l\'onglet',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await page.click('#ex-btn-search');
      await page.fill('#ex-search-input', 'squat');
      await page.goBack();
      await page.waitForFunction(() => !document.getElementById('ex-search-bar').classList.contains('search-bar--open'));
      assert.match(await page.evaluate(() => location.hash), /^#exercices/);
      assert.strictEqual(await page.inputValue('#ex-search-input'), '');
    },
  },
];
