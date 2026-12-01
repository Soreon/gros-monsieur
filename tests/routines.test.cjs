/**
 * routines.test.cjs — Page Entraînement : liste des routines, détail, éditeur.
 *
 * Couvre : exercices archivés ou supprimés dans une routine, ordre des
 * exercices, modifications non enregistrées (Annuler, retour, onglet, fin de
 * séance), niveaux du bouton retour, composants partagés (sélecteur
 * d'exercice, menu « type de série » au-dessus de l'éditeur de séries),
 * menu « ⋮ » des cartes, durée par défaut des minuteurs, démarrage.
 *
 * Les routines et exercices de départ sont écrits directement en base.
 */
const assert = require('node:assert');

/** Laisse passer les microtâches et les traversées d'historique en cours. */
const settle = (page, ms = 100) => page.waitForTimeout(ms);

/** « Retour » du navigateur (équivalent du bouton matériel Android). */
async function back(page) {
  await page.goBack();
  await settle(page);
}

/** Capture prise une fois les animations d'ouverture terminées. */
async function shot(h, name) {
  await h.page.waitForTimeout(450);
  return h.shot(name);
}

const hash = (page) => page.evaluate(() => location.hash);
const layerCount = (page) =>
  page.evaluate(async () => (await import('./js/back.js')).layerCount());
const modalOpen = (page) =>
  page.evaluate(() => !document.getElementById('modal-overlay').classList.contains('hidden'));

async function setTheme(page, theme) {
  await page.evaluate(async (th) => (await import('./js/theme.js')).setTheme(th), theme);
}

/** Ferme les messages éphémères (ils recouvrent l'en-tête pendant quelques secondes). */
async function dismissToasts(page) {
  await page.evaluate(() => document.querySelectorAll('#toast-container .toast').forEach((el) => el.remove()));
}

const toastTexts = (page) => page.locator('#toast-container .toast').allInnerTexts();

/** Dimensions des éléments correspondant au sélecteur. */
const sizes = (page, selector) =>
  page.locator(selector).evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), label: el.getAttribute('aria-label') || el.textContent.trim() };
  }));

async function assertTouchTargets(page, selector, what) {
  const boxes = await sizes(page, selector);
  assert.ok(boxes.length > 0, `${what} : aucun élément pour ${selector}`);
  for (const b of boxes) {
    assert.ok(b.w >= 44 && b.h >= 44, `${what} : « ${b.label} » fait ${b.w}×${b.h} px (44 attendus)`);
  }
}

const set = (weight = 0, reps = 0, type = 'normal') => ({ type, weight, reps });

function routine(id, name, exercises, extra = {}) {
  return { id, name, exercises, createdAt: 1000, updatedAt: 1000, lastUsedAt: null, ...extra };
}

const customExercise = (id, name, extra = {}) => ({
  id, name, category: 'machine', muscleGroup: 'legs',
  isCustom: true, isArchived: false, usageCount: 0, createdAt: 1, ...extra,
});

/** Écrit exercices et routines en base, puis ouvre l'onglet Entraînement. */
async function openWith(h, { exercises = [], deleted = [], routines = [] } = {}) {
  await h.goto('profil');
  for (const ex of exercises) await h.dbCall('dbPutExercise', ex);
  for (const id of deleted) await h.dbCall('dbDelete', 'exercises', id);
  for (const r of routines) await h.dbCall('dbPutRoutine', r);
  await h.goto('entrainement');
  await h.page.waitForSelector('#wk-routine-list');
}

const getRoutine = async (h, id) => (await h.dbCall('dbGetAllRoutines')).find((r) => r.id === id);

const cardNames = (page) => page.locator('.routine-card__name').allInnerTexts();
const editorNames = (page) => page.locator('.editor-exercise-item__label').allInnerTexts();
const detailNames = (page) => page.locator('.routine-detail__exercise-label').allInnerTexts();

/** Ouvre le menu « ⋮ » (carte de la liste ou en-tête du détail) et choisit une entrée. */
async function menuChoice(page, label) {
  await page.locator('[data-action="open-routine-menu"]').first().click();
  await page.waitForSelector('#modal-overlay .dialog--choices');
  await page.locator('#modal-overlay .dialog__choice', { hasText: label }).click();
}

const SQUAT = 'ex_squat_barbell';
const DEADLIFT = 'ex_deadlift_barbell';
const FRONT = 'ex_front_squat_barbell';

module.exports = [
  // ───────────────────────────────────────────────────────────────────────────
  // 1. Exercices archivés ou supprimés
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'routine : un exercice archivé ou supprimé reste affiché, le compte correspond',
    async run(h) {
      const { page } = h;
      await openWith(h, {
        exercises: [
          customExercise('tx-ok', 'Alpha de test'),
          customExercise('tx-arch', 'Presse archivée', { isArchived: true }),
          customExercise('tx-gone', 'Bientôt supprimé'),
        ],
        deleted: ['tx-gone'],
        routines: [routine('r-mix', 'Routine mixte', [
          { exerciseId: 'tx-ok', sets: [set(50, 8), { type: 'timer', duration: 60, weight: 0, reps: 0 }, set(50, 8), set(50, 8)], note: '' },
          { exerciseId: 'tx-arch', sets: [set(100, 10), set(100, 10)], note: '' },
          { exerciseId: 'tx-gone', sets: [set()], note: '' },
        ])],
      });

      // Liste : le nombre annoncé…
      assert.match(await page.locator('.routine-card__meta').innerText(), /3 exercices/);

      // … est celui des lignes du détail
      await page.locator('.routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      assert.deepStrictEqual(await detailNames(page), ['Alpha de test', 'Presse archivée', 'Exercice supprimé']);
      assert.strictEqual(await page.locator('#wk-detail-count').innerText(), '3 exercices');
      const rows = page.locator('.routine-detail__exercise-row');
      assert.strictEqual(await rows.nth(0).locator('.routine-badge').count(), 0);
      assert.strictEqual((await rows.nth(1).locator('.routine-badge').innerText()).trim(), 'Archivé');
      assert.ok(await rows.nth(2).evaluate((el) => el.classList.contains('routine-detail__exercise-row--missing')));
      assert.match(await rows.nth(2).innerText(), /à retirer de la routine/);
      // Un minuteur intercalé n'est pas une série
      assert.strictEqual(await rows.nth(0).locator('.routine-detail__exercise-sets').innerText(), '3 séries');
      assert.strictEqual(await page.locator('[data-action="start-routine"]').isDisabled(), false);
      await shot(h, 'routines-detail-sombre');
      await setTheme(page, 'light');
      await shot(h, 'routines-detail-clair');
      await setTheme(page, 'dark');

      // Éditeur : les trois lignes aussi
      await menuChoice(page, 'Modifier la routine');
      await page.waitForSelector('.routine-editor');
      assert.deepStrictEqual(await editorNames(page), ['Alpha de test', 'Presse archivée', 'Exercice supprimé']);
      const items = page.locator('.editor-exercise-item');
      assert.strictEqual((await items.nth(1).locator('.routine-badge').innerText()).trim(), 'Archivé');
      assert.strictEqual(await items.nth(2).locator('[data-action="open-sets-editor"]').count(), 0,
        'un exercice supprimé n\'a plus de séries à régler');
      await shot(h, 'routines-editeur-sombre');
      await setTheme(page, 'light');
      await shot(h, 'routines-editeur-clair');
      await setTheme(page, 'dark');

      // L'exercice archivé reste utilisable : ses séries se règlent
      await items.nth(1).locator('[data-action="open-sets-editor"]').click();
      await page.waitForSelector('.sets-editor');
      assert.strictEqual(await page.locator('.sets-editor__title').innerText(), 'Presse archivée');
      assert.strictEqual(await page.locator('.sets-editor__set-row').count(), 2);
      await page.click('[data-action="close-sets-editor"]');

      // Le sélecteur d'ajout ne propose que les non archivés
      await page.click('[data-action="open-picker"]');
      await page.waitForSelector('#modal-overlay .picker-fullscreen');
      const search = page.locator('[data-role="picker-search"]');
      await search.fill('archivée');
      assert.strictEqual(await page.locator('#modal-overlay .exercise-item').count(), 0);
      await search.fill('alpha de test');
      assert.strictEqual(await page.locator('#modal-overlay .exercise-item').count(), 1);
      await page.click('[data-action="close-picker"]');

      // L'exercice supprimé se retire
      await items.nth(2).locator('[data-action="remove-exercise"]').click();
      assert.deepStrictEqual(await editorNames(page), ['Alpha de test', 'Presse archivée']);
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-detail');
      assert.deepStrictEqual(await detailNames(page), ['Alpha de test', 'Presse archivée']);
      assert.strictEqual(await page.locator('#wk-detail-count').innerText(), '2 exercices');
      assert.deepStrictEqual(
        (await getRoutine(h, 'r-mix')).exercises.map((e) => e.exerciseId), ['tx-ok', 'tx-arch']);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 2. Ordre des exercices
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'éditeur : boutons monter / descendre',
    async run(h) {
      const { page } = h;
      await openWith(h, {
        exercises: [customExercise('tx-a', 'Aaa'), customExercise('tx-b', 'Bbb'), customExercise('tx-c', 'Ccc')],
        routines: [routine('r-ord', 'Ordre', [
          { exerciseId: 'tx-a', sets: [set()], note: '' },
          { exerciseId: 'tx-b', sets: [set()], note: '' },
          { exerciseId: 'tx-c', sets: [set()], note: '' },
        ])],
      });
      await menuChoice(page, 'Modifier la routine');
      await page.waitForSelector('.routine-editor');

      const up = (i) => page.locator('.editor-exercise-item').nth(i).locator('[data-action="move-exercise-up"]');
      const down = (i) => page.locator('.editor-exercise-item').nth(i).locator('[data-action="move-exercise-down"]');
      assert.strictEqual(await up(0).isDisabled(), true, 'le premier ne monte pas');
      assert.strictEqual(await down(2).isDisabled(), true, 'le dernier ne descend pas');
      assert.strictEqual(await up(1).getAttribute('aria-label'), 'Monter Bbb');
      assert.strictEqual(await down(1).getAttribute('aria-label'), 'Descendre Bbb');
      await assertTouchTargets(page, '.editor-exercise-item__actions button', 'actions d\'une ligne');
      await assertTouchTargets(page, '.editor-exercise-item__main', 'ligne d\'exercice');

      await down(0).click();
      assert.deepStrictEqual(await editorNames(page), ['Bbb', 'Aaa', 'Ccc']);
      await up(2).click();
      assert.deepStrictEqual(await editorNames(page), ['Bbb', 'Ccc', 'Aaa']);
      // Le focus suit la ligne déplacée
      assert.strictEqual(
        await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Monter Ccc');
      assert.strictEqual(await up(0).isDisabled(), true);
      assert.strictEqual(await down(2).isDisabled(), true);

      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('#wk-routine-list');
      assert.deepStrictEqual(
        (await getRoutine(h, 'r-ord')).exercises.map((e) => e.exerciseId), ['tx-b', 'tx-c', 'tx-a']);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 3. Modifications non enregistrées
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'éditeur : confirmation avant de perdre des modifications (Annuler, retour, onglet)',
    async run(h) {
      const { page } = h;
      await openWith(h);
      const dialogTitle = () => page.locator('#modal-overlay .dialog__title').innerText();

      // Rien de saisi : « Annuler » sort sans rien demander
      await page.click('[data-action="new-routine"]');
      await page.waitForSelector('.routine-editor');
      await page.click('[data-action="cancel-edit"]');
      await page.waitForSelector('#wk-routine-list');
      assert.strictEqual(await modalOpen(page), false);

      // « Annuler » avec une saisie : confirmation, et « Continuer » garde tout
      await page.click('[data-action="new-routine"]');
      await page.fill('#wk-name-input', 'Brouillon');
      await page.click('[data-action="cancel-edit"]');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await dialogTitle(), 'Abandonner les modifications ?');
      await shot(h, 'routines-abandon');
      await page.click('#modal-overlay [data-dialog="cancel"]');
      assert.strictEqual(await page.inputValue('#wk-name-input'), 'Brouillon');

      // Bouton retour : même confirmation, l'éditeur reste dessous
      await settle(page);
      await back(page);
      assert.strictEqual(await dialogTitle(), 'Abandonner les modifications ?');
      assert.strictEqual(await page.inputValue('#wk-name-input'), 'Brouillon', 'l\'éditeur est toujours là');
      // « retour » sur la confirmation = ne pas abandonner
      await back(page);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await page.inputValue('#wk-name-input'), 'Brouillon');
      assert.strictEqual(await hash(page), '#entrainement');

      // Changement d'onglet : confirmation ; refusée, on reste dans l'éditeur
      await page.click('.bottom-nav__item[data-route="historique"]');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await dialogTitle(), 'Abandonner les modifications ?');
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await settle(page);
      assert.strictEqual(await hash(page), '#entrainement');
      assert.strictEqual(await page.inputValue('#wk-name-input'), 'Brouillon');

      // Retour puis « Abandonner » : liste, rien d'enregistré
      await back(page);
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('#wk-routine-list');
      await settle(page);
      assert.strictEqual(await layerCount(page), 0);
      assert.strictEqual(await hash(page), '#entrainement');
      assert.strictEqual((await h.dbCall('dbGetAllRoutines')).length, 0);

      // Changement d'onglet accepté : on arrive sur l'onglet demandé
      await page.click('[data-action="new-routine"]');
      await page.fill('#wk-name-input', 'Autre brouillon');
      await page.click('.bottom-nav__item[data-route="historique"]');
      await page.waitForSelector('#modal-overlay .dialog');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.bottom-nav__item.active[data-route="historique"]');
      await settle(page, 300);
      assert.strictEqual(await hash(page), '#historique');
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual((await h.dbCall('dbGetAllRoutines')).length, 0);
    },
  },

  {
    name: 'éditeur : nom vide signalé ; routine sans exercice enregistrable mais « Commencer » expliqué',
    async run(h) {
      const { page } = h;
      await openWith(h);
      await page.click('[data-action="new-routine"]');
      await page.waitForSelector('.routine-editor');

      await page.click('[data-action="save-routine"]');
      const error = page.locator('#wk-name-error');
      assert.strictEqual(await error.isVisible(), true);
      assert.strictEqual(await error.innerText(), 'Donnez un nom à la routine pour l\'enregistrer');
      assert.strictEqual(await page.getAttribute('#wk-name-input', 'aria-invalid'), 'true');
      await shot(h, 'routines-nom-vide');

      // Le message part dès la saisie
      await page.fill('#wk-name-input', 'Vide');
      assert.strictEqual(await error.isVisible(), false);
      assert.strictEqual(await page.getAttribute('#wk-name-input', 'aria-invalid'), null);

      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-card');
      assert.match(await page.locator('.routine-card__meta').innerText(), /0 exercice(?!s)/);
      assert.deepStrictEqual(await toastTexts(page), ['Enregistré']);
      await dismissToasts(page);

      // Détail : bouton désactivé, raison affichée, chemin vers l'éditeur
      await page.locator('.routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      const start = page.locator('[data-action="start-routine"]');
      assert.strictEqual(await start.isDisabled(), true);
      assert.strictEqual(await start.getAttribute('aria-describedby'), 'wk-start-hint');
      assert.match(await page.locator('#wk-start-hint').innerText(),
        /Ajoutez au moins un exercice pour commencer cette routine/);
      await shot(h, 'routines-detail-vide');

      await page.click('#wk-start-hint [data-action="edit-selected"]');
      await page.waitForSelector('.routine-editor');
      assert.strictEqual(await page.inputValue('#wk-name-input'), 'Vide');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 4. Bouton retour : détail puis éditeur = deux niveaux
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'retour : éditeur → détail → liste, sans quitter l\'onglet',
    async run(h) {
      const { page } = h;
      await openWith(h, {
        routines: [routine('r-nav', 'Jambes', [{ exerciseId: SQUAT, sets: [set(60, 5)], note: '' }])],
      });

      await page.locator('.routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      await settle(page);
      assert.strictEqual(await layerCount(page), 1);

      await menuChoice(page, 'Modifier la routine');
      await page.waitForSelector('.routine-editor');
      await settle(page);
      assert.strictEqual(await layerCount(page), 2);

      // Sans modification : pas de confirmation, retour au détail puis à la liste
      await back(page);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await page.locator('.routine-detail').count(), 1, 'retour depuis l\'éditeur = détail');
      await back(page);
      assert.strictEqual(await page.locator('#wk-routine-list').count(), 1, 'retour depuis le détail = liste');
      assert.strictEqual(await hash(page), '#entrainement');
      assert.strictEqual(await layerCount(page), 0);

      // Éditeur ouvert depuis la liste : retour = liste
      await menuChoice(page, 'Modifier la routine');
      await page.waitForSelector('.routine-editor');
      await settle(page);
      assert.strictEqual(await layerCount(page), 1);
      await back(page);
      assert.strictEqual(await page.locator('#wk-routine-list').count(), 1);
      assert.strictEqual(await hash(page), '#entrainement');

      // Détail → éditeur → enregistrer : on revient au détail, à jour
      await page.locator('.routine-card__main').click();
      await menuChoice(page, 'Modifier la routine');
      await page.waitForSelector('.routine-editor');
      await page.click('[data-action="open-picker"]');
      await page.waitForSelector('#modal-overlay .exercise-item');
      await page.locator('#modal-overlay .exercise-item').first().click();
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-detail');
      assert.strictEqual(await page.locator('#wk-detail-count').innerText(), '2 exercices');
      await settle(page);
      assert.strictEqual(await layerCount(page), 1, 'il ne reste que la couche du détail');
      await dismissToasts(page);

      // Flèche de l'en-tête : même chemin que « retour »
      await page.click('[data-action="back-to-list"]');
      await page.waitForSelector('#wk-routine-list');
      await settle(page);
      assert.strictEqual(await layerCount(page), 0);
      assert.match(await page.locator('.routine-card__meta').innerText(), /2 exercices/);

      // Plus rien à fermer : « retour » ne rouvre ni détail ni éditeur
      await page.click('.bottom-nav__item[data-route="exercices"]');
      await page.waitForSelector('.bottom-nav__item.active[data-route="exercices"]');
      await settle(page, 300);
      await back(page);
      await page.waitForSelector('#wk-routine-list');
      assert.strictEqual(await hash(page), '#entrainement');
    },
  },

  {
    name: 'fin de séance : la liste se met à jour, un éditeur ouvert n\'est pas détruit',
    async run(h) {
      const { page } = h;
      await openWith(h, {
        routines: [routine('r-fin', 'Dos', [{ exerciseId: DEADLIFT, sets: [set(100, 5)], note: '' }])],
      });
      assert.match(await page.locator('.routine-card__meta').innerText(), /Jamais/);

      const finishSession = async (lastUsedAt) => {
        // Ce que fait l'écran de séance en se terminant
        await h.dbCall('dbPutRoutine', { ...(await getRoutine(h, 'r-fin')), lastUsedAt });
        await page.evaluate(() => document.dispatchEvent(new CustomEvent('session-complete')));
        await settle(page, 200);
      };

      // Liste : « dernière utilisation » rafraîchie
      const usedAt = Date.now();
      await finishSession(usedAt);
      assert.doesNotMatch(await page.locator('.routine-card__meta').innerText(), /Jamais/);

      // Éditeur avec une saisie en cours : intact après la fin d'une séance
      await menuChoice(page, 'Modifier la routine');
      await page.waitForSelector('.routine-editor');
      await page.fill('#wk-name-input', 'Dos lourd');
      await page.evaluate(() => { window.__editor = document.querySelector('.routine-editor'); });
      const usedLater = usedAt + 60000;
      await finishSession(usedLater);
      assert.strictEqual(
        await page.evaluate(() => document.querySelector('.routine-editor') === window.__editor), true,
        'l\'éditeur n\'a pas été recréé');
      assert.strictEqual(await page.inputValue('#wk-name-input'), 'Dos lourd');
      assert.strictEqual(await layerCount(page), 1, 'la couche de l\'éditeur est toujours là');

      // L'enregistrement ne réécrit pas l'ancienne date d'utilisation
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('#wk-routine-list');
      const saved = await getRoutine(h, 'r-fin');
      assert.strictEqual(saved.name, 'Dos lourd');
      assert.strictEqual(saved.lastUsedAt, usedLater);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 5 et 7. Composants partagés, éditeur de séries
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'éditeur de séries : menu « type de série » cliquable au-dessus de la modale, minuteur à la durée du profil',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.evaluate(async () => {
        const db = await import('./js/db.js');
        await db.dbUpdateProfile((p) => {
          p.settings = p.settings || {};
          p.settings.restTimer = { ...(p.settings.restTimer || {}), defaultSeconds: 120 };
        });
      });
      await openWith(h);

      await page.click('[data-action="new-routine"]');
      await page.fill('#wk-name-input', 'Séries');

      // Sélecteur partagé (recherche + filtres par groupe musculaire)
      await page.click('[data-action="open-picker"]');
      await page.waitForSelector('#modal-overlay .picker-fullscreen [data-role="picker-search"]');
      assert.ok((await page.locator('#modal-overlay .picker-chips .chip').count()) > 2);
      await page.locator('[data-role="picker-search"]').fill('squat barre');
      await page.locator('#modal-overlay .exercise-item__name', { hasText: /^Squat \(Barre\)$/ }).click();
      assert.deepStrictEqual(await editorNames(page), ['Squat (Barre)']);

      await page.click('[data-action="open-sets-editor"]');
      await page.waitForSelector('.sets-editor');
      await settle(page, 350);
      await assertTouchTargets(page, '.sets-editor button', 'éditeur de séries');

      // Le menu s'ouvre AU-DESSUS de la modale : l'élément sous le doigt est bien le menu
      const typeBtn = () => page.locator('.sets-editor__set-type').first();
      await typeBtn().tap();
      await page.waitForSelector('.set-type-menu');
      assert.deepStrictEqual(
        await page.locator('.set-type-menu .set-type-menu__label').allInnerTexts(),
        ['Normale', 'Échauffement', 'Série dégressive', 'Échec', 'Positive (concentrique)',
          'Négative (excentrique)', 'Sous tension (isométrique)', 'Mixte', 'Ajouter un minuteur']);
      const onTop = await page.evaluate(() =>
        [...document.querySelectorAll('.set-type-menu button')].every((btn) => {
          const r = btn.getBoundingClientRect();
          const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!el && btn.contains(el);
        }));
      assert.strictEqual(onTop, true, 'chaque entrée du menu est atteignable');
      await shot(h, 'routines-series-menu');

      // Vrai appui sur une entrée : le type change, la feuille reste ouverte
      await page.locator('.set-type-menu [data-type="warmup"]').tap();
      await settle(page);
      assert.strictEqual(await page.locator('.set-type-menu').count(), 0);
      assert.strictEqual(await modalOpen(page), true);
      assert.strictEqual((await typeBtn().innerText()).trim(), 'W');

      // Minuteur : durée par défaut du profil, pas 90 en dur
      await typeBtn().tap();
      await page.locator('.set-type-menu [data-menu="timer"]').tap();
      await settle(page);
      const timer = page.locator('.sets-editor__set-row--timer input[data-field="duration"]');
      assert.strictEqual(await timer.count(), 1);
      assert.strictEqual(await timer.inputValue(), '120');

      // Un seul minuteur après une série : le second est refusé, avec un message
      await typeBtn().tap();
      await page.locator('.set-type-menu [data-menu="timer"]').tap();
      await settle(page);
      assert.strictEqual(await timer.count(), 1);
      assert.deepStrictEqual(await toastTexts(page), ['Un minuteur suit déjà cette série']);
      assert.strictEqual(await modalOpen(page), true, 'le message n\'a pas fermé la feuille');
      await dismissToasts(page);

      // Série ajoutée : numérotée 2 (le minuteur ne compte pas)
      await page.click('[data-action="add-set"]');
      assert.deepStrictEqual(
        (await page.locator('.sets-editor__set-type').allInnerTexts()).map((s) => s.trim()), ['W', '2']);
      await page.locator('.sets-editor__set-row input[data-field="weight"]').nth(1).fill('62.5');
      await page.locator('.sets-editor__set-row input[data-field="reps"]').nth(1).fill('8');
      await timer.fill('75');
      await assertTouchTargets(page, '.sets-editor button', 'éditeur de séries (avec minuteur)');
      await shot(h, 'routines-series-sombre');
      await setTheme(page, 'light');
      await shot(h, 'routines-series-clair');
      await setTheme(page, 'dark');

      // Échap sur le menu ne ferme que lui
      await typeBtn().tap();
      await page.waitForSelector('.set-type-menu');
      await page.keyboard.press('Escape');
      await settle(page);
      assert.strictEqual(await page.locator('.set-type-menu').count(), 0);
      assert.strictEqual(await modalOpen(page), true);

      await page.click('[data-action="close-sets-editor"]');
      assert.match(await page.locator('.editor-exercise-item__sets').innerText(), /2 séries/);
      await page.click('[data-action="save-routine"]');
      await page.waitForSelector('.routine-card');

      const saved = (await h.dbCall('dbGetAllRoutines'))[0];
      assert.deepStrictEqual(saved.exercises[0].sets, [
        { type: 'warmup', reps: 0, weight: 0 },
        { type: 'timer', duration: 75, reps: 0, weight: 0 },
        { type: 'normal', reps: 8, weight: 62.5 },
      ]);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 6 et 8. Menu d'une routine, textes
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'liste : menu « ⋮ » visible sur chaque carte, appui long conservé, dupliquer et supprimer',
    async run(h) {
      const { page } = h;
      await openWith(h, {
        routines: [
          routine('r-push', 'Push', [{ exerciseId: SQUAT, sets: [set(60, 5)], note: '' }], { lastUsedAt: Date.now() - 86400000 }),
          routine('r-pull', 'Pull', [{ exerciseId: DEADLIFT, sets: [set(80, 5)], note: '' }, { exerciseId: FRONT, sets: [set(40, 8)], note: '' }]),
        ],
      });
      assert.deepStrictEqual(await cardNames(page), ['Push', 'Pull']);

      // Un bouton visible par carte, de taille tactile, nommé
      const menus = page.locator('.routine-card__menu');
      assert.strictEqual(await menus.count(), 2);
      assert.strictEqual(await menus.first().isVisible(), true);
      assert.strictEqual(await menus.first().getAttribute('aria-label'), 'Options de la routine Push');
      await assertTouchTargets(page, '.routine-card__menu', 'bouton ⋮');
      await assertTouchTargets(page, '.routine-card__main', 'carte');
      await assertTouchTargets(page, '#wk-page .page-header button', 'en-tête de la liste');
      await shot(h, 'routines-liste-sombre');
      await setTheme(page, 'light');
      await shot(h, 'routines-liste-clair');
      await setTheme(page, 'dark');

      // Menu par le bouton (« Monter » absent : Push est déjà en tête de son dossier)
      await menus.first().click();
      await page.waitForSelector('#modal-overlay .dialog--choices');
      assert.strictEqual(await page.locator('#modal-overlay .dialog__title').innerText(), 'Push');
      assert.deepStrictEqual(
        (await page.locator('#modal-overlay .dialog__choice-label').allInnerTexts()),
        ['Modifier la routine', 'Renommer la routine', 'Déplacer vers un dossier', 'Descendre dans le dossier',
         'Dupliquer la routine', 'Partager la routine', 'Archiver la routine', 'Supprimer la routine']);
      await shot(h, 'routines-menu');
      assert.strictEqual(await page.locator('.routine-detail').count(), 0, 'le bouton ⋮ n\'ouvre pas le détail');

      // Dupliquer : nom traduit, jamais utilisée ; rangée comme toute routine
      // (après celles déjà utilisées, la plus récente d'abord)
      await page.locator('#modal-overlay .dialog__choice', { hasText: 'Dupliquer' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.routine-card').length === 3);
      assert.deepStrictEqual(await cardNames(page), ['Push', 'Push (copie)', 'Pull']);
      assert.deepStrictEqual(await toastTexts(page), ['Routine dupliquée']);
      await dismissToasts(page);
      const copy = (await h.dbCall('dbGetAllRoutines')).find((r) => r.name === 'Push (copie)');
      assert.strictEqual(copy.lastUsedAt, null);
      assert.deepStrictEqual(copy.exercises, (await getRoutine(h, 'r-push')).exercises);

      // Appui long sur une carte : même menu
      const box = await page.locator('.routine-card__main').nth(2).boundingBox();
      const point = { clientX: box.x + 40, clientY: box.y + box.height / 2, bubbles: true, pointerType: 'touch' };
      await page.locator('.routine-card__main').nth(2).dispatchEvent('pointerdown', point);
      await page.waitForSelector('#modal-overlay .dialog--choices', { timeout: 2000 });
      await page.locator('.routine-card__main').nth(2).dispatchEvent('pointerup', point);
      assert.strictEqual(await page.locator('#modal-overlay .dialog__title').innerText(), 'Pull');

      // Supprimer : confirmation, puis la carte disparaît
      await page.locator('#modal-overlay .dialog__choice', { hasText: 'Supprimer' }).click();
      await page.waitForSelector('#modal-overlay .dialog__title:text("Supprimer cette routine ?")');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction(() => document.querySelectorAll('.routine-card').length === 2);
      assert.deepStrictEqual(await cardNames(page), ['Push', 'Push (copie)']);
      assert.strictEqual(await getRoutine(h, 'r-pull'), undefined);
      assert.strictEqual(await modalOpen(page), false);
      await dismissToasts(page);

      // L'appui qui suit un appui long n'est pas avalé
      await page.locator('.routine-card__main').first().click();
      await page.waitForSelector('.routine-detail');
    },
  },

  {
    name: 'textes : les clés workout.* existent dans les deux langues, la page s\'affiche en anglais',
    async run(h) {
      const { page } = h;
      await openWith(h, {
        exercises: [customExercise('tx-arch', 'Old press', { isArchived: true })],
        routines: [routine('r-en', 'Legs', [
          { exerciseId: 'tx-arch', sets: [set(60, 5)], note: '' },
          { exerciseId: 'tx-none', sets: [set()], note: '' },
        ])],
      });

      const missing = await page.evaluate(async () => {
        const fr = (await import('./js/data/locales/fr.js')).default;
        const en = (await import('./js/data/locales/en.js')).default;
        const keys = (d) => Object.keys(d).filter((k) => k.startsWith('workout.'));
        return {
          en: keys(fr).filter((k) => !(k in en)),
          fr: keys(en).filter((k) => !(k in fr)),
        };
      });
      assert.deepStrictEqual(missing, { en: [], fr: [] });

      // Passage en anglais puis nouveau rendu de la page
      await page.evaluate(async () => {
        await (await import('./js/i18n.js')).setLocale('en');
        await (await import('./js/router.js')).refreshCurrentPage();
      });
      await page.waitForSelector('.routine-card__menu[aria-label="Options for routine Legs"]');
      await page.locator('.routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      assert.deepStrictEqual(await detailNames(page), ['Old press', 'Deleted exercise']);
      assert.strictEqual((await page.locator('.routine-badge').innerText()).trim(), 'Archived');
      assert.strictEqual(await page.locator('#wk-detail-count').innerText(), '2 exercises');

      await menuChoice(page, 'Duplicate routine');
      await settle(page, 200);
      assert.ok((await h.dbCall('dbGetAllRoutines')).some((r) => r.name === 'Legs (copy)'));
      // Aucune clé brute ni texte français resté en dur dans la page
      const text = await page.locator('#wk-page').innerText();
      assert.doesNotMatch(text, /workout\.|session\.|Archivé|supprimé/);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // 9. Démarrage
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'démarrage : « Commencer » émet start-session ; une seconde demande ne casse rien',
    async run(h) {
      const { page } = h;
      await openWith(h, {
        routines: [routine('r-go', 'Départ', [{ exerciseId: SQUAT, sets: [set(60, 5)], note: '' }])],
      });

      // Écoute sur le conteneur de la page ; `__hold` retient l'événement
      // (la séance libre n'est pas réellement lancée).
      await page.evaluate(() => {
        window.__starts = [];
        window.__hold = true;
        document.getElementById('page-container').addEventListener('start-session', (e) => {
          window.__starts.push(e.detail);
          if (window.__hold) e.stopPropagation();
        });
      });

      await page.click('[data-action="start-free"]');
      assert.deepStrictEqual(await page.evaluate(() => window.__starts), [{ routineId: null }]);

      await page.locator('.routine-card__main').click();
      await page.waitForSelector('.routine-detail');
      await page.evaluate(() => { window.__hold = false; });
      await page.click('[data-action="start-routine"]');
      assert.deepStrictEqual(await page.evaluate(() => window.__starts[1]), { routineId: 'r-go' });
      await page.waitForSelector('#session-overlay:not(.hidden)');

      // Séance déjà en cours : une nouvelle demande (ici émise comme le ferait
      // le bouton) ne provoque aucune erreur et laisse la page en état.
      await page.evaluate(() => {
        document.getElementById('page-container').dispatchEvent(
          new CustomEvent('start-session', { bubbles: true, detail: { routineId: 'r-go' } }));
      });
      await settle(page, 300);
      assert.strictEqual(await page.locator('.routine-detail').count(), 1);
      assert.strictEqual(await page.locator('#session-overlay:not(.hidden)').count(), 1);
    },
  },
];
