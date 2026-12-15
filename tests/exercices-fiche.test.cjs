/**
 * exercices-fiche.test.cjs — Fiche d'un exercice à onglets, liste filtrable et
 * catalogue étendu (parité avec Strong).
 *
 * Les séances sont écrites directement en base, puis recomputeDerived() pose
 * les marques de record et les compteurs, comme le fait l'appli.
 *
 * Jeu de séances du développé couché (seedRecords) :
 *   r1, J-200 : 40×10 (1RM 53,5 · vol. 400), 80×8 (101,5 · 640), 80×6 (96 · 480)
 *   r2, J-100 : 90×3 (99 · 270), 85×8 (107,5 · 680), 60×5 non validée
 *   r3, J-3   : 85×7 (105 · 595), 100×1 (100 · 100)
 * Aucune série d'échauffement : les attendus ne dépendent pas de la règle qui
 * les compte ou non.
 */
const assert = require('node:assert');

const BENCH = 'ex_bench_press_barbell';
const SQUAT = 'ex_squat_barbell';
const PULLUP = 'ex_pullup';

const hash = (page) => page.evaluate(() => location.hash);

/** Capture prise une fois les animations d'ouverture terminées. */
async function shot(h, name) {
  await h.page.waitForTimeout(450);
  return h.shot(name);
}

async function setTheme(page, theme) {
  await page.evaluate(async (th) => (await import('./js/theme.js')).setTheme(th), theme);
}

/** Midi, il y a `n` jours (heure locale). */
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(12, 0, 0, 0);
  return d.getTime();
}

function makeSession(id, startTime, exercises, extra = {}) {
  return {
    id, routineId: null, name: `Séance ${id}`, startTime,
    endTime: startTime + 3600_000, duration: 3600, exercises,
    totalVolume: 0, prCount: 0, createdAt: startTime, ...extra,
  };
}

const set = (weight, reps, extra = {}) => ({
  type: 'normal', weight, reps, completed: true, isPR: false, ...extra,
});

const block = (exerciseId, exerciseName, sets, extra = {}) => ({
  exerciseId, exerciseName, sets, note: '', bestSet: null, ...extra,
});

const recompute = (page) =>
  page.evaluate(async () => (await import('./js/utils/stats.js')).recomputeDerived());

async function seedRecords(h) {
  await h.dbCall('dbPutSession', makeSession('r1', daysAgo(200), [
    block(BENCH, 'Bench Press (Barre)', [set(40, 10), set(80, 8), set(80, 6)]),
  ], { name: 'Push A' }));
  await h.dbCall('dbPutSession', makeSession('r2', daysAgo(100), [
    block(BENCH, 'Bench Press (Barre)', [
      set(90, 3),
      { type: 'timer', duration: 90, completed: true, weight: 0, reps: 0, isPR: false },
      set(85, 8),
      set(60, 5, { completed: false }),
    ]),
  ], { name: 'Push B' }));
  await h.dbCall('dbPutSession', makeSession('r3', daysAgo(3), [
    block(BENCH, 'Bench Press (Barre)', [set(85, 7), set(100, 1)]),
  ], { name: 'Push A' }));
  await recompute(h.page);
}

async function gotoFiche(h, id) {
  await h.goto('exercices/' + encodeURIComponent(id));
  await h.page.waitForSelector('#ex-fiche');
}

async function showTab(page, tab) {
  await page.click(`#ex-tab-${tab}`);
  await page.waitForSelector(`#ex-fiche[data-tab="${tab}"]`);
}

const record = (page, id) =>
  page.locator(`[data-record="${id}"] .ex-record__value`).innerText();

/** Largeur et hauteur minimales des éléments visibles qui correspondent au sélecteur. */
async function minSize(page, selector) {
  return page.evaluate((sel) => {
    const boxes = [...document.querySelectorAll(sel)]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    const round = (v) => Math.round(v * 10) / 10;
    return {
      count: boxes.length,
      width: round(Math.min(...boxes.map((r) => r.width))),
      height: round(Math.min(...boxes.map((r) => r.height))),
    };
  }, selector);
}

const noOverflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

module.exports = [
  // ── Records ────────────────────────────────────────────────────────────────

  {
    name: 'records : types, historique des records, tableau 1 à 12 RM et totaux exacts',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await seedRecords(h);

      // Le calcul (fonction pure)
      const stats = await page.evaluate(async (id) => {
        const { computeExerciseStats, predictRepMax } = await import('./js/pages/exercice-fiche.js');
        const db = await import('./js/db.js');
        const s = computeExerciseStats(id, await db.dbGetAllSessions());
        const mark = (m) => (m ? [m.sessionId, m.value, m.weight, m.reps] : null);

        // À charge égale, la série la plus longue détient le record de poids,
        // sans compter pour un record battu ; deux blocs du même exercice dans
        // une séance sont réunis.
        const tie = computeExerciseStats('x', [
          { id: 'a', startTime: 1, exercises: [{ exerciseId: 'x', sets: [{ type: 'normal', weight: 100, reps: 1, completed: true }] }] },
          { id: 'b', startTime: 2, exercises: [
            { exerciseId: 'x', sets: [{ type: 'normal', weight: 100, reps: 3, completed: true }] },
            { exerciseId: 'y', sets: [{ type: 'normal', weight: 500, reps: 1, completed: true }] },
            { exerciseId: 'x', sets: [{ type: 'normal', weight: 60, reps: 0, completed: true }, null] },
          ] },
          { id: 'c', startTime: 3, exercises: [{ exerciseId: 'x', sets: [{ type: 'normal', weight: 120, reps: 2, completed: false }] }] },
        ]);

        return {
          records: Object.fromEntries(Object.entries(s.records).map(([k, m]) => [k, mark(m)])),
          history: Object.fromEntries(Object.entries(s.recordHistory).map(([k, list]) => [k, list.map((m) => [m.sessionId, m.value])])),
          best: s.repMaxes.map((r) => (r.best ? `${r.best.weight}x${r.best.reps}@${r.best.sessionId}` : null)),
          predicted: s.repMaxes.map((r) => r.predicted),
          totals: s.totals,
          series: Object.fromEntries(Object.entries(s.series).map(([k, pts]) => [k, pts.map((p) => p.y)])),
          entries: s.entries.map((e) => e.session.id),
          tie: {
            weight: mark(tie.records.weight),
            weightHistory: tie.recordHistory.weight.map((m) => [m.sessionId, m.value]),
            sessions: tie.totals.sessions,
            sets: tie.totals.sets,
          },
          none: computeExerciseStats('absent', null).entries.length,
          inverse: [predictRepMax(0, 5), predictRepMax(100, 0), predictRepMax(100, 1)],
        };
      }, BENCH);

      assert.deepStrictEqual(stats.entries, ['r1', 'r2', 'r3']);
      assert.deepStrictEqual(stats.records, {
        e1rm:     ['r2', 107.5, 85, 8],
        weight:   ['r3', 100, 100, 1],
        volume:   ['r2', 680, 85, 8],
        reps:     ['r1', 10, 40, 10],
        duration: null,
        distance: null,
      });
      // Une séance qui bat le record plusieurs fois n'apparaît qu'une fois
      assert.deepStrictEqual(stats.history, {
        e1rm:     [['r1', 101.5], ['r2', 107.5]],
        weight:   [['r1', 80], ['r2', 90], ['r3', 100]],
        volume:   [['r1', 640], ['r2', 680]],
        reps:     [['r1', 10]],
        duration: [],
        distance: [],
      });
      assert.deepStrictEqual(stats.best, [
        '100x1@r3', '90x3@r2', '90x3@r2',
        '85x8@r2', '85x8@r2', '85x8@r2', '85x8@r2', '85x8@r2',
        '40x10@r1', '40x10@r1', null, null,
      ]);
      assert.deepStrictEqual(stats.predicted, [107.5, 101, 97.5, 95, 92, 89.5, 87, 85, 82.5, 80.5, 78.5, 77]);
      assert.deepStrictEqual(stats.totals, { sessions: 3, sets: 7, reps: 43, volume: 3165, duration: 0, distance: 0 });
      assert.deepStrictEqual(stats.series, {
        e1rm: [101.5, 107.5, 105], weight: [80, 90, 100], volume: [1520, 950, 695],
        reps: [10, 8, 7], duration: [], distance: [],
      });
      assert.deepStrictEqual(stats.tie, {
        weight: ['b', 100, 100, 3], weightHistory: [['a', 100]], sessions: 2, sets: 2,
      });
      assert.strictEqual(stats.none, 0);
      assert.deepStrictEqual(stats.inverse, [0, 0, 100]);

      // L'onglet Records
      await gotoFiche(h, BENCH);
      await showTab(page, 'records');
      assert.strictEqual(await record(page, 'e1rm'), '107,5 kg');
      assert.strictEqual(await record(page, 'heaviest'), '100 kg');
      assert.strictEqual(await record(page, 'volume'), '680 kg');
      assert.strictEqual(await record(page, 'reps'), '10 réps');
      assert.strictEqual(await page.locator('[data-record="duration"]').count(), 0);

      // Historique des records, un type à la fois, le plus récent d'abord
      const values = () => page.locator('.ex-rec-row__value').allInnerTexts();
      const pickType = (label) => page.locator('[data-action="fiche-rec-type"]', { hasText: label }).click();
      assert.deepStrictEqual(
        await page.locator('[data-action="fiche-rec-type"]').allInnerTexts(),
        ['1RM', 'Poids', 'Volume', 'Réps']
      );
      assert.deepStrictEqual(await values(), ['107,5 kg', '101,5 kg']);
      assert.deepStrictEqual(await page.locator('.ex-rec-row__detail').allInnerTexts(), ['85 kg × 8', '80 kg × 8']);
      await pickType('Poids');
      assert.deepStrictEqual(await values(), ['100 kg', '90 kg', '80 kg']);
      assert.strictEqual(
        await page.locator('[data-action="fiche-rec-type"][aria-pressed="true"]').innerText(),
        'Poids'
      );
      await pickType('Volume');
      assert.deepStrictEqual(await values(), ['680 kg', '640 kg']);
      await pickType('Réps');
      assert.deepStrictEqual(await values(), ['10 réps']);
      const dates = await page.locator('.ex-rec-row__date').allInnerTexts();
      assert.match(dates[0], /^\d{2}\/\d{2}\/\d{4}$/);

      // Tableau 1 à 12 répétitions
      assert.strictEqual(await page.locator('#ex-fiche-rm tr[data-rm]').count(), 12);
      assert.deepStrictEqual(
        await page.locator('#ex-fiche-rm tr[data-rm] td:nth-of-type(1)').evaluateAll((cells) =>
          cells.map((c) => (c.querySelector('.ex-rm__best') ?? c).textContent.trim())),
        [
          '100 kg (×1)', '90 kg (×3)', '90 kg (×3)',
          '85 kg (×8)', '85 kg (×8)', '85 kg (×8)', '85 kg (×8)', '85 kg (×8)',
          '40 kg (×10)', '40 kg (×10)', '—', '—',
        ]
      );
      assert.deepStrictEqual(
        await page.locator('#ex-fiche-rm tr[data-rm] td.ex-rm__num').allInnerTexts(),
        ['107,5 kg', '101 kg', '97,5 kg', '95 kg', '92 kg', '89,5 kg', '87 kg', '85 kg', '82,5 kg', '80,5 kg', '78,5 kg', '77 kg']
      );
      assert.strictEqual(await page.locator('#ex-fiche-rm tr[data-rm="1"] .ex-rm__date').count(), 1, 'date de la performance');

      // Totaux
      assert.strictEqual(await record(page, 'sessions'), '3');
      assert.strictEqual(await record(page, 'sets'), '7');
      assert.strictEqual(await record(page, 'total-reps'), '43');
      assert.match(await record(page, 'total-volume'), /^3\s165 kg$/);
      assert.strictEqual(await record(page, 'last'), 'Il y a 3 jours');

      const targets = await minSize(page, '#ex-fiche button');
      assert.ok(targets.height >= 44 && targets.width >= 44, JSON.stringify(targets));
      assert.strictEqual(await noOverflow(page), true, 'pas de débordement horizontal');

      await page.evaluate(() => { document.getElementById('page-container').scrollTop = 560; });
      await shot(h, 'fiche-records-tableau-sombre');
      await setTheme(page, 'light');
      await shot(h, 'fiche-records-tableau-clair');
      await page.evaluate(() => { document.getElementById('page-container').scrollTop = 99999; });
      await shot(h, 'fiche-records-totaux-clair');
    },
  },

  // ── Graphiques ─────────────────────────────────────────────────────────────

  {
    name: 'graphiques : une courbe par mesure, filtrée par période',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await seedRecords(h);
      await gotoFiche(h, BENCH);
      await showTab(page, 'charts');

      const charts = () => page.locator('.ex-chart').evaluateAll((els) => els.map((e) => e.dataset.chart));
      const circles = (type) => page.locator(`[data-chart="${type}"] svg circle`).count();
      const pickPeriod = (label) => page.locator('[data-action="fiche-period"]', { hasText: label }).click();

      assert.deepStrictEqual(
        await page.locator('[data-action="fiche-period"]').allInnerTexts(),
        ['3 mois', '6 mois', '1 an', 'Tout']
      );
      assert.strictEqual(await page.locator('[data-action="fiche-period"][aria-pressed="true"]').innerText(), 'Tout');
      assert.deepStrictEqual(await charts(), ['e1rm', 'weight', 'volume', 'reps']);
      for (const type of ['e1rm', 'weight', 'volume', 'reps']) assert.strictEqual(await circles(type), 3, type);

      assert.match(
        await page.locator('[data-chart="e1rm"] svg').getAttribute('aria-label'),
        /^Meilleure série \(1RM estimé\) sur 3 séances : de 101,5 kg à 105 kg$/
      );
      assert.match(
        await page.locator('[data-chart="volume"] svg').getAttribute('aria-label'),
        /^Volume de la séance sur 3 séances : de 1\s520 kg à 695 kg$/
      );
      assert.match(
        await page.locator('[data-chart="reps"] svg').getAttribute('aria-label'),
        /de 10 réps à 7 réps$/
      );
      const labels = await page.locator('[data-chart="weight"] svg text').allTextContents();
      assert.ok(labels.includes('100 kg'), 'valeur du dernier point : ' + labels.join(' | '));

      // 6 mois : J-100 et J-3 ; 3 mois : une seule séance, pas de courbe
      await pickPeriod('6 mois');
      assert.strictEqual(await circles('e1rm'), 2);
      assert.match(await page.locator('[data-chart="e1rm"] svg').getAttribute('aria-label'), /sur 2 séances : de 107,5 kg à 105 kg/);
      assert.strictEqual(await page.evaluate(() => document.activeElement?.dataset.value), '6m', 'le focus suit le choix');
      await shot(h, 'fiche-graphiques-6-mois-sombre');

      await pickPeriod('3 mois');
      assert.deepStrictEqual(await charts(), []);
      assert.strictEqual(await page.locator('[data-chart-empty]').count(), 4);
      assert.match(await page.locator('[data-chart-empty="e1rm"]').innerText(), /Moins de deux séances/);

      await pickPeriod('1 an');
      assert.strictEqual(await circles('weight'), 3);

      const targets = await minSize(page, '#ex-fiche button');
      assert.ok(targets.height >= 44 && targets.width >= 44, JSON.stringify(targets));
      assert.strictEqual(await noOverflow(page), true);
    },
  },

  // ── Historique ─────────────────────────────────────────────────────────────

  {
    name: 'historique : 1RM par série, chaque séance mène à son détail, le retour retrouve l\'onglet',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await seedRecords(h);
      await gotoFiche(h, BENCH);
      await showTab(page, 'history');

      assert.deepStrictEqual(
        await page.locator('.ex-session').evaluateAll((els) => els.map((e) => e.dataset.sessionId)),
        ['r3', 'r2', 'r1']
      );
      // 1RM estimé de chaque série validée ; rien pour la série non validée
      assert.deepStrictEqual(
        await page.locator('.ex-session[data-session-id="r2"] .ex-set').evaluateAll((rows) =>
          rows.map((r) => r.querySelector('.ex-set__e1rm')?.textContent.trim() ?? null)),
        ['1RM 99', '1RM 107,5', null]
      );

      const head = page.locator('.ex-session[data-session-id="r2"] [data-action="fiche-open-session"]');
      assert.match(await head.getAttribute('aria-label'), /^Ouvrir la séance du /);
      const size = await minSize(page, '[data-action="fiche-open-session"]');
      assert.ok(size.height >= 44, JSON.stringify(size));

      await head.click();
      await page.waitForFunction(() => location.hash === '#historique/r2');
      await page.waitForSelector('.bottom-nav__item.active[data-route="historique"]');

      // Retour : la fiche se rouvre sur l'onglet Historique
      await page.goBack();
      await page.waitForSelector('#ex-fiche[data-tab="history"]');
      assert.strictEqual(await hash(page), '#exercices/' + BENCH);
      assert.strictEqual(await page.locator('.ex-session').count(), 3);

      // Une autre fiche s'ouvre sur « À propos »
      await gotoFiche(h, SQUAT);
      assert.strictEqual(await page.locator('#ex-fiche').getAttribute('data-tab'), 'about');
    },
  },

  // ── À propos ───────────────────────────────────────────────────────────────

  {
    name: 'à propos : instructions pas à pas (fr, en), note et repos enregistrés sur un exercice du catalogue',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await gotoFiche(h, BENCH);

      // Instructions du catalogue : étapes du jeu de données exercises-dataset,
      // chargées à la demande (le fichier de langue n'est importé qu'ici)
      const steps = async () => {
        await page.waitForSelector('#ex-fiche-instructions:not([hidden]) .ex-steps__item');
        return page.locator('#ex-fiche-instructions .ex-steps__item').allInnerTexts();
      };
      const fr = await steps();
      assert.strictEqual(fr.length, 7);
      assert.strictEqual(fr[0], 'Allongez-vous à plat sur un banc, les pieds à plat au sol et le dos plaqué contre le banc.');
      assert.strictEqual(fr[6], 'Répétez le nombre de répétitions souhaité.');
      assert.match(await page.locator('#ex-fiche-instructions h2').innerText(), /instructions/i);
      await shot(h, 'fiche-apropos-instructions-sombre');
      await setTheme(page, 'light');
      await shot(h, 'fiche-apropos-instructions-clair');
      await setTheme(page, 'dark');

      // En anglais : les étapes anglaises du même exercice
      await page.evaluate(() => localStorage.setItem('gm-locale', 'en'));
      await page.reload();
      await page.waitForSelector('#ex-fiche');
      const en = await steps();
      assert.strictEqual(en.length, 7);
      assert.strictEqual(en[0], 'Lie flat on a bench with your feet flat on the ground and your back pressed against the bench.');
      // Un exercice sans équivalent sûr dans le jeu de données garde le texte
      // rédigé pour l'appli, découpé en étapes
      await gotoFiche(h, 'ex_plank_duration');
      assert.match((await steps())[0], /^Rest on your forearms and toes/);
      await page.evaluate(() => localStorage.setItem('gm-locale', 'fr'));
      await page.reload();
      await page.waitForSelector('#ex-fiche');
      assert.match((await steps())[0], /^En appui sur les avant-bras/);
      await gotoFiche(h, BENCH);
      await steps();

      // Note : enregistrée peu après la frappe, sans bouton
      const note = 'Prise à 81 cm <b>largeur</b>\nArrêt des sécurités : cran 4';
      await page.fill('#ex-fiche-note', note);
      await page.waitForFunction(() =>
        document.getElementById('ex-fiche-note-status')?.textContent === 'Note enregistrée');
      assert.strictEqual((await h.dbCall('dbGet', 'exercises', BENCH)).note, note);
      const noteBox = await minSize(page, '#ex-fiche-note');
      assert.ok(noteBox.height >= 44, JSON.stringify(noteBox));

      // Repos : trois durées, « Aucun » tant que rien n'est réglé (pas de repos implicite)
      const restValue = (kind) => page.locator(`#ex-rest-value-${kind}`).innerText();
      assert.deepStrictEqual(
        [await restValue('work'), await restValue('warmup'), await restValue('drop')],
        ['Aucun', 'Aucun', 'Aucun']
      );
      assert.match(await page.locator('#ex-fiche-rest').innerText(), /aucun repos ne se lance/);
      await page.click('[data-action="fiche-rest"][data-kind="work"]');
      await page.waitForSelector('#modal-overlay .picker-option');
      assert.match(await page.locator('#ex-picker-title').innerText(), /Série de travail/);
      assert.deepStrictEqual(
        (await page.locator('#modal-overlay .picker-option__label').allInnerTexts()).slice(0, 4),
        ['Aucun', '0:30', '0:45', '1:00']
      );
      assert.match(await page.locator('#modal-overlay .picker-option[aria-checked="true"]').innerText(), /Aucun/);
      await shot(h, 'fiche-apropos-repos-choix');
      await page.locator('#modal-overlay .picker-option', { hasText: '2:00' }).click();
      await page.waitForFunction(() => document.getElementById('ex-rest-value-work')?.textContent === '2:00');
      assert.strictEqual(
        await page.evaluate(() => document.activeElement?.dataset.kind),
        'work',
        'le focus revient sur le bouton'
      );

      // Échauffement : une durée, puis « Aucun » la retire
      await page.click('[data-action="fiche-rest"][data-kind="warmup"]');
      await page.locator('#modal-overlay .picker-option', { hasText: '0:45' }).click();
      await page.waitForFunction(() => document.getElementById('ex-rest-value-warmup')?.textContent === '0:45');
      assert.deepStrictEqual((await h.dbCall('dbGet', 'exercises', BENCH)).rest, { work: 120, warmup: 45 });
      await page.click('[data-action="fiche-rest"][data-kind="warmup"]');
      await page.locator('#modal-overlay .picker-option', { hasText: 'Aucun' }).click();
      await page.waitForFunction(() => document.getElementById('ex-rest-value-warmup')?.textContent === 'Aucun');
      assert.deepStrictEqual((await h.dbCall('dbGet', 'exercises', BENCH)).rest, { work: 120 });

      // Fermer la liste sans choisir ne change rien
      await page.click('[data-action="fiche-rest"][data-kind="drop"]');
      await page.waitForSelector('#modal-overlay .picker-option');
      await page.keyboard.press('Escape');
      assert.strictEqual(await restValue('drop'), 'Aucun');

      await shot(h, 'fiche-apropos-rempli-sombre');
      await setTheme(page, 'light');
      await shot(h, 'fiche-apropos-rempli-clair');
      await setTheme(page, 'dark');

      // Tout est retrouvé après un redémarrage (la synchronisation du catalogue repasse)
      await page.reload();
      await page.waitForSelector('#ex-fiche');
      assert.strictEqual(await page.inputValue('#ex-fiche-note'), note, 'note retrouvée, non interprétée');
      assert.strictEqual(await page.locator('#ex-fiche-note b').count(), 0);
      assert.deepStrictEqual(
        [await restValue('work'), await restValue('warmup'), await restValue('drop')],
        ['2:00', 'Aucun', 'Aucun']
      );

      // « Aucun » retire la durée (plus rien de réglé : champ retiré) ; une durée
      // hors liste reste proposée ; un 0 d'avant s'affiche « Aucun »
      await page.click('[data-action="fiche-rest"][data-kind="work"]');
      await page.locator('#modal-overlay .picker-option', { hasText: 'Aucun' }).click();
      await page.waitForFunction(() => document.getElementById('ex-rest-value-work')?.textContent === 'Aucun');
      assert.strictEqual((await h.dbCall('dbGet', 'exercises', BENCH)).rest, undefined);
      await page.evaluate(async (id) => {
        const { updateExerciseExtras } = await import('./js/pages/exercice-form.js');
        await updateExerciseExtras(id, { rest: { warmup: 0, drop: 100 } });
      }, BENCH);
      await page.reload();
      await page.waitForSelector('#ex-fiche');
      assert.strictEqual(await restValue('drop'), '1:40');
      assert.strictEqual(await restValue('warmup'), 'Aucun');
      await page.click('[data-action="fiche-rest"][data-kind="drop"]');
      assert.match(await page.locator('#modal-overlay .picker-option[aria-checked="true"]').innerText(), /1:40/);
      await page.keyboard.press('Escape');
      assert.deepStrictEqual((await h.dbCall('dbGet', 'exercises', BENCH)).rest, { warmup: 0, drop: 100 });

      // La note s'enregistre aussi pendant une séance, et en quittant la fiche
      // avant la fin du délai ; l'effacer retire le champ
      await page.evaluate(async () => {
        const { setState } = await import('./js/store.js');
        setState('activeSession', { id: 'en-cours', exercises: [] });
      });
      await page.fill('#ex-fiche-note', 'Pendant la séance');
      await page.click('[data-action="fiche-back"]');
      await page.waitForSelector('.ex-row');
      await page.waitForTimeout(200);
      assert.strictEqual((await h.dbCall('dbGet', 'exercises', BENCH)).note, 'Pendant la séance');
      await page.evaluate(async () => {
        const { setState } = await import('./js/store.js');
        setState('activeSession', null);
      });

      // Une fin de séance et un recalcul gardent note et repos
      await h.dbCall('dbPutSession', makeSession('n1', daysAgo(1), [
        block(BENCH, 'Bench Press (Barre)', [set(60, 5)]),
      ]));
      await recompute(page);
      const after = await h.dbCall('dbGet', 'exercises', BENCH);
      assert.strictEqual(after.usageCount, 1);
      assert.strictEqual(after.note, 'Pendant la séance');
      assert.deepStrictEqual(after.rest, { warmup: 0, drop: 100 });

      await gotoFiche(h, BENCH);
      await page.fill('#ex-fiche-note', '   ');
      await page.locator('#ex-fiche-note').blur();
      await page.waitForFunction(() =>
        document.getElementById('ex-fiche-note-status')?.textContent === 'Note enregistrée');
      assert.strictEqual('note' in (await h.dbCall('dbGet', 'exercises', BENCH)), false);

      // Exercice sans instructions : pas de rubrique vide
      await gotoFiche(h, 'ex_box_squat_barbell');
      await page.waitForTimeout(300);
      assert.strictEqual(await page.locator('#ex-fiche-instructions').isHidden(), true);
      assert.strictEqual(await page.locator('#ex-fiche-instructions .ex-steps__item').count(), 0);
      assert.strictEqual(await page.locator('#ex-fiche-note').count(), 1);
    },
  },

  // ── Catégories ─────────────────────────────────────────────────────────────

  {
    name: 'fiche selon la catégorie : lest, assistance, cardio ; échauffements exclus des records',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      const ASSIST = 'ex_pullup_assisted';
      const RUN = 'ex_running_cardio';
      const cardio = (distance, duration) => ({ type: 'normal', weight: 0, reps: 0, distance, duration, completed: true, isPR: false });
      await h.dbCall('dbPutSession', makeSession('c1', daysAgo(20), [
        block(PULLUP, 'Traction', [set(0, 8), set(10, 6), set(20, 3, { type: 'warmup' })]),
        block(ASSIST, 'Traction (Assistée)', [set(20, 8), set(10, 6)]),
        block(RUN, 'Course à pied (Cardio)', [cardio(5, 1500)]),
      ]));
      await h.dbCall('dbPutSession', makeSession('c2', daysAgo(5), [
        block(PULLUP, 'Traction', [set(15, 5), set(0, 12)]),
        block(RUN, 'Course à pied (Cardio)', [cardio(8, 2700)]),
      ]));
      await recompute(page);

      // Le calcul, catégorie « poids du corps » : le lest est le poids, et
      // l'échauffement à +20 kg ne compte nulle part
      const pure = await page.evaluate(async (id) => {
        const { computeExerciseStats } = await import('./js/pages/exercice-fiche.js');
        const db = await import('./js/db.js');
        const s = computeExerciseStats(id, await db.dbGetAllSessions(), 'bodyweight');
        const mark = (m) => (m ? [m.sessionId, m.value] : null);
        return {
          types: s.types,
          records: Object.fromEntries(s.types.map((k) => [k, mark(s.records[k])])),
          weightHistory: s.recordHistory.weight.map(mark),
          totals: s.totals,
          repMaxes: s.repMaxes.length,
        };
      }, PULLUP);
      assert.deepStrictEqual(pure, {
        types: ['reps', 'weight', 'volume'],
        records: { reps: ['c2', 12], weight: ['c2', 15], volume: ['c2', 75] },
        weightHistory: [['c1', 10], ['c2', 15]],
        totals: { sessions: 2, sets: 4, reps: 31, volume: 135, duration: 0, distance: 0 },
        repMaxes: 0,
      });

      // Poids du corps : lest affiché « +15 kg », pas de 1RM ni de tableau
      await gotoFiche(h, PULLUP);
      await showTab(page, 'records');
      assert.strictEqual(await record(page, 'reps'), '12 réps');
      assert.strictEqual((await page.locator('[data-record="heaviest"] .ex-record__label').textContent()).trim(), 'Lest max');
      assert.strictEqual(await record(page, 'heaviest'), '+15 kg');
      assert.match(await page.locator('[data-record="heaviest"] .ex-record__sub').innerText(), /^× 5 · /);
      assert.strictEqual(await record(page, 'volume'), '75 kg');
      assert.strictEqual(await page.locator('[data-record="e1rm"], #ex-fiche-rm').count(), 0);
      assert.strictEqual(await record(page, 'total-volume'), '135 kg');
      assert.deepStrictEqual(
        await page.locator('[data-action="fiche-rec-type"]').allInnerTexts(),
        ['Réps', 'Lest', 'Volume']
      );
      await shot(h, 'fiche-records-poids-du-corps-sombre');
      await showTab(page, 'history');
      assert.deepStrictEqual(
        await page.locator('.ex-set__value').allInnerTexts(),
        ['+15 kg × 5', '12 réps', '8 réps', '+10 kg × 6', '+20 kg × 3']
      );
      assert.deepStrictEqual(
        (await page.locator('.ex-session').last().locator('.ex-set__type').allInnerTexts()).map((v) => v.split('\n')[0]),
        ['1', '2', 'W'],
        'échauffement marqué W, hors numérotation'
      );
      assert.strictEqual(await page.locator('.ex-set__e1rm').count(), 0, 'pas de 1RM par série');
      assert.match(await page.locator('.ex-session__e1rm').first().innerText(), /^Meilleure : /);
      await setTheme(page, 'light');
      await shot(h, 'fiche-historique-poids-du-corps-clair');
      await setTheme(page, 'dark');

      // Assisté : l'assistance s'affiche « −20 kg », seules les répétitions font record
      await gotoFiche(h, ASSIST);
      await showTab(page, 'records');
      assert.strictEqual(await record(page, 'reps'), '8 réps');
      assert.strictEqual(await page.locator('[data-record="heaviest"], [data-record="volume"]').count(), 0);
      await showTab(page, 'history');
      assert.deepStrictEqual(await page.locator('.ex-set__value').allInnerTexts(), ['−20 kg × 8', '−10 kg × 6']);

      // Cardio : distance et durée
      await gotoFiche(h, RUN);
      await showTab(page, 'records');
      assert.strictEqual(await record(page, 'distance'), '8 km');
      assert.match(await page.locator('[data-record="distance"] .ex-record__sub').innerText(), /^45:00 · /);
      assert.strictEqual(await record(page, 'duration'), '45:00');
      assert.strictEqual(await record(page, 'total-distance'), '13 km');
      assert.strictEqual(await record(page, 'total-duration'), '1:10:00');
      assert.strictEqual(await page.locator('[data-record="total-volume"], [data-record="total-reps"]').count(), 0);
      await showTab(page, 'history');
      assert.deepStrictEqual(await page.locator('.ex-set__value').allInnerTexts(), ['8 km en 45:00', '5 km en 25:00']);
      await showTab(page, 'charts');
      assert.strictEqual(await page.locator('[data-chart="distance"]').count(), 1);
      assert.strictEqual(await page.locator('[data-chart="duration"]').count(), 1);
      assert.strictEqual(await page.locator('[data-chart="e1rm"], [data-chart="volume"]').count(), 0);
    },
  },

  // ── Catalogue ──────────────────────────────────────────────────────────────
  {
    name: 'catalogue étendu : un utilisateur existant reçoit les ajouts sans rien perdre, sans doublon de nom',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');

      // Base d'un utilisateur resté à la version 2 : les 83 exercices
      // d'origine, des compteurs, une archive, une note, des repos, et un
      // exercice personnalisé qui porte déjà le nom d'un ajout.
      const before = await page.evaluate(async ([bench, squat]) => {
        const db = await import('./js/db.js');
        const { EXERCISES_SEED } = await import('./js/data/exercises-seed.js');
        const { updateExerciseExtras } = await import('./js/pages/exercice-form.js');
        for (const ex of EXERCISES_SEED.slice(83)) await db.dbDelete('exercises', ex.id);
        const put = async (id, changes) =>
          db.dbPutExercise({ ...(await db.dbGet('exercises', id)), ...changes });
        await put(bench, { usageCount: 7, isArchived: true });
        await put(squat, { usageCount: 3 });
        await updateExerciseExtras(bench, { note: 'Ma note', rest: { work: 150, warmup: 0 } });
        await db.dbPutExercise({
          id: 'perso-traction', name: 'Traction', category: 'bodyweight', muscleGroup: 'back',
          isCustom: true, isArchived: false, usageCount: 5, createdAt: 1,
        });
        // Nom d'un exercice repris du jeu de données exercises-dataset
        await db.dbPutExercise({
          id: 'perso-deadbug', name: 'Dead Bug', category: 'duration', muscleGroup: 'core',
          isCustom: true, isArchived: true, usageCount: 2, createdAt: 2,
        });
        await db.dbPut('profile', { id: 'catalog', version: 2, pending: [], syncedAt: 1 });
        return { count: (await db.dbGetAllExercises()).length, total: EXERCISES_SEED.length };
      }, [BENCH, SQUAT]);
      assert.strictEqual(before.count, 85);
      assert.strictEqual(before.total, 293);

      await page.reload();
      await page.waitForSelector('.ex-row');

      const exercises = await h.dbCall('dbGetAllExercises');
      // 293 du catalogue − « Traction » et « Dead Bug » (noms pris) + les deux
      // exercices personnalisés
      assert.strictEqual(exercises.length, 293);
      const names = exercises.map((e) => e.name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim());
      assert.strictEqual(new Set(names).size, names.length, 'aucun doublon de nom, casse et accents ignorés');
      assert.deepStrictEqual(
        exercises.filter((e) => e.name === 'Traction').map((e) => [e.id, e.isCustom, e.usageCount]),
        [['perso-traction', true, 5]]
      );
      assert.deepStrictEqual(
        exercises.filter((e) => e.name === 'Dead Bug').map((e) => [e.id, e.category, e.isArchived, e.usageCount]),
        [['perso-deadbug', 'duration', true, 2]],
        'exercice personnalisé intact'
      );

      const meta = await h.dbCall('dbGet', 'profile', 'catalog');
      assert.strictEqual(meta.version, 3);
      assert.deepStrictEqual([...meta.pending].sort(), ['ex_dead_bug', 'ex_pullup'], 'les ajouts bloqués seront retentés');

      const bench = await h.dbCall('dbGet', 'exercises', BENCH);
      assert.strictEqual(bench.usageCount, 7, 'compteur conservé');
      assert.strictEqual(bench.isArchived, true, 'archivage conservé');
      assert.strictEqual(bench.note, 'Ma note', 'note conservée');
      assert.deepStrictEqual(bench.rest, { work: 150, warmup: 0 }, 'repos conservés');
      assert.strictEqual((await h.dbCall('dbGet', 'exercises', SQUAT)).usageCount, 3);

      const added = await h.dbCall('dbGet', 'exercises', 'ex_lat_pulldown_wide_grip_cable');
      assert.deepStrictEqual(
        [added.name, added.category, added.muscleGroup, added.isCustom, added.isArchived, added.usageCount],
        ['Lat Pulldown - Wide Grip (Poulie)', 'machine', 'back', false, false, 0]
      );
      const fromDataset = await h.dbCall('dbGet', 'exercises', 'ex_seated_dip_machine');
      assert.deepStrictEqual(
        [fromDataset.name, fromDataset.category, fromDataset.muscleGroup, fromDataset.isCustom],
        ['Seated Dip (Machine)', 'machine', 'triceps', false]
      );

      // Une synchronisation forcée ne touche toujours pas aux champs de l'utilisateur
      await h.dbCall('syncExerciseCatalog', { force: true });
      const again = await h.dbCall('dbGet', 'exercises', BENCH);
      assert.deepStrictEqual(
        [again.usageCount, again.isArchived, again.note, again.rest],
        [7, true, 'Ma note', { work: 150, warmup: 0 }]
      );
    },
  },

  {
    name: 'catalogue étendu : identifiants d\'origine intacts, catégories valides, instructions, import Strong',
    async run(h) {
      await h.goto('profil');
      const out = await h.page.evaluate(async () => {
        const { EXERCISES_SEED, EXERCISES_SEED_VERSION } = await import('./js/data/exercises-seed.js');
        const { loadExerciseInstructions } = await import('./js/data/exercise-instructions.js');
        const { CATEGORIES, MUSCLE_GROUPS } = await import('./js/pages/exercice-form.js');
        const { suggestMatches } = await import('./js/utils/strong-import.js');

        // Empreinte des 83 exercices d'origine (même calcul que tests/donnees.test.cjs)
        const text = JSON.stringify(EXERCISES_SEED.slice(0, 83).map((e) => [e.id, e.name, e.category, e.muscleGroup]));
        let hash = 5381;
        for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;

        const ids = new Set(EXERCISES_SEED.map((e) => e.id));

        // Noms tels que Strong les exporte → id attendu dans le catalogue
        const strong = {
          'Overhead Press (Barbell)': 'ex_overhead_press_barbell',
          'Bench Press - Wide Grip (Barbell)': 'ex_bench_press_wide_grip_barbell',
          'Bent Over Row - Underhand (Barbell)': 'ex_bent_over_row_underhand_barbell',
          'Stiff Leg Deadlift (Barbell)': 'ex_stiff_leg_deadlift_barbell',
          'Trap Bar Deadlift': 'ex_trap_bar_deadlift',
          'T Bar Row': 'ex_t_bar_row',
          'Power Clean': 'ex_power_clean',
          'Clean and Jerk (Barbell)': 'ex_clean_and_jerk_barbell',
          'Shrug (Dumbbell)': 'ex_shrug_dumbbell',
          'Reverse Fly (Dumbbell)': 'ex_reverse_fly_dumbbell',
          'Seated Palms Up Wrist Curl (Dumbbell)': 'ex_seated_palms_up_wrist_curl_dumbbell',
          'Bicep Curl (Machine)': 'ex_bicep_curl_machine',
          'Iso-Lateral Row (Machine)': 'ex_iso_lateral_row_machine',
          'Standing Calf Raise (Machine)': 'ex_standing_calf_raise_machine',
          'Lat Pulldown - Underhand (Cable)': 'ex_lat_pulldown_underhand_cable',
          'Lateral Raise (Cable)': 'ex_lateral_raise_cable',
          'Triceps Extension (Cable)': 'ex_triceps_extension_cable',
          'Seated Wide-Grip Row (Cable)': 'ex_seated_wide_grip_row_cable',
          'Cable Crunch': 'ex_cable_crunch',
          'Kettlebell Swing': 'ex_kettlebell_swing',
          'Goblet Squat (Kettlebell)': 'ex_goblet_squat_kettlebell',
          'Inverted Row (Bodyweight)': 'ex_inverted_row_bodyweight',
          'Hip Thrust (Bodyweight)': 'ex_hip_thrust_bodyweight',
          'Standing Calf Raise (Bodyweight)': 'ex_standing_calf_raise_bodyweight',
          'Hanging Leg Raise': 'ex_hanging_leg_raise',
          'Knee Raise (Captain\'s Chair)': 'ex_knee_raise_captains_chair',
          'Russian Twist': 'ex_russian_twist',
          'Box Jump': 'ex_box_jump',
          'Battle Ropes': 'ex_battle_ropes',
          // Déjà reconnus avant l'extension : ils doivent le rester
          'Bench Press (Barbell)': 'ex_bench_press_barbell',
          'Lat Pulldown (Cable)': 'ex_lat_pulldown_machine',
          'Face Pull (Cable)': 'ex_face_pull_machine',
          'Bicep Curl (Dumbbell)': 'ex_bicep_curl_dumbbell',
          // Suffixes traduits : (Cable) → (Poulie), (Smith Machine), (Band),
          // (Assisted), (Plate), (Stability Ball)
          'Bench Press (Cable)': 'ex_bench_press_cable',
          'Squat (Smith Machine)': 'ex_squat_smith',
          'Deadlift (Smith Machine)': 'ex_deadlift_smith',
          'Bent Over Row (Band)': 'ex_bent_over_row_band',
          'Chest Dip (Assisted)': 'ex_chest_dip_assisted',
          'Front Raise (Plate)': 'ex_front_raise_plate',
          'Crunch (Stability Ball)': 'ex_crunch_stability_ball',
          'Seated Overhead Press (Dumbbell)': 'ex_seated_overhead_press_dumbbell',
          // Table d'équivalence : noms qui diffèrent au-delà du suffixe
          'Pull Up': 'ex_pullup',
          'Chin Up': 'ex_chinup',
          'Pull Up (Assisted)': 'ex_pullup_assisted',
          'Push Up': 'ex_pushup',
          'Plank': 'ex_plank_duration',
          'Running': 'ex_running_cardio',
          'Bench Press (Dumbbell)': 'ex_dumbbell_press',
          'Lying Leg Curl (Machine)': 'ex_leg_curl_machine',
          'Seated Row (Cable)': 'ex_cable_row_machine',
          'Lat Pulldown (Single Arm)': 'ex_lat_pulldown_single_arm_cable',
          'Rowing (Machine)': 'ex_rowing_machine_cardio',
        };
        const suggested = suggestMatches(Object.keys(strong), EXERCISES_SEED);
        // Un exercice qui porte exactement le nom importé passe avant la table
        const own = suggestMatches(['Pull Up'], [...EXERCISES_SEED, { id: 'perso-pull', name: 'Pull Up' }]).get('Pull Up');
        // La table ne propose pas un exercice absent de la base
        const absent = suggestMatches(['Pull Up'], EXERCISES_SEED.filter((e) => e.id !== 'ex_pullup')).get('Pull Up');

        // Instructions : fichiers de langue, et chargeur utilisé par la fiche
        const fr = (await import('./js/data/instructions/fr.js')).default;
        const en = (await import('./js/data/instructions/en.js')).default;
        const okSteps = (v) => Array.isArray(v) && v.length >= 2 && v.every((s) => typeof s === 'string' && s.trim().length > 10);
        const raw = JSON.stringify([fr, en]);

        return {
          version: EXERCISES_SEED_VERSION,
          total: EXERCISES_SEED.length,
          original: `83-${hash.toString(16)}`,
          badCategory: EXERCISES_SEED.filter((e) => !CATEGORIES.includes(e.category)).map((e) => e.id),
          badMuscle: EXERCISES_SEED.filter((e) => !MUSCLE_GROUPS.includes(e.muscleGroup)).map((e) => e.id),
          badShape: EXERCISES_SEED.filter((e) =>
            e.isCustom !== false || e.isArchived !== false || e.usageCount !== 0 || e.createdAt !== 0 ||
            !/^ex_[a-z0-9_]+$/.test(e.id) || e.name !== e.name.trim() || !e.name).map((e) => e.id),
          englishSuffix: EXERCISES_SEED.filter((e) =>
            /\((Barbell|Dumbbell|Bodyweight|Cable|Câble|Band|Plate|Smith Machine|Assisted|Stability Ball)\)/.test(e.name)).map((e) => e.name),
          instructions: Object.keys(fr).length,
          unknownInstructions: Object.keys(fr).filter((id) => !ids.has(id)),
          sameKeys: JSON.stringify(Object.keys(fr)) === JSON.stringify(Object.keys(en)),
          badInstructions: Object.keys(fr).filter((id) => !okSteps(fr[id]) || !okSteps(en[id])),
          media: /\.gif|\.png|\.jpe?g|https?:|gym visual/i.test(raw),
          english: (await loadExerciseInstructions('ex_squat_barbell', 'en-US'))[0],
          french: (await loadExerciseInstructions('ex_squat_barbell', 'fr'))[0],
          missing: await loadExerciseInstructions('ex_inconnu', 'fr'),
          strongMisses: Object.entries(strong).filter(([name, id]) => suggested.get(name) !== id)
            .map(([name]) => `${name} → ${suggested.get(name)}`),
          own,
          absent,
        };
      });

      assert.strictEqual(out.version, 3);
      assert.strictEqual(out.total, 293);
      assert.strictEqual(out.original, '83-d31f8652', 'les 83 exercices d\'origine : mêmes ids, noms, catégories');
      assert.deepStrictEqual(out.badCategory, []);
      assert.deepStrictEqual(out.badMuscle, []);
      assert.deepStrictEqual(out.badShape, []);
      assert.deepStrictEqual(out.englishSuffix, [], 'suffixes de matériel en français');
      assert.ok(out.instructions >= 240, `${out.instructions} exercices ont des instructions`);
      assert.deepStrictEqual(out.unknownInstructions, []);
      assert.strictEqual(out.sameKeys, true, 'mêmes exercices en français et en anglais');
      assert.deepStrictEqual(out.badInstructions, [], 'au moins deux étapes, en français et en anglais');
      assert.strictEqual(out.media, false, 'aucune image, animation ni lien du jeu de données');
      assert.strictEqual(out.english, 'Stand with your feet shoulder-width apart, toes slightly turned out.');
      assert.strictEqual(out.french, 'Tenez-vous debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.');
      assert.deepStrictEqual(out.missing, []);
      assert.deepStrictEqual(out.strongMisses, [], 'noms Strong reconnus');
      assert.strictEqual(out.own, 'perso-pull');
      assert.strictEqual(out.absent, null);
    },
  },

  // ── Liste ──────────────────────────────────────────────────────────────────

  {
    name: 'liste : filtres cumulables (partie du corps et catégorie), tri par dernière exécution',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await seedRecords(h); // développé couché : J-3
      await h.dbCall('dbPutSession', makeSession('l1', daysAgo(1), [
        block(SQUAT, 'Squat (Barre)', [set(100, 5)]),
      ]));
      await h.dbCall('dbPutSession', makeSession('l2', daysAgo(10), [
        block(PULLUP, 'Traction', [set(0, 8)]),
        // Présent mais sans série validée : ne compte pas comme une exécution
        block('ex_dips', 'Dips', [set(0, 8, { completed: false })]),
      ]));
      await recompute(page);
      await page.reload();
      await page.waitForSelector('.ex-row');

      const catalogue = await h.dbCall('dbGetAllExercises');
      const ids = () => page.locator('.ex-row').evaluateAll((rows) => rows.map((r) => r.dataset.id));
      const expected = (test) => catalogue.filter(test).map((e) => e.id).sort();
      const meta = (id) => page.locator(`.ex-row[data-id="${id}"] .exercise-item__meta`).innerText();

      // La dernière exécution figure sur la ligne, à côté du compteur
      assert.strictEqual(await meta(BENCH), 'Pectoraux · Il y a 3 jours');
      assert.match(await page.locator(`.ex-row[data-id="${BENCH}"] .exercise-item__count`).innerText(), /3/);
      assert.strictEqual(await meta('ex_dips'), 'Triceps', 'jamais pratiqué : pas de date');

      // Tri par dernière exécution : liste à plat, les jamais pratiqués ensuite par nom
      await page.click('#ex-btn-sort');
      await page.locator('#modal-overlay .picker-option', { hasText: 'Dernière exécution' }).click();
      assert.strictEqual(await page.locator('.exercises-group__letter').count(), 0);
      const sorted = await ids();
      assert.deepStrictEqual(sorted.slice(0, 3), [SQUAT, BENCH, PULLUP]);
      assert.strictEqual(await meta(SQUAT), 'Jambes · Hier');
      const restNames = await page.locator('.ex-row .exercise-item__name').allInnerTexts();
      assert.deepStrictEqual(
        restNames.slice(3),
        [...restNames.slice(3)].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base', numeric: true }))
      );
      await shot(h, 'liste-tri-derniere-execution');

      // Filtres : une partie du corps ET une catégorie
      await page.click('#ex-btn-filter');
      await page.waitForSelector('#modal-overlay .ex-filter__opt');
      // Libellé exact : « Dos » est aussi dans « Abdos / Core »
      const opt = (label) => page.locator('#modal-overlay .ex-filter__opt', {
        hasText: new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\s*$`),
      });
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .ex-filter__title').allInnerTexts().then((l) => l.map((x) => x.toLowerCase())),
        ['partie du corps', 'catégorie']
      );
      await opt('Pectoraux').click();
      await opt('Barre à disques').click();
      const chestBarbell = expected((e) => e.muscleGroup === 'chest' && e.category === 'barbell');
      assert.ok(chestBarbell.length >= 4);
      assert.deepStrictEqual((await ids()).sort(), chestBarbell, 'la liste suit, modale ouverte');
      assert.strictEqual(
        await page.locator('[data-action="filter-done"]').innerText(),
        `Afficher ${chestBarbell.length} exercices`
      );
      await shot(h, 'liste-filtres-sombre');
      await setTheme(page, 'light');
      await shot(h, 'liste-filtres-clair');
      await setTheme(page, 'dark');

      // Deux parties du corps : l'une OU l'autre, toujours dans la catégorie
      await opt('Dos').click();
      assert.deepStrictEqual(
        (await ids()).sort(),
        expected((e) => ['chest', 'back'].includes(e.muscleGroup) && e.category === 'barbell')
      );
      await page.click('[data-action="filter-done"]');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));

      // Une pastille par filtre, retirable d'un appui ; le tri reste appliqué
      assert.deepStrictEqual(
        await page.locator('#ex-chips .ex-chip').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))),
        ['Retirer le filtre Pectoraux', 'Retirer le filtre Dos', 'Retirer le filtre Barre à disques']
      );
      assert.strictEqual((await ids())[0], BENCH, 'le plus récent des exercices filtrés en tête');
      await page.locator('#ex-chips .ex-chip', { hasText: 'Barre à disques' }).click();
      assert.deepStrictEqual((await ids()).sort(), expected((e) => ['chest', 'back'].includes(e.muscleGroup)));
      assert.strictEqual(await page.locator('#ex-chips .ex-chip').count(), 2);

      // Les filtres survivent à un aller-retour par une fiche
      await page.locator(`.ex-row[data-id="${BENCH}"]`).click();
      await page.waitForSelector('#ex-fiche');
      await page.click('[data-action="fiche-back"]');
      await page.waitForSelector('.ex-row');
      assert.strictEqual(await page.locator('#ex-chips .ex-chip').count(), 2);

      // La modale rouvre avec les cases cochées ; « Tout effacer » les vide
      await page.click('#ex-btn-filter');
      await page.waitForSelector('#modal-overlay .ex-filter__opt');
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .ex-filter__opt[aria-pressed="true"]').allInnerTexts(),
        ['Pectoraux', 'Dos']
      );
      await page.click('[data-action="filter-reset"]');
      assert.strictEqual(await page.locator('#modal-overlay .ex-filter__opt[aria-pressed="true"]').count(), 0);
      assert.strictEqual((await ids()).length, catalogue.length);

      // Combinaison sans résultat : le message nomme les filtres
      await opt('Biceps').click();
      await opt('Cardio-training').click();
      assert.strictEqual(await page.locator('[data-action="filter-done"]').innerText(), 'Aucun exercice');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
      assert.match(
        await page.locator('#ex-list-container .empty-state').innerText(),
        /Aucun exercice dans « Biceps \+ Cardio-training »/
      );
      assert.strictEqual(await noOverflow(page), true);
    },
  },
];
