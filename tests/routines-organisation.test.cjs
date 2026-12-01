/**
 * routines-organisation.test.cjs — Onglet Entraînement : organisation des routines.
 *
 * Couvre : écran de démarrage (séance vide, reprise d'une séance en cours),
 * cartes (aperçu des exercices, dernière utilisation relative), dossiers
 * (créer, renommer, déplacer, replier, ordonner, supprimer), archivage,
 * renommage rapide, recherche, routines d'exemple (démarrer, copier, masquer),
 * note de routine, partage en texte et import de ce texte, et la survie des
 * dossiers à un export / import JSON.
 *
 * Les routines de départ sont écrites directement en base, sans les champs
 * d'organisation : ce sont des « données existantes ».
 */
const assert = require('node:assert');
const fs = require('node:fs');

const DAY = 86400000;

const settle = (page, ms = 100) => page.waitForTimeout(ms);

async function shot(h, name) {
  await h.page.waitForTimeout(450);
  return h.shot(name);
}

async function setTheme(page, theme) {
  await page.evaluate(async (th) => (await import('./js/theme.js')).setTheme(th), theme);
}

const modalOpen = (page) =>
  page.evaluate(() => !document.getElementById('modal-overlay').classList.contains('hidden'));

async function dismissToasts(page) {
  await page.evaluate(() => document.querySelectorAll('#toast-container .toast').forEach((el) => el.remove()));
}

const toastTexts = (page) => page.locator('#toast-container .toast').allInnerTexts();

/** Attend un message éphémère donné, puis les retire tous. */
async function expectToast(page, text) {
  await page.waitForFunction(
    (t) => [...document.querySelectorAll('#toast-container .toast')].some((el) => el.textContent.includes(t)),
    text
  );
  await dismissToasts(page);
}

async function assertTouchTargets(page, selector, what) {
  const boxes = await page.locator(selector).evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), label: el.getAttribute('aria-label') || el.textContent.trim() };
  }));
  assert.ok(boxes.length > 0, `${what} : aucun élément pour ${selector}`);
  for (const b of boxes) {
    assert.ok(b.w >= 44 && b.h >= 44, `${what} : « ${b.label} » fait ${b.w}×${b.h} px (44 attendus)`);
  }
}

const set = (weight = 0, reps = 0, type = 'normal') => ({ type, weight, reps });

/** Routine « d'avant » : aucun champ folderId / order / archived / note. */
function routine(id, name, exercises, extra = {}) {
  return { id, name, exercises, createdAt: 1000, updatedAt: 1000, lastUsedAt: null, ...extra };
}

const SQUAT = 'ex_squat_barbell';
const DEADLIFT = 'ex_deadlift_barbell';
const BENCH = 'ex_bench_press_barbell';

const entry = (exerciseId, sets) => ({ exerciseId, sets, note: '' });

async function openWith(h, routines = []) {
  await h.goto('profil');
  for (const r of routines) await h.dbCall('dbPutRoutine', r);
  await h.goto('entrainement');
  await h.page.waitForSelector('#wk-routine-list');
}

/** Rechargement complet de l'appli (IndexedDB et localStorage conservés). */
async function reload(h) {
  await h.page.reload();
  await h.page.waitForSelector('#wk-routine-list');
}

const getRoutine = async (h, id) => (await h.dbCall('dbGetAllRoutines')).find((r) => r.id === id);
const getOrg = async (h) => (await h.dbCall('dbGetProfile'))?.routineOrg ?? null;

const clean = (s) => s.replace(/\s+/g, ' ').trim();

/** Titres des sections, dans l'ordre : « Mes routines (2) », « Force (1) »… */
const sectionTitles = async (page) =>
  (await page.locator('.routine-folder__toggle').allInnerTexts()).map(clean);

/** Section (dossier) repérée par son nom. */
const section = (page, name) =>
  page.locator('.routine-folder', { has: page.locator('.routine-folder__name', { hasText: name }) });

const namesIn = (page, name) => section(page, name).locator('.routine-card__name').allInnerTexts();
const cardNames = (page) => page.locator('.routine-card__name').allInnerTexts();
const exampleNames = (page) => page.locator('.example-card__name').allInnerTexts();

const choiceLabels = (page) => page.locator('#modal-overlay .dialog__choice-label').allInnerTexts();

async function choose(page, label) {
  await page.waitForSelector('#modal-overlay .dialog--choices');
  await page.locator('#modal-overlay .dialog__choice', { hasText: label }).click();
}

/** Menu « ⋮ » d'une carte de routine, puis une entrée. */
async function cardMenu(page, id, label) {
  await page.locator(`.routine-card[data-id="${id}"] .routine-card__menu`).click();
  await choose(page, label);
}

async function folderMenu(page, name, label) {
  await section(page, name).locator('.routine-folder__menu').click();
  await choose(page, label);
}

async function listMenu(page, label) {
  await page.click('[data-action="open-list-menu"]');
  await choose(page, label);
}

/** Répond à la feuille de saisie d'un texte. */
async function answerPrompt(page, value) {
  await page.waitForSelector('#wk-prompt-input');
  await page.fill('#wk-prompt-input', value);
  await page.click('#modal-overlay [data-prompt="confirm"]');
}

/** Retient les demandes de démarrage sans lancer de séance. */
async function holdStarts(page) {
  await page.evaluate(() => {
    window.__starts = [];
    document.getElementById('page-container').addEventListener('start-session', (e) => {
      window.__starts.push(e.detail);
      e.stopPropagation();
    });
  });
}

function exp(page, name, ...args) {
  return page.evaluate(
    async ([n, a]) => (await import('./js/utils/export.js'))[n](...a),
    [name, args]
  );
}

module.exports = [
  // ───────────────────────────────────────────────────────────────────────────
  // Données existantes, cartes, écran de démarrage
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'organisation : les routines existantes (sans dossier) restent rangées dans « Mes routines », cartes avec aperçu et durée relative',
    async run(h) {
      const { page } = h;
      const now = Date.now();
      await openWith(h, [
        routine('r-a', 'Jambes', [
          entry(SQUAT, [set(100, 5), { type: 'timer', duration: 90, weight: 0, reps: 0 }, set(100, 5), set(100, 5)]),
          entry(DEADLIFT, [set(120, 5)]),
        ], { lastUsedAt: now - 3 * DAY }),
        routine('r-b', 'Vieille routine', [entry(BENCH, [set(60, 8), set(60, 8)])], { lastUsedAt: now - 45 * DAY }),
        routine('r-c', 'Jamais faite', [entry(BENCH, [set(60, 8)])]),
        // Fichier importé d'une très ancienne version : ni exercices ni dates
        { id: 'r-d', name: 'Minimale' },
      ]);

      // Une section « Mes routines », aucun dossier, les exemples dessous
      assert.deepStrictEqual(await sectionTitles(page), ['Mes routines (4)', 'Routines d\'exemple (6)']);
      // Tri inchangé : dernière utilisation, puis jamais utilisées
      assert.deepStrictEqual(await cardNames(page), ['Jambes', 'Vieille routine', 'Jamais faite', 'Minimale']);
      assert.strictEqual(await getOrg(h), null, 'rien n\'est écrit dans le profil à l\'affichage');

      // Aperçu façon Strong : « n × exercice », minuteurs non comptés
      const card = (id) => page.locator(`.routine-card[data-id="${id}"]`);
      assert.strictEqual(await card('r-a').locator('.routine-card__preview').innerText(), '3 × Squat (Barre), 1 × Deadlift (Barre)');
      assert.strictEqual(await card('r-d').locator('.routine-card__preview').count(), 0);

      // Dernière utilisation : relative, puis date au-delà de 30 jours
      assert.match(clean(await card('r-a').locator('.routine-card__meta').innerText()), /^il y a 3 jours · 2 exercices$/);
      assert.match(clean(await card('r-b').locator('.routine-card__meta').innerText()), /^\d{2}\/\d{2}\/\d{4} · 1 exercice$/);
      assert.match(clean(await card('r-c').locator('.routine-card__meta').innerText()), /^Jamais · 1 exercice$/);
      assert.match(clean(await card('r-d').locator('.routine-card__meta').innerText()), /^Jamais · 0 exercice$/);

      // Écran de démarrage : séance vide bien en vue, pas de carte de reprise
      const free = page.locator('[data-action="start-free"]');
      assert.strictEqual(clean(await free.innerText()).toUpperCase(), 'COMMENCER UNE SÉANCE VIDE');
      const freeBox = await free.boundingBox();
      assert.ok(freeBox.y < 300, `bouton « séance vide » en haut de l'écran (y = ${Math.round(freeBox.y)})`);
      assert.ok(freeBox.width > 300 && freeBox.height >= 48);
      assert.strictEqual(await page.locator('.routine-resume').count(), 0);
      assert.strictEqual(await page.locator('#wk-search').isVisible(), false);

      // Cibles tactiles des nouveautés
      await assertTouchTargets(page, '#wk-page .page-header button', 'en-tête');
      await assertTouchTargets(page, '.routine-toolbar button', 'barre Routines');
      await assertTouchTargets(page, '.routine-folder__toggle', 'titre de section');
      await assertTouchTargets(page, '.routine-folder__menu', 'menu de section');
      await assertTouchTargets(page, '.example-card__menu', 'menu d\'un exemple');

      await shot(h, 'organisation-liste-sombre');
      await setTheme(page, 'light');
      await shot(h, 'organisation-liste-clair');
      await setTheme(page, 'dark');

      // Détail : « Dernière : il y a 3 jours »
      await card('r-a').locator('.routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      assert.strictEqual(await page.locator('#wk-detail-last').innerText(), 'Dernière : il y a 3 jours');
      assert.strictEqual(await page.locator('#wk-detail-note').count(), 0, 'pas de bloc note sans note');
    },
  },

  {
    name: 'démarrage : une séance en cours est signalée et se reprend depuis l\'onglet, même après rechargement',
    async run(h) {
      const { page } = h;
      await openWith(h, [routine('r-a', 'Jambes', [entry(SQUAT, [set(100, 5)])])]);
      assert.strictEqual(await page.locator('.routine-resume').count(), 0);

      // Séance vide lancée, puis réduite par « retour »
      await page.click('[data-action="start-free"]');
      await page.waitForSelector('#session-overlay.visible');
      await page.goBack();
      await page.waitForSelector('#session-overlay.hidden', { state: 'attached' });

      const resume = page.locator('.routine-resume');
      await resume.waitFor();
      assert.match(clean(await resume.innerText()), /^Séance en cours .+ · commencée à \d{2}:\d{2} Reprendre$/i);
      await assertTouchTargets(page, '.routine-resume', 'carte de reprise');
      const box = await resume.boundingBox();
      const freeBox = await page.locator('[data-action="start-free"]').boundingBox();
      assert.ok(box.y < freeBox.y, 'la reprise est au-dessus du démarrage rapide');
      // (le clic de Playwright a fait défiler la liste ; pas un appui réel)
      await page.evaluate(() => { document.getElementById('page-container').scrollTop = 0; });
      await shot(h, 'organisation-seance-en-cours-sombre');
      await setTheme(page, 'light');
      await shot(h, 'organisation-seance-en-cours-clair');
      await setTheme(page, 'dark');

      // Reprendre : l'écran de séance revient
      await resume.click();
      await page.waitForSelector('#session-overlay.visible');
      await page.goBack();
      await page.waitForSelector('#session-overlay.hidden', { state: 'attached' });

      // Appli rechargée : le brouillon est repris, la carte est là
      assert.ok(await page.evaluate(() => !!localStorage.getItem('gm-active-session')), 'brouillon enregistré');
      await reload(h);
      await page.locator('.routine-resume').waitFor();
      await page.locator('.routine-resume').click();
      await page.waitForSelector('#session-overlay.visible');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Dossiers
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'dossiers : créer, déplacer une routine, ordonner, replier, renommer, supprimer (les routines reviennent dans « Mes routines »)',
    async run(h) {
      const { page } = h;
      const now = Date.now();
      await openWith(h, [
        routine('r-a', 'Alpha', [entry(SQUAT, [set(100, 5)])], { lastUsedAt: now - DAY }),
        routine('r-b', 'Bravo', [entry(DEADLIFT, [set(120, 5)])], { lastUsedAt: now - 2 * DAY }),
        routine('r-c', 'Charlie', [entry(BENCH, [set(60, 8)])]),
      ]);

      // ── Créer : nom obligatoire
      await page.click('[data-action="new-folder"]');
      await page.waitForSelector('#wk-prompt-input');
      await page.click('#modal-overlay [data-prompt="confirm"]');
      assert.strictEqual(await page.locator('#wk-prompt-error').innerText(), 'Donnez un nom au dossier');
      assert.strictEqual(await modalOpen(page), true);
      await shot(h, 'organisation-nouveau-dossier');
      await answerPrompt(page, 'Force');
      await expectToast(page, 'Dossier créé');
      assert.deepStrictEqual(await sectionTitles(page), ['Mes routines (3)', 'Force (0)', 'Routines d\'exemple (6)']);
      assert.match(await section(page, 'Force').innerText(), /Aucune routine dans ce dossier/);
      let org = await getOrg(h);
      assert.strictEqual(org.folders.length, 1);
      const forceId = org.folders[0].id;

      // ── Déplacer par le menu (chemin visible) : le dossier courant n'est pas proposé
      await page.locator('.routine-card[data-id="r-b"] .routine-card__menu').click();
      await choose(page, 'Déplacer vers un dossier');
      await page.waitForSelector('#modal-overlay .dialog__title:text("Déplacer vers un dossier")');
      assert.deepStrictEqual(await choiceLabels(page), ['Force', 'Nouveau dossier…']);
      assert.match(await page.locator('#modal-overlay .dialog__message').innerText(), /« Bravo » est dans « Mes routines »/);
      await choose(page, 'Force');
      await expectToast(page, 'Déplacée dans « Force »');
      assert.deepStrictEqual(await namesIn(page, 'Force'), ['Bravo']);
      assert.deepStrictEqual(await namesIn(page, 'Mes routines'), ['Alpha', 'Charlie']);
      assert.strictEqual((await getRoutine(h, 'r-b')).folderId, forceId);

      // ── Déplacer vers un dossier créé à la volée
      await cardMenu(page, 'r-c', 'Déplacer vers un dossier');
      await choose(page, 'Nouveau dossier…');
      await answerPrompt(page, 'Cardio');
      await expectToast(page, 'Déplacée dans « Cardio »');
      assert.deepStrictEqual(await sectionTitles(page),
        ['Mes routines (1)', 'Force (1)', 'Cardio (1)', 'Routines d\'exemple (6)']);
      org = await getOrg(h);
      const cardioId = org.folders[1].id;
      assert.strictEqual((await getRoutine(h, 'r-c')).folderId, cardioId);

      // Depuis un dossier, « Mes routines » est une destination
      await cardMenu(page, 'r-a', 'Déplacer vers un dossier');
      await page.waitForSelector('#modal-overlay .dialog__title:text("Déplacer vers un dossier")');
      await choose(page, 'Force');
      await dismissToasts(page);
      await page.locator('.routine-card[data-id="r-a"] .routine-card__menu').click();
      await choose(page, 'Déplacer vers un dossier');
      await page.waitForSelector('#modal-overlay .dialog__title:text("Déplacer vers un dossier")');
      assert.deepStrictEqual(await choiceLabels(page), ['Mes routines', 'Cardio', 'Nouveau dossier…']);
      await page.click('#modal-overlay [data-dialog="cancel"]');

      // ── Ordre des routines dans un dossier : par dernière utilisation, puis à la main
      assert.deepStrictEqual(await namesIn(page, 'Force'), ['Alpha', 'Bravo']);
      await page.locator('.routine-card[data-id="r-a"] .routine-card__menu').click();
      await page.waitForSelector('#modal-overlay .dialog--choices');
      const labels = await choiceLabels(page);
      assert.ok(labels.includes('Descendre dans le dossier') && !labels.includes('Monter dans le dossier'),
        'en tête de dossier : descendre seulement');
      await choose(page, 'Descendre dans le dossier');
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.routine-card__name')].map((e) => e.textContent).join() === 'Bravo,Alpha,Charlie');
      assert.deepStrictEqual(await namesIn(page, 'Force'), ['Bravo', 'Alpha']);
      assert.strictEqual((await getRoutine(h, 'r-b')).order, 0);
      assert.strictEqual((await getRoutine(h, 'r-a')).order, 1);

      await shot(h, 'organisation-dossiers-sombre');
      await setTheme(page, 'light');
      await shot(h, 'organisation-dossiers-clair');
      await setTheme(page, 'dark');

      // ── Replier : retenu après rechargement, le compteur reste
      const toggle = section(page, 'Force').locator('.routine-folder__toggle');
      await toggle.click();
      assert.strictEqual(await toggle.getAttribute('aria-expanded'), 'false');
      assert.deepStrictEqual(await namesIn(page, 'Force'), []);
      await page.waitForFunction(async () => {
        const db = await import('./js/db.js');
        return (await db.dbGetProfile())?.routineOrg?.folders?.[0]?.collapsed === true;
      });
      await reload(h);
      assert.deepStrictEqual(await sectionTitles(page),
        ['Mes routines (0)', 'Force (2)', 'Cardio (1)', 'Routines d\'exemple (6)']);
      assert.strictEqual(await section(page, 'Force').locator('.routine-folder__toggle').getAttribute('aria-expanded'), 'false');
      assert.strictEqual(await section(page, 'Force').locator('.routine-card').count(), 0);
      await shot(h, 'organisation-dossier-replie');
      await section(page, 'Force').locator('.routine-folder__toggle').click();
      // L'ordre manuel a survécu au rechargement
      assert.deepStrictEqual(await namesIn(page, 'Force'), ['Bravo', 'Alpha']);

      // ── Ordre des dossiers
      await section(page, 'Cardio').locator('.routine-folder__menu').click();
      await page.waitForSelector('#modal-overlay .dialog--choices');
      assert.deepStrictEqual(await choiceLabels(page),
        ['Nouvelle routine dans ce dossier', 'Renommer le dossier', 'Monter le dossier', 'Supprimer le dossier']);
      await choose(page, 'Monter le dossier');
      await page.waitForFunction(() =>
        document.querySelectorAll('.routine-folder__name')[1]?.textContent === 'Cardio');
      assert.deepStrictEqual(await sectionTitles(page),
        ['Mes routines (0)', 'Cardio (1)', 'Force (2)', 'Routines d\'exemple (6)']);
      assert.deepStrictEqual((await getOrg(h)).folders.map((f) => f.name), ['Cardio', 'Force']);

      // ── Renommer
      await folderMenu(page, 'Force', 'Renommer le dossier');
      await page.waitForSelector('#wk-prompt-input');
      assert.strictEqual(await page.inputValue('#wk-prompt-input'), 'Force');
      await answerPrompt(page, 'Force max');
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.routine-folder__name')].some((e) => e.textContent === 'Force max'));
      assert.deepStrictEqual((await getOrg(h)).folders.map((f) => f.name), ['Cardio', 'Force max']);

      // ── Nouvelle routine créée dans un dossier
      await folderMenu(page, 'Cardio', 'Nouvelle routine dans ce dossier');
      await page.waitForSelector('#wk-name-input');
      await page.fill('#wk-name-input', 'Delta');
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('#wk-routine-list');
      await dismissToasts(page);
      assert.deepStrictEqual(await namesIn(page, 'Cardio'), ['Delta', 'Charlie']);
      const delta = (await h.dbCall('dbGetAllRoutines')).find((r) => r.name === 'Delta');
      assert.strictEqual(delta.folderId, cardioId);

      // ── Supprimer un dossier : ses routines ne sont pas supprimées
      await folderMenu(page, 'Force max', 'Supprimer le dossier');
      await page.waitForSelector('#modal-overlay .dialog__title:text("Supprimer le dossier « Force max » ?")');
      assert.match(await page.locator('#modal-overlay .dialog__message').innerText(),
        /Ses 2 routines ne sont pas supprimées : elles retournent dans « Mes routines »/);
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await expectToast(page, 'Dossier supprimé');
      assert.deepStrictEqual(await sectionTitles(page),
        ['Mes routines (2)', 'Cardio (2)', 'Routines d\'exemple (6)']);
      assert.deepStrictEqual(await namesIn(page, 'Mes routines'), ['Alpha', 'Bravo']);
      const all = await h.dbCall('dbGetAllRoutines');
      assert.strictEqual(all.length, 4, 'aucune routine supprimée');
      for (const id of ['r-a', 'r-b']) {
        const r = all.find((x) => x.id === id);
        assert.ok(!('folderId' in r) && !('order' in r), `${id} : plus de dossier ni de rang`);
      }
      assert.deepStrictEqual((await getOrg(h)).folders.map((f) => f.name), ['Cardio']);

      // Une routine dont le dossier n'existe plus (fichier importé) retombe dans « Mes routines »
      await h.dbCall('dbPutRoutine', routine('r-o', 'Orpheline', [], { folderId: 'dossier-disparu' }));
      await reload(h);
      assert.ok((await namesIn(page, 'Mes routines')).includes('Orpheline'));
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Archiver, renommer, rechercher
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'routines : renommer depuis le menu, archiver puis restaurer, supprimer depuis les archives',
    async run(h) {
      const { page } = h;
      await openWith(h, [
        routine('r-a', 'Alpha', [entry(SQUAT, [set(100, 5), set(100, 5)])], { lastUsedAt: Date.now() - DAY }),
        routine('r-b', 'Bravo', [entry(DEADLIFT, [set(120, 5)])]),
      ]);

      // ── Renommer : nom obligatoire, valeur enregistrée
      await cardMenu(page, 'r-a', 'Renommer la routine');
      await page.waitForSelector('#wk-prompt-input');
      assert.strictEqual(await page.inputValue('#wk-prompt-input'), 'Alpha');
      await page.fill('#wk-prompt-input', '   ');
      await page.click('#modal-overlay [data-prompt="confirm"]');
      assert.strictEqual(await page.locator('#wk-prompt-error').innerText(), 'Donnez un nom à la routine pour l\'enregistrer');
      await page.fill('#wk-prompt-input', 'Alpha bis');
      await page.keyboard.press('Enter');
      await expectToast(page, 'Routine renommée');
      assert.deepStrictEqual(await cardNames(page), ['Alpha bis', 'Bravo']);
      const renamed = await getRoutine(h, 'r-a');
      assert.strictEqual(renamed.name, 'Alpha bis');
      assert.strictEqual(renamed.exercises.length, 1, 'le reste de la routine est intact');
      assert.ok(renamed.updatedAt > 1000);

      // Depuis le détail aussi : le titre suit
      await page.locator('.routine-card[data-id="r-b"] .routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      await page.click('[data-action="open-routine-menu"]');
      await page.waitForSelector('#modal-overlay .dialog--choices');
      const detailLabels = await choiceLabels(page);
      assert.ok(!detailLabels.some((l) => /Monter|Descendre/.test(l)), 'pas de monter / descendre dans le détail');
      await choose(page, 'Renommer la routine');
      await answerPrompt(page, 'Bravo bis');
      await expectToast(page, 'Routine renommée');
      assert.strictEqual(await page.locator('.page-title').innerText(), 'Bravo bis');

      // ── Archiver depuis le détail : retour à la liste, la routine n'y est plus
      await page.click('[data-action="open-routine-menu"]');
      await choose(page, 'Archiver la routine');
      await expectToast(page, 'Routine archivée');
      await page.waitForSelector('#wk-routine-list');
      assert.deepStrictEqual(await cardNames(page), ['Alpha bis']);
      assert.deepStrictEqual(await sectionTitles(page), ['Mes routines (1)', 'Routines d\'exemple (6)']);
      assert.strictEqual((await getRoutine(h, 'r-b')).archived, true);

      // ── Archives : chemin visible depuis le menu « ⋮ », avec le compte
      await page.click('[data-action="open-list-menu"]');
      await page.waitForSelector('#modal-overlay .dialog--choices');
      assert.deepStrictEqual(await choiceLabels(page),
        ['Importer une routine', 'Routines archivées (1)', 'Masquer les routines d\'exemple']);
      await choose(page, 'Routines archivées (1)');
      await page.waitForSelector('#wk-archives');
      assert.deepStrictEqual(await page.locator('.routine-archived__name').allInnerTexts(), ['Bravo bis']);
      assert.strictEqual(await page.locator('.routine-archived__preview').innerText(), '1 × Deadlift (Barre)');
      await assertTouchTargets(page, '#wk-archives button', 'archives');
      await assertTouchTargets(page, '#wk-page .page-header button', 'en-tête des archives');
      await shot(h, 'organisation-archives-sombre');
      await setTheme(page, 'light');
      await shot(h, 'organisation-archives-clair');
      await setTheme(page, 'dark');

      // « Retour » ferme les archives sans quitter l'onglet
      await page.goBack();
      await page.waitForSelector('#wk-routine-list');
      assert.strictEqual(await page.evaluate(() => location.hash), '#entrainement');

      // ── Restaurer
      await listMenu(page, 'Routines archivées');
      await page.waitForSelector('#wk-archives');
      await page.click('[data-action="restore-routine"]');
      await expectToast(page, 'Routine restaurée');
      assert.match(await page.locator('#wk-archives').innerText(), /Aucune routine archivée/);
      assert.ok(!('archived' in (await getRoutine(h, 'r-b'))));
      await page.click('[data-action="back-from-archives"]');
      await page.waitForSelector('#wk-routine-list');
      assert.deepStrictEqual(await cardNames(page), ['Alpha bis', 'Bravo bis']);

      // ── Supprimer depuis les archives : confirmation
      await cardMenu(page, 'r-b', 'Archiver la routine');
      await expectToast(page, 'Routine archivée');
      await listMenu(page, 'Routines archivées');
      await page.waitForSelector('#wk-archives');
      await page.click('[data-action="delete-archived"]');
      await page.waitForSelector('#modal-overlay .dialog__title:text("Supprimer cette routine ?")');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await expectToast(page, 'Supprimé');
      assert.strictEqual(await getRoutine(h, 'r-b'), undefined);
      assert.match(await page.locator('#wk-archives').innerText(), /Aucune routine archivée/);
    },
  },

  {
    name: 'recherche : par nom de routine ou d\'exercice, sans accents, dossiers et exemples compris',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.evaluate(async () => {
        const db = await import('./js/db.js');
        await db.dbUpdateProfile((p) => {
          p.routineOrg = { folders: [{ id: 'f-1', name: 'Hiver', collapsed: true }] };
        });
      });
      await openWith(h, [
        routine('r-a', 'Séance épaules', [entry('ex_military_press_barbell', [set(40, 8)])]),
        routine('r-b', 'Dos', [entry(DEADLIFT, [set(120, 5)]), entry('ex_face_pull_machine', [set(20, 15)])], { folderId: 'f-1' }),
        routine('r-c', 'Archivée', [entry('ex_face_pull_machine', [set(20, 15)])], { archived: true }),
      ]);
      assert.deepStrictEqual(await sectionTitles(page), ['Mes routines (1)', 'Hiver (1)', 'Routines d\'exemple (6)']);

      // Ouverture : le champ apparaît et prend le focus
      await page.click('[data-action="toggle-search"]');
      assert.strictEqual(await page.locator('#wk-search').isVisible(), true);
      assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'wk-search-input');
      await assertTouchTargets(page, '#wk-search button', 'recherche');

      // Par nom, sans accents ni casse ; le champ garde le focus pendant la frappe
      await page.keyboard.type('EPAULE');
      assert.deepStrictEqual(await cardNames(page), ['Séance épaules']);
      assert.strictEqual(await page.locator('#wk-search-count').innerText(), '1 routine trouvée');
      assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'wk-search-input');
      assert.strictEqual(await page.locator('.routine-folder').count(), 0, 'résultats à plat');

      // Par exercice : la routine d'un dossier replié est trouvée (son dossier
      // est indiqué), les exemples aussi, pas la routine archivée
      await page.fill('#wk-search-input', 'face pull');
      assert.deepStrictEqual(await cardNames(page), ['Dos']);
      assert.match(clean(await page.locator('.routine-card__meta').innerText()), /· Hiver$/);
      assert.deepStrictEqual(await exampleNames(page), ['Tirage']);
      assert.strictEqual(await page.locator('#wk-search-count').innerText(), '2 routines trouvées');
      await shot(h, 'organisation-recherche-sombre');
      await setTheme(page, 'light');
      await shot(h, 'organisation-recherche-clair');
      await setTheme(page, 'dark');

      // Aucun résultat
      await page.fill('#wk-search-input', 'zzz <b>');
      assert.match(await page.locator('#wk-search-empty').innerText(), /Aucune routine trouvée[\s\S]*« zzz <b> »/);

      // Un résultat s'ouvre ; au retour la recherche est toujours là
      await page.fill('#wk-search-input', 'dos');
      await page.locator('.routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      await page.goBack();
      await page.waitForSelector('#wk-routine-list');
      assert.strictEqual(await page.inputValue('#wk-search-input'), 'dos');
      assert.deepStrictEqual(await cardNames(page), ['Dos']);

      // Fermeture : la liste complète revient
      await page.click('[data-action="close-search"]');
      assert.strictEqual(await page.locator('#wk-search').isVisible(), false);
      assert.deepStrictEqual(await sectionTitles(page), ['Mes routines (1)', 'Hiver (1)', 'Routines d\'exemple (6)']);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Routines d'exemple
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'exemples : bâtis sur le catalogue, démarrer, copier dans ses routines, masquer (un seul ou tous) sans retour au rechargement',
    async run(h) {
      const { page } = h;
      await openWith(h, []);

      // Aucune routine : l'invitation à créer, et les exemples dessous
      assert.match(await page.locator('#wk-routine-list').innerText(), /Aucune routine/);
      assert.deepStrictEqual(await exampleNames(page),
        ['Haut du corps', 'Bas du corps', 'Corps entier', 'Poussée', 'Tirage', 'Jambes']);
      assert.strictEqual(await page.locator('.routine-card').count(), 0, 'un exemple n\'est pas une routine de l\'utilisateur');
      assert.deepStrictEqual(await h.dbCall('dbGetAllRoutines'), [], 'rien n\'est écrit en base');

      // Tous les exercices des exemples existent dans le catalogue de base
      const unknown = await page.evaluate(async () => {
        const { EXAMPLE_ROUTINES } = await import('./js/data/routines-exemples.js');
        const { EXERCISES_SEED } = await import('./js/data/exercises-seed.js');
        const ids = new Set(EXERCISES_SEED.map((e) => e.id));
        return EXAMPLE_ROUTINES.flatMap((r) => r.plan.map(([id]) => id).filter((id) => !ids.has(id)));
      });
      assert.deepStrictEqual(unknown, []);

      // ── Détail d'un exemple : note, exercices, pas de « Modifier »
      await page.locator('.example-card__main').first().click();
      await page.waitForSelector('.routine-detail');
      assert.strictEqual(await page.locator('.page-title').innerText(), 'Haut du corps');
      assert.strictEqual(clean(await page.locator('.routine-detail__subtitle').innerText()), 'Exemple · 6 exercices');
      assert.match(await page.locator('#wk-detail-note').innerText(), /À alterner avec « Bas du corps »/);
      assert.strictEqual(await page.locator('.routine-detail__exercise-row').count(), 6);
      assert.strictEqual(await page.locator('.routine-detail__exercise-row--missing').count(), 0);
      assert.strictEqual(await page.locator('.routine-detail__exercise-sets').first().innerText(), '3 séries');
      await shot(h, 'organisation-exemple-detail-sombre');
      await setTheme(page, 'light');
      await shot(h, 'organisation-exemple-detail-clair');
      await setTheme(page, 'dark');
      await page.click('[data-action="open-routine-menu"]');
      await page.waitForSelector('#modal-overlay .dialog--choices');
      assert.deepStrictEqual(await choiceLabels(page),
        ['Démarrer cette routine', 'Copier dans mes routines', 'Partager la routine', 'Masquer cet exemple']);
      await page.click('#modal-overlay [data-dialog="cancel"]');

      // ── Démarrer : routine éphémère (pas d'id, donc rien à mettre à jour en base)
      await holdStarts(page);
      await page.click('[data-action="start-routine"]');
      const starts = await page.evaluate(() => window.__starts);
      assert.strictEqual(starts.length, 1);
      assert.deepStrictEqual(Object.keys(starts[0]), ['routine']);
      assert.strictEqual(starts[0].routine.name, 'Haut du corps');
      assert.strictEqual(starts[0].routine.id, undefined);
      assert.strictEqual(starts[0].routine.exercises[0].exerciseId, 'ex_bench_press_barbell');
      assert.deepStrictEqual(starts[0].routine.exercises[0].sets[0], { type: 'normal', reps: 8, weight: 0 });

      // ── Copier : une vraie routine, modifiable, dans « Mes routines »
      await page.click('[data-action="copy-example"]');
      await expectToast(page, 'Copiée dans « Mes routines »');
      await page.waitForSelector('#wk-routine-list');
      assert.deepStrictEqual(await cardNames(page), ['Haut du corps']);
      assert.strictEqual((await exampleNames(page)).length, 6, 'l\'exemple reste proposé');
      const copies = await h.dbCall('dbGetAllRoutines');
      assert.strictEqual(copies.length, 1);
      assert.strictEqual(copies[0].exercises.length, 6);
      assert.ok(!('isExample' in copies[0]) && !copies[0].id.startsWith('exr_'));
      assert.strictEqual(copies[0].lastUsedAt, null);
      await cardMenu(page, copies[0].id, 'Modifier la routine');
      await page.waitForSelector('#wk-name-input');
      assert.strictEqual(await page.inputValue('#wk-name-input'), 'Haut du corps');
      await page.click('[data-action="cancel-edit"]');
      await page.waitForSelector('#wk-routine-list');

      // ── Masquer un exemple depuis sa carte
      await page.locator('.example-card[data-id="exr_lower"] .example-card__menu').click();
      await choose(page, 'Masquer cet exemple');
      await expectToast(page, 'Exemple masqué');
      assert.deepStrictEqual(await exampleNames(page), ['Haut du corps', 'Corps entier', 'Poussée', 'Tirage', 'Jambes']);
      assert.deepStrictEqual(await sectionTitles(page), ['Mes routines (1)', 'Routines d\'exemple (5)']);
      await reload(h);
      assert.strictEqual((await exampleNames(page)).includes('Bas du corps'), false, 'ne réapparaît pas');
      assert.deepStrictEqual((await getOrg(h)).hiddenExamples, ['exr_lower']);

      // ── Masquer toute la section depuis son menu
      await page.locator('[data-action="open-examples-menu"]').click();
      await choose(page, 'Masquer les routines d\'exemple');
      await expectToast(page, 'Routines d\'exemple masquées');
      assert.deepStrictEqual(await sectionTitles(page), ['Mes routines (1)']);
      await reload(h);
      assert.strictEqual(await page.locator('.example-card').count(), 0, 'ne réapparaissent pas');
      assert.strictEqual((await h.dbCall('dbGetAllRoutines')).length, 1, 'les routines de l\'utilisateur ne bougent pas');

      // ── Chemin pour les faire revenir (toutes, y compris celle masquée seule)
      await page.click('[data-action="open-list-menu"]');
      await page.waitForSelector('#modal-overlay .dialog--choices');
      assert.deepStrictEqual(await choiceLabels(page),
        ['Importer une routine', 'Routines archivées (0)', 'Afficher les routines d\'exemple']);
      await choose(page, 'Afficher les routines d\'exemple');
      await expectToast(page, 'Routines d\'exemple affichées');
      assert.strictEqual((await exampleNames(page)).length, 6);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Note de routine
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'note de routine : saisie dans l\'éditeur, affichée dans le détail, comptée comme modification',
    async run(h) {
      const { page } = h;
      await openWith(h, [routine('r-a', 'Alpha', [entry(SQUAT, [set(100, 5)])])]);

      await page.locator('.routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      assert.strictEqual(await page.locator('#wk-detail-note').count(), 0);
      await page.click('[data-action="open-routine-menu"]');
      await choose(page, 'Modifier la routine');
      await page.waitForSelector('#wk-note-input');
      assert.strictEqual(await page.inputValue('#wk-note-input'), '');

      // La note seule suffit à demander confirmation avant de quitter
      await page.fill('#wk-note-input', 'Tempo lent\n<b>Gainage</b> entre les séries');
      await page.click('[data-action="cancel-edit"]');
      await page.waitForSelector('#modal-overlay .dialog__title:text("Abandonner les modifications ?")');
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await shot(h, 'organisation-editeur-note-sombre');
      await setTheme(page, 'light');
      await shot(h, 'organisation-editeur-note-clair');
      await setTheme(page, 'dark');

      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-detail');
      await dismissToasts(page);
      // Texte brut (pas d'injection), retours à la ligne respectés
      assert.strictEqual(await page.locator('.routine-detail__note-text').innerText(), 'Tempo lent\n<b>Gainage</b> entre les séries');
      assert.strictEqual(await page.locator('.routine-detail__note-text b').count(), 0);
      assert.strictEqual((await getRoutine(h, 'r-a')).note, 'Tempo lent\n<b>Gainage</b> entre les séries');
      await shot(h, 'organisation-detail-note-sombre');
      await setTheme(page, 'light');
      await shot(h, 'organisation-detail-note-clair');
      await setTheme(page, 'dark');

      // Note vidée : le bloc disparaît
      await page.click('[data-action="open-routine-menu"]');
      await choose(page, 'Modifier la routine');
      await page.waitForSelector('#wk-note-input');
      assert.strictEqual(await page.inputValue('#wk-note-input'), 'Tempo lent\n<b>Gainage</b> entre les séries');
      await page.fill('#wk-note-input', '  ');
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-detail');
      assert.strictEqual(await page.locator('#wk-detail-note').count(), 0);
      assert.strictEqual((await getRoutine(h, 'r-a')).note, '');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Partage et import en texte
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'partage : texte lisible par la feuille de partage, sinon presse-papiers, sinon copie à la main',
    async run(h) {
      const { page } = h;
      await openWith(h, [
        routine('r-a', 'Push A', [
          { exerciseId: BENCH, note: 'Coudes serrés', sets: [
            set(40, 10, 'warmup'), set(60, 8), { type: 'timer', duration: 120, weight: 0, reps: 0 }, set(62.5, 6, 'failure'),
          ] },
          entry('ex_pullup_wide', [set(0, 10), set(0, 0)]),
          entry('ex-disparu', [set(10, 10)]),
        ], { note: 'Séance du lundi\nBien s\'échauffer' }),
      ]);

      const expected = [
        'Push A',
        '> Séance du lundi',
        '> Bien s\'échauffer',
        '',
        '1. Bench Press (Barre)',
        '   > Coudes serrés',
        '   - [W] 40 kg × 10',
        '   - 60 kg × 8',
        '   - repos 120 s',
        '   - [F] 62,5 kg × 6',
        `2. ${(await h.dbCall('dbGetAllExercises')).find((e) => e.id === 'ex_pullup_wide').name}`,
        '   - 10 réps',
        '   - —',
        '',
        '(Routine partagée depuis Gros Monsieur)',
      ].join('\n');

      // ── 1. Feuille de partage du système
      await page.evaluate(() => {
        window.__shared = [];
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async (data) => { window.__shared.push(data); },
        });
      });
      await cardMenu(page, 'r-a', 'Partager la routine');
      await page.waitForFunction(() => window.__shared.length === 1);
      const shared = await page.evaluate(() => window.__shared[0]);
      assert.strictEqual(shared.title, 'Push A');
      assert.strictEqual(shared.text, expected);
      assert.deepStrictEqual(await toastTexts(page), [], 'pas de message quand la feuille de partage a servi');

      // Feuille refermée par l'utilisateur : ni erreur ni copie
      await page.evaluate(() => {
        window.__clip = null;
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async () => { throw new DOMException('annulé', 'AbortError'); },
        });
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async (text) => { window.__clip = text; } },
        });
      });
      await cardMenu(page, 'r-a', 'Partager la routine');
      await settle(page, 200);
      assert.strictEqual(await page.evaluate(() => window.__clip), null);
      assert.deepStrictEqual(await toastTexts(page), []);

      // ── 2. Pas d'API de partage : presse-papiers, avec message
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      });
      await cardMenu(page, 'r-a', 'Partager la routine');
      await expectToast(page, 'Routine copiée dans le presse-papiers');
      assert.strictEqual(await page.evaluate(() => window.__clip), expected);

      // ── 3. Presse-papiers refusé : le texte est montré pour être copié
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async () => { throw new Error('refusé'); } },
        });
      });
      await cardMenu(page, 'r-a', 'Partager la routine');
      await page.waitForSelector('#modal-overlay textarea#wk-prompt-input');
      assert.strictEqual(await page.inputValue('#wk-prompt-input'), expected);
      assert.strictEqual(await page.locator('#modal-overlay .dialog__title').innerText(), 'Texte de la routine');
      await shot(h, 'organisation-partage-texte');
      await page.click('#modal-overlay [data-prompt="cancel"]');
      assert.strictEqual(await modalOpen(page), false);
    },
  },

  {
    name: 'import d\'une routine depuis le texte partagé : aller-retour fidèle, exercices inconnus signalés, texte invalide refusé',
    async run(h) {
      const { page } = h;
      const original = routine('r-a', 'Push A', [
        { exerciseId: BENCH, note: 'Coudes serrés', sets: [
          set(40, 10, 'warmup'), set(60, 8), { type: 'timer', duration: 120, weight: 0, reps: 0 },
          set(62.5, 6, 'failure'), set(50, 12, 'drop'),
        ] },
        entry('ex_pullup_wide', [set(0, 10), set(0, 0)]),
      ], { note: 'Séance du lundi\nBien s\'échauffer' });
      await openWith(h, [original]);

      // Texte produit par le partage
      const text = await page.evaluate(async (r) => {
        const m = await import('./js/pages/entrainement.js');
        const db = await import('./js/db.js');
        const byId = new Map((await db.dbGetAllExercises()).map((e) => [e.id, e.name]));
        return m.routineToText(r, (id) => byId.get(id) ?? null);
      }, original);

      // ── Texte invalide : message dans la feuille, rien n'est créé
      await listMenu(page, 'Importer une routine');
      await page.waitForSelector('#modal-overlay textarea#wk-prompt-input');
      await shot(h, 'organisation-import');
      await page.fill('#wk-prompt-input', 'juste une phrase');
      await page.click('#modal-overlay [data-prompt="confirm"]');
      assert.match(await page.locator('#wk-prompt-error').innerText(), /Texte non reconnu/);
      await page.fill('#wk-prompt-input', 'Routine fantôme\n1. Exercice qui n\'existe pas\n   - 10 kg × 10');
      await page.click('#modal-overlay [data-prompt="confirm"]');
      assert.match(await page.locator('#wk-prompt-error').innerText(), /Aucun exercice de ce texte n'existe/);
      assert.strictEqual((await h.dbCall('dbGetAllRoutines')).length, 1);

      // ── Aller-retour : la routine importée a les mêmes exercices, séries et notes
      await page.fill('#wk-prompt-input', text);
      await page.click('#modal-overlay [data-prompt="confirm"]');
      await expectToast(page, 'Routine « Push A » importée');
      assert.deepStrictEqual(await cardNames(page), ['Push A', 'Push A']);
      let all = await h.dbCall('dbGetAllRoutines');
      const imported = all.find((r) => r.id !== 'r-a');
      assert.strictEqual(imported.name, original.name);
      assert.strictEqual(imported.note, original.note);
      assert.deepStrictEqual(imported.exercises, original.exercises);
      assert.strictEqual(imported.lastUsedAt, null);
      assert.ok(!('folderId' in imported) && !('archived' in imported));

      // ── Texte retapé à la main (anglais, « x », casse et accents libres) + un exercice inconnu
      await listMenu(page, 'Importer une routine');
      await page.waitForSelector('#modal-overlay textarea#wk-prompt-input');
      await page.fill('#wk-prompt-input', [
        'Routine : Jambes du jeudi',
        '',
        '1) SQUAT (barre)',
        '* 100kg x 5',
        '* [w] 60 kg x 8',
        '* rest 90 s',
        '2. Machine imaginaire',
        '- 10 reps',
        '3. deadlift (Barre)',
        '(shared from somewhere)',
      ].join('\n'));
      await page.click('#modal-overlay [data-prompt="confirm"]');
      await page.waitForSelector('#modal-overlay .dialog__title:text("« Jambes du jeudi » importée en partie")');
      assert.match(await page.locator('#modal-overlay .dialog__message').innerText(),
        /Un exercice absent de votre liste n'a pas été repris :\s*• Machine imaginaire/);
      await page.click('#modal-overlay [data-dialog="ok"]');
      all = await h.dbCall('dbGetAllRoutines');
      const typed = all.find((r) => r.name === 'Jambes du jeudi');
      assert.deepStrictEqual(typed.exercises, [
        { exerciseId: SQUAT, note: '', sets: [
          { type: 'normal', weight: 100, reps: 5 },
          { type: 'warmup', weight: 60, reps: 8 },
          { type: 'timer', duration: 90, reps: 0, weight: 0 },
        ] },
        // Exercice sans série dans le texte : une série vide, comme à l'ajout dans l'éditeur
        { exerciseId: DEADLIFT, note: '', sets: [{ type: 'normal', reps: 0, weight: 0 }] },
      ]);
      assert.strictEqual((await cardNames(page)).includes('Jambes du jeudi'), true);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Export / import JSON
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'sauvegarde : dossiers, ordre, archives, notes et exemples masqués survivent à un export puis un import',
    async run(h) {
      const { page } = h;
      const now = Date.now();
      await openWith(h, [
        routine('r-a', 'Alpha', [entry(SQUAT, [set(100, 5)])], { lastUsedAt: now - DAY }),
        routine('r-b', 'Bravo', [entry(DEADLIFT, [set(120, 5)])], { lastUsedAt: now - 2 * DAY }),
        routine('r-c', 'Charlie', [entry(BENCH, [set(60, 8)])]),
      ]);

      // Organisation faite par l'interface
      await page.click('[data-action="new-folder"]');
      await answerPrompt(page, 'Force');
      await expectToast(page, 'Dossier créé');
      for (const id of ['r-a', 'r-b']) {
        await cardMenu(page, id, 'Déplacer vers un dossier');
        await choose(page, 'Force');
        await expectToast(page, 'Déplacée dans « Force »');
      }
      await cardMenu(page, 'r-a', 'Descendre dans le dossier');
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.routine-card__name')].map((e) => e.textContent).join() === 'Charlie,Bravo,Alpha');
      await cardMenu(page, 'r-c', 'Archiver la routine');
      await expectToast(page, 'Routine archivée');
      await page.locator('.example-card[data-id="exr_full"] .example-card__menu').click();
      await choose(page, 'Masquer cet exemple');
      await expectToast(page, 'Exemple masqué');
      const orgBefore = await getOrg(h);
      const routinesBefore = (await h.dbCall('dbGetAllRoutines')).sort((a, b) => a.id.localeCompare(b.id));

      // Export
      const [download, result] = await Promise.all([page.waitForEvent('download'), exp(page, 'exportData')]);
      assert.strictEqual(result.code, 'ok');
      const data = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
      assert.deepStrictEqual(data.profile.routineOrg, orgBefore);

      // Les données changent après l'export…
      await h.dbCall('dbDelete', 'routines', 'r-a');
      await h.dbCall('dbPutRoutine', routine('r-z', 'À écraser', []));
      await page.evaluate(async () => {
        const db = await import('./js/db.js');
        await db.dbUpdateProfile((p) => { p.routineOrg = { folders: [{ id: 'x', name: 'Autre', collapsed: false }] }; });
      });

      // … puis l'import les remet comme à l'export
      const [, imported] = await Promise.all([
        page.waitForEvent('filechooser').then((chooser) => chooser.setFiles([{
          name: 'sauvegarde.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
        }])),
        page.evaluate(async () => (await import('./js/utils/export.js')).importData({ confirm: async () => true })),
      ]);
      assert.strictEqual(imported.code, 'ok');
      assert.deepStrictEqual(await getOrg(h), orgBefore);
      assert.deepStrictEqual(
        (await h.dbCall('dbGetAllRoutines')).sort((a, b) => a.id.localeCompare(b.id)), routinesBefore);

      // À l'écran : même rangement qu'avant l'export
      await reload(h);
      assert.deepStrictEqual(await sectionTitles(page), ['Mes routines (0)', 'Force (2)', 'Routines d\'exemple (5)']);
      assert.deepStrictEqual(await namesIn(page, 'Force'), ['Bravo', 'Alpha']);
      assert.strictEqual((await exampleNames(page)).includes('Corps entier'), false);
      await listMenu(page, 'Routines archivées (1)');
      await page.waitForSelector('#wk-archives');
      assert.deepStrictEqual(await page.locator('.routine-archived__name').allInnerTexts(), ['Charlie']);

      // Ancien fichier sans organisation : routines dans « Mes routines », rien ne casse
      const old = { ...data, profile: { id: 'singleton', name: 'Ancien' }, routines: [{ id: 'rt_old', name: 'Ancienne', exercises: [] }] };
      const [, importedOld] = await Promise.all([
        page.waitForEvent('filechooser').then((chooser) => chooser.setFiles([{
          name: 'ancien.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)),
        }])),
        page.evaluate(async () => (await import('./js/utils/export.js')).importData({ confirm: async () => true })),
      ]);
      assert.strictEqual(importedOld.code, 'ok');
      await reload(h);
      assert.deepStrictEqual(await namesIn(page, 'Mes routines'), ['Ancienne']);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Anglais
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'organisation en anglais : sections, exemples, durée relative et texte de partage traduits',
    async run(h) {
      const { page } = h;
      await openWith(h, [
        routine('r-a', 'Legs', [entry(SQUAT, [set(100, 5), { type: 'timer', duration: 60, weight: 0, reps: 0 }, set(0, 12)])],
          { lastUsedAt: Date.now() - 5 * DAY }),
      ]);
      await page.evaluate(async () => {
        await (await import('./js/i18n.js')).setLocale('en');
        await (await import('./js/router.js')).refreshCurrentPage();
      });
      await page.waitForSelector('.routine-card__menu[aria-label="Options for routine Legs"]');

      assert.deepStrictEqual(await sectionTitles(page), ['My routines (1)', 'Example routines (6)']);
      assert.deepStrictEqual(await exampleNames(page), ['Upper body', 'Lower body', 'Full body', 'Push', 'Pull', 'Legs']);
      assert.match(clean(await page.locator('.routine-card__meta').innerText()), /^5 days ago · 1 exercise$/);
      assert.strictEqual(clean(await page.locator('[data-action="start-free"]').innerText()).toUpperCase(), 'START AN EMPTY WORKOUT');

      const text = await page.evaluate(async () => {
        const m = await import('./js/pages/entrainement.js');
        const db = await import('./js/db.js');
        const routine = (await db.dbGetAllRoutines())[0];
        const byId = new Map((await db.dbGetAllExercises()).map((e) => [e.id, e.name]));
        return m.routineToText(routine, (id) => byId.get(id) ?? null);
      });
      assert.match(text, /- 100 kg × 5\n {3}- rest 60 s\n {3}- 12 reps\n\n\(Routine shared from Gros Monsieur\)$/);

      // Aucune clé brute ni texte français resté en dur dans la liste et ses menus
      await page.click('[data-action="open-list-menu"]');
      await page.waitForSelector('#modal-overlay .dialog--choices');
      assert.deepStrictEqual(await choiceLabels(page), ['Import a routine', 'Archived routines (0)', 'Hide example routines']);
      await page.click('#modal-overlay [data-dialog="cancel"]');
      const pageText = await page.locator('#wk-page').innerText();
      assert.doesNotMatch(pageText, /workout\.|Mes routines|exemple|Jamais|il y a/);
    },
  },
];
