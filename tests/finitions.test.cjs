/**
 * finitions.test.cjs — Réglages qui n'avaient pas de bouton (repos
 * automatique, premier jour de la semaine, exports CSV) et éditeur d'une
 * séance passée selon la catégorie de l'exercice (durée, distance, lest).
 */
const assert = require('node:assert');

const PLANK   = 'ex_plank_duration';
const BIKE    = 'ex_stationary_bike_cardio';
const BENCH   = 'ex_bench_press_barbell';

const set = (weight, reps, extra = {}) => ({
  type: 'normal', weight, reps, completed: true, isPR: false, ...extra,
});

function makeSession(id, day, exercises) {
  const startTime = new Date(2026, 0, day, 18, 0, 0).getTime();
  return {
    id, routineId: null, name: `Séance ${id}`, startTime, endTime: startTime + 3600_000,
    duration: 3600, exercises, totalVolume: 0, prCount: 0, createdAt: startTime,
  };
}

const exo = (exerciseId, sets) => ({ exerciseId, exerciseName: exerciseId, sets, note: '', bestSet: null });

async function openSettings(h) {
  await h.goto('profil');
  await h.page.click('[data-action="open-settings"]');
  await h.page.waitForSelector('.settings-page');
}

const profile = (h) => h.dbCall('dbGetProfile');

module.exports = [
  {
    name: 'réglages : repos automatique, premier jour de la semaine, exports CSV',
    async run(h) {
      const { page } = h;
      await openSettings(h);

      // Repos automatique : coché par défaut, décoché → enregistré dans restTimer
      const auto = page.locator('[data-setting="restAutoStart"]');
      assert.strictEqual(await auto.isChecked(), true);
      await page.click('label.settings-row--toggle:has([data-setting="restAutoStart"])');
      await page.waitForTimeout(300);
      let p = await profile(h);
      assert.strictEqual(p.settings.restTimer.autoStart, false);
      assert.strictEqual(p.settings.restTimer.defaultSeconds, 90, 'le reste du minuteur est gardé');

      // Premier jour : dimanche → calendrier de l'historique qui commence le dimanche
      assert.strictEqual(await page.inputValue('#setting-firstDayOfWeek'), '1');
      await page.selectOption('#setting-firstDayOfWeek', '0');
      await page.waitForTimeout(300);
      p = await profile(h);
      assert.strictEqual(p.settings.firstDayOfWeek, 0);

      // Exports CSV : aucune séance ni mesure → message, pas de fichier
      await page.click('[data-action="export-csv"]');
      await page.waitForSelector('.toast');
      assert.match(await page.locator('.toast').last().innerText(), /Aucune séance à exporter/);
      await page.click('[data-action="export-measures-csv"]');
      await page.waitForFunction(() => [...document.querySelectorAll('.toast')]
        .some((t) => /Aucune mesure à exporter/.test(t.textContent)));

      // Une séance → un fichier téléchargé
      await h.dbCall('dbPutSession', makeSession('s1', 5, [exo(BENCH, [set(60, 8)])]));
      const [file] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="export-csv"]')]);
      assert.match(file.suggestedFilename(), /^gros-monsieur-seances-\d{4}-\d{2}-\d{2}\.csv$/);

      await h.goto('historique');
      await page.click('.hist-switch__btn[data-mode="calendar"]');
      await page.waitForSelector('.hist-cal__weekday');
      const first = (await page.locator('.hist-cal__weekday').first().innerText()).toLowerCase();
      assert.match(first, /^dim/, `le calendrier commence le dimanche (${first})`);
    },
  },

  {
    name: 'éditeur d\'une séance passée : colonnes selon la catégorie (durée, distance)',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('s1', 5, [
        exo(PLANK, [set(0, 0, { duration: 45 })]),
        exo(BIKE,  [set(0, 0, { distance: 5, duration: 1500 })]),
      ]));
      await page.evaluate(async () => (await import('./js/utils/stats.js')).recomputeDerived());
      await h.goto('historique');
      await page.click('.hist-card[data-session-id="s1"]');
      await page.waitForSelector('#hist-edit-btn');

      // Détail : séries écrites selon la catégorie
      assert.deepStrictEqual(await page.locator('.hist-set-row__value').allInnerTexts(), ['0:45', '5 km en 25:00']);

      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      const heads = await page.locator('.hist-edit-sets__head').allInnerTexts();
      assert.match(heads[0], /DURÉE/i);
      assert.doesNotMatch(heads[0], /KG|RÉPS/i, 'gainage : ni poids ni répétitions');
      assert.match(heads[1], /KM[\s\S]*DURÉE/i);

      const field = (f, ex, si = 0) => `.hist-edit-page [data-field="${f}"][data-ex="${ex}"][data-si="${si}"]`;
      assert.strictEqual(await page.inputValue(field('duration', 0)), '0:45');
      assert.strictEqual(await page.inputValue(field('distance', 1)), '5');
      assert.strictEqual(await page.inputValue(field('duration', 1)), '25:00');

      // Durée tapée chiffre par chiffre, comme à l'écran de séance (« 130 » → 1:30)
      await page.fill(field('duration', 0), '');
      await page.type(field('duration', 0), '130');
      assert.strictEqual(await page.inputValue(field('duration', 0)), '1:30');
      await page.fill(field('distance', 1), '7.5');

      // Série ajoutée : valeurs de la précédente, durée comprise
      await page.click('.hist-edit-page [data-edit="add-set"][data-ex="0"]');
      assert.strictEqual(await page.inputValue(field('duration', 0, 1)), '1:30');

      await page.click('.hist-edit__save');
      await page.waitForSelector('#hist-edit-btn');
      const s1 = await h.dbCall('dbGet', 'sessions', 's1');
      assert.deepStrictEqual(s1.exercises[0].sets.map((s) => s.duration), [90, 90]);
      assert.strictEqual(s1.exercises[1].sets[0].distance, 7.5);
      assert.strictEqual(s1.exercises[1].sets[0].duration, 1500);
      assert.ok(!('distance' in s1.exercises[0].sets[0]), 'pas de distance à 0 écrite pour le gainage');
    },
  },
];
