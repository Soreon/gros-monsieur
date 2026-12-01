/**
 * profil.test.cjs — Page Profil : tableau de bord à widgets et Paramètres.
 *
 * Couvre : écritures du profil (jamais de copie réenregistrée), durée de repos
 * par défaut, mise en page des réglages (rien de tronqué, cibles tactiles),
 * export / import / import Strong sans dialogue natif, rappel de sauvegarde,
 * widgets (retrait annulable, ordre, choix d'exercice, liens), bouton retour,
 * semaines autour du changement d'heure.
 */
const assert = require('node:assert');

const BENCH = 'ex_bench_press_barbell';
const DAY_MS = 24 * 3600 * 1000;

/** Laisse passer les écritures en base et les traversées d'historique. */
const settle = (page, ms = 150) => page.waitForTimeout(ms);

/** Capture prise une fois les animations terminées. */
async function shot(h, name) {
  await h.page.waitForTimeout(400);
  return h.shot(name);
}

const getProfile = (h) => h.dbCall('dbGetProfile');
const widgetIds = async (h) => (await getProfile(h)).dashboardWidgets.map((w) => w.id);

/** Écriture du profil par « un autre écran » (hors de la page Profil). */
function writeProfileElsewhere(page, patch) {
  return page.evaluate(async (p) => {
    const db = await import('./js/db.js');
    await db.dbUpdateProfile((profile) => {
      if (p.widgets) profile.dashboardWidgets = p.widgets;
      if (p.settings) Object.assign(profile.settings, p.settings);
      if (p.restTimer) profile.settings.restTimer = { ...(profile.settings.restTimer || {}), ...p.restTimer };
    });
  }, patch);
}

async function openSettings(page) {
  await page.click('[data-action="open-settings"]');
  await page.waitForSelector('.settings-page');
}

async function reload(page) {
  await page.reload();
  await page.waitForSelector('#page-container .page');
}

/** Séance enregistrée, telle que l'écrit la fin de séance. */
function makeSession(id, startTime, exercises = []) {
  return {
    id, routineId: null, name: `Séance ${id}`, startTime, endTime: startTime + 3600_000,
    duration: 3600, exercises, totalVolume: 0, prCount: 0, createdAt: startTime,
  };
}

const benchEntry = (weight, reps) => ({
  exerciseId: BENCH, exerciseName: 'Bench Press (Barre)', note: '',
  sets: [{ type: 'normal', weight, reps, completed: true, isPR: false }],
  bestSet: { weight, reps, estimated1RM: weight * (1 + reps / 30) },
});

/** Texte d'un dialogue de l'appli ouvert ({ title, message }). */
async function dialogText(page) {
  await page.waitForSelector('#modal-overlay .dialog');
  return {
    title: (await page.locator('.dialog__title').textContent()).trim(),
    message: await page.locator('.dialog__message').count()
      ? (await page.locator('.dialog__message').textContent()).trim()
      : '',
  };
}

async function closeDialog(page, which = 'ok') {
  await page.click(`#modal-overlay [data-dialog="${which}"]`);
  await page.waitForSelector('#modal-overlay.hidden', { state: 'attached' });
}

/** Erreurs JS non rattrapées (les tests d'erreurs provoquées tolèrent console.error). */
const pageErrors = (h) => h.errors.filter((e) => e.startsWith('pageerror'));

/**
 * Défauts de mise en page de la vue Paramètres affichée : texte coupé,
 * option de liste plus large que sa liste, débordement, cible tactile < 44 px.
 */
function settingsLayoutProblems(page) {
  return page.evaluate(() => {
    const problems = [];
    const root = document.querySelector('.settings-page');
    const text = (el) => el.textContent.trim().replace(/\s+/g, ' ').slice(0, 50);

    for (const el of root.querySelectorAll(
      '.page-title, .settings-section__title, .settings-row__label, .settings-row__sub, .settings-action span, .settings-backup p'
    )) {
      const cs = getComputedStyle(el);
      if (cs.display !== 'inline' && el.scrollWidth > el.clientWidth + 1) problems.push('texte coupé : ' + text(el));
      if (cs.whiteSpace === 'nowrap' && cs.textOverflow === 'ellipsis') problems.push('troncature possible : ' + text(el));
    }

    const ctx = document.createElement('canvas').getContext('2d');
    for (const select of root.querySelectorAll('select')) {
      const cs = getComputedStyle(select);
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const room = select.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      for (const option of select.options) {
        const width = ctx.measureText(option.textContent.trim()).width;
        if (width > room) problems.push(`option plus large que la liste (${Math.round(width)} > ${Math.round(room)}) : ${option.textContent.trim()}`);
      }
    }

    for (const el of root.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > window.innerWidth + 0.5 || r.left < -0.5)) problems.push('déborde de l\'écran : ' + el.className);
    }

    for (const el of root.querySelectorAll('button, select, input:not([type="checkbox"]), label.settings-row--toggle')) {
      const r = el.getBoundingClientRect();
      if (r.height < 44 || r.width < 44) {
        problems.push(`cible de ${Math.round(r.width)}×${Math.round(r.height)} px : ${el.getAttribute('aria-label') || text(el)}`);
      }
    }
    return problems;
  });
}

/** Fait défiler la page (le conteneur des pages est la zone de défilement). */
const scrollPage = (page, top) =>
  page.evaluate((y) => { document.getElementById('page-container').scrollTop = y; }, top);

/** Captures de la vue Paramètres : haut, milieu, bas. */
async function shootSettings(h, prefix) {
  const height = await h.page.evaluate(() => {
    const c = document.getElementById('page-container');
    return c.scrollHeight - c.clientHeight;
  });
  await scrollPage(h.page, 0);
  await shot(h, `${prefix}-1`);
  await scrollPage(h.page, Math.round(height / 2));
  await shot(h, `${prefix}-2`);
  await scrollPage(h.page, height);
  await shot(h, `${prefix}-3`);
  await scrollPage(h.page, 0);
}

/** Jeu de données du tableau de bord : séances, mesures, trois widgets. */
async function seedDashboard(h) {
  const now = Date.now();
  await h.dbCall('dbPutSession', makeSession('s1', now - 9 * DAY_MS, [benchEntry(95, 5)]));
  await h.dbCall('dbPutSession', makeSession('s2', now - 2 * DAY_MS, [benchEntry(100, 5)]));
  await h.dbCall('dbPutSession', makeSession('s3', now - 3600_000, [benchEntry(102.5, 5)]));
  await h.dbCall('dbPutMeasurement', { id: 'm1', type: 'weight', value: 82.5, unit: 'kg', date: now - DAY_MS });
  await h.dbCall('dbPutMeasurement', { id: 'm2', type: 'calories', value: 1250, unit: 'kcal', date: now - 60_000 });
  await writeProfileElsewhere(h.page, {
    widgets: [
      { id: 'weekly_workouts', config: {} },
      { id: 'exercise_progress', config: { exerciseId: BENCH } },
      { id: 'daily_macros', config: {} },
      { id: 'measure', config: { measureType: 'weight' } },
    ],
  });
}

module.exports = [
  // ───────────────────────────────────────────────────────────────────────────
  // Réglages : écritures du profil
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'réglages : durée de repos enregistrée sans écraser une écriture concurrente du profil',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await openSettings(page);

      const min = page.locator('[data-rest="min"]');
      const sec = page.locator('[data-rest="sec"]');
      assert.deepStrictEqual([await min.inputValue(), await sec.inputValue()], ['1', '30'], '90 s par défaut');

      // Un autre écran (la séance) écrit dans le profil APRÈS le chargement de la page
      await writeProfileElsewhere(page, { restTimer: { customDurations: [45, 200] }, settings: { plateCalc: { barWeight: 15 } } });

      await min.fill('2');
      await sec.fill('15');
      await sec.blur();
      await settle(page);
      let p = await getProfile(h);
      assert.strictEqual(p.settings.restTimer.defaultSeconds, 135);
      assert.deepStrictEqual(p.settings.restTimer.customDurations, [45, 200], 'durées personnalisées conservées');
      assert.strictEqual(p.settings.plateCalc.barWeight, 15, 'écriture concurrente conservée');

      // Les autres réglages non plus n'écrasent rien (appui sur le texte de la ligne)
      await writeProfileElsewhere(page, { restTimer: { customDurations: [45, 200, 300] } });
      await page.locator('.settings-row--toggle', { hasText: 'Effets sonores' }).locator('.settings-row__label').click();
      await page.selectOption('select[data-setting="previousSets"]', 'any');
      await page.click('[data-accent="#3fae62"]');
      await settle(page);
      p = await getProfile(h);
      assert.strictEqual(p.settings.soundEffects, false);
      assert.strictEqual(p.settings.previousSets, 'any');
      assert.strictEqual(p.settings.accentColor, '#3fae62');
      assert.strictEqual(p.settings.restTimer.defaultSeconds, 135);
      assert.deepStrictEqual(p.settings.restTimer.customDurations, [45, 200, 300]);

      // Saisie normalisée et bornée
      await min.fill('0');
      await sec.fill('90');
      await sec.blur();
      await settle(page);
      assert.deepStrictEqual([await min.inputValue(), await sec.inputValue()], ['1', '30'], '0 min 90 s → 1 min 30 s');
      assert.strictEqual((await getProfile(h)).settings.restTimer.defaultSeconds, 90);

      await min.fill('99');
      await min.blur();
      await settle(page);
      assert.deepStrictEqual([await min.inputValue(), await sec.inputValue()], ['30', '0'], 'borné à 30 min');
      assert.strictEqual((await getProfile(h)).settings.restTimer.defaultSeconds, 1800);

      await min.fill('0');
      await sec.fill('2');
      await sec.blur();
      await settle(page);
      assert.strictEqual((await getProfile(h)).settings.restTimer.defaultSeconds, 5, 'borné à 5 s');

      await sec.fill('');
      await sec.blur();
      await settle(page);
      assert.deepStrictEqual([await min.inputValue(), await sec.inputValue()], ['0', '5'], 'champs vidés : valeur enregistrée réaffichée');
      assert.strictEqual((await getProfile(h)).settings.restTimer.defaultSeconds, 5);

      // Changement venu d'ailleurs : les contrôles suivent, sans redessiner la vue
      await writeProfileElsewhere(page, { restTimer: { defaultSeconds: 150 }, settings: { lockCompletedSets: true } });
      await settle(page);
      assert.deepStrictEqual([await min.inputValue(), await sec.inputValue()], ['2', '30']);
      assert.strictEqual(await page.locator('[data-setting="lockCompletedSets"]').isChecked(), true);

      // Nom et initiales : Entrée enregistre, toujours sans rien écraser
      await page.click('[data-action="edit-profile"]');
      assert.strictEqual(await page.getAttribute('#profile-name-input', 'placeholder'), 'Votre nom');
      assert.strictEqual((await page.locator('label[for="profile-initials-input"]').textContent()).trim(), 'Initiales');
      await page.fill('#profile-name-input', 'Jean <b>B</b>');
      await page.fill('#profile-initials-input', 'jb');
      await page.press('#profile-name-input', 'Enter');
      await settle(page);
      p = await getProfile(h);
      assert.deepStrictEqual([p.name, p.avatarInitials], ['Jean <b>B</b>', 'JB']);
      assert.strictEqual(p.settings.restTimer.defaultSeconds, 150);
      assert.strictEqual((await page.locator('.settings-profile__name').textContent()).trim(), 'Jean <b>B</b>', 'nom échappé');
      assert.strictEqual(await page.locator('.settings-profile b').count(), 0);

      assert.deepStrictEqual(h.dialogs, [], 'aucun dialogue natif');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Réglages : mise en page
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'réglages : libellés entiers et cibles tactiles en français (sombre et clair)',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('s1', Date.now() - DAY_MS));
      await reload(page);
      await openSettings(page);

      const header = await page.evaluate(() => {
        const back = document.querySelector('[data-action="settings-back"]').getBoundingClientRect();
        const title = document.querySelector('.settings-page .page-title').getBoundingClientRect();
        return { gap: title.left - back.right, titleLeft: title.left };
      });
      assert.ok(header.gap >= 0 && header.gap < 24, `le titre suit le bouton retour (écart : ${header.gap} px)`);

      const labels = (await page.locator('.settings-row__label').allTextContents()).map((s) => s.trim());
      for (const expected of ['Couleur d\'accent', 'Confirmer la suppression d\'une série', 'Durée de repos par défaut']) {
        assert.ok(labels.includes(expected), `libellé « ${expected} » présent`);
      }
      assert.ok(
        (await page.locator('.settings-row__sub').allTextContents()).some((s) => s.trim() === 'N\'inclut pas l\'alerte du minuteur de repos'),
        'sous-texte des effets sonores'
      );
      assert.deepStrictEqual(await settingsLayoutProblems(page), [], 'mise en page (sombre)');
      await shootSettings(h, 'profil-reglages-fr-sombre');

      // Formulaire du profil ouvert
      await page.click('[data-action="edit-profile"]');
      assert.deepStrictEqual(await settingsLayoutProblems(page), [], 'mise en page (formulaire du profil)');
      await shot(h, 'profil-reglages-fr-sombre-profil');
      await page.click('[data-action="cancel-profile-edit"]');

      await page.selectOption('select[data-setting="theme"]', 'light');
      await settle(page);
      assert.strictEqual((await getProfile(h)).theme, 'light');
      assert.deepStrictEqual(await settingsLayoutProblems(page), [], 'mise en page (clair)');
      await shootSettings(h, 'profil-reglages-fr-clair');
    },
  },

  {
    name: 'réglages et tableau de bord en anglais : rien en français, libellés entiers (clair et sombre)',
    async run(h) {
      const { page } = h;
      await h.context.addInitScript(() => localStorage.setItem('gm-locale', 'en'));
      await h.goto('profil');
      await seedDashboard(h);
      await page.evaluate((ts) => localStorage.setItem('gm-last-export', String(ts)), Date.now() - 40 * DAY_MS);
      await reload(page);

      // Tableau de bord
      const dashboard = await page.locator('.profil-page').textContent();
      for (const french of ['Utilisateur', 'entraînement', 'Calories du jour', 'sauvegarde', 'Mesurer', 'Voir']) {
        assert.ok(!dashboard.includes(french), `pas de « ${french} » en anglais`);
      }
      assert.strictEqual((await page.locator('.profile-name').textContent()).trim(), 'User', 'nom par défaut traduit');
      assert.match(dashboard, /3 workouts/);
      assert.match(dashboard, /Last backup 40 days ago\./);
      assert.match(dashboard, /Calories today/);
      assert.match(dashboard, /1,250\s*kcal/, 'nombre au format anglais');
      assert.match(dashboard, /82\.5\s*kg/);
      assert.match(dashboard, /102\.5 kg × 5/);
      assert.match(await page.locator('.widget-bar__label').last().textContent(), /^\d{2}\/\d{2}$/);
      await shot(h, 'profil-tableau-en-sombre-1');
      await scrollPage(page, 99999);
      await shot(h, 'profil-tableau-en-sombre-2');
      await scrollPage(page, 0);

      // Paramètres
      await openSettings(page);
      const settings = await page.locator('.settings-page').textContent();
      for (const french of ['Paramètres', 'Thème', 'Minuteur', 'Durée', 'Données', 'Dernier', 'séance', 'Nom']) {
        assert.ok(!settings.includes(french), `pas de « ${french} » en anglais`);
      }
      assert.match(settings, /Default rest time/);
      assert.match(settings, /Last export: \w+ \d{1,2}, \d{4}/, 'date dans la langue active');
      assert.deepStrictEqual(await settingsLayoutProblems(page), [], 'mise en page (anglais, sombre)');
      await shootSettings(h, 'profil-reglages-en-sombre');

      await page.click('[data-action="edit-profile"]');
      assert.strictEqual(await page.getAttribute('#profile-name-input', 'placeholder'), 'Your name');
      assert.strictEqual((await page.locator('label[for="profile-initials-input"]').textContent()).trim(), 'Initials');
      await page.click('[data-action="cancel-profile-edit"]');

      await page.selectOption('select[data-setting="theme"]', 'light');
      await settle(page);
      assert.deepStrictEqual(await settingsLayoutProblems(page), [], 'mise en page (anglais, clair)');
      await shootSettings(h, 'profil-reglages-en-clair');

      await page.click('[data-action="settings-back"]');
      await page.waitForSelector('.dashboard');
      await shot(h, 'profil-tableau-en-clair-1');
      await scrollPage(page, 99999);
      await shot(h, 'profil-tableau-en-clair-2');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Export
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'export : erreur visible, annulation muette, succès daté ; installation sans dialogue natif',
    allowErrors: true, // l'échec d'export provoqué est journalisé par export.js
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('s1', Date.now() - DAY_MS));
      await reload(page);
      await openSettings(page);
      assert.match(await page.locator('[data-role="backup-info"]').textContent(), /Aucun export pour l'instant/);

      // Plugin d'enregistrement de l'APK simulé : on choisit sa réponse
      await page.evaluate(() => {
        window.__answer = { status: 'error', message: 'Disque plein' };
        window.Capacitor = { Plugins: { FileSaver: { saveText: async () => window.__answer } } };
      });

      // Échec : un dialogue de l'appli, qui reste jusqu'à être lu
      await page.click('[data-action="export-data"]');
      let d = await dialogText(page);
      assert.strictEqual(d.title, 'Export impossible');
      assert.match(d.message, /Disque plein/);
      await closeDialog(page);
      assert.match(await page.locator('[data-role="backup-info"]').textContent(), /Aucun export pour l'instant/);

      // Annulation (sélecteur de documents fermé) : rien
      await page.evaluate(() => { window.__answer = { status: 'cancelled' }; });
      await page.click('[data-action="export-data"]');
      await settle(page, 400);
      assert.strictEqual(await page.locator('#modal-overlay .dialog').count(), 0, 'pas de dialogue pour une annulation');
      assert.strictEqual(await page.locator('#toast-container .toast').count(), 0, 'pas de message pour une annulation');

      // Succès : message, date du dernier export, rappel retiré
      assert.strictEqual(await page.locator('[data-role="backup-warning"]').count(), 1, 'rappel affiché avant l\'export');
      await page.evaluate(() => { window.__answer = { status: 'saved', name: 'gros-monsieur-test.json' }; });
      await page.click('[data-action="export-data"]');
      await page.waitForSelector('#toast-container .toast--success');
      assert.match(await page.locator('#toast-container .toast--success').textContent(), /gros-monsieur-test\.json/);
      const year = String(new Date().getFullYear());
      const info = await page.locator('[data-role="backup-info"]').textContent();
      assert.match(info, /Dernier export : /);
      assert.ok(info.includes(year), 'date du dernier export affichée');
      assert.strictEqual(await page.locator('[data-role="backup-warning"]').count(), 0, 'rappel retiré après l\'export');
      await scrollPage(page, 99999);
      await shot(h, 'profil-export-reussi');

      // Installation : le navigateur de test ne la propose pas → explication dans un dialogue de l'appli
      await page.click('[data-action="install-app"]');
      d = await dialogText(page);
      assert.strictEqual(d.title, 'Installer l\'application');
      assert.match(d.message, /navigateur/);
      await closeDialog(page);

      assert.deepStrictEqual(h.dialogs, [], 'aucun dialogue natif');
      assert.deepStrictEqual(pageErrors(h), []);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Import
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'import : confirmation de l\'appli qui annonce le contenu, données, thème et accent rechargés',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('ancienne', Date.now() - DAY_MS));
      await reload(page);
      await openSettings(page);

      const exportedAt = new Date(2026, 9, 12, 18, 30).getTime();
      const file = {
        version: 2,
        exportedAt,
        profile: {
          id: 'singleton', name: 'Importé', avatarInitials: 'IM', theme: 'light',
          settings: { accentColor: '#7c5cbf', restTimer: { defaultSeconds: 120 }, soundEffects: false },
          dashboardWidgets: [{ id: 'weekly_workouts', config: {} }],
        },
        exercises: [],
        exerciseStates: [],
        routines: [{ id: 'r1', name: 'Routine importée', exercises: [], createdAt: 1 }],
        sessions: [makeSession('i1', exportedAt - 2 * DAY_MS), makeSession('i2', exportedAt - DAY_MS)],
        measurements: [],
      };
      const pick = async (content) => {
        const [chooser] = await Promise.all([
          page.waitForEvent('filechooser'),
          page.click('[data-action="import-data"]'),
        ]);
        await chooser.setFiles({
          name: 'sauvegarde.json', mimeType: 'application/json',
          buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
        });
      };

      // Confirmation refusée : rien ne change, rien ne s'affiche
      await pick(file);
      let d = await dialogText(page);
      assert.strictEqual(d.title, 'Remplacer toutes vos données ?');
      assert.match(d.message, /12 octobre 2026/);
      assert.match(d.message, /2 séances, 1 routine, 0 mesure, 0 exercice personnalisé/);
      assert.match(d.message, /irréversible/);
      await shot(h, 'profil-import-confirmation');
      await closeDialog(page, 'cancel');
      await settle(page, 300);
      assert.strictEqual(await page.locator('#modal-overlay .dialog').count(), 0);
      assert.strictEqual(await page.locator('#toast-container .toast').count(), 0, 'annulation muette');
      assert.deepStrictEqual((await h.dbCall('dbGetAllSessions')).map((s) => s.id), ['ancienne']);

      // Confirmation acceptée
      await pick(file);
      await dialogText(page);
      await closeDialog(page, 'confirm');
      await page.waitForSelector('#toast-container .toast--success');
      assert.match(await page.locator('#toast-container .toast--success').textContent(), /Données importées/);
      assert.deepStrictEqual((await h.dbCall('dbGetAllSessions')).map((s) => s.id).sort(), ['i1', 'i2']);

      // Toujours dans les paramètres, avec les données et l'apparence du profil importé
      await page.waitForSelector('.settings-page');
      assert.strictEqual((await page.locator('.settings-profile__name').textContent()).trim(), 'Importé');
      assert.deepStrictEqual(
        [await page.locator('[data-rest="min"]').inputValue(), await page.locator('[data-rest="sec"]').inputValue()],
        ['2', '0']
      );
      assert.strictEqual(await page.locator('[data-setting="soundEffects"]').isChecked(), false);
      assert.strictEqual(await page.locator('select[data-setting="theme"]').inputValue(), 'light');
      assert.strictEqual(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light');
      assert.strictEqual(await page.evaluate(() => localStorage.getItem('gm-theme')), 'light');
      assert.strictEqual(await page.evaluate(() => localStorage.getItem('gm-accent')), '#7c5cbf');
      // Préréglage violet → teintes du CSS (data-accent), aucune surcharge en ligne
      assert.strictEqual(await page.evaluate(() => document.documentElement.getAttribute('data-accent')), 'purple');
      assert.strictEqual(
        await page.evaluate(() => document.documentElement.style.getPropertyValue('--accent')),
        ''
      );
      assert.strictEqual(await page.locator('.accent-swatch--active').getAttribute('data-accent'), '#7c5cbf');

      await page.click('[data-action="settings-back"]');
      await page.waitForSelector('.dashboard');
      assert.match(await page.locator('.profile-workouts').textContent(), /2 entraînements/);
      assert.strictEqual((await page.locator('.profile-name').textContent()).trim(), 'Importé');

      assert.deepStrictEqual(h.dialogs, [], 'aucun dialogue natif');
    },
  },

  {
    name: 'import : séance en cours et fichier invalide expliqués dans un dialogue de l\'appli',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await openSettings(page);

      // Séance en cours : refus avant même le choix du fichier
      await page.evaluate(() => localStorage.setItem('gm-active-session', '{}'));
      await page.click('[data-action="import-data"]');
      let d = await dialogText(page);
      assert.strictEqual(d.title, 'Import impossible');
      assert.match(d.message, /séance est en cours/);
      assert.match(d.message, /terminez-la ou annulez-la/);
      await closeDialog(page);
      await page.evaluate(() => localStorage.removeItem('gm-active-session'));

      // Fichier qui n'est pas une sauvegarde
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.click('[data-action="import-data"]'),
      ]);
      await chooser.setFiles({ name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('pas du JSON') });
      d = await dialogText(page);
      assert.strictEqual(d.title, 'Import impossible');
      assert.match(d.message, /invalide ou corrompu/);
      await closeDialog(page);

      // Sélecteur fermé sans fichier : rien
      const [chooser2] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.click('[data-action="import-data"]'),
      ]);
      await chooser2.setFiles([]);
      await settle(page, 1300);
      assert.strictEqual(await page.locator('#modal-overlay .dialog').count(), 0);
      assert.strictEqual(await page.locator('#toast-container .toast').count(), 0);

      assert.deepStrictEqual(h.dialogs, [], 'aucun dialogue natif');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Import Strong
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'import Strong : erreurs dans l\'appli, modale conservée après un échec, résumé final',
    allowErrors: true, // les échecs provoqués sont journalisés
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await openSettings(page);

      const pickCsv = async (text) => {
        const [chooser] = await Promise.all([
          page.waitForEvent('filechooser'),
          page.click('[data-action="import-strong"]'),
        ]);
        await chooser.setFiles({ name: 'strong.csv', mimeType: 'text/csv', buffer: Buffer.from(text, 'utf8') });
      };

      // Fichier qui n'est pas un export Strong
      await pickCsv('a;b;c\n1;2;3');
      let d = await dialogText(page);
      assert.strictEqual(d.title, 'Import Strong impossible');
      assert.match(d.message, /non reconnu/);
      await closeDialog(page);

      const header = 'Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes';

      // Export Strong sans séance
      await pickCsv(header + '\n');
      d = await dialogText(page);
      assert.strictEqual(d.title, 'Import Strong impossible');
      assert.strictEqual(d.message, 'Aucune séance trouvée dans ce fichier.');
      await closeDialog(page);

      // Fichier valide → modale de correspondance
      await pickCsv([
        header,
        '1;"2026-01-10 18:00:00";"Push";3600;"Bench Press (Barbell)";1;100;5;;;;"";""',
        '1;"2026-01-10 18:00:00";"Push";3600;"Exercice maison";1;20;10;;;;"";""',
      ].join('\n'));
      await page.waitForSelector('.strong-map__sub');
      await page.locator('.strong-map__select').nth(0).selectOption('create');
      await settle(page, 400); // fin de l'animation d'ouverture de la modale
      for (const box of await page.locator('.strong-map button').evaluateAll(
        (els) => els.map((el) => Math.round(el.getBoundingClientRect().height)))) {
        assert.ok(box >= 44, `bouton de la modale d'au moins 44 px (mesuré : ${box})`);
      }

      // Échec de l'écriture : le message s'affiche DANS la modale, qui garde les choix
      await page.evaluate(() => {
        window.__transaction = IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction = function () { throw new Error('Quota dépassé'); };
      });
      await page.click('[data-action="strong-confirm"]');
      await page.waitForSelector('.strong-map__error:not([hidden])');
      const error = (await page.locator('.strong-map__error').textContent()).trim();
      assert.match(error, /L'import a échoué : .*Quota dépassé/);
      assert.match(error, /Aucune donnée n'a été modifiée/);
      assert.strictEqual(await page.locator('#modal-overlay .dialog').count(), 0, 'pas de dialogue par-dessus la modale');
      assert.strictEqual(await page.locator('.strong-map__select').nth(0).inputValue(), 'create', 'correspondance choisie conservée');
      assert.strictEqual(await page.locator('[data-action="strong-confirm"]').isEnabled(), true);
      assert.strictEqual((await page.locator('[data-action="strong-confirm"]').textContent()).trim(), 'Importer 1 séance');
      await shot(h, 'profil-strong-erreur');

      // Nouvel essai : import, résumé dans un dialogue, données rechargées
      await page.evaluate(() => { IDBDatabase.prototype.transaction = window.__transaction; });
      await page.click('[data-action="strong-confirm"]');
      d = await dialogText(page);
      assert.strictEqual(d.title, 'Import terminé');
      assert.strictEqual(d.message, '1 séance importée, 2 exercices créés, 0 doublon ignoré');
      await closeDialog(page);
      assert.strictEqual((await h.dbCall('dbGetAllSessions')).length, 1);
      await page.waitForSelector('.settings-page');
      await page.click('[data-action="settings-back"]');
      assert.match(await page.locator('.profile-workouts').textContent(), /1 entraînement/);

      assert.deepStrictEqual(h.dialogs, [], 'aucun dialogue natif');
      assert.deepStrictEqual(pageErrors(h), []);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Rappel de sauvegarde
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'rappel de sauvegarde : jamais exporté, exporté il y a 40 jours, récent',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      const setLastExport = (daysAgo) => page.evaluate(
        (ts) => localStorage.setItem('gm-last-export', String(ts)),
        Date.now() - daysAgo * DAY_MS
      );
      const reminder = page.locator('[data-role="backup-reminder"]');
      const warning = page.locator('[data-role="backup-warning"]');

      // Aucune séance : rien à perdre, pas de rappel (même sans export)
      assert.strictEqual(await reminder.count(), 0);
      await openSettings(page);
      assert.strictEqual(await warning.count(), 0);
      assert.match(await page.locator('[data-role="backup-info"]').textContent(), /Aucun export pour l'instant/);
      assert.match(await page.locator('[data-role="backup-info"]').textContent(), /seule sauvegarde/);

      // Fin de séance pendant que les paramètres sont ouverts : le rappel apparaît
      // sans quitter la vue ni perdre la saisie en cours
      await page.click('[data-action="edit-profile"]');
      await page.fill('#profile-name-input', 'Saisie en cours');
      await h.dbCall('dbPutSession', makeSession('s1', Date.now() - DAY_MS));
      await page.evaluate(() => document.dispatchEvent(new CustomEvent('session-complete')));
      await page.waitForSelector('[data-role="backup-warning"]');
      assert.match(await warning.textContent(), /n'ont jamais été sauvegardées/);
      assert.strictEqual(await page.locator('#profile-name-input').inputValue(), 'Saisie en cours', 'saisie conservée');
      assert.strictEqual(await page.locator('.settings-page').count(), 1, 'toujours dans les paramètres');
      await page.click('[data-action="cancel-profile-edit"]');

      // Jamais exporté, avec une séance : rappel sur le tableau de bord
      await page.click('[data-action="settings-back"]');
      await page.waitForSelector('.dashboard');
      assert.match(await reminder.textContent(), /n'ont jamais été sauvegardées/);
      assert.match(await page.locator('.profile-workouts').textContent(), /1 entraînement/, 'tableau de bord à jour après la séance');
      await shot(h, 'profil-rappel-jamais');

      // Exporté il y a 40 jours
      await setLastExport(40);
      await reload(page);
      assert.match(await reminder.textContent(), /Dernière sauvegarde il y a 40 jours\./);
      const box = await reminder.locator('button').boundingBox();
      assert.ok(box.height >= 44 && box.width >= 44, 'bouton Exporter du rappel : cible de 44 px');
      await shot(h, 'profil-rappel-40-jours');
      await openSettings(page);
      assert.match(await warning.textContent(), /il y a 40 jours/);
      assert.match(await page.locator('[data-role="backup-info"]').textContent(), /Dernier export : \d{1,2} \S+ \d{4}/);
      await scrollPage(page, 99999);
      await shot(h, 'profil-rappel-reglages');
      await page.click('[data-action="settings-back"]');

      // Limite : 30 jours tout juste passés
      await setLastExport(30.01);
      await reload(page);
      assert.match(await reminder.textContent(), /il y a 30 jours/);
      await setLastExport(29.9);
      await reload(page);
      assert.strictEqual(await reminder.count(), 0, 'pas de rappel avant 30 jours');

      // Export depuis le rappel du tableau de bord : le rappel disparaît
      await setLastExport(40);
      await reload(page);
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        reminder.locator('[data-action="export-data"]').click(),
      ]);
      assert.match(download.suggestedFilename(), /^gros-monsieur-\d{4}-\d{2}-\d{2}\.json$/);
      await page.waitForSelector('#toast-container .toast--success');
      assert.strictEqual(await reminder.count(), 0, 'rappel retiré après l\'export');

      // Export récent : aucun rappel, nulle part
      await setLastExport(5);
      await reload(page);
      assert.strictEqual(await reminder.count(), 0);
      await openSettings(page);
      assert.strictEqual(await warning.count(), 0);

      assert.deepStrictEqual(h.dialogs, [], 'aucun dialogue natif');
    },
  },

  {
    name: 'rappel de sauvegarde : discret (rien si aucune séance depuis l\'export), partage vers Drive sur téléphone',
    async run(h) {
      const { page } = h;
      const now = Date.now();
      // Chrome pour Android qui sait partager un fichier ; le journal garde ce qui part
      await h.context.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgent', {
          get: () => 'Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
          configurable: true,
        });
        window.__shared = [];
        Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async (data) => { window.__shared.push(data.files[0].name); },
        });
      });
      await h.goto('profil');
      const setLastExport = (daysAgo) => page.evaluate(
        (ts) => localStorage.setItem('gm-last-export', String(ts)),
        now - daysAgo * DAY_MS
      );
      const reminder = page.locator('[data-role="backup-reminder"]');

      // Dernier export il y a 60 jours, mais la dernière séance est plus ancienne encore :
      // rien à perdre de plus, pas de rappel
      await h.dbCall('dbPutSession', makeSession('vieille', now - 90 * DAY_MS));
      await setLastExport(60);
      await reload(page);
      assert.strictEqual(await reminder.count(), 0, 'aucune séance depuis le dernier export : pas de rappel');
      await openSettings(page);
      assert.strictEqual(await page.locator('[data-role="backup-warning"]').count(), 0);
      // Le bouton de partage existe dans les réglages (téléphone), à côté de l'export
      assert.strictEqual(await page.locator('[data-action="share-data"]').count(), 1);
      assert.strictEqual(await page.locator('[data-action="export-data"]').count(), 1);
      await page.click('[data-action="settings-back"]');

      // Une séance faite depuis : le rappel revient, son bouton ouvre le partage
      await h.dbCall('dbPutSession', makeSession('recente', now - 2 * DAY_MS));
      await reload(page);
      assert.match(await reminder.textContent(), /il y a 60 jours/);
      assert.strictEqual(await reminder.locator('[data-action="share-data"]').count(), 1);
      assert.strictEqual(await reminder.locator('[data-action="export-data"]').count(), 0);
      assert.match((await reminder.locator('button').textContent()).trim(), /^Sauvegarder$/);
      await shot(h, 'profil-rappel-discret');

      await reminder.locator('[data-action="share-data"]').click();
      await page.waitForSelector('#toast-container .toast--success');
      const shared = await page.evaluate(() => window.__shared);
      assert.strictEqual(shared.length, 1);
      assert.match(shared[0], /^gros-monsieur-\d{4}-\d{2}-\d{2}\.json$/);
      assert.strictEqual(await reminder.count(), 0, 'rappel retiré après la sauvegarde');
      assert.deepStrictEqual(h.dialogs, [], 'aucun dialogue natif');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Widgets
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'widgets : choix d\'exercice avec recherche, ordre, retrait annulable, liens',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      const now = Date.now();
      await h.dbCall('dbPutSession', makeSession('s1', now - 9 * DAY_MS, [benchEntry(95, 5)]));
      await h.dbCall('dbPutSession', makeSession('s2', now - 2 * DAY_MS, [benchEntry(100, 5)]));
      await h.dbCall('dbPutMeasurement', { id: 'm1', type: 'weight', value: 82.5, unit: 'kg', date: now - DAY_MS });
      await page.evaluate((ts) => localStorage.setItem('gm-last-export', String(ts)), now);
      await reload(page);
      assert.deepStrictEqual(await widgetIds(h), ['weekly_workouts']);

      // ── Ajout : le widget « calories du jour » dit ce qu'il fait ──
      await page.click('[data-action="add-widget"]');
      await page.waitForSelector('.widget-picker');
      const offered = (await page.locator('.widget-picker__item-label').allTextContents()).map((s) => s.trim());
      assert.ok(offered.includes('Calories du jour'));
      assert.ok(!offered.some((s) => /macro/i.test(s)), 'plus de « macros »');
      await shot(h, 'profil-widgets-choix');

      // ── Progression : sélecteur d'exercice partagé, avec recherche ──
      await page.locator('.widget-picker__item[data-widget-def-id="exercise_progress"]').click();
      await page.waitForSelector('#modal-overlay .picker-fullscreen');
      const all = await page.locator('#modal-overlay .exercise-item').count();
      assert.ok(all > 50, 'catalogue complet proposé');
      await page.fill('[data-role="picker-search"]', 'bench barre');
      await settle(page);
      const found = await page.locator('#modal-overlay .exercise-item').count();
      assert.ok(found >= 1 && found < 10, `recherche filtrante (${found} résultats)`);
      await page.locator(`#modal-overlay .exercise-item[data-id="${BENCH}"]`).click();
      await page.waitForSelector('.widget-card[data-widget-id="exercise_progress"]');
      assert.deepStrictEqual((await getProfile(h)).dashboardWidgets[1], { id: 'exercise_progress', config: { exerciseId: BENCH } });
      const progress = page.locator('.widget-card[data-widget-id="exercise_progress"]');
      assert.match(await progress.textContent(), /Bench Press \(Barre\)/);
      assert.match(await progress.textContent(), /100 kg × 5/);
      assert.strictEqual(await progress.locator('svg').count(), 1, 'courbe de progression');

      // ── Mesure : choix du type dans la modale ──
      await page.click('[data-action="add-widget"]');
      await page.locator('.widget-picker__item[data-widget-def-id="measure"]').click();
      assert.strictEqual((await page.locator('#picker-modal-title').textContent()).trim(), 'Choisir une mesure');
      await page.locator('.widget-picker__item[data-config-value="weight"]').click();
      await page.waitForSelector('.widget-card[data-widget-id="measure"]');
      assert.match(await page.locator('.widget-card[data-widget-id="measure"]').textContent(), /82,5\s*kg/);
      assert.deepStrictEqual(await widgetIds(h), ['weekly_workouts', 'exercise_progress', 'measure']);
      await shot(h, 'profil-tableau-fr-sombre-1');
      await scrollPage(page, 99999);
      await shot(h, 'profil-tableau-fr-sombre-2');
      await scrollPage(page, 0);

      // ── Organiser : monter / descendre, sans écraser le reste du profil ──
      assert.strictEqual(await page.locator('[data-action="remove-widget"]').count(), 0, 'pas de retrait hors du mode organiser');
      await writeProfileElsewhere(page, { settings: { soundEffects: false } });
      await page.click('[data-action="toggle-organize"]');
      await page.waitForSelector('.dashboard--organizing');
      assert.strictEqual(await page.locator('[data-action="add-widget"]').count(), 0);
      const tools = await page.locator('.widget-card__tools button').evaluateAll((els) => els.map((el) => {
        const r = el.getBoundingClientRect();
        return { label: el.getAttribute('aria-label'), w: r.width, h: r.height, disabled: el.disabled };
      }));
      assert.strictEqual(tools.length, 9);
      for (const tool of tools) {
        assert.ok(tool.w >= 44 && tool.h >= 44, `cible de 44 px : ${tool.label}`);
        assert.ok(tool.label && tool.label !== 'Fermer', 'libellé propre à l\'action');
      }
      assert.deepStrictEqual(tools.map((x) => x.label).slice(3, 6), [
        'Monter : Progression exercice – Bench Press (Barre)',
        'Descendre : Progression exercice – Bench Press (Barre)',
        'Retirer du tableau de bord : Progression exercice – Bench Press (Barre)',
      ]);
      assert.deepStrictEqual([tools[0].disabled, tools[1].disabled, tools[6].disabled, tools[7].disabled], [true, false, false, true],
        'premier non montable, dernier non descendable');
      await shot(h, 'profil-widgets-organiser');

      await page.click('[data-action="move-widget"][data-widget-index="2"][data-dir="-1"]');
      await settle(page);
      assert.deepStrictEqual(await widgetIds(h), ['weekly_workouts', 'measure', 'exercise_progress']);
      assert.strictEqual(
        await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
        'Monter : Mesure – Poids',
        'le focus suit le widget déplacé'
      );
      await page.click('[data-action="move-widget"][data-widget-index="0"][data-dir="1"]');
      await settle(page);
      assert.deepStrictEqual(await widgetIds(h), ['measure', 'weekly_workouts', 'exercise_progress']);
      assert.deepStrictEqual(
        (await page.locator('.widget-card').evaluateAll((els) => els.map((el) => el.dataset.widgetId))),
        ['measure', 'weekly_workouts', 'exercise_progress'],
        'ordre affiché'
      );
      assert.strictEqual((await getProfile(h)).settings.soundEffects, false, 'écriture concurrente conservée');

      // ── Retrait, puis annulation par le message ──
      await page.click('[data-action="remove-widget"][data-widget-index="1"]');
      await page.waitForSelector('#toast-container .profil-undo');
      assert.deepStrictEqual(await widgetIds(h), ['measure', 'exercise_progress']);
      assert.strictEqual(await page.locator('.widget-card').count(), 2);
      assert.match(await page.locator('#toast-container .profil-undo').textContent(), /Widget retiré/);
      await settle(page, 400); // fin de l'animation d'entrée (mise à l'échelle)
      const undo = await page.locator('.profil-undo__btn').boundingBox();
      assert.ok(undo.height >= 44 && undo.width >= 44, 'bouton Annuler : cible de 44 px');
      await shot(h, 'profil-widgets-retrait');
      await page.click('.profil-undo__btn');
      await settle(page);
      assert.deepStrictEqual(await widgetIds(h), ['measure', 'weekly_workouts', 'exercise_progress'], 'widget remis à sa place');
      assert.strictEqual(await page.locator('.widget-card').count(), 3);
      await settle(page, 300);
      assert.strictEqual(await page.locator('#toast-container .profil-undo').count(), 0);

      // Retrait sans annulation : le message disparaît seul, le retrait reste
      await page.click('[data-action="remove-widget"][data-widget-index="1"]');
      await page.waitForSelector('#toast-container .profil-undo');
      await page.click('[data-action="toggle-organize"]');
      assert.strictEqual(await page.locator('.dashboard--organizing').count(), 0);
      await page.waitForSelector('#toast-container .profil-undo', { state: 'detached', timeout: 8000 });
      assert.deepStrictEqual(await widgetIds(h), ['measure', 'exercise_progress']);

      // ── Liens ──
      const links = await page.locator('.widget-card__link').evaluateAll((els) => els.map((el) => ({
        text: el.textContent.trim(), h: el.getBoundingClientRect().height,
      })));
      assert.deepStrictEqual(links.map((l) => l.text), ['Ouvrir Mesurer', 'Voir la fiche de l\'exercice']);
      for (const link of links) assert.ok(link.h >= 44, 'lien de 44 px de haut');

      await page.locator('.widget-card[data-widget-id="exercise_progress"] .widget-card__link').click();
      await page.waitForFunction((id) => location.hash === '#exercices/' + id, BENCH);
      await h.goto('profil');
      await page.locator('.widget-card[data-widget-id="measure"] .widget-card__link').click();
      await page.waitForFunction(() => location.hash === '#mesurer');

      assert.deepStrictEqual(h.dialogs, [], 'aucun dialogue natif');
    },
  },

  {
    name: 'widgets : tableau de bord existant (daily_macros, exercice supprimé), thème clair',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await seedDashboard(h);
      await writeProfileElsewhere(page, {
        widgets: [
          { id: 'daily_macros', config: {} },
          { id: 'weekly_calories', config: {} },
          { id: 'exercise_progress', config: { exerciseId: 'ex_disparu' } },
          { id: 'exercise_progress', config: { exerciseId: BENCH } },
          { id: 'measure', config: { measureType: 'poids' } },
          { id: 'weekly_workouts', config: {} },
        ],
      });
      await page.evaluate(() => localStorage.setItem('gm-last-export', String(Date.now())));
      await page.evaluate(async () => {
        const db = await import('./js/db.js');
        await db.dbUpdateProfile((p) => { p.theme = 'light'; });
      });
      await reload(page);

      const cards = page.locator('.widget-card');
      assert.strictEqual(await cards.count(), 6, 'tous les widgets enregistrés sont affichés');
      const daily = await cards.nth(0).textContent();
      assert.match(daily, /Calories du jour/, 'l\'ancien identifiant daily_macros garde son widget, renommé');
      assert.match(daily, /1\s250\s*kcal/, 'nombre au format français');
      assert.match(await cards.nth(1).textContent(), /1\s250\s*kcal/);
      assert.match(await cards.nth(2).textContent(), /Exercice supprimé/, 'pas d\'identifiant brut pour un exercice disparu');
      assert.strictEqual(await cards.nth(2).locator('.widget-card__link').count(), 0, 'pas de lien vers une fiche inexistante');
      assert.match(await cards.nth(3).textContent(), /102,5 kg × 5/);
      assert.match(await cards.nth(4).textContent(), /82,5\s*kg/, 'ancienne configuration « poids » reconnue');
      assert.match(await cards.nth(5).textContent(), /[123] entraînements? cette semaine/);

      await shot(h, 'profil-tableau-fr-clair-1');
      await scrollPage(page, 500);
      await shot(h, 'profil-tableau-fr-clair-2');
      await scrollPage(page, 99999);
      await shot(h, 'profil-tableau-fr-clair-3');

      // Deux widgets du même type : le mode organiser les distingue et agit sur le bon
      await scrollPage(page, 0);
      await page.click('[data-action="toggle-organize"]');
      assert.deepStrictEqual(
        (await page.locator('.widget-card__detail').allTextContents()).map((s) => s.trim()),
        ['Exercice supprimé', 'Bench Press (Barre)', 'Poids']
      );
      await shot(h, 'profil-widgets-organiser-clair');
      await page.click('[data-action="remove-widget"][data-widget-index="2"]');
      await settle(page);
      assert.deepStrictEqual(
        (await getProfile(h)).dashboardWidgets.filter((w) => w.id === 'exercise_progress').map((w) => w.config.exerciseId),
        [BENCH]
      );
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Bouton retour
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'retour : les paramètres sont une sous-vue (retour matériel, bouton à l\'écran, changement d\'onglet)',
    async run(h) {
      const { page } = h;
      const layers = () => page.evaluate(async () => (await import('./js/back.js')).layerCount());
      await h.goto('historique');
      await page.click('.bottom-nav__item[data-route="profil"]');
      await page.waitForSelector('.dashboard');

      // « Retour » du navigateur / bouton matériel
      await openSettings(page);
      assert.strictEqual(await layers(), 1);
      await page.goBack();
      await page.waitForSelector('.dashboard');
      assert.strictEqual(await page.locator('.settings-page').count(), 0);
      assert.strictEqual(await page.evaluate(() => location.hash), '#profil', 'retour ne change pas d\'onglet');
      assert.strictEqual(await layers(), 0);

      // Bouton « ← » à l'écran, puis un vrai retour : onglet précédent
      await openSettings(page);
      await page.click('[data-action="settings-back"]');
      await page.waitForSelector('.dashboard');
      await settle(page);
      assert.strictEqual(await layers(), 0);
      await page.goBack();
      await page.waitForFunction(() => location.hash === '#historique');

      // Changement d'onglet depuis les paramètres : au retour, le tableau de bord
      await page.click('.bottom-nav__item[data-route="profil"]');
      await page.waitForSelector('.dashboard');
      await openSettings(page);
      await page.click('.bottom-nav__item[data-route="mesurer"]');
      await page.waitForFunction(() => location.hash === '#mesurer');
      await settle(page);
      assert.strictEqual(await layers(), 0);
      await page.click('.bottom-nav__item[data-route="profil"]');
      await page.waitForSelector('.dashboard');
      assert.strictEqual(await page.locator('.settings-page').count(), 0);

      // Une modale ouverte dans les paramètres se ferme d'abord
      await openSettings(page);
      await page.click('[data-action="install-app"]');
      await page.waitForSelector('#modal-overlay .dialog');
      await page.goBack();
      await settle(page);
      assert.strictEqual(await page.locator('#modal-overlay .dialog').count(), 0);
      assert.strictEqual(await page.locator('.settings-page').count(), 1, 'toujours dans les paramètres');
      await page.goBack();
      await page.waitForSelector('.dashboard');

      // Plus aucun import du point d'entrée de l'appli
      const src = await (await page.request.get(h.url + 'js/pages/profil.js')).text();
      assert.ok(!/from\s+'[^']*\/app\.js'/.test(src), 'profil.js n\'importe pas app.js');
      assert.ok(!/dbSaveProfile/.test(src), 'profil.js ne réenregistre plus une copie du profil');
      assert.ok(!/\balert\(|\bconfirm\(/.test(src.replace(/alertDialog\(|confirmDialog\(/g, '')), 'ni alert() ni confirm()');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Semaines
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'widget des semaines : une séance du lundi 00:15 après le passage à l\'heure d\'été n\'est comptée qu\'une fois',
    options: { timezoneId: 'Europe/Paris' },
    async run(h) {
      const { page } = h;
      // Mercredi 8 avril 2026 à Paris ; passage à l'heure d'été le dimanche 29 mars.
      await page.clock.setFixedTime(new Date('2026-04-08T10:00:00Z'));
      await h.goto('profil');
      await page.evaluate(async () => {
        const db = await import('./js/db.js');
        const put = (id, date) => db.dbPutSession({
          id, routineId: null, name: id, startTime: date.getTime(), endTime: date.getTime() + 3600000,
          duration: 3600, exercises: [], totalVolume: 0, prCount: 0, createdAt: date.getTime(),
        });
        await put('dimanche-soir', new Date(2026, 2, 29, 23, 30)); // semaine du 23/03
        await put('lundi-minuit', new Date(2026, 2, 30, 0, 15));   // semaine du 30/03
        await put('cette-semaine', new Date(2026, 3, 7, 18, 0));   // semaine du 06/04
      });
      await reload(page);

      const bars = await page.locator('.widget-bar').evaluateAll((els) => els.map((el) => ({
        label: el.querySelector('.widget-bar__label').textContent.trim(),
        count: Number(el.dataset.count),
        current: el.classList.contains('widget-bar--current'),
      })));
      assert.deepStrictEqual(bars.map((b) => b.label), ['16/02', '23/02', '02/03', '09/03', '16/03', '23/03', '30/03', '06/04']);
      assert.deepStrictEqual(bars.map((b) => b.count), [0, 0, 0, 0, 0, 1, 1, 1], 'chaque séance dans une seule semaine');
      assert.deepStrictEqual(bars.map((b) => b.current), [false, false, false, false, false, false, false, true]);
      assert.strictEqual(bars.reduce((sum, b) => sum + b.count, 0), 3);
      assert.match(await page.locator('.widget-stat__label').first().textContent(), /1 entraînement cette semaine/);
    },
  },
];
