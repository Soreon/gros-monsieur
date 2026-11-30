/**
 * historique-vues.test.cjs — Page Historique, parité Strong : calendrier
 * (mois, jours marqués, navigation, premier jour de la semaine), recherche et
 * filtre par exercice, partage d'une séance en texte, route
 * `#historique/<id>`, exercices de l'éditeur (ajouter, remplacer, retirer) et
 * « dernière utilisation » de la routine d'origine.
 *
 * Les séances sont écrites directement en base, comme dans
 * historique.test.cjs. L'horloge est figée au 20 janvier 2026 : le calendrier
 * s'ouvre sur le mois courant.
 */
const assert = require('node:assert');

const BENCH = 'ex_bench_press_barbell';
const SQUAT = 'ex_squat_barbell';
const FRONT = 'ex_front_squat_barbell';

/** 20 janvier 2026 à midi, heure de Paris. */
const NOW = new Date('2026-01-20T11:00:00Z');

const settle = (page, ms = 150) => page.waitForTimeout(ms);

async function back(page) {
  await page.goBack();
  await settle(page);
}

const hash = (page) => page.evaluate(() => location.hash);

const set = (weight, reps, extra = {}) => ({
  type: 'normal', weight, reps, completed: true, isPR: false, ...extra,
});

const timer = (duration = 90) => ({
  type: 'timer', duration, completed: true, weight: 0, reps: 0, isPR: false,
});

/** Séance du `day` janvier 2026 à 18 h (ou à la date donnée dans `extra`). */
function makeSession(id, day, exercises, extra = {}) {
  const startTime = new Date(2026, 0, day, 18, 0, 0).getTime();
  return {
    id, routineId: null, name: `Séance ${id}`, startTime, endTime: startTime + 3600_000,
    duration: 3600, exercises, totalVolume: 0, prCount: 0, createdAt: startTime, ...extra,
  };
}

const exo = (exerciseId, sets, extra = {}) => ({
  exerciseId, exerciseName: `copie de ${exerciseId}`, sets, note: '', bestSet: null, ...extra,
});

const recompute = (h) =>
  h.page.evaluate(async () => (await import('./js/utils/stats.js')).recomputeDerived());

async function seed(h, sessions, { route = 'historique' } = {}) {
  await h.page.clock.setFixedTime(NOW);
  await h.goto('profil');
  for (const s of sessions) await h.dbCall('dbPutSession', s);
  await recompute(h);
  await h.goto(route);
  if (route === 'historique' && sessions.length) await h.page.waitForSelector('.hist-card');
}

const getSession = (h, id) => h.dbCall('dbGet', 'sessions', id);
const getExercise = (h, id) => h.dbCall('dbGet', 'exercises', id);

async function setTheme(page, theme) {
  await page.evaluate(async (th) => (await import('./js/theme.js')).setTheme(th), theme);
}

async function shot(h, name) {
  await h.page.waitForTimeout(400);
  return h.shot(name);
}

const cardIds = (page) =>
  page.locator('.hist-card').evaluateAll((els) => els.map((e) => e.dataset.sessionId));

/** Numéros des jours du calendrier qui portent la classe donnée. */
const calDays = (page, cls) =>
  page.locator(`.hist-cal__day.${cls} .hist-cal__num`).allInnerTexts();

const openCalendar = async (page) => {
  await page.click('.hist-switch__btn[data-mode="calendar"]');
  await page.waitForSelector('.hist-cal');
};

async function assertTargets(page, scope) {
  const small = await page.evaluate((sel) => {
    return [...document.querySelectorAll(`${sel} button`)]
      .map((b) => ({ r: b.getBoundingClientRect(), label: b.className }))
      .filter(({ r }) => r.width > 0 && (r.width < 44 || r.height < 44))
      .map(({ r, label }) => `${label} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }, scope);
  assert.deepStrictEqual(small, [], 'boutons de moins de 44 px');
}

/** Rien ne dépasse de l'écran en largeur. */
async function assertNoOverflow(page) {
  const over = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll('#page-container *')]
      .filter((el) => el.getBoundingClientRect().right > width + 0.5)
      .map((el) => el.className || el.tagName).slice(0, 5);
  });
  assert.deepStrictEqual(over, [], 'éléments qui dépassent à droite');
}

/** Janvier 2026 (4 séances, dont deux le 12) et une séance en décembre 2025. */
const CALENDAR_SESSIONS = () => [
  makeSession('dec', 1, [exo(BENCH, [set(90, 5)])], {
    startTime: new Date(2025, 11, 15, 18).getTime(), endTime: new Date(2025, 11, 15, 19).getTime(),
  }),
  makeSession('j5', 5, [exo(BENCH, [set(100, 5)])]),
  makeSession('j12a', 12, [exo(SQUAT, [set(100, 5)])], {
    startTime: new Date(2026, 0, 12, 8).getTime(), endTime: new Date(2026, 0, 12, 9).getTime(),
  }),
  makeSession('j12b', 12, [exo(BENCH, [set(100, 5)])]),
  makeSession('j14', 14, [exo(SQUAT, [set(110, 5)])], { duration: 5400 }),
];

module.exports = [
  {
    name: 'calendrier : mois courant, jours marqués, total du mois, tap sur un jour, navigation entre mois',
    async run(h) {
      const { page } = h;
      await seed(h, CALENDAR_SESSIONS());

      // La liste reste la présentation par défaut
      assert.strictEqual(await page.locator('.hist-month').count(), 2);
      assert.strictEqual(
        await page.locator('.hist-switch__btn[data-mode="list"]').getAttribute('aria-pressed'), 'true'
      );

      await openCalendar(page);
      assert.strictEqual(await page.locator('.hist-cal').getAttribute('data-month'), '2026-01');
      assert.strictEqual(await page.locator('.hist-cal__title').innerText(), 'Janvier 2026');
      assert.deepStrictEqual(
        (await page.locator('.hist-cal__weekday').allInnerTexts()).map((s) => s.toLowerCase()),
        ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'], 'semaine du lundi au dimanche'
      );
      // Le 1er janvier 2026 est un jeudi : trois cases vides avant lui
      assert.strictEqual(await page.locator('.hist-cal__blank').count(), 3);
      assert.strictEqual(await page.locator('.hist-cal__day').count(), 31);

      assert.deepStrictEqual(await calDays(page, 'hist-cal__day--has'), ['5', '12', '14']);
      assert.deepStrictEqual(await calDays(page, 'hist-cal__day--today'), ['20']);
      assert.strictEqual(await page.locator('.hist-cal__day[data-day="2026-01-12"] .hist-cal__count').innerText(), '2');
      assert.strictEqual(await page.locator('.hist-cal__day[data-day="2026-01-05"] .hist-cal__count').count(), 0);
      // Seuls les jours d'entraînement sont des boutons
      assert.strictEqual(await page.locator('button.hist-cal__day').count(), 3);
      assert.match(
        await page.locator('.hist-cal__day[data-day="2026-01-12"]').getAttribute('aria-label'),
        /lundi 12 janvier 2026, 2 entraînements/
      );

      // Total du mois, puis ses séances (les plus récentes d'abord)
      const summary = (await page.locator('.hist-cal__summary').innerText()).replace(/\s/g, ' ');
      assert.strictEqual(summary, '4 entraînements · 4h 30m · 2 050 kg');
      assert.deepStrictEqual(await cardIds(page), ['j14', 'j12b', 'j12a', 'j5']);

      // Mois courant : pas de mois suivant, ni de bouton « Aujourd'hui »
      assert.strictEqual(await page.locator('[data-cal="next"]').isDisabled(), true);
      assert.strictEqual(await page.locator('[data-cal="prev"]').isDisabled(), false);
      assert.strictEqual(await page.locator('[data-cal="today"]').count(), 0);
      await assertTargets(page, '#page-container');
      await assertNoOverflow(page);
      await shot(h, 'historique-calendrier-sombre-fr');

      // Tap sur un jour → ses séances ; second tap → retour au mois
      await page.click('.hist-cal__day[data-day="2026-01-12"]');
      assert.deepStrictEqual(await cardIds(page), ['j12b', 'j12a']);
      assert.strictEqual(await page.locator('.hist-cal__day-title').innerText(), 'LUNDI 12 JANVIER 2026');
      assert.strictEqual(
        await page.locator('.hist-cal__day[data-day="2026-01-12"]').getAttribute('aria-pressed'), 'true'
      );
      await setTheme(page, 'light');
      await shot(h, 'historique-calendrier-clair-fr');
      await setTheme(page, 'dark');

      // Une séance du jour s'ouvre ; « retour » ramène au calendrier, jour gardé
      await page.click('.hist-card[data-session-id="j12a"]');
      await page.waitForSelector('#hist-edit-btn');
      await back(page);
      await page.waitForSelector('.hist-cal');
      assert.deepStrictEqual(await cardIds(page), ['j12b', 'j12a']);

      await page.click('.hist-cal__day[data-day="2026-01-12"]');
      assert.strictEqual((await cardIds(page)).length, 4, 'second tap : toutes les séances du mois');
      assert.strictEqual(await page.locator('.hist-cal__day-title').count(), 0);

      // Mois précédent : décembre 2025, la plus ancienne séance → pas plus loin
      await page.click('[data-cal="prev"]');
      assert.strictEqual(await page.locator('.hist-cal__title').innerText(), 'Décembre 2025');
      assert.deepStrictEqual(await calDays(page, 'hist-cal__day--has'), ['15']);
      assert.deepStrictEqual(await calDays(page, 'hist-cal__day--today'), []);
      assert.deepStrictEqual(await cardIds(page), ['dec']);
      assert.strictEqual(await page.locator('[data-cal="prev"]').isDisabled(), true);
      assert.strictEqual(await page.locator('[data-cal="next"]').isDisabled(), false);

      // Le calendrier et son mois sont retrouvés après un changement d'onglet
      await page.click('.bottom-nav__item[data-route="profil"]');
      await page.waitForSelector('.bottom-nav__item.active[data-route="profil"]');
      await page.click('.bottom-nav__item[data-route="historique"]');
      await page.waitForSelector('.hist-cal');
      assert.strictEqual(await page.locator('.hist-cal__title').innerText(), 'Décembre 2025');

      // « Aujourd'hui » ramène au mois courant
      await page.click('[data-cal="today"]');
      assert.strictEqual(await page.locator('.hist-cal__title').innerText(), 'Janvier 2026');

      // Retour à la liste
      await page.click('.hist-switch__btn[data-mode="list"]');
      assert.strictEqual(await page.locator('.hist-cal').count(), 0);
      assert.strictEqual(await page.locator('.hist-month').count(), 2);
    },
  },

  {
    name: 'calendrier : la semaine commence le jour réglé (settings.firstDayOfWeek = 0 → dimanche)',
    async run(h) {
      const { page } = h;
      await h.page.clock.setFixedTime(NOW);
      await h.goto('profil');
      await page.evaluate(async () => {
        const db = await import('./js/db.js');
        await db.dbUpdateProfile((p) => { p.settings.firstDayOfWeek = 0; });
      });
      for (const s of CALENDAR_SESSIONS()) await h.dbCall('dbPutSession', s);
      await recompute(h);
      await h.goto('historique');
      await page.waitForSelector('.hist-card');
      await openCalendar(page);

      assert.deepStrictEqual(
        (await page.locator('.hist-cal__weekday').allInnerTexts()).map((s) => s.toLowerCase()),
        ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam']
      );
      assert.strictEqual(await page.locator('.hist-cal__blank').count(), 4, 'jeudi 1er : quatre cases vides');
      // Le 12 (un lundi) tombe en deuxième colonne
      const col = await page.evaluate(() => {
        const grid = document.querySelector('.hist-cal__grid');
        const index = [...grid.children].indexOf(grid.querySelector('[data-day="2026-01-12"]'));
        return index % 7;
      });
      assert.strictEqual(col, 1);
      await shot(h, 'historique-calendrier-dimanche');
    },
  },

  {
    name: 'calendrier en anglais : mois, jours et total traduits (sombre et clair)',
    async run(h) {
      const { page } = h;
      await h.page.clock.setFixedTime(NOW);
      await h.goto('profil');
      await page.evaluate(() => localStorage.setItem('gm-locale', 'en'));
      await page.reload();
      await page.waitForSelector('#page-container .page');
      for (const s of CALENDAR_SESSIONS()) await h.dbCall('dbPutSession', s);
      await recompute(h);
      await h.goto('historique');
      await page.waitForSelector('.hist-card');
      await openCalendar(page);

      assert.strictEqual(await page.locator('.hist-cal__title').innerText(), 'January 2026');
      assert.deepStrictEqual(
        (await page.locator('.hist-cal__weekday').allInnerTexts()).map((s) => s.toLowerCase()),
        ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
      );
      assert.strictEqual(
        (await page.locator('.hist-cal__summary').innerText()).replace(/\s/g, ' '),
        '4 workouts · 4h 30m · 2,050 kg'
      );
      assert.match(
        await page.locator('.hist-cal__day[data-day="2026-01-05"]').getAttribute('aria-label'),
        /Monday, January 5, 2026, 1 workout$/
      );
      assert.strictEqual(await page.getAttribute('#hist-search', 'placeholder'), 'Workout or exercise…');
      await assertNoOverflow(page);
      await shot(h, 'historique-calendrier-sombre-en');

      await page.click('[data-cal="prev"]');
      assert.strictEqual(await page.locator('.hist-cal__title').innerText(), 'December 2025');
      assert.strictEqual(await page.locator('[data-cal="today"]').innerText(), 'Today');
      await page.click('[data-cal="today"]');
      await page.click('.hist-cal__day[data-day="2026-01-14"]');
      assert.strictEqual(await page.locator('.hist-cal__day-title').innerText(), 'WEDNESDAY, JANUARY 14, 2026');
      await setTheme(page, 'light');
      await shot(h, 'historique-calendrier-clair-en');
    },
  },

  {
    name: 'recherche (nom de séance ou d\'exercice, sans accents) et filtre par exercice, liste et calendrier',
    async run(h) {
      const { page } = h;
      await h.page.clock.setFixedTime(NOW);
      await h.goto('profil');
      const benchName = (await getExercise(h, BENCH)).name;
      const squatName = (await getExercise(h, SQUAT)).name;
      await seed(h, [
        makeSession('haut', 5, [exo(BENCH, [set(100, 5)])], { name: 'Haut du corps' }),
        makeSession('jambes', 7, [exo(SQUAT, [set(100, 5)])], { name: 'Jambes' }),
        makeSession('libre', 9, [exo(BENCH, [set(80, 5)]), exo(SQUAT, [set(80, 5)])], { name: 'Séance libre' }),
        makeSession('ancien', 11, [exo('ex_disparu', [set(10, 10)], { exerciseName: 'Tirage maison' })], { name: 'Dos' }),
      ]);
      assert.strictEqual(await page.locator('.hist-found').count(), 0, 'pas de compteur sans filtre');

      // Par nom de séance ; la frappe ne fait pas perdre le focus
      await page.click('#hist-search');
      await page.keyboard.type('jambe');
      assert.deepStrictEqual(await cardIds(page), ['jambes']);
      assert.strictEqual(await page.locator('.hist-found').innerText(), '1 séance trouvée');
      assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'hist-search');
      await page.keyboard.type('s');
      assert.deepStrictEqual(await cardIds(page), ['jambes']);

      // Sans accents ni majuscules
      await page.fill('#hist-search', 'SEANCE LIB');
      assert.deepStrictEqual(await cardIds(page), ['libre']);

      // Par nom d'exercice (nom actuel du catalogue)
      await page.fill('#hist-search', squatName.split(' ')[0].toLowerCase());
      assert.deepStrictEqual(await cardIds(page), ['libre', 'jambes']);
      assert.strictEqual(await page.locator('.hist-found').innerText(), '2 séances trouvées');
      // … ou nom gardé dans la séance, pour un exercice supprimé depuis
      await page.fill('#hist-search', 'tirage');
      assert.deepStrictEqual(await cardIds(page), ['ancien']);
      await shot(h, 'historique-recherche');

      // Aucun résultat → message et remise à zéro
      await page.fill('#hist-search', 'zzz');
      assert.strictEqual(await page.locator('.hist-card').count(), 0);
      assert.strictEqual(await page.locator('.hist-noresult .empty-state__title').innerText(), 'Aucune séance ne correspond');
      await page.click('[data-action="clear-filters"]');
      assert.strictEqual(await page.inputValue('#hist-search'), '');
      assert.strictEqual((await cardIds(page)).length, 4);

      // La croix du champ efface la recherche
      await page.fill('#hist-search', 'dos');
      assert.strictEqual(await page.locator('#hist-search-clear').isVisible(), true);
      await page.click('#hist-search-clear');
      assert.strictEqual((await cardIds(page)).length, 4);
      assert.strictEqual(await page.locator('#hist-search-clear').isVisible(), false);

      // Filtre par exercice : le sélecteur ne propose que ceux de l'historique
      await page.click('#hist-filter-btn');
      await page.waitForSelector('.picker-fullscreen [data-action="pick-exercise"]');
      assert.deepStrictEqual(
        (await page.locator('.picker-fullscreen [data-action="pick-exercise"]')
          .evaluateAll((els) => els.map((e) => e.dataset.id))).sort(),
        [BENCH, SQUAT].sort()
      );
      await page.click(`.picker-fullscreen [data-action="pick-exercise"][data-id="${BENCH}"]`);
      await page.waitForSelector('#hist-filter-clear');
      assert.strictEqual((await page.locator('.hist-filter-chip__name').innerText()).trim(), benchName);
      assert.deepStrictEqual(await cardIds(page), ['libre', 'haut']);
      assert.strictEqual(await page.locator('.hist-found').innerText(), '2 séances trouvées');
      await assertTargets(page, '#page-container');
      await assertNoOverflow(page);
      await shot(h, 'historique-filtre');

      // Filtre + recherche se cumulent
      await page.fill('#hist-search', 'haut');
      assert.deepStrictEqual(await cardIds(page), ['haut']);
      await page.fill('#hist-search', '');

      // Le calendrier ne marque que les jours des séances retenues
      await openCalendar(page);
      assert.deepStrictEqual(await calDays(page, 'hist-cal__day--has'), ['5', '9']);
      assert.match((await page.locator('.hist-cal__summary').innerText()), /^2 entraînements/);

      // Retirer le filtre
      await page.click('#hist-filter-clear');
      await page.waitForSelector('.hist-cal');
      assert.strictEqual(await page.locator('#hist-filter-clear').count(), 0);
      assert.deepStrictEqual(await calDays(page, 'hist-cal__day--has'), ['5', '7', '9', '11']);
    },
  },

  {
    name: 'partage : texte lisible de la séance (API Web Share, sinon presse-papiers avec message)',
    async run(h) {
      const { page } = h;
      await h.page.clock.setFixedTime(NOW);
      await h.goto('profil');
      const benchName = (await getExercise(h, BENCH)).name;
      const squatName = (await getExercise(h, SQUAT)).name;
      await seed(h, [
        makeSession('s1', 12, [
          exo(BENCH, [
            set(60, 10, { type: 'warmup' }), set(100, 5), timer(), set(102.5, 5),
            set(80, 12, { type: 'drop' }), set(110, 3, { completed: false }),
          ], { note: 'coudes serrés' }),
          exo(SQUAT, [set(0, 0, { duration: 45 }), set(1000, 1, { type: 'failure' })]),
          exo(FRONT, [set(50, 5, { completed: false })]),   // rien de fait : absent du texte
        ], { name: 'Haut du corps' }),
      ]);
      await page.click('.hist-card[data-session-id="s1"]');
      await page.waitForSelector('#hist-share-btn');
      await assertTargets(page, '#page-container');
      await assertNoOverflow(page);
      await shot(h, 'historique-detail-partage');

      // 1. Feuille de partage du système
      await page.evaluate(() => {
        window.__shared = [];
        window.__copied = [];
        Object.defineProperty(navigator, 'share', {
          configurable: true, value: async (data) => { window.__shared.push(data); },
        });
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true, value: { writeText: async (text) => { window.__copied.push(text); } },
        });
      });
      await page.click('#hist-share-btn');
      await settle(page);
      const shared = await page.evaluate(() => window.__shared);
      assert.strictEqual(shared.length, 1);
      assert.strictEqual(shared[0].title, 'Haut du corps');

      const session = await getSession(h, 's1');
      const lines = shared[0].text.split('\n');
      assert.strictEqual(lines[0], 'Haut du corps');
      assert.strictEqual(lines[1], 'lundi 12 janvier 2026 · 18:00');
      // Durée, volume et records tels que l'appli les a calculés (la règle du
      // volume appartient à stats.js), écrits avec des espaces ordinaires.
      const summary = await page.evaluate(async ([volume, prs]) => {
        const { formatWeight } = await import('./js/utils/helpers.js');
        const { tn } = await import('./js/i18n.js');
        return ['1h', formatWeight(volume), tn('history.prs', prs)].join(' · ').replace(/[\u00A0\u202F]/g, ' ');
      }, [session.totalVolume, session.prCount]);
      assert.ok(session.totalVolume > 1000 && session.prCount > 0);
      assert.strictEqual(lines[2], summary);
      assert.match(lines[2], /^1h · \d \d{3}(,\d+)? kg · \d PRs?$/, 'séparateur de milliers : une espace ordinaire');
      assert.deepStrictEqual(lines.slice(3), [
        '',
        benchName,
        'Échauffement : 60 kg × 10',
        'Série 1 : 100 kg × 5',
        'Série 2 : 102,5 kg × 5',
        'Série dégressive : 80 kg × 12',
        'Note : coudes serrés',
        '',
        squatName,
        'Série 1 : 45 s',
        'Échec : 1 000 kg × 1',
      ]);
      assert.ok(!/[\u00A0\u202F]/.test(shared[0].text), 'aucune espace insécable dans le texte partagé');
      assert.strictEqual(await page.locator('.toast').count(), 0, 'partage réussi : pas de message');
      assert.deepStrictEqual(await page.evaluate(() => window.__copied), []);

      // 2. Feuille de partage refermée sans choisir : silence, pas de copie
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async () => { throw new DOMException('fermé', 'AbortError'); },
        });
      });
      await page.click('#hist-share-btn');
      await settle(page);
      assert.deepStrictEqual(await page.evaluate(() => window.__copied), []);
      assert.strictEqual(await page.locator('.toast').count(), 0);

      // 3. Pas d'API de partage (WebView de l'APK) : copie, et on le dit
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      });
      await page.click('#hist-share-btn');
      await page.waitForSelector('.toast');
      assert.match(await page.locator('.toast').first().innerText(), /Séance copiée dans le presse-papiers/);
      assert.deepStrictEqual(await page.evaluate(() => window.__copied), [shared[0].text]);
      await shot(h, 'historique-partage-copie');
    },
  },

  {
    name: 'route #historique/<id> : ouvre le détail de la séance ; retour ramène d\'où l\'on vient',
    async run(h) {
      const { page } = h;
      await seed(h, [
        makeSession('s1', 5, [exo(SQUAT, [set(100, 5)])]),
        makeSession('s2', 7, [exo(BENCH, [set(100, 5)])]),
      ], { route: 'exercices' });
      const navigate = (route, id) =>
        page.evaluate(async ([r, i]) => (await import('./js/router.js')).navigate(r, i), [route, id]);
      const layers = () => page.evaluate(async () => (await import('./js/back.js')).layerCount());

      // Depuis un autre onglet (la fiche d'un exercice fera ce même appel)
      await navigate('historique', 's1');
      await page.waitForSelector('#hist-edit-btn');
      assert.strictEqual(await hash(page), '#historique/s1');
      assert.strictEqual(await page.locator('.hist-detail__title').innerText(), 'Séance s1');
      assert.strictEqual(await page.locator('.bottom-nav__item.active').getAttribute('data-route'), 'historique');
      assert.strictEqual(await layers(), 0, 'pas de liste dessous : pas de couche « retour »');

      // Bouton matériel → l'écran précédent
      await back(page);
      assert.strictEqual(await hash(page), '#exercices');

      // Flèche à l'écran → même chose
      await navigate('historique', 's1');
      await page.waitForSelector('#hist-back-btn');
      await page.click('#hist-back-btn');
      await page.waitForFunction(() => location.hash === '#exercices');

      // L'éditeur s'ouvre par-dessus et se referme sur ce détail
      await navigate('historique', 's1');
      await page.waitForSelector('#hist-edit-btn');
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      await back(page);
      await page.waitForSelector('#hist-edit-btn');
      assert.strictEqual(await hash(page), '#historique/s1');

      // Vers la fiche d'un exercice et retour : on retrouve ce détail
      await page.click('.hist-exercise__link');
      await page.waitForFunction((id) => location.hash === `#exercices/${id}`, SQUAT);
      await settle(page);
      await back(page);
      await page.waitForSelector('#hist-edit-btn');
      assert.strictEqual(await hash(page), '#historique/s1');
      assert.strictEqual(await page.locator('.hist-detail__title').innerText(), 'Séance s1');

      // Suppression depuis ce détail : retour à l'écran précédent
      await page.click('#hist-delete-btn');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction(() => location.hash === '#exercices');
      assert.strictEqual(await getSession(h, 's1'), undefined);

      // Séance inconnue (supprimée depuis) : la liste, avec un message
      await navigate('historique', 's1');
      await page.waitForSelector('.hist-card');
      assert.deepStrictEqual(await cardIds(page), ['s2']);
      await page.waitForSelector('.toast--error');
      assert.match(await page.locator('.toast--error').innerText(), /Cette séance n'existe plus/);
    },
  },

  {
    name: 'éditeur : ajouter, remplacer et retirer un exercice ; valeurs dérivées recalculées',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      const frontName = (await getExercise(h, FRONT)).name;
      const squatName = (await getExercise(h, SQUAT)).name;
      await seed(h, [
        makeSession('s1', 5, [
          exo(BENCH, [set(100, 5), timer(120), set(100, 5)], { note: 'note gardée' }),
          exo(SQUAT, [set(60, 5)]),
        ]),
      ]);
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 1);

      await page.click('.hist-card[data-session-id="s1"]');
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      const pick = async (id) => {
        await page.waitForSelector('.picker-fullscreen');
        await page.click(`.picker-fullscreen [data-action="pick-exercise"][data-id="${id}"]`);
        await page.waitForSelector('.picker-fullscreen', { state: 'detached' }).catch(() => {});
        await settle(page);
      };
      const names = () => page.locator('.hist-edit-ex__name').allInnerTexts();

      // Remplacer : séries et note conservées, seul l'exercice change
      await page.click('.hist-edit-page [data-edit="replace-ex"][data-ex="0"]');
      assert.match(await page.locator('.picker-fullscreen').innerText(), /Remplacer l'exercice/);
      await pick(FRONT);
      assert.deepStrictEqual(await names(), [frontName, squatName]);
      assert.strictEqual(await page.inputValue('.hist-edit-page [data-field="weight"][data-ex="0"][data-si="0"]'), '100');
      assert.strictEqual(await page.inputValue('#hist-edit-note-0'), 'note gardée');

      // Retirer le second exercice
      await page.click('.hist-edit-page [data-edit="remove-ex"][data-ex="1"]');
      assert.deepStrictEqual(await names(), [frontName]);

      // Ajouter : une première série vide et cochée, prête à saisir
      await page.click('.hist-edit-page [data-edit="add-ex"]');
      await pick(SQUAT);
      assert.deepStrictEqual(await names(), [frontName, squatName]);
      assert.strictEqual(await page.locator('.hist-edit-sets[data-sets="1"] .hist-edit-set').count(), 1);
      await page.fill('.hist-edit-page [data-field="weight"][data-ex="1"][data-si="0"]', '80');
      await page.fill('.hist-edit-page [data-field="reps"][data-ex="1"][data-si="0"]', '3');
      await assertTargets(page, '.hist-edit-page');
      await assertNoOverflow(page);
      await shot(h, 'historique-editeur-exercices');

      await page.click('.hist-edit__save');
      await page.waitForSelector('#hist-edit-btn');

      const s1 = await getSession(h, 's1');
      assert.deepStrictEqual(s1.exercises.map((e) => [e.exerciseId, e.exerciseName]), [
        [FRONT, frontName], [SQUAT, squatName],
      ]);
      const front = s1.exercises[0];
      assert.deepStrictEqual(
        front.sets.map((s) => [s.type, s.weight, s.reps, s.completed]),
        [['normal', 100, 5, true], ['timer', 0, 0, true], ['normal', 100, 5, true]],
        'séries et minuteur de l\'exercice remplacé conservés'
      );
      assert.strictEqual(front.note, 'note gardée');
      assert.deepStrictEqual(front.bestSet, { weight: 100, reps: 5, estimated1RM: 116.5 });
      assert.deepStrictEqual(
        s1.exercises[1].sets.map((s) => [s.type, s.weight, s.reps, s.completed, s.isPR]),
        [['normal', 80, 3, true, true]]
      );
      assert.strictEqual(s1.totalVolume, 100 * 5 * 2 + 80 * 3);
      assert.strictEqual(s1.prCount, 2);
      assert.strictEqual((await getExercise(h, BENCH)).usageCount, 0, 'l\'exercice remplacé n\'est plus compté');
      assert.strictEqual((await getExercise(h, FRONT)).usageCount, 1);
      assert.strictEqual((await getExercise(h, SQUAT)).usageCount, 1);

      // Le détail montre les nouveaux exercices
      assert.deepStrictEqual(
        await page.locator('.hist-exercise__name').allInnerTexts(), [frontName, squatName]
      );

      // Une séance vidée de ses exercices ne s'enregistre pas
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      await page.click('.hist-edit-page [data-edit="remove-ex"][data-ex="1"]');
      await page.click('.hist-edit-page [data-edit="remove-ex"][data-ex="0"]');
      assert.strictEqual(await page.locator('.hist-edit-ex').count(), 0);
      await page.click('.hist-edit__save');
      assert.match(await page.locator('#hist-edit-error').innerText(), /au moins un exercice/);
      assert.deepStrictEqual(await getSession(h, 's1'), s1, 'rien n\'est écrit');

      // Fermer le sélecteur sans choisir ne change rien
      await page.click('.hist-edit-page [data-edit="add-ex"]');
      await page.waitForSelector('.picker-fullscreen');
      await back(page);
      assert.strictEqual(await page.locator('.hist-edit-page').count(), 1, 'retour ferme le sélecteur, pas l\'éditeur');
      assert.strictEqual(await page.locator('.hist-edit-ex').count(), 0);
    },
  },

  {
    name: 'routine d\'origine : « dernière utilisation » recalculée après suppression ou changement de date',
    async run(h) {
      const { page } = h;
      const s1 = makeSession('s1', 5, [exo(BENCH, [set(100, 5)])], { routineId: 'r1' });
      const s2 = makeSession('s2', 7, [exo(BENCH, [set(100, 5)])], { routineId: 'r1' });
      const other = makeSession('s3', 9, [exo(BENCH, [set(100, 5)])], { routineId: 'r2' });
      await h.page.clock.setFixedTime(NOW);
      await h.goto('profil');
      const routine = (id, lastUsedAt) => ({
        id, name: `Routine ${id}`, exercises: [], createdAt: 1, updatedAt: 1, lastUsedAt,
      });
      await h.dbCall('dbPutRoutine', routine('r1', s2.endTime));
      await h.dbCall('dbPutRoutine', routine('r2', other.endTime));
      await seed(h, [s1, s2, other]);
      const lastUsed = async (id) => (await h.dbCall('dbGet', 'routines', id)).lastUsedAt;

      // Suppression de la dernière séance de la routine → la précédente fait foi
      await page.click('.hist-card[data-session-id="s2"]');
      await page.click('#hist-delete-btn');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction(() => document.querySelectorAll('.hist-card').length === 2);
      assert.strictEqual(await lastUsed('r1'), s1.endTime);
      assert.strictEqual(await lastUsed('r2'), other.endTime, 'les autres routines ne bougent pas');

      // Changement de date → la fin de la séance déplacée
      await page.click('.hist-card[data-session-id="s1"]');
      await page.click('#hist-edit-btn');
      await page.waitForSelector('.hist-edit-page');
      await page.fill('#hist-edit-date', '2026-01-03');
      await page.fill('#hist-edit-time', '07:30');
      await page.click('.hist-edit__save');
      await page.waitForSelector('#hist-edit-btn');
      const moved = new Date(2026, 0, 3, 7, 30).getTime();
      assert.strictEqual((await getSession(h, 's1')).endTime, moved + 3600_000);
      assert.strictEqual(await lastUsed('r1'), moved + 3600_000);
      // Seule cette valeur a changé dans la routine
      assert.deepStrictEqual(await h.dbCall('dbGet', 'routines', 'r1'), routine('r1', moved + 3600_000));

      // Plus aucune séance de la routine → jamais utilisée
      await page.click('#hist-delete-btn');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction(() => document.querySelectorAll('.hist-card').length === 1);
      assert.strictEqual(await lastUsed('r1'), null);

      // Séance d'une routine supprimée depuis : la suppression aboutit quand même
      await h.dbCall('dbDelete', 'routines', 'r2');
      await page.click('.hist-card[data-session-id="s3"]');
      await page.click('#hist-delete-btn');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.empty-state');
      assert.strictEqual((await h.dbCall('dbGetAllSessions')).length, 0);
      assert.strictEqual(await h.dbCall('dbGet', 'routines', 'r2'), undefined);
    },
  },
];
