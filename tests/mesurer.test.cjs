/**
 * mesurer.test.cjs — Page Mesurer : date par défaut juste après minuit,
 * formulaire d'ajout (libellés, erreurs), modification et suppression d'une
 * mesure, nombres dans la langue, clavier et cibles tactiles, bouton retour.
 *
 * Les mesures sont écrites directement en base (dbPutMeasurement).
 */
const assert = require('node:assert');

/** Laisse passer les microtâches et les traversées d'historique en cours. */
const settle = (page, ms = 150) => page.waitForTimeout(ms);

async function back(page) {
  await page.goBack();
  await settle(page);
}

const hash = (page) => page.evaluate(() => location.hash);

/** Minuit local du jour donné, calculé dans la page (fuseau du test). */
const localDay = (page, y, m, d, hours = 0) =>
  page.evaluate(([yy, mm, dd, hh]) => new Date(yy, mm - 1, dd, hh).getTime(), [y, m, d, hours]);

/** Démarre l'appli, écrit les mesures, puis ouvre l'onglet Mesurer. */
async function seed(h, entries) {
  await h.goto('profil');
  for (const [id, type, value, unit, day] of entries) {
    const date = await localDay(h.page, 2026, 6, day);
    await h.dbCall('dbPutMeasurement', { id, type, value, unit, date, createdAt: date });
  }
  await h.goto('mesurer');
  await h.page.waitForSelector('.measure-card');
}

const getMeasurement = (h, id) => h.dbCall('dbGet', 'measurements', id);
const allMeasurements = (h) => h.dbCall('dbGetAllMeasurements');

async function setTheme(page, theme) {
  await page.evaluate(async (th) => (await import('./js/theme.js')).setTheme(th), theme);
}

async function shot(h, name) {
  await h.page.waitForTimeout(400);
  return h.shot(name);
}

const card = (type) => `.measure-card[data-type="${type}"]`;

async function openAdd(page, type) {
  await page.click(`${card(type)} .measure-card__add-btn`);
  await page.waitForSelector('#measure-form');
}

async function openHistory(page, type) {
  await page.click(`${card(type)} .measure-card__main`);
  await page.waitForSelector('#measure-back-btn');
}

const errorText = (page) => page.locator('#measure-modal-error').innerText();
const modalOpen = (page) =>
  page.evaluate(() => !document.getElementById('modal-overlay').classList.contains('hidden'));

/** Boutons visibles de moins de 44 px dans `scope`. */
async function smallTargets(page, scope) {
  return page.evaluate((sel) => {
    return [...document.querySelectorAll(`${sel} button`)]
      .map((b) => ({ r: b.getBoundingClientRect(), label: b.className || b.id }))
      .filter(({ r }) => r.width > 0 && (r.width < 44 || r.height < 44))
      .map(({ r, label }) => `${label} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }, scope);
}

module.exports = [
  {
    name: 'ajout juste après minuit (Paris) : la date par défaut et la date enregistrée sont celles du jour',
    options: { timezoneId: 'Europe/Paris' },
    async run(h) {
      const { page } = h;
      // 16 juin 2026 à 00:30 à Paris = 15 juin 22:30 UTC.
      await page.clock.setFixedTime(new Date('2026-06-15T22:30:00Z'));
      await h.goto('mesurer');

      await openAdd(page, 'weight');
      assert.strictEqual(await page.inputValue('#measure-date-input'), '2026-06-16', 'date locale, pas la date UTC');
      assert.strictEqual(
        (await page.locator('label[for="measure-date-input"]').innerText()).trim(), 'Date',
        'le libellé du champ date est « Date »'
      );
      assert.strictEqual(
        (await page.locator('label[for="measure-value-input"]').innerText()).trim(), 'Poids (kg)'
      );
      assert.match(await page.locator('#measure-modal-title').innerText(), /Ajouter une mesure — Poids/);

      await page.fill('#measure-value-input', '82.5');
      await page.click('#measure-modal-save');
      await page.waitForSelector(`${card('weight')} .measure-card__value`);
      assert.strictEqual(await modalOpen(page), false);

      const all = await allMeasurements(h);
      assert.strictEqual(all.length, 1);
      assert.strictEqual(all[0].date, await localDay(page, 2026, 6, 16), 'minuit local du 16 juin');
      assert.deepStrictEqual([all[0].type, all[0].value, all[0].unit], ['weight', 82.5, 'kg']);
      assert.strictEqual(
        (await page.locator(`${card('weight')} .measure-card__value`).innerText()).trim().replace(/\s/g, ' '),
        '82,5 kg'
      );

      // L'historique affiche bien le 16
      await openHistory(page, 'weight');
      assert.strictEqual(await page.locator('.measure-entry__date').innerText(), '16/06/2026');
    },
  },

  {
    name: 'formulaire d\'ajout : vrai message d\'erreur, dans la couleur du thème, rien n\'est écrit',
    async run(h) {
      const { page } = h;
      await h.goto('mesurer');
      await page.click('#measure-tab-body_parts');   // le tour de taille est dans le second onglet
      await openAdd(page, 'waist');
      assert.strictEqual(await page.locator('#measure-modal-error').isHidden(), true);

      // Valeur vide
      await page.click('#measure-modal-save');
      assert.strictEqual(await errorText(page), 'Saisissez une valeur supérieure à 0.');
      assert.strictEqual(await page.locator('#measure-value-input').getAttribute('aria-invalid'), 'true');
      const colors = await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--danger)';
        document.body.appendChild(probe);
        const danger = getComputedStyle(probe).color;
        probe.remove();
        return { danger, error: getComputedStyle(document.getElementById('measure-modal-error')).color };
      });
      assert.strictEqual(colors.error, colors.danger, 'couleur --danger du thème');
      await shot(h, 'mesurer-ajout-erreur-sombre');

      // Valeurs invalides
      for (const bad of ['0', '-3']) {
        await page.fill('#measure-value-input', bad);
        await page.click('#measure-modal-save');
        assert.strictEqual(await errorText(page), 'Saisissez une valeur supérieure à 0.', `valeur ${bad}`);
      }

      // Date vide, puis dans le futur
      await page.fill('#measure-value-input', '80');
      await page.fill('#measure-date-input', '');
      await page.click('#measure-modal-save');
      assert.strictEqual(await errorText(page), 'Saisissez une date valide.');
      assert.strictEqual(await page.locator('#measure-value-input').getAttribute('aria-invalid'), null);
      await page.evaluate(() => {
        document.getElementById('measure-date-input').value = `${new Date().getFullYear() + 1}-01-01`;
      });
      await page.click('#measure-modal-save');
      assert.strictEqual(await errorText(page), 'La date ne peut pas être dans le futur.');

      assert.strictEqual(await modalOpen(page), true, 'la modale reste ouverte');
      assert.strictEqual((await allMeasurements(h)).length, 0);

      // Saisie corrigée, validée par Entrée
      await page.fill('#measure-date-input', '2026-06-10');
      await page.press('#measure-value-input', 'Enter');
      await page.waitForSelector(`${card('waist')} .measure-card__value`);
      const all = await allMeasurements(h);
      assert.deepStrictEqual([all[0].type, all[0].value, all[0].unit], ['waist', 80, 'cm']);
      assert.strictEqual(all[0].date, await localDay(page, 2026, 6, 10));
    },
  },

  {
    name: 'historique d\'un type : un tap modifie une mesure, la suppression dit ce qu\'elle supprime',
    async run(h) {
      const { page } = h;
      await seed(h, [
        ['m1', 'weight', 82, 'kg', 10],
        ['m2', 'weight', 82.3, 'kg', 12],
        ['m3', 'weight', 81.05, 'kg', 14],
        ['autre', 'waist', 90, 'cm', 14],
      ]);
      // Mesure enregistrée par l'ancienne version : minuit UTC (2 h du matin à Paris)
      const legacy = Date.UTC(2026, 5, 8);
      await h.dbCall('dbPutMeasurement', { id: 'm0', type: 'weight', value: 83, unit: 'kg', date: legacy, createdAt: legacy });
      await page.evaluate(async () => (await import('./js/router.js')).refreshCurrentPage());
      await page.waitForSelector('.measure-card');

      await openHistory(page, 'weight');
      const rows = page.locator('.measure-entry');
      assert.strictEqual(await rows.count(), 4, 'seulement les mesures de ce type');
      const texts = (await rows.allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim());
      assert.deepStrictEqual(texts, [
        '14/06/2026 81,05 kg -1,25',
        '12/06/2026 82,3 kg +0,3',
        '10/06/2026 82 kg -1',
        '08/06/2026 83 kg',
      ], 'nombres et écarts avec la virgule');
      assert.strictEqual(await rows.first().evaluate((el) => el.tagName), 'BUTTON');
      assert.strictEqual(
        await rows.first().getAttribute('aria-label'),
        'Modifier la mesure du 14/06/2026 : 81,05 kg'
      );
      await shot(h, 'mesurer-historique-sombre');

      // Tap → modification, champs préremplis
      await rows.nth(1).click();
      await page.waitForSelector('#measure-form');
      assert.match(await page.locator('#measure-modal-title').innerText(), /Modifier la mesure — Poids/);
      assert.strictEqual(await page.inputValue('#measure-value-input'), '82.3');
      assert.strictEqual(await page.inputValue('#measure-date-input'), '2026-06-12');
      assert.strictEqual(await page.locator('#measure-modal-delete').count(), 1);
      assert.deepStrictEqual(await smallTargets(page, '#modal-overlay'), []);
      await shot(h, 'mesurer-modification-sombre');

      // Valeur seule : la date d'origine est conservée
      await page.fill('#measure-value-input', '82.6');
      await page.click('#measure-modal-save');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
      const m2 = await getMeasurement(h, 'm2');
      assert.deepStrictEqual([m2.value, m2.date], [82.6, await localDay(page, 2026, 6, 12)]);
      assert.strictEqual((await allMeasurements(h)).length, 5, 'modifiée, pas dupliquée');
      assert.match(await page.locator('.measure-entry').nth(1).innerText(), /82,6 kg/);

      // Mesure ancienne : valeur modifiée, son horodatage d'origine ne bouge pas
      await page.locator('.measure-entry').nth(3).click();
      await page.waitForSelector('#measure-form');
      assert.strictEqual(await page.inputValue('#measure-date-input'), '2026-06-08');
      await page.fill('#measure-value-input', '83.5');
      await page.click('#measure-modal-save');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
      assert.deepStrictEqual(
        [(await getMeasurement(h, 'm0')).value, (await getMeasurement(h, 'm0')).date], [83.5, legacy]
      );

      // Date modifiée : minuit local du nouveau jour, la liste se retrie
      await page.locator('.measure-entry').nth(3).click();
      await page.waitForSelector('#measure-form');
      await page.fill('#measure-date-input', '2026-06-13');
      await page.click('#measure-modal-save');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
      assert.strictEqual((await getMeasurement(h, 'm0')).date, await localDay(page, 2026, 6, 13));
      assert.deepStrictEqual(
        await page.locator('.measure-entry').evaluateAll((els) => els.map((e) => e.dataset.entryId)),
        ['m3', 'm0', 'm2', 'm1']
      );

      // Supprimer : la confirmation nomme la mesure ; annuler rend la saisie
      await page.locator('.measure-entry').first().click();
      await page.waitForSelector('#measure-form');
      await page.fill('#measure-value-input', '81.5');
      await page.click('#measure-modal-delete');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await page.locator('#modal-overlay .dialog__title').innerText(), 'Supprimer cette mesure ?');
      assert.match(
        (await page.locator('#modal-overlay .dialog__message').innerText()).replace(/\s/g, ' '),
        /Poids : 81,05 kg, le 14\/06\/2026/
      );
      await shot(h, 'mesurer-suppression-sombre');
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await page.waitForSelector('#measure-form');
      assert.strictEqual(await page.inputValue('#measure-value-input'), '81.5', 'la saisie en cours est rendue');
      assert.strictEqual((await allMeasurements(h)).length, 5);

      await page.click('#measure-modal-delete');
      await page.waitForSelector('#modal-overlay .dialog');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction(() => document.querySelectorAll('.measure-entry').length === 3);
      assert.strictEqual(await getMeasurement(h, 'm3'), undefined);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await page.locator('#measure-back-btn').count(), 1, 'on reste dans l\'historique du type');

      // Retour à la grille : dernière valeur et écart à jour
      await page.click('#measure-back-btn');
      await page.waitForSelector(card('weight'));
      const cardText = (await page.locator(`${card('weight')} .measure-card__main`).innerText()).replace(/\s+/g, ' ').trim();
      assert.strictEqual(cardText, 'Poids 83,5 kg +0,9');
    },
  },

  {
    name: 'nombres dans la langue de l\'appli (anglais)',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.evaluate(() => localStorage.setItem('gm-locale', 'en'));
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await seed(h, [['m1', 'weight', 82, 'kg', 10], ['m2', 'weight', 82.5, 'kg', 12]]);

      const cardText = (await page.locator(`${card('weight')} .measure-card__main`).innerText()).replace(/\s+/g, ' ').trim();
      assert.strictEqual(cardText, 'Weight 82.5 kg +0.5');
      await openAdd(page, 'weight');
      assert.strictEqual((await page.locator('label[for="measure-date-input"]').innerText()).trim(), 'Date');
      await page.click('#measure-modal-save');
      assert.strictEqual(await errorText(page), 'Enter a value greater than 0.');
    },
  },

  {
    name: 'clavier et cibles : cartes utilisables sans souris, aucun bouton imbriqué, 44 px',
    async run(h) {
      const { page } = h;
      await seed(h, [['m1', 'weight', 82, 'kg', 10], ['m2', 'weight', 82.5, 'kg', 12]]);

      const structure = await page.evaluate(() => ({
        nested: document.querySelectorAll('button button, [role="button"] button, button [role="button"]').length,
        fakeButtons: document.querySelectorAll('#page-container [role="button"], #page-container [tabindex]').length,
        cards: document.querySelectorAll('.measure-card').length,
        mains: document.querySelectorAll('.measure-card > button.measure-card__main').length,
        adds: document.querySelectorAll('.measure-card > button.measure-card__add-btn').length,
      }));
      assert.deepStrictEqual(structure, { nested: 0, fakeButtons: 0, cards: 3, mains: 3, adds: 3 });
      assert.strictEqual(
        await page.locator(`${card('weight')} .measure-card__add-btn`).getAttribute('aria-label'),
        'Ajouter une mesure : Poids'
      );
      assert.deepStrictEqual(await smallTargets(page, '#page-container'), []);
      await shot(h, 'mesurer-grille-sombre');
      await setTheme(page, 'light');
      await shot(h, 'mesurer-grille-clair');

      // Onglets au clavier : le focus suit l'onglet choisi
      await page.focus('#measure-tab-body_parts');
      await page.keyboard.press('Enter');
      await page.waitForSelector(card('neck'));
      assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'measure-tab-body_parts');
      assert.strictEqual(await page.locator('#measure-tab-body_parts').getAttribute('aria-selected'), 'true');
      assert.deepStrictEqual(await smallTargets(page, '#page-container'), []);
      await page.focus('#measure-tab-general');
      await page.keyboard.press('Space');
      await page.waitForSelector(card('weight'));

      // Carte : Tab passe de la carte à son « + » ; Entrée ouvre l'ajout
      await page.focus(`${card('weight')} .measure-card__main`);
      await page.keyboard.press('Tab');
      assert.strictEqual(
        await page.evaluate(() => document.activeElement.dataset.addType), 'weight',
        'le « + » suit la carte dans l\'ordre de tabulation'
      );
      await page.keyboard.press('Enter');
      await page.waitForSelector('#measure-form');
      await page.keyboard.press('Escape');
      await settle(page);
      assert.strictEqual(await modalOpen(page), false);

      // Carte : Entrée ouvre l'historique
      await page.focus(`${card('weight')} .measure-card__main`);
      await page.keyboard.press('Enter');
      await page.waitForSelector('#measure-back-btn');
      assert.deepStrictEqual(await smallTargets(page, '#page-container'), []);
      await shot(h, 'mesurer-historique-clair');

      // Mesure : Entrée ouvre la modification
      await page.focus('.measure-entry');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#measure-form');
      assert.strictEqual(await page.inputValue('#measure-value-input'), '82.5');
      await shot(h, 'mesurer-modification-clair');
      await page.keyboard.press('Escape');
      await settle(page);

      // Retour au clavier : le focus revient sur la carte d'origine
      await page.focus('#measure-back-btn');
      await page.keyboard.press('Enter');
      await page.waitForSelector(card('weight'));
      assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.openType), 'weight');
    },
  },

  {
    name: 'retour : l\'historique d\'un type se referme sans quitter l\'onglet ; il survit à une fin de séance',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.click('.bottom-nav__item[data-route="mesurer"]');   // vraie entrée d'historique sous l'onglet
      await page.waitForSelector('.bottom-nav__item.active[data-route="mesurer"]');
      await page.waitForSelector('.measure-card');

      // Type sans mesure : message et bouton d'ajout visibles
      await openHistory(page, 'calories');
      assert.strictEqual(await page.locator('.measure-history__title').innerText(), 'Apport calorique');
      assert.match(await page.locator('.empty-state__title').innerText(), /Aucune mesure enregistrée/);
      await page.click('.measure-history__empty-add');
      await page.waitForSelector('#measure-form');
      await page.fill('#measure-value-input', '2500');
      await page.click('#measure-modal-save');
      await page.waitForSelector('.measure-entry');
      assert.match((await page.locator('.measure-entry__value').innerText()).replace(/\s/g, ' '), /2 500 kcal/);

      // Fin de séance : la sous-vue reste ouverte
      await page.evaluate(() => document.dispatchEvent(new CustomEvent('session-complete', { bubbles: true })));
      await settle(page, 300);
      assert.strictEqual(await page.locator('#measure-back-btn').count(), 1);

      // Retour (avec une modale ouverte : la modale d'abord, puis la sous-vue)
      await page.click('.measure-entry');
      await page.waitForSelector('#measure-form');
      await back(page);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await page.locator('#measure-back-btn').count(), 1, 'toujours dans l\'historique du type');
      await back(page);
      await page.waitForSelector(card('calories'));
      assert.strictEqual(await hash(page), '#mesurer');
      assert.match((await page.locator(`${card('calories')} .measure-card__value`).innerText()).replace(/\s/g, ' '), /2 500 kcal/);

      // Bouton « ← » à l'écran : l'entrée d'historique est retirée
      await openHistory(page, 'calories');
      await page.click('#measure-back-btn');
      await page.waitForSelector(card('calories'));
      await settle(page);
      await back(page);
      assert.strictEqual(await hash(page), '#profil', 'plus de couche : retour change d\'onglet');
    },
  },

  {
    name: 'parties du corps : les quinze mesures de Strong, abdos supérieurs et inférieurs compris',
    async run(h) {
      const { page } = h;
      await h.goto('mesurer');
      await page.click('#measure-tab-body_parts');
      await page.waitForSelector(card('neck'));

      assert.deepStrictEqual(
        await page.locator('.measure-card').evaluateAll((els) => els.map((e) => e.dataset.type)),
        ['neck', 'shoulders', 'chest', 'bicep_left', 'bicep_right', 'forearm_left', 'forearm_right',
          'upper_abs', 'waist', 'lower_abs', 'hips', 'thigh_left', 'thigh_right', 'calf_left', 'calf_right']
      );
      assert.strictEqual(await page.locator(`${card('upper_abs')} .measure-card__label`).innerText(), 'Abdos supérieurs');
      assert.strictEqual(await page.locator(`${card('lower_abs')} .measure-card__label`).innerText(), 'Abdos inférieurs');

      // Une mesure d'abdos s'enregistre et s'affiche comme les autres
      await openAdd(page, 'upper_abs');
      assert.strictEqual(
        (await page.locator('label[for="measure-value-input"]').innerText()).trim(), 'Abdos supérieurs (cm)'
      );
      await page.fill('#measure-value-input', '88.5');
      await page.click('#measure-modal-save');
      await page.waitForSelector(`${card('upper_abs')} .measure-card__value`);
      const all = await allMeasurements(h);
      assert.deepStrictEqual([all[0].type, all[0].value, all[0].unit], ['upper_abs', 88.5, 'cm']);
      await page.locator(card('lower_abs')).scrollIntoViewIfNeeded();
      await shot(h, 'mesurer-parties-du-corps');

      await page.evaluate(async () => (await import('./js/i18n.js')).setLocale('en'));
      await page.evaluate(async () => (await import('./js/router.js')).refreshCurrentPage());
      await page.click('#measure-tab-body_parts');
      await page.waitForSelector(card('upper_abs'));
      assert.strictEqual(await page.locator(`${card('upper_abs')} .measure-card__label`).innerText(), 'Upper abs');
      assert.strictEqual(await page.locator(`${card('lower_abs')} .measure-card__label`).innerText(), 'Lower abs');
    },
  },

  {
    name: 'historique d\'un type : heure de saisie affichée pour une mesure notée le jour même',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      const day = (d, hours = 0, minutes = 0) =>
        page.evaluate(([dd, hh, mm]) => new Date(2026, 5, dd, hh, mm).getTime(), [d, hours, minutes]);
      // Notée le jour même à 7 h 42
      await h.dbCall('dbPutMeasurement', {
        id: 'matin', type: 'weight', value: 82.4, unit: 'kg', date: await day(16), createdAt: await day(16, 7, 42),
      });
      // Antidatée : saisie le 16 pour le 12 → pas d'heure
      await h.dbCall('dbPutMeasurement', {
        id: 'antidatee', type: 'weight', value: 83, unit: 'kg', date: await day(12), createdAt: await day(16, 7, 43),
      });
      // Sans instant de saisie exploitable (importée) → pas d'heure
      await h.dbCall('dbPutMeasurement', {
        id: 'importee', type: 'weight', value: 84, unit: 'kg', date: await day(10), createdAt: await day(10),
      });
      await h.goto('mesurer');
      await page.waitForSelector('.measure-card');
      await openHistory(page, 'weight');

      const whens = (await page.locator('.measure-entry__when').allInnerTexts())
        .map((s) => s.replace(/\s+/g, ' ').trim());
      assert.deepStrictEqual(whens, ['16/06/2026 07:42', '12/06/2026', '10/06/2026']);
      assert.strictEqual(await page.locator('.measure-entry__time').count(), 1);
      assert.deepStrictEqual(await smallTargets(page, '#page-container'), []);
      await shot(h, 'mesurer-historique-heure');

      // Modifier la valeur ne change ni le jour ni l'heure affichée
      await page.locator('.measure-entry').first().click();
      await page.waitForSelector('#measure-form');
      await page.fill('#measure-value-input', '82.6');
      await page.click('#measure-modal-save');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));
      assert.strictEqual(
        (await page.locator('.measure-entry__when').first().innerText()).replace(/\s+/g, ' ').trim(),
        '16/06/2026 07:42'
      );

      // Heure dans la langue de l'appli
      await page.evaluate(async () => (await import('./js/i18n.js')).setLocale('en'));
      await page.evaluate(async () => (await import('./js/router.js')).refreshCurrentPage());
      await page.waitForSelector('.measure-card');
      await openHistory(page, 'weight');
      assert.strictEqual(await page.locator('.measure-entry__time').innerText(), '07:42 AM');
    },
  },

  {
    name: 'graphique : graduations écrites dans la langue (83,2 en français, 83.2 en anglais)',
    async run(h) {
      const { page } = h;
      await seed(h, [
        ['m1', 'weight', 83.1, 'kg', 10],
        ['m2', 'weight', 83.3, 'kg', 12],
        ['c1', 'calories', 2400, 'kcal', 10],
        ['c2', 'calories', 2650, 'kcal', 12],
      ]);
      /** Textes du graphique affiché : graduations, valeur du dernier point, dates. */
      const chartTexts = async () =>
        (await page.locator('.measure-history__chart svg text').allTextContents()).map((s) => s.replace(/\s/g, ' '));

      await openHistory(page, 'weight');
      let texts = await chartTexts();
      assert.deepStrictEqual(texts.slice(0, 3), ['83,1', '83,2', '83,3'], 'graduations avec la virgule');
      assert.ok(texts.includes('83,3 kg'), 'valeur du dernier point');
      assert.ok(!texts.some((s) => /\d\.\d/.test(s)), `aucun point décimal : ${texts.join(' | ')}`);
      await shot(h, 'mesurer-graphique-fr');
      await page.click('#measure-back-btn');

      // Milliers : même séparateur que partout ailleurs dans l'appli
      await openHistory(page, 'calories');
      texts = await chartTexts();
      assert.ok(texts.includes('2 400') && texts.includes('2 600'), `graduations : ${texts.join(' | ')}`);
      assert.ok(texts.includes('2 650 kcal'));
      await page.click('#measure-back-btn');

      await page.evaluate(async () => (await import('./js/i18n.js')).setLocale('en'));
      await page.evaluate(async () => (await import('./js/router.js')).refreshCurrentPage());
      await page.waitForSelector('.measure-card');
      await openHistory(page, 'weight');
      texts = await chartTexts();
      assert.deepStrictEqual(texts.slice(0, 3), ['83.1', '83.2', '83.3']);
      assert.ok(texts.includes('83.3 kg'));
    },
  },
];
