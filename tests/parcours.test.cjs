/**
 * parcours.test.cjs — Parcours de bout en bout : les cinq onglets, puis
 * création d'une routine, séance, validation d'une série, fin de séance et
 * présence dans l'historique.
 */
const assert = require('node:assert');

module.exports = [
  {
    name: 'les cinq onglets s\'affichent',
    async run(h) {
      for (const route of ['profil', 'historique', 'entrainement', 'exercices', 'mesurer']) {
        await h.goto(route);
        const active = await h.page.locator('.bottom-nav__item.active').getAttribute('data-route');
        assert.strictEqual(active, route, `onglet actif attendu : ${route}`);
      }
      await h.goto('exercices');
      await h.page.waitForSelector('.exercise-item');
      assert.ok((await h.page.locator('.exercise-item').count()) > 50, 'le catalogue d\'exercices est chargé');
    },
  },

  {
    name: 'routine → séance → historique',
    async run(h) {
      const { page } = h;

      // Routine avec un exercice
      await h.goto('entrainement');
      await page.click('[data-action="new-routine"]');
      await page.fill('#wk-name-input', 'Routine de test');
      await page.click('[data-action="open-picker"]');
      await page.waitForSelector('#modal-overlay .exercise-item');
      await page.locator('#modal-overlay .exercise-item').first().click();
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-card');

      // Séance : une série 60 kg × 8, cochée
      await page.locator('.routine-card').first().click();
      await page.click('[data-action="start-routine"]');
      await page.waitForSelector('#session-overlay .session-set-row');
      const row = page.locator('#session-overlay .session-set-row').first();
      await row.locator('input[data-field="weight"]').fill('60');
      await row.locator('input[data-field="reps"]').fill('8');
      await page.locator('#session-overlay [data-action="toggle-set"]').first().click();

      // Fin de séance : « Terminer » demande confirmation (toutes les séries
      // sont cochées : simple dialogue Terminer / Continuer), puis résumé.
      await page.click('#session-overlay [data-action="finish"]');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual((await h.dbCall('dbGetAllSessions')).length, 0, 'rien n\'est écrit avant la confirmation');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.session-summary');
      await page.click('[data-action="close-summary"]');

      const sessions = await h.dbCall('dbGetAllSessions');
      assert.strictEqual(sessions.length, 1, 'une séance enregistrée');
      assert.strictEqual(sessions[0].totalVolume, 480, 'volume = 60 × 8');
      assert.strictEqual(sessions[0].prCount, 1, 'première série = record');
      assert.strictEqual(h.dialogs.length, 0, 'aucun confirm() natif');
      assert.strictEqual(
        await page.evaluate(() => localStorage.getItem('gm-active-session')),
        null,
        'le brouillon est effacé après enregistrement'
      );

      // Historique
      await h.goto('historique');
      await page.waitForSelector('.hist-card');
      assert.strictEqual(await page.locator('.hist-card').count(), 1);
      assert.match(await page.locator('.hist-card__name').first().innerText(), /Routine de test/);
    },
  },
];
