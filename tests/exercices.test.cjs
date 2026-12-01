/**
 * exercices.test.cjs — Onglet Exercices : liste et fiche d'un exercice.
 *
 * Les séances sont écrites directement en base (pas de passage par l'écran de
 * séance), puis recomputeDerived() pose les marques de record et les compteurs
 * d'utilisation, comme le fait l'appli après toute modification de l'historique.
 */
const assert = require('node:assert');

const BENCH = 'ex_bench_press_barbell';
const SQUAT = 'ex_squat_barbell';

const settle = (page, ms = 150) => page.waitForTimeout(ms);
const hash = (page) => page.evaluate(() => location.hash);
const modalOpen = (page) =>
  page.evaluate(() => !document.getElementById('modal-overlay').classList.contains('hidden'));
const scrollTop = (page) =>
  page.evaluate(() => document.getElementById('page-container').scrollTop);

/** Capture prise une fois les animations d'ouverture terminées. */
async function shot(h, name) {
  await h.page.waitForTimeout(450);
  return h.shot(name);
}

async function setTheme(page, theme) {
  await page.evaluate(async (th) => (await import('./js/theme.js')).setTheme(th), theme);
}

/** Midi, il y a `daysAgo` jours (heure locale). */
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(12, 0, 0, 0);
  return d.getTime();
}

/** Fabrique une séance enregistrée, telle que l'écrit la fin de séance. */
function makeSession(id, startTime, exercises, extra = {}) {
  return {
    id,
    routineId: null,
    name: `Séance ${id}`,
    startTime,
    endTime: startTime + 3600_000,
    duration: 3600,
    exercises,
    totalVolume: 0,
    prCount: 0,
    createdAt: startTime,
    ...extra,
  };
}

/** Série cochée. */
const set = (weight, reps, extra = {}) => ({
  type: 'normal', weight, reps, completed: true, isPR: false, ...extra,
});

const block = (exerciseId, exerciseName, sets, extra = {}) => ({
  exerciseId, exerciseName, sets, note: '', bestSet: null, ...extra,
});

const recompute = (page) =>
  page.evaluate(async () => (await import('./js/utils/stats.js')).recomputeDerived());

/**
 * Jeu de données connu pour le développé couché.
 *   J-20 : W 40×10 (1RM 53,5), 80×8 (101,5), 80×6 (96)
 *   J-10 : 90×3 (99), 85×8 (107,5), 60×5 non validée, + une ligne de minuteur
 *   J-3  : 85×7 (105), 100×1 (100)
 *   J-1  : présent dans la séance mais aucune série validée → ne compte pas
 * Records attendus : 1RM 107,5 kg (85 × 8), charge 100 kg × 1, 3 séances,
 * dernière fois il y a 3 jours ; records marqués : 40×10, 80×8, 85×8.
 */
async function seedBench(h) {
  await h.dbCall('dbPutSession', makeSession('s1', daysAgo(20), [
    block(BENCH, 'Bench Press (Barre)', [
      set(40, 10, { type: 'warmup' }), set(80, 8), set(80, 6),
    ]),
    block(SQUAT, 'Squat (Barre)', [set(100, 5)]),
  ], { name: 'Push A' }));
  await h.dbCall('dbPutSession', makeSession('s2', daysAgo(10), [
    block(BENCH, 'Bench Press (Barre)', [
      set(90, 3),
      { type: 'timer', duration: 90, completed: false, weight: 0, reps: 0, isPR: false },
      set(85, 8),
      set(60, 5, { completed: false }),
    ], { note: 'Prise serrée' }),
  ], { name: 'Push B' }));
  await h.dbCall('dbPutSession', makeSession('s3', daysAgo(3), [
    block(BENCH, 'Bench Press (Barre)', [set(85, 7), set(100, 1)]),
  ], { name: 'Push A' }));
  await h.dbCall('dbPutSession', makeSession('s4', daysAgo(1), [
    block(BENCH, 'Bench Press (Barre)', [set(60, 5, { completed: false })]),
    block(SQUAT, 'Squat (Barre)', [set(110, 3)]),
  ], { name: 'Jambes' }));
  await recompute(h.page);
}

/** Ouvre une fiche par son adresse et attend son rendu. */
async function gotoFiche(h, id) {
  await h.goto('exercices/' + encodeURIComponent(id));
  await h.page.waitForSelector('#ex-fiche');
}

/** Affiche un onglet de la fiche : 'about' | 'history' | 'charts' | 'records'. */
async function showTab(page, tab) {
  await page.click(`#ex-tab-${tab}`);
  await page.waitForSelector(`#ex-fiche[data-tab="${tab}"]`);
}

/** Coche des filtres dans la modale de la liste (libellés affichés), puis la ferme. */
async function pickFilters(page, labels) {
  await page.click('#ex-btn-filter');
  await page.waitForSelector('#modal-overlay .ex-filter__opt');
  for (const label of labels) {
    await page.locator('#modal-overlay .ex-filter__opt', { hasText: label }).click();
  }
  await page.click('[data-action="filter-done"]');
  await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
}

const record = (page, id) =>
  page.locator(`[data-record="${id}"] .ex-record__value`).innerText();
const recordSub = (page, id) =>
  page.locator(`[data-record="${id}"] .ex-record__sub`).innerText();

/** Crée un exercice personnalisé directement en base. */
async function createCustom(h, name, extra = {}) {
  return h.page.evaluate(async ([n, e]) => {
    const { createExercise } = await import('./js/pages/exercice-form.js');
    const ex = await createExercise({ name: n, category: 'dumbbell', muscleGroup: 'biceps' });
    if (Object.keys(e).length) {
      const db = await import('./js/db.js');
      await db.dbPutExercise({ ...ex, ...e });
    }
    return ex.id;
  }, [name, extra]);
}

/** Largeur et hauteur minimales des éléments visibles qui correspondent au sélecteur. */
async function minSize(page, selector) {
  return page.evaluate((sel) => {
    const boxes = [...document.querySelectorAll(sel)]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    // Arrondi au dixième : une animation d'ouverture en cours donne 43,99997 px
    const round = (v) => Math.round(v * 10) / 10;
    return {
      count: boxes.length,
      width: round(Math.min(...boxes.map((r) => r.width))),
      height: round(Math.min(...boxes.map((r) => r.height))),
    };
  }, selector);
}

module.exports = [
  // ── Fiche : ouverture et retour ────────────────────────────────────────────

  {
    name: 'fiche : un tap sur un exercice l\'ouvre, « ← » ramène à la liste au même endroit',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await page.waitForSelector('.ex-row');

      // On descend dans la liste, puis on ouvre un exercice visible
      await page.evaluate(() => { document.getElementById('page-container').scrollTop = 900; });
      const before = await scrollTop(page);
      assert.ok(before > 500, 'la liste défile');
      const target = await page.evaluate(() => {
        const row = [...document.querySelectorAll('.ex-row')].find((r) => {
          const box = r.getBoundingClientRect();
          return box.top > 200 && box.bottom < 600;
        });
        const box = row.getBoundingClientRect();
        return {
          id: row.dataset.id,
          name: row.querySelector('.exercise-item__name').textContent,
          x: box.left + box.width / 2,
          y: box.top + box.height / 2,
        };
      });

      // Appui aux coordonnées de la ligne (locator.tap() ferait défiler la liste avant d'appuyer)
      await page.touchscreen.tap(target.x, target.y);
      await page.waitForSelector('#ex-fiche');
      assert.strictEqual(await hash(page), '#exercices/' + target.id, 'la fiche est une route');
      assert.strictEqual(await page.locator('.ex-fiche__name').innerText(), target.name);
      assert.strictEqual(
        await page.locator('.bottom-nav__item.active').getAttribute('data-route'),
        'exercices'
      );
      const historyLength = await page.evaluate(() => history.length);

      // Bouton « ← » de l'écran : un vrai retour, pas une entrée d'historique de plus
      await page.click('[data-action="fiche-back"]');
      await page.waitForSelector('.ex-row');
      await settle(page);
      assert.strictEqual(await hash(page), '#exercices');
      assert.strictEqual(await page.evaluate(() => history.length), historyLength);
      assert.strictEqual(await scrollTop(page), before, 'défilement retrouvé');

      // Bouton retour du téléphone / du navigateur depuis la fiche
      await page.mouse.click(target.x, target.y);
      await page.waitForSelector('#ex-fiche');
      assert.strictEqual(await hash(page), '#exercices/' + target.id);
      await page.goBack();
      await page.waitForSelector('.ex-row');
      await settle(page);
      assert.strictEqual(await hash(page), '#exercices');
      assert.strictEqual(await scrollTop(page), before);

      // Clavier : la ligne est un vrai bouton, Entrée ouvre la fiche
      await page.locator(`.ex-row[data-id="${target.id}"]`).focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('#ex-fiche');
      assert.strictEqual(await hash(page), '#exercices/' + target.id);
    },
  },

  {
    name: 'fiche : le retour conserve recherche, filtre et tri de la liste',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await seedBench(h);
      await page.reload();
      await page.waitForSelector('.ex-row');

      // Filtre « Pectoraux »
      await pickFilters(page, ['Pectoraux']);
      assert.strictEqual(await modalOpen(page), false);
      assert.match(await page.locator('#ex-chips .ex-chip').innerText(), /Pectoraux/);

      // Tri Z → A
      await page.click('#ex-btn-sort');
      await page.locator('#modal-overlay .picker-option', { hasText: 'Z → A' }).click();

      // Recherche (casse et accents libres, mots dans le désordre)
      await page.click('#ex-btn-search');
      await page.fill('#ex-search-input', 'PRESS bénch');
      const names = await page.locator('.ex-row .exercise-item__name').allInnerTexts();
      assert.ok(names.length >= 2, 'plusieurs résultats');
      assert.ok(names.every((n) => /bench/i.test(n) && /press/i.test(n)), names.join(' | '));
      assert.deepStrictEqual(names, [...names].sort((a, b) => b.localeCompare(a, 'fr')), 'tri Z → A');

      await page.locator(`.ex-row[data-id="${BENCH}"]`).click();
      await page.waitForSelector('#ex-fiche');
      await page.click('[data-action="fiche-back"]');
      await page.waitForSelector('.ex-row');

      assert.strictEqual(await page.inputValue('#ex-search-input'), 'PRESS bénch', 'recherche conservée');
      assert.ok(await page.locator('#ex-search-bar.search-bar--open').count(), 'barre de recherche ouverte');
      assert.match(await page.locator('#ex-chips .ex-chip').innerText(), /Pectoraux/, 'filtre conservé');
      assert.deepStrictEqual(
        await page.locator('.ex-row .exercise-item__name').allInnerTexts(),
        names,
        'mêmes résultats, même ordre'
      );

      // Le tri est toujours coché dans sa liste
      await page.click('#ex-search-close');
      await page.click('#ex-btn-sort');
      assert.match(
        await page.locator('#modal-overlay .picker-option[aria-checked="true"]').innerText(),
        /Z → A/
      );
      await page.keyboard.press('Escape');

      // Tri « Les plus utilisés » : liste à plat, l'exercice pratiqué en tête
      await page.click('[data-action="clear-filter"]');
      await page.click('#ex-btn-sort');
      await page.locator('#modal-overlay .picker-option', { hasText: 'Les plus utilisés' }).click();
      assert.strictEqual(await page.locator('.exercises-group__letter').count(), 0);
      const first = page.locator('.ex-row').first();
      assert.strictEqual(await first.getAttribute('data-id'), BENCH);
      assert.match(await first.locator('.exercise-item__count').innerText(), /3/);
    },
  },

  // ── Fiche : contenu ────────────────────────────────────────────────────────

  {
    name: 'fiche : ouverte par son adresse — quatre onglets, records, courbe et historique exacts',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await seedBench(h);
      await gotoFiche(h, BENCH);

      // En-tête
      assert.strictEqual(await page.locator('.ex-fiche__name').innerText(), 'Bench Press (Barre)');
      assert.strictEqual(await page.locator('.ex-fiche__meta').innerText(), 'Barre à disques · Pectoraux');
      assert.strictEqual(await page.locator('[data-badge="archived"]').count(), 0);

      // Exercice du catalogue : archivable, ni modifiable ni supprimable
      assert.strictEqual(await page.locator('[data-action="fiche-archive"]').count(), 1);
      assert.strictEqual(await page.locator('[data-action="fiche-edit"]').count(), 0);
      assert.strictEqual(await page.locator('[data-action="fiche-delete"]').count(), 0);
      assert.match(await page.locator('#ex-fiche-panel').innerText(), /Exercice du catalogue/);

      // Quatre onglets, « À propos » d'abord ; les flèches passent de l'un à l'autre
      assert.deepStrictEqual(
        await page.locator('.ex-tab').allInnerTexts(),
        ['À propos', 'Historique', 'Graphiques', 'Records']
      );
      assert.strictEqual(await page.locator('.ex-tab[aria-selected="true"]').innerText(), 'À propos');
      assert.strictEqual(await page.locator('.ex-record, .ex-session, .ex-chart').count(), 0);
      await page.locator('#ex-tab-about').focus();
      await page.keyboard.press('ArrowLeft');
      assert.strictEqual(await page.locator('#ex-fiche').getAttribute('data-tab'), 'records');
      assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'ex-tab-records');
      await page.keyboard.press('ArrowRight');
      assert.strictEqual(await page.locator('#ex-fiche').getAttribute('data-tab'), 'about');
      const aboutTargets = await minSize(page, '#ex-fiche button');
      assert.ok(aboutTargets.height >= 44 && aboutTargets.width >= 44, JSON.stringify(aboutTargets));
      await shot(h, 'exercices-fiche-apropos-sombre');

      // Records
      await showTab(page, 'records');
      assert.strictEqual(await record(page, 'e1rm'), '107,5 kg');
      assert.match(await recordSub(page, 'e1rm'), /^85 kg × 8 · /);
      assert.strictEqual(await record(page, 'heaviest'), '100 kg');
      assert.match(await recordSub(page, 'heaviest'), /^× 1 · /);
      assert.strictEqual(await record(page, 'volume'), '680 kg');
      assert.strictEqual(await record(page, 'sessions'), '3');
      assert.strictEqual(await record(page, 'last'), 'Il y a 3 jours');
      const recordTargets = await minSize(page, '#ex-fiche button');
      assert.ok(recordTargets.height >= 44 && recordTargets.width >= 44, JSON.stringify(recordTargets));
      await shot(h, 'exercices-fiche-records-sombre');

      // Courbe : un point par séance avec charge, étiquette du dernier
      await showTab(page, 'charts');
      const chart = page.locator('[data-chart="e1rm"] svg');
      assert.strictEqual(await chart.locator('circle').count(), 3);
      assert.match(await chart.getAttribute('aria-label'), /3 séances : de 101,5 kg à 105 kg/);
      assert.ok((await chart.locator('text').allTextContents()).includes('105 kg'), 'valeur du dernier point');

      const chartTargets = await minSize(page, '#ex-fiche button');
      assert.ok(chartTargets.height >= 44 && chartTargets.width >= 44, JSON.stringify(chartTargets));
      await shot(h, 'exercices-fiche-graphiques-sombre');

      // Historique : la plus récente d'abord ; la séance sans série validée n'y est pas
      await showTab(page, 'history');
      assert.deepStrictEqual(
        await page.locator('.ex-session').evaluateAll((els) => els.map((e) => e.dataset.sessionId)),
        ['s3', 's2', 's1']
      );
      assert.match(await page.locator('.ex-fiche__count').innerText(), /3 séances/);

      const rows = (id) => page.locator(`.ex-session[data-session-id="${id}"] .ex-set`);
      assert.deepStrictEqual(
        await rows('s2').locator('.ex-set__value').allInnerTexts(),
        ['90 kg × 3', '85 kg × 8', '60 kg × 5'],
        'la ligne de minuteur n\'est pas une série'
      );
      assert.match(await page.locator('.ex-session[data-session-id="s2"] .ex-session__e1rm').innerText(), /107,5 kg/);
      assert.match(await page.locator('.ex-session[data-session-id="s2"] .ex-session__name').innerText(), /Push B/);
      assert.match(await page.locator('.ex-session[data-session-id="s2"] .ex-session__note').innerText(), /Prise serrée/);

      // Records marqués : 85×8 (J-10) et 80×8 (J-20) — l'échauffement 40×10 ne compte plus (règle Strong)
      const prs = await page.locator('.ex-set--pr .ex-set__value').allInnerTexts();
      assert.deepStrictEqual(prs, ['85 kg × 8', '80 kg × 8']);
      assert.match(await page.locator('.ex-set--pr .ex-set__pr').first().innerText(), /Record/);

      // Type de série et série non validée
      assert.match(await rows('s1').first().locator('.ex-set__type').innerText(), /W/);
      assert.deepStrictEqual(
        await rows('s1').locator('.ex-set__type').evaluateAll((els) => els.map((e) => e.firstElementChild ? 'W' : e.textContent.trim())),
        ['W', '1', '2'],
        'les séries normales sont numérotées'
      );
      assert.strictEqual(await page.locator('.ex-set--incomplete').count(), 1);
      assert.match(await page.locator('.ex-set--incomplete').innerText(), /non validée/);

      // Cibles tactiles de la fiche
      const targets = await minSize(page, '#ex-fiche button');
      assert.ok(targets.height >= 44 && targets.width >= 44, JSON.stringify(targets));

      assert.strictEqual(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        'pas de débordement horizontal'
      );

      await shot(h, 'exercices-fiche-historique-sombre');
      await setTheme(page, 'light');
      await shot(h, 'exercices-fiche-historique-clair');
      for (const [tab, name] of [['about', 'apropos'], ['charts', 'graphiques'], ['records', 'records']]) {
        await showTab(page, tab);
        await shot(h, `exercices-fiche-${name}-clair`);
      }

      // Fiche ouverte par son adresse : « ← » mène à la liste
      await page.click('[data-action="fiche-back"]');
      await page.waitForSelector('.ex-row');
      assert.strictEqual(await hash(page), '#exercices');
    },
  },

  {
    name: 'fiche : exercice jamais pratiqué, id inconnu, séries sans charge',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');

      // Jamais pratiqué
      await gotoFiche(h, SQUAT);
      assert.strictEqual(await page.locator('#ex-fiche').getAttribute('data-state'), 'empty');
      assert.strictEqual(await page.locator('.ex-fiche__name').innerText(), 'Squat (Barre)');
      assert.strictEqual(await page.locator('[data-action="fiche-archive"]').count(), 1, 'actions disponibles');
      for (const tab of ['history', 'charts', 'records']) {
        await showTab(page, tab);
        assert.match(await page.locator('.ex-fiche__empty').innerText(), /Pas encore de séance/);
        assert.strictEqual(await page.locator('.ex-record, .ex-session, .ex-chart').count(), 0);
      }
      await shot(h, 'exercices-fiche-vide-sombre');
      await setTheme(page, 'light');
      await shot(h, 'exercices-fiche-vide-clair');
      await setTheme(page, 'dark');

      // Id inconnu
      await gotoFiche(h, 'nexiste-pas <b>');
      assert.strictEqual(await page.locator('#ex-fiche').getAttribute('data-state'), 'not-found');
      assert.match(await page.locator('#ex-fiche').innerText(), /Exercice introuvable/);
      await shot(h, 'exercices-fiche-introuvable');
      await page.click('[data-action="fiche-all"]');
      await page.waitForSelector('.ex-row');
      assert.strictEqual(await hash(page), '#exercices');

      // Poids du corps (répétitions seules) puis durée importée : pas de plantage
      const ids = { bodyweight: 'ex_pullup_wide', duration: 'ex_plank_duration' };
      await h.dbCall('dbPutSession', makeSession('p1', daysAgo(5), [
        block(ids.bodyweight, 'Traction (Prise large)', [set(0, 8), set(0, 12), set(0, 6, { completed: false })]),
        block(ids.duration, 'Planche (Durée)', [
          { type: 'normal', weight: 0, reps: 0, duration: 95, completed: true, isPR: false },
          { type: 'normal', weight: 0, reps: 0, duration: 60, completed: true, isPR: false },
        ]),
        // Une seule séance avec charge : pas de courbe, mais des records
        block(SQUAT, 'Squat (Barre)', [set(100, 5)]),
      ]));
      await recompute(page);

      await gotoFiche(h, ids.bodyweight);
      await showTab(page, 'records');
      assert.strictEqual(await record(page, 'reps'), '12 réps');
      assert.strictEqual(
        await page.locator('[data-record="e1rm"], [data-record="heaviest"], [data-record="volume"], #ex-fiche-rm').count(),
        0
      );
      assert.strictEqual(await record(page, 'sessions'), '1');
      assert.strictEqual(await record(page, 'sets'), '2');
      assert.strictEqual(await record(page, 'total-reps'), '20');
      await showTab(page, 'charts');
      assert.strictEqual(await page.locator('[data-chart="none"]').count(), 1);
      await showTab(page, 'history');
      assert.deepStrictEqual(
        await page.locator('.ex-set__value').allInnerTexts(),
        ['8 réps', '12 réps', '6 réps']
      );
      await shot(h, 'exercices-fiche-poids-du-corps');

      await gotoFiche(h, ids.duration);
      await showTab(page, 'records');
      assert.strictEqual(await record(page, 'duration'), '1:35');
      await showTab(page, 'history');
      assert.deepStrictEqual(await page.locator('.ex-set__value').allInnerTexts(), ['1:35', '1:00']);

      await gotoFiche(h, SQUAT);
      await showTab(page, 'records');
      assert.strictEqual(await record(page, 'e1rm'), '116,5 kg');
      await showTab(page, 'charts');
      assert.strictEqual(await page.locator('[data-chart="none"]').count(), 1, 'une seule séance : pas de courbe');
    },
  },

  // ── Modifier ───────────────────────────────────────────────────────────────

  {
    name: 'fiche : renommer un exercice personnalisé met à jour les séances, un doublon est refusé',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      const id = await createCustom(h, 'Curl pupitre');
      await h.dbCall('dbPutSession', makeSession('c1', daysAgo(4), [
        block(id, 'Curl pupitre', [set(20, 10)]),
        block(BENCH, 'Bench Press (Barre)', [set(80, 5)]),
      ]));
      await h.dbCall('dbPutSession', makeSession('c2', daysAgo(2), [
        block(id, 'Curl pupitre', [set(22.5, 8)]),
      ]));
      await recompute(page);

      await gotoFiche(h, id);
      assert.match(await page.locator('.ex-fiche__badges').innerText(), /Personnalisé/);
      assert.strictEqual(await page.locator('.ex-fiche__meta').innerText(), 'Haltère · Biceps');
      await showTab(page, 'records');
      assert.strictEqual(await record(page, 'heaviest'), '22,5 kg');

      await showTab(page, 'about');
      await page.click('[data-action="fiche-edit"]');
      await page.waitForSelector('#ex-form');
      assert.match(await page.locator('#ex-form-title').innerText(), /Modifier l'exercice/);
      assert.strictEqual(await page.inputValue('#ex-form-name'), 'Curl pupitre');
      assert.strictEqual(await page.evaluate(() => document.activeElement?.id), 'ex-form-name', 'focus sur le nom');
      await shot(h, 'exercices-formulaire-modification');

      // Doublon : nom d'un exercice du catalogue, à la casse et aux accents près
      await page.fill('#ex-form-name', '  bench  PRESS (barré) ');
      await page.click('[data-action="form-save"]');
      await page.waitForSelector('#ex-form-error:not(.hidden)');
      assert.match(await page.locator('#ex-form-error').innerText(), /existe déjà/);
      assert.strictEqual(await page.getAttribute('#ex-form-name', 'aria-invalid'), 'true');
      assert.strictEqual(await modalOpen(page), true, 'le formulaire reste ouvert');
      assert.strictEqual((await h.dbCall('dbGet', 'exercises', id)).name, 'Curl pupitre', 'rien n\'est écrit');
      await shot(h, 'exercices-formulaire-doublon');

      // L'erreur s'efface dès que le nom change
      await page.fill('#ex-form-name', 'Curl au pupitre');
      assert.strictEqual(await page.locator('#ex-form-error:not(.hidden)').count(), 0);

      // Catégorie : la liste de choix remplace le formulaire puis y revient
      await page.click('[data-action="form-pick-category"]');
      await page.waitForSelector('#modal-overlay .picker-option');
      assert.match(
        await page.locator('#modal-overlay .picker-option[aria-checked="true"]').innerText(),
        /Haltère/
      );
      await page.locator('#modal-overlay .picker-option', { hasText: 'Machine/Autre' }).click();
      await page.waitForSelector('#ex-form');
      assert.strictEqual(await page.inputValue('#ex-form-name'), 'Curl au pupitre', 'saisie conservée');
      assert.match(await page.locator('#ex-form-cat-value').innerText(), /Machine\/Autre/);

      // Partie du corps
      await page.click('[data-action="form-pick-muscle"]');
      await page.locator('#modal-overlay .picker-option', { hasText: 'Avant-bras' }).click();
      await page.waitForSelector('#ex-form');

      // Entrée dans le champ nom enregistre
      await page.locator('#ex-form-name').press('Enter');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
      await page.waitForFunction(() => document.querySelector('.ex-fiche__name')?.textContent === 'Curl au pupitre');
      assert.strictEqual(await page.locator('.ex-fiche__meta').innerText(), 'Machine/Autre · Avant-bras');

      const saved = await h.dbCall('dbGet', 'exercises', id);
      assert.strictEqual(saved.name, 'Curl au pupitre');
      assert.strictEqual(saved.category, 'machine');
      assert.strictEqual(saved.muscleGroup, 'forearms');
      assert.strictEqual(saved.isCustom, true);
      assert.strictEqual(saved.usageCount, 2, 'compteur d\'utilisation conservé');

      // Le nom recopié dans les séances a suivi ; les autres exercices sont intacts
      const sessions = await h.dbCall('dbGetAllSessions');
      const names = sessions.flatMap((s) => s.exercises.map((e) => `${s.id}:${e.exerciseName}`)).sort();
      assert.deepStrictEqual(names, ['c1:Bench Press (Barre)', 'c1:Curl au pupitre', 'c2:Curl au pupitre']);

      // L'historique de la fiche est toujours là
      await showTab(page, 'history');
      assert.strictEqual(await page.locator('.ex-session').count(), 2);

      // Renommage vers un nom déjà pris, en contournant la vérification : la
      // base refuse, et les séances ne sont pas touchées (transaction unique)
      const other = await createCustom(h, 'Curl marteau');
      const outcome = await page.evaluate(async ([target, taken]) => {
        const db = await import('./js/db.js');
        try {
          await db.dbTransaction(['exercises', 'sessions'], 'readwrite', (tx) => {
            const store = tx.objectStore('exercises');
            const req = store.get(target);
            req.onsuccess = () => {
              tx.objectStore('sessions').put({ id: 'fantome', startTime: 1, exercises: [] });
              store.put({ ...req.result, name: taken });
            };
          });
          return 'écrit';
        } catch (err) {
          return 'refusé';
        }
      }, [id, 'Curl marteau']);
      assert.strictEqual(outcome, 'refusé');
      assert.strictEqual((await h.dbCall('dbGetAllSessions')).length, 2, 'aucune écriture partielle');

      const viaApi = await page.evaluate(async ([target]) => {
        const { updateExercise } = await import('./js/pages/exercice-form.js');
        try {
          await updateExercise(target, { name: 'CURL MARTEAU', category: 'machine', muscleGroup: '' });
          return 'écrit';
        } catch (err) {
          return err.code;
        }
      }, [id]);
      assert.strictEqual(viaApi, 'duplicate');
      assert.ok(other);

      // Un exercice du catalogue ne se renomme pas, même par l'API
      const catalogue = await page.evaluate(async (bench) => {
        const { updateExercise } = await import('./js/pages/exercice-form.js');
        try {
          await updateExercise(bench, { name: 'Développé couché', category: 'barbell', muscleGroup: 'chest' });
          return 'écrit';
        } catch (err) {
          return err.code;
        }
      }, BENCH);
      assert.strictEqual(catalogue, 'not_custom');
      assert.strictEqual((await h.dbCall('dbGet', 'exercises', BENCH)).name, 'Bench Press (Barre)');
    },
  },

  // ── Supprimer ──────────────────────────────────────────────────────────────

  {
    name: 'fiche : la suppression demande confirmation, nettoie les routines et garde les séances',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      const id = await createCustom(h, 'Tirage <b>corde</b>');
      const routine = (rid, exercises) => ({
        id: rid, name: `Routine ${rid}`, exercises, createdAt: 1, updatedAt: 1, lastUsedAt: null,
      });
      const entry = (exerciseId) => ({ exerciseId, sets: [{ type: 'normal', reps: 10, weight: 20 }], note: '' });
      await h.dbCall('dbPutRoutine', routine('r1', [entry(BENCH), entry(id), entry(SQUAT)]));
      await h.dbCall('dbPutRoutine', routine('r2', [entry(id)]));
      await h.dbCall('dbPutRoutine', routine('r3', [entry(SQUAT)]));
      await h.dbCall('dbPutSession', makeSession('d1', daysAgo(6), [
        block(id, 'Tirage <b>corde</b>', [set(30, 12)]),
      ]));
      await recompute(page);

      // Depuis la liste, pour vérifier le retour après suppression
      await page.reload();
      await page.waitForSelector('.ex-row');
      await page.locator(`.ex-row[data-id="${id}"]`).click();
      await page.waitForSelector('#ex-fiche');
      assert.strictEqual(await page.locator('.ex-fiche__name').innerText(), 'Tirage <b>corde</b>', 'nom échappé');

      // Annuler : rien ne change
      await page.click('[data-action="fiche-delete"]');
      await page.waitForSelector('#modal-overlay .dialog');
      const message = await page.locator('#modal-overlay .dialog').innerText();
      assert.match(message, /Supprimer « Tirage <b>corde<\/b> » \?/);
      assert.match(message, /retiré de 2 routines/);
      assert.match(message, /1 séance de l'historique le contient/);
      assert.match(message, /irréversible/);
      await shot(h, 'exercices-suppression-confirmation');
      await page.click('[data-dialog="cancel"]');
      await settle(page);
      assert.ok(await h.dbCall('dbGet', 'exercises', id), 'toujours là après annulation');
      assert.strictEqual((await h.dbCall('dbGet', 'routines', 'r1')).exercises.length, 3);

      // Confirmer
      await page.click('[data-action="fiche-delete"]');
      await page.waitForSelector('#modal-overlay .dialog');
      await page.click('[data-dialog="confirm"]');
      await page.waitForSelector('.ex-row');
      await settle(page, 300);
      assert.strictEqual(await hash(page), '#exercices', 'retour à la liste');
      assert.strictEqual(await page.locator(`.ex-row[data-id="${id}"]`).count(), 0);

      assert.strictEqual(await h.dbCall('dbGet', 'exercises', id), undefined);
      const routines = await h.dbCall('dbGetAllRoutines');
      const byId = Object.fromEntries(routines.map((r) => [r.id, r.exercises.map((e) => e.exerciseId)]));
      assert.deepStrictEqual(byId, { r1: [BENCH, SQUAT], r2: [], r3: [SQUAT] });
      assert.strictEqual(routines.find((r) => r.id === 'r3').updatedAt, 1, 'routine non concernée intacte');

      const sessions = await h.dbCall('dbGetAllSessions');
      assert.strictEqual(sessions.length, 1);
      assert.strictEqual(sessions[0].exercises[0].exerciseName, 'Tirage <b>corde</b>', 'la séance garde le nom');

      // L'ancienne adresse de la fiche est gérée proprement
      await gotoFiche(h, id);
      assert.strictEqual(await page.locator('#ex-fiche').getAttribute('data-state'), 'not-found');

      // Exercice inutilisé : le message le dit
      const unused = await createCustom(h, 'Jamais servi');
      await gotoFiche(h, unused);
      await page.click('[data-action="fiche-delete"]');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.match(await page.locator('#modal-overlay .dialog').innerText(), /aucune routine ni aucune séance/);
      // Bouton retour : ferme la confirmation, ne supprime rien, reste sur la fiche
      await page.goBack();
      await settle(page, 300);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await hash(page), '#exercices/' + unused);
      assert.ok(await h.dbCall('dbGet', 'exercises', unused));
    },
  },

  // ── Archiver ───────────────────────────────────────────────────────────────

  {
    name: 'fiche : archiver et restaurer, sans toucher aux routines',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await h.dbCall('dbPutRoutine', {
        id: 'r1', name: 'Push', createdAt: 1, updatedAt: 1, lastUsedAt: null,
        exercises: [{ exerciseId: BENCH, sets: [{ type: 'normal', reps: 8, weight: 80 }], note: '' }],
      });
      await seedBench(h);
      await page.reload();
      await page.waitForSelector('.ex-row');

      await page.locator(`.ex-row[data-id="${BENCH}"]`).click();
      await page.waitForSelector('#ex-fiche');
      await page.click('[data-action="fiche-archive"]');
      await page.waitForSelector('[data-badge="archived"]');
      assert.match(await page.locator('[data-badge="archived"]').innerText(), /Archivé/);
      assert.strictEqual(await page.locator('[data-action="fiche-restore"]').count(), 1);
      assert.strictEqual(await page.locator('[data-action="fiche-archive"]').count(), 0);
      assert.match(await page.locator('#ex-fiche-panel').innerText(), /Archivé : il n'est plus proposé/);
      await shot(h, 'exercices-fiche-archivee');
      await showTab(page, 'history');
      assert.strictEqual(await page.locator('.ex-session').count(), 3, 'historique toujours affiché');
      await showTab(page, 'about');

      const archived = await h.dbCall('dbGet', 'exercises', BENCH);
      assert.strictEqual(archived.isArchived, true);
      assert.strictEqual(archived.usageCount, 3, 'compteur conservé');
      assert.strictEqual((await h.dbCall('dbGet', 'routines', 'r1')).exercises.length, 1, 'routine intacte');

      // La liste ne le montre plus… sauf dans les archives
      await page.click('[data-action="fiche-back"]');
      await page.waitForSelector('.ex-row');
      assert.strictEqual(await page.locator(`.ex-row[data-id="${BENCH}"]`).count(), 0);

      await page.click('#ex-btn-menu');
      await page.locator('#modal-overlay .dialog__choice', { hasText: 'Afficher les archives' }).click();
      await page.waitForSelector(`.ex-row[data-id="${BENCH}"]`);
      assert.strictEqual(await page.locator('.ex-row').count(), 1);
      assert.match(await page.locator('#ex-chips').innerText(), /Archives/);

      // Restaurer depuis la fiche
      await page.locator(`.ex-row[data-id="${BENCH}"]`).click();
      await page.waitForSelector('#ex-fiche');
      await page.click('[data-action="fiche-restore"]');
      await page.waitForSelector('[data-action="fiche-archive"]');
      assert.strictEqual(await page.locator('[data-badge="archived"]').count(), 0);
      assert.strictEqual((await h.dbCall('dbGet', 'exercises', BENCH)).isArchived, false);

      // Retour : le mode « archives » est conservé, et la liste est maintenant vide
      await page.click('[data-action="fiche-back"]');
      await page.waitForSelector('#ex-list-container .empty-state');
      assert.match(await page.locator('#ex-list-container .empty-state').innerText(), /Aucun exercice archivé/);
      await shot(h, 'exercices-archives-vides');

      // Le menu propose alors de les masquer ; la pastille aussi
      await page.click('#ex-btn-menu');
      assert.strictEqual(
        await page.locator('#modal-overlay .dialog__choice', { hasText: 'Masquer les archives' }).count(),
        1
      );
      await page.keyboard.press('Escape');
      await page.click('[data-action="hide-archives"]');
      await page.waitForSelector(`.ex-row[data-id="${BENCH}"]`);
      assert.strictEqual(await page.locator('#ex-chips.hidden').count(), 1);
    },
  },

  // ── Liste ──────────────────────────────────────────────────────────────────

  {
    name: 'liste : libellés traduits, saisie affichée telle quelle, clavier, cibles de 44 px',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await page.waitForSelector('.ex-row');
      await shot(h, 'exercices-liste-sombre');

      // Boutons à icône : nommés (traduits) et assez grands
      assert.deepStrictEqual(
        await page.locator('#ex-actions button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))),
        ['Rechercher', 'Filtrer', 'Trier', 'Plus d\'actions']
      );
      const buttons = await minSize(page, '#ex-actions button');
      assert.ok(buttons.count === 4 && buttons.width >= 44 && buttons.height >= 44, JSON.stringify(buttons));
      const rows = await minSize(page, '.ex-row');
      assert.ok(rows.height >= 44, JSON.stringify(rows));
      assert.strictEqual(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        'pas de débordement horizontal'
      );

      // Tri : libellés traduits, liste parcourable au clavier
      await page.locator('#ex-btn-sort').focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('#modal-overlay .picker-option');
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .picker-option__label').allInnerTexts(),
        ['Nom (A → Z)', 'Nom (Z → A)', 'Les plus utilisés', 'Dernière exécution']
      );
      const options = await minSize(page, '#modal-overlay .picker-option');
      assert.ok(options.height >= 44, JSON.stringify(options));
      assert.match(await page.evaluate(() => document.activeElement.textContent), /A → Z/, 'focus sur le choix courant');
      await shot(h, 'exercices-tri');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
      const names = await page.locator('.ex-row .exercise-item__name').allInnerTexts();
      assert.deepStrictEqual(names, [...names].sort((a, b) => b.localeCompare(a, 'fr', { sensitivity: 'base', numeric: true })));

      // Filtre au clavier, pastille pour le retirer
      await page.locator('#ex-btn-filter').focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('#modal-overlay .ex-filter__opt');
      assert.strictEqual(await page.locator('#modal-overlay .ex-filter__opt').count(), 20, '12 parties du corps + 8 catégories');
      const filterTargets = await minSize(page, '#modal-overlay button');
      assert.ok(filterTargets.height >= 44 && filterTargets.width >= 44, JSON.stringify(filterTargets));
      await page.locator('#modal-overlay .ex-filter__opt', { hasText: 'Jambes' }).press('Enter');
      assert.strictEqual(
        await page.locator('#modal-overlay .ex-filter__opt[aria-pressed="true"]').innerText(),
        'Jambes'
      );
      await page.locator('[data-action="filter-done"]').press('Enter');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
      assert.strictEqual(await page.evaluate(() => document.activeElement?.id), 'ex-btn-filter', 'le focus revient au bouton');
      assert.ok((await page.locator('.ex-row').count()) < names.length);
      const chip = await minSize(page, '#ex-chips .ex-chip');
      assert.ok(chip.height >= 44 && chip.width >= 44, JSON.stringify(chip));
      assert.strictEqual(
        await page.locator('#ex-chips .ex-chip').getAttribute('aria-label'),
        'Retirer le filtre Jambes'
      );

      // Recherche sans résultat : la saisie telle que tapée, échappée
      await page.click('#ex-btn-search');
      assert.strictEqual(await page.evaluate(() => document.activeElement?.id), 'ex-search-input');
      await page.fill('#ex-search-input', 'Zzé <i>QUOI</i>');
      const empty = page.locator('#ex-list-container .empty-state');
      assert.match(await empty.innerText(), /Aucun exercice trouvé/);
      assert.match(await empty.innerText(), /Aucun résultat pour « Zzé <i>QUOI<\/i> »/);
      assert.strictEqual(await empty.locator('i:not(.fa-solid)').count(), 0, 'pas de HTML injecté');
      await shot(h, 'exercices-recherche-vide');

      // Échap ferme la recherche ; le filtre reste
      await page.keyboard.press('Escape');
      assert.strictEqual(await page.locator('#ex-search-bar.search-bar--open').count(), 0);
      assert.ok((await page.locator('.ex-row').count()) > 0);
      assert.strictEqual(await page.locator('#ex-chips .ex-chip').count(), 1);

      // Filtre sans résultat
      await page.click('[data-action="clear-filter"]');
      assert.strictEqual(await page.locator('.ex-row').count(), names.length);

      await setTheme(page, 'light');
      await shot(h, 'exercices-liste-clair');
    },
  },

  {
    name: 'liste : libellés en anglais, tri dans la langue active',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await page.evaluate(() => localStorage.setItem('gm-locale', 'en'));
      await page.reload();
      await page.waitForSelector('.ex-row');

      assert.strictEqual(await page.getAttribute('#ex-btn-menu', 'aria-label'), 'More actions');
      await page.click('#ex-btn-sort');
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .picker-option__label').allInnerTexts(),
        ['Name (A → Z)', 'Name (Z → A)', 'Most used', 'Last performed']
      );
      await page.keyboard.press('Escape');

      await page.click('#ex-btn-search');
      await page.fill('#ex-search-input', 'Nothing Here');
      assert.match(await page.locator('#ex-list-container .empty-state').innerText(), /No results for “Nothing Here”/);

      await page.locator('#ex-search-close').click();
      await page.locator(`.ex-row[data-id="${BENCH}"]`).click();
      await page.waitForSelector('#ex-fiche');
      assert.deepStrictEqual(
        await page.locator('.ex-tab').allInnerTexts(),
        ['About', 'History', 'Charts', 'Records']
      );
      await page.waitForSelector('#ex-fiche-instructions:not([hidden]) .ex-steps__item');
      assert.match(await page.locator('#ex-fiche-instructions').innerText(), /Lie flat on a bench/);
      await showTab(page, 'history');
      assert.match(await page.locator('#ex-fiche').innerText(), /No workout yet/);
      assert.strictEqual(await page.getAttribute('[data-action="fiche-back"]', 'aria-label'), 'Back');
    },
  },

  {
    name: 'liste : render() deux fois ne double pas les écouteurs, destroy() les retire tous',
    async run(h) {
      const { page } = h;
      await h.goto('profil');

      const counts = await page.evaluate(async () => {
        const { default: ExercicesPage } = await import('./js/pages/exercices.js');
        const host = document.createElement('div');
        document.body.appendChild(host);

        // Recense les écouteurs posés (tous le sont avec un signal d'annulation)
        const registered = [];
        for (const target of [host, document]) {
          const original = target.addEventListener.bind(target);
          target.addEventListener = (type, fn, opts) => {
            if (opts && opts.signal) registered.push({ where: target === host ? 'host' : 'document', type, signal: opts.signal });
            return original(type, fn, opts);
          };
        }
        const live = () => registered.filter((r) => !r.signal.aborted);
        const liveClicks = () => live().filter((r) => r.where === 'host' && r.type === 'click').length;

        const instance = new ExercicesPage(host, { id: null });
        await instance.render();
        const once = { total: live().length, clicks: liveClicks(), rows: host.querySelectorAll('.ex-row').length };
        await Promise.all([instance.render(), instance.render()]);
        const twice = { total: live().length, clicks: liveClicks(), rows: host.querySelectorAll('.ex-row').length };
        instance.destroy();
        const after = live().length;
        host.remove();
        return { once, twice, after };
      });

      assert.ok(counts.once.rows > 50, 'la liste est rendue');
      assert.strictEqual(counts.once.clicks, 1);
      assert.deepStrictEqual(counts.twice, counts.once, 'mêmes écouteurs, même liste après trois rendus');
      assert.strictEqual(counts.after, 0, 'destroy() retire tout');
    },
  },

  // ── Création ───────────────────────────────────────────────────────────────

  {
    name: 'création : validation, doublon, focus, bouton retour dans le formulaire et ses listes',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.click('.bottom-nav__item[data-route="exercices"]');
      await page.waitForSelector('.ex-row');
      const total = await page.locator('.ex-row').count();

      const openForm = async () => {
        await page.click('#ex-btn-menu');
        await page.locator('#modal-overlay .dialog__choice', { hasText: 'Créer un exercice' }).click();
        await page.waitForSelector('#ex-form');
      };

      await openForm();
      assert.match(await page.locator('#ex-form-title').innerText(), /Nouvel exercice/);
      assert.strictEqual(await page.evaluate(() => document.activeElement?.id), 'ex-form-name', 'focus sur le nom');
      assert.strictEqual(await page.isDisabled('[data-action="form-save"]'), true, 'nom vide : enregistrement impossible');
      const formTargets = await minSize(page, '#ex-form button, #ex-form input');
      assert.ok(formTargets.height >= 44, JSON.stringify(formTargets));
      await shot(h, 'exercices-formulaire-creation');

      // Des espaces seuls ne font pas un nom
      await page.fill('#ex-form-name', '   ');
      assert.strictEqual(await page.isDisabled('[data-action="form-save"]'), true);

      // Bouton retour sur le formulaire : il se ferme, on reste sur l'onglet
      await page.goBack();
      await settle(page, 300);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await hash(page), '#exercices');

      // Bouton retour sur une liste de choix : on revient au formulaire, saisie conservée
      await openForm();
      await page.fill('#ex-form-name', 'Tirage menton');
      await page.click('[data-action="form-pick-category"]');
      await page.waitForSelector('#modal-overlay .picker-option');
      assert.strictEqual(await page.locator('#modal-overlay .picker-option').count(), 8);
      await shot(h, 'exercices-formulaire-categorie');
      await page.goBack();
      await page.waitForSelector('#ex-form');
      await settle(page, 300);
      assert.strictEqual(await hash(page), '#exercices');
      assert.strictEqual(await page.inputValue('#ex-form-name'), 'Tirage menton');
      assert.match(await page.locator('#ex-form-cat-value').innerText(), /Barre à disques/, 'choix inchangé');
      assert.strictEqual(
        await page.evaluate(() => document.activeElement?.dataset.action),
        'form-pick-category',
        'le focus revient sur le bouton de la liste'
      );

      // Échap sur une liste de choix : même chose
      await page.click('[data-action="form-pick-muscle"]');
      await page.waitForSelector('#modal-overlay .picker-option');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#ex-form');
      assert.strictEqual(await page.inputValue('#ex-form-name'), 'Tirage menton');

      // Choix d'une partie du corps
      await page.click('[data-action="form-pick-muscle"]');
      await page.locator('#modal-overlay .picker-option', { hasText: 'Épaules' }).click();
      await page.waitForSelector('#ex-form');
      assert.match(await page.locator('#ex-form-muscle-value').innerText(), /Épaules/);

      // Doublon (catalogue) refusé avec un message clair
      await page.fill('#ex-form-name', 'squat (barre)');
      await page.click('[data-action="form-save"]');
      await page.waitForSelector('#ex-form-error:not(.hidden)');
      assert.match(await page.locator('#ex-form-error').innerText(), /Ce nom d'exercice existe déjà/);
      assert.strictEqual((await h.dbCall('dbGetAllExercises')).length, total);

      // Enregistrement
      await page.fill('#ex-form-name', '  Tirage   menton ');
      await page.click('[data-action="form-save"]');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
      await page.waitForSelector('.ex-row--highlight');
      const created = (await h.dbCall('dbGetAllExercises')).find((e) => e.name === 'Tirage menton');
      assert.ok(created, 'nom nettoyé de ses espaces superflus');
      assert.strictEqual(created.isCustom, true);
      assert.strictEqual(created.category, 'barbell');
      assert.strictEqual(created.muscleGroup, 'shoulders');
      assert.strictEqual(created.isArchived, false);
      assert.match(
        await page.locator(`.ex-row[data-id="${created.id}"] .exercise-item__meta`).innerText(),
        /Épaules · Personnalisé/
      );
      assert.strictEqual(
        await page.evaluate((id) => {
          const box = document.querySelector(`.ex-row[data-id="${id}"]`).getBoundingClientRect();
          return box.top >= 0 && box.bottom <= window.innerHeight;
        }, created.id),
        true,
        'le nouvel exercice est amené à l\'écran'
      );

      // Un exercice archivé bloque aussi son nom, avec un message qui le dit
      await page.evaluate(async (id) => {
        const { setExerciseArchived } = await import('./js/pages/exercice-form.js');
        await setExerciseArchived(id, true);
      }, created.id);
      await openForm();
      await page.fill('#ex-form-name', 'tirage menton');
      await page.click('[data-action="form-save"]');
      await page.waitForSelector('#ex-form-error:not(.hidden)');
      assert.match(await page.locator('#ex-form-error').innerText(), /archivé porte déjà ce nom/);

      // « Annuler » ferme ; le retour suivant quitte l'onglet (aucune entrée résiduelle)
      await page.click('[data-action="form-cancel"]');
      await settle(page, 300);
      assert.strictEqual(await modalOpen(page), false);
      await page.goBack();
      await page.waitForSelector('.bottom-nav__item.active[data-route="profil"]');
    },
  },

  // ── Appui long, séance en cours ────────────────────────────────────────────

  {
    name: 'liste : l\'appui long propose les actions ; modification et suppression refusées pendant une séance',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      const id = await createCustom(h, 'Aaa perso');
      await page.reload();
      await page.waitForSelector(`.ex-row[data-id="${id}"]`);

      const longPress = async (selector) => {
        // Le catalogue est long : la ligne peut être sous le bas de l'écran
        await page.locator(selector).scrollIntoViewIfNeeded();
        const box = await page.locator(selector).boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.waitForSelector('#modal-overlay .dialog--choices');
        await page.mouse.up();
        await settle(page);
      };

      // Exercice du catalogue : fiche, archiver — rien d'autre
      await longPress(`.ex-row[data-id="${BENCH}"]`);
      assert.strictEqual(await hash(page), '#exercices', 'le relâchement n\'ouvre pas la fiche');
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .dialog__choice-label').allInnerTexts(),
        ['Voir la fiche', 'Archiver']
      );
      await page.keyboard.press('Escape');
      await settle(page);

      // Exercice personnalisé : aussi modifier et supprimer (avec confirmation)
      await longPress(`.ex-row[data-id="${id}"]`);
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .dialog__choice-label').allInnerTexts(),
        ['Voir la fiche', 'Modifier', 'Archiver', 'Supprimer']
      );
      await page.locator('#modal-overlay .dialog__choice', { hasText: 'Supprimer' }).click();
      await page.waitForSelector('#modal-overlay .dialog:not(.dialog--choices)');
      assert.match(await page.locator('#modal-overlay .dialog').innerText(), /Supprimer « Aaa perso » \?/);
      await page.click('[data-dialog="cancel"]');
      await settle(page);
      assert.ok(await h.dbCall('dbGet', 'exercises', id), 'pas de suppression sans confirmation');

      // Un tap normal ouvre toujours la fiche après un appui long
      await page.locator(`.ex-row[data-id="${id}"]`).click();
      await page.waitForSelector('#ex-fiche');

      // Séance en cours : ni modification ni suppression (l'écran de séance
      // réécrit sa copie des exercices en fin de séance)
      await page.evaluate(async () => {
        const { setState } = await import('./js/store.js');
        setState('activeSession', { id: 'en-cours', exercises: [] });
      });
      await page.click('[data-action="fiche-edit"]');
      await page.waitForSelector('.toast--warning');
      assert.match(await page.locator('.toast--warning').first().innerText(), /séance est en cours/);
      assert.strictEqual(await modalOpen(page), false);
      await page.click('[data-action="fiche-delete"]');
      await settle(page);
      assert.strictEqual(await modalOpen(page), false);
      assert.ok(await h.dbCall('dbGet', 'exercises', id));

      // Fin de séance : la fiche se met à jour sans être recréée
      await h.dbCall('dbPutSession', makeSession('f1', daysAgo(0), [
        block(id, 'Aaa perso', [set(50, 5)]),
      ]));
      await recompute(page);
      await page.evaluate(async () => {
        const { setState } = await import('./js/store.js');
        setState('activeSession', null);
        document.querySelector('#ex-fiche').setAttribute('data-marque', '1');
        document.dispatchEvent(new CustomEvent('session-complete', { bubbles: true }));
      });
      await page.waitForFunction(() => document.querySelector('#ex-fiche')?.dataset.state === 'ready');
      await showTab(page, 'history');
      await page.waitForSelector('.ex-session[data-session-id="f1"]');
      await showTab(page, 'records');
      assert.match(await record(page, 'last'), /^Aujourd.hui$/);
      assert.strictEqual(await record(page, 'volume'), '250 kg');
      assert.match(await recordSub(page, 'volume'), /^50 kg × 5 · /);

      // « ← » fait toujours un vrai retour vers la liste
      await page.click('[data-action="fiche-back"]');
      await page.waitForSelector('.ex-row');
      assert.strictEqual(await hash(page), '#exercices');
    },
  },
];
