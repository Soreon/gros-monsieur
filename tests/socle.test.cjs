/**
 * socle.test.cjs — Briques d'interface partagées : bouton retour (js/back.js),
 * modales, dialogues, messages éphémères, routeur, thème, installation,
 * stockage persistant, sélecteur d'exercice, menu « type de série ».
 *
 * Les composants pas encore branchés dans les pages sont chargés par import
 * dynamique dans la page (page.evaluate).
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

/** Change d'onglet par la barre du bas (crée une vraie entrée d'historique). */
async function tapTab(page, name) {
  await page.click(`.bottom-nav__item[data-route="${name}"]`);
  await page.waitForSelector(`.bottom-nav__item.active[data-route="${name}"]`);
  await page.waitForSelector('#page-container .page');
  await settle(page);
}

async function setTheme(page, theme) {
  await page.evaluate(async (th) => (await import('./js/theme.js')).setTheme(th), theme);
}

/** Page factice servie à la place d'un module de page (observe ce que le routeur lui passe). */
const STUB_PAGE = `
  export default class {
    constructor(container, params) {
      this.c = container;
      window.__stub = window.__stub || { created: 0, destroyed: 0, sessionComplete: 0, params: [] };
      window.__stub.created++;
      window.__stub.params.push(params);
    }
    async render() {
      this.c.innerHTML = '<div class="page" data-stub="' + window.__stub.created + '">page factice</div>';
    }
    onSessionComplete() { window.__stub.sessionComplete++; }
    destroy() { window.__stub.destroyed++; }
  }`;

const stubModule = (page, file, body) =>
  page.route('**/js/pages/' + file, (r) =>
    r.fulfill({ contentType: 'text/javascript; charset=utf-8', body }));

/** Exercices du sélecteur : accents, HTML dans un nom, un archivé. */
const PICKER_EXERCISES = [
  { id: 'a', name: 'Développé couché', muscleGroup: 'chest' },
  { id: 'b', name: 'Écarté incliné', muscleGroup: 'chest' },
  { id: 'c', name: 'Curl incliné', muscleGroup: 'biceps' },
  { id: 'd', name: 'Tirage vertical', muscleGroup: 'back' },
  { id: 'e', name: 'Élévations latérales', muscleGroup: 'shoulders' },
  { id: 'f', name: 'Squat', muscleGroup: 'legs' },
  { id: 'g', name: 'Rowing incliné', muscleGroup: 'back' },
  { id: 'h', name: 'Incliné haltères <b>gras</b>', muscleGroup: 'chest' },
  { id: 'z', name: 'Vieux machin', muscleGroup: 'legs', isArchived: true },
];

async function openPicker(page, exercises = PICKER_EXERCISES, title) {
  await page.evaluate(async ([list, ttl]) => {
    const { openExercisePicker } = await import('./js/components/exercise-picker.js');
    window.__pick = { picked: null, cancelled: 0 };
    openExercisePicker({
      exercises: list,
      title: ttl || undefined,
      autofocus: false,
      onPick: (ex) => { window.__pick.picked = ex; },
      onCancel: () => { window.__pick.cancelled++; },
    });
  }, [exercises, title]);
  await page.waitForSelector('#modal-overlay .picker-fullscreen');
}

const pickerNames = (page) =>
  page.locator('#modal-overlay .exercise-item__name').allInnerTexts();

async function openMenu(page, opts = {}) {
  await page.evaluate(async (o) => {
    const { openSetTypeMenu } = await import('./js/components/set-type-menu.js');
    let anchor = document.getElementById('test-anchor');
    if (!anchor) {
      anchor = document.createElement('button');
      anchor.id = 'test-anchor';
      anchor.textContent = '2';
      document.body.appendChild(anchor);
    }
    anchor.style.cssText = `position:fixed;left:40px;top:${o.top ?? 300}px;z-index:99;width:36px;height:36px;`;
    window.__menu = window.__menu || [];
    const actions = { setNumber: 2, current: o.current };
    if (o.type !== false) actions.onType = (type) => window.__menu.push('type:' + type);
    if (o.timer !== false) actions.onAddTimer = () => window.__menu.push('timer');
    if (o.del !== false) actions.onDelete = () => window.__menu.push('delete');
    openSetTypeMenu(anchor, actions);
  }, opts);
  await page.waitForSelector('.set-type-menu');
  await settle(page, 30);
}

module.exports = [
  // ───────────────────────────────────────────────────────────────────────────
  // Bouton retour
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'retour : une couche factice est fermée par « retour », sans changer d\'onglet',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await tapTab(page, 'historique');
      await page.evaluate(async () => {
        const { openLayer } = await import('./js/back.js');
        window.__log = [];
        window.__layer = openLayer((reason) => window.__log.push(reason));
      });
      await settle(page);
      await back(page);
      assert.deepStrictEqual(await page.evaluate(() => window.__log), ['back']);
      assert.strictEqual(await hash(page), '#historique', 'l\'onglet n\'a pas changé');
      assert.strictEqual(await page.evaluate(() => window.__layer.isOpen), false);

      // « Suivant » du navigateur vers l'entrée de la couche fermée : rien ne
      // se rouvre, l'entrée périmée est quittée.
      await page.goForward();
      await settle(page, 200);
      assert.strictEqual(await layerCount(page), 0);
      assert.strictEqual(await page.evaluate(() => history.state?.gmLayers?.length ?? 0), 0);
      assert.strictEqual(await hash(page), '#historique');

      // Le retour suivant revient bien à l'onglet précédent
      await back(page);
      assert.strictEqual(await hash(page), '#profil');
    },
  },

  {
    name: 'retour : fermeture par le code (close / release), fermetures rapprochées',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await tapTab(page, 'historique');

      // close() appelle onClose('close') et retire l'entrée d'historique
      await page.evaluate(async () => {
        const { openLayer } = await import('./js/back.js');
        window.__log = [];
        window.__a = openLayer((r) => window.__log.push('a:' + r));
      });
      await settle(page);
      assert.strictEqual(await page.evaluate(() => window.__a.close()), true);
      assert.strictEqual(await page.evaluate(() => window.__a.close()), false, 'second close sans effet');
      await settle(page, 200);
      assert.deepStrictEqual(await page.evaluate(() => window.__log), ['a:close']);
      assert.strictEqual(await page.evaluate(() => history.state?.gmLayers?.length ?? 0), 0);

      // Deux couches fermées coup sur coup (la seconde par release : pas d'appel)
      await page.evaluate(async () => {
        const { openLayer } = await import('./js/back.js');
        window.__log = [];
        window.__a = openLayer((r) => window.__log.push('a:' + r));
        window.__b = openLayer((r) => window.__log.push('b:' + r));
      });
      await settle(page);
      assert.strictEqual(await page.evaluate(() => history.state.gmLayers.length), 2);
      await page.evaluate(() => { window.__b.close(); window.__a.release(); });
      await settle(page, 300);
      assert.deepStrictEqual(await page.evaluate(() => window.__log), ['b:close']);
      assert.strictEqual(await layerCount(page), 0);
      assert.strictEqual(await page.evaluate(() => history.state?.gmLayers?.length ?? 0), 0);
      assert.strictEqual(await hash(page), '#historique');

      // Fermer puis rouvrir dans le même geste : la nouvelle couche prend la place
      await page.evaluate(async () => {
        const { openLayer } = await import('./js/back.js');
        window.__log = [];
        window.__a = openLayer((r) => window.__log.push('a:' + r));
      });
      await settle(page);
      await page.evaluate(async () => {
        const { openLayer } = await import('./js/back.js');
        window.__a.release();
        window.__c = openLayer((r) => window.__log.push('c:' + r));
      });
      await settle(page);
      await back(page);
      assert.deepStrictEqual(await page.evaluate(() => window.__log), ['c:back']);
      assert.strictEqual(await hash(page), '#historique');

      // closeTopLayer() : équivalent programmatique de « retour »
      assert.deepStrictEqual(
        await page.evaluate(async () => {
          const { openLayer, closeTopLayer } = await import('./js/back.js');
          window.__log = [];
          openLayer((r) => window.__log.push('d:' + r));
          return [closeTopLayer(), closeTopLayer(), window.__log];
        }),
        [true, false, ['d:back']]
      );
      await settle(page, 200);

      // Aucune entrée résiduelle : le retour suivant change d'onglet
      await back(page);
      assert.strictEqual(await hash(page), '#profil');
    },
  },

  {
    name: 'retour : une modale ouverte est fermée par « retour » (remplacement à chaud = une seule couche)',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await tapTab(page, 'historique');

      await page.evaluate(async () => {
        const { openModal } = await import('./js/components/modal.js');
        window.__log = [];
        openModal('<div class="modal"><p>Première</p></div>', {
          dismissible: false,
          onClose: () => window.__log.push('close-1'),
          onReplace: () => window.__log.push('replace-1'),
        });
      });
      await settle(page);
      assert.strictEqual(await layerCount(page), 1);

      // Remplacement à chaud : toujours une seule couche
      await page.evaluate(async () => {
        const { openModal } = await import('./js/components/modal.js');
        openModal('<div class="modal"><p>Seconde</p></div>', {
          dismissible: false,
          onClose: () => window.__log.push('close-2'),
        });
      });
      await settle(page);
      assert.strictEqual(await layerCount(page), 1);
      assert.strictEqual(await page.evaluate(() => history.state.gmLayers.length), 1);

      await back(page);
      assert.strictEqual(await modalOpen(page), false, 'la modale est fermée');
      assert.deepStrictEqual(await page.evaluate(() => window.__log), ['replace-1', 'close-2']);
      assert.strictEqual(await hash(page), '#historique');
      assert.strictEqual(await layerCount(page), 0);

      // closeModal() retire l'entrée : le retour suivant change d'onglet
      await page.evaluate(async () => {
        const { openModal, closeModal } = await import('./js/components/modal.js');
        openModal('<div class="modal"><p>Troisième</p></div>');
        await new Promise((r) => setTimeout(r, 50));
        closeModal();
      });
      await settle(page, 200);
      await back(page);
      assert.strictEqual(await hash(page), '#profil');
    },
  },

  {
    name: 'retour : couches empilées (sous-vue → écran → modale) fermées une à une',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await tapTab(page, 'historique');

      await page.evaluate(async () => {
        const { openLayer, openPageLayer } = await import('./js/back.js');
        const { openModal } = await import('./js/components/modal.js');
        window.__log = [];
        openPageLayer((r) => window.__log.push('sous-vue:' + r));
        openLayer((r) => window.__log.push('ecran:' + r));
        openModal('<div class="modal"><p>Modale</p></div>', {
          onClose: () => window.__log.push('modale'),
        });
      });
      await settle(page);
      assert.strictEqual(await layerCount(page), 3);

      await back(page);
      assert.deepStrictEqual(await page.evaluate(() => window.__log), ['modale']);
      await back(page);
      assert.deepStrictEqual(await page.evaluate(() => window.__log), ['modale', 'ecran:back']);
      await back(page);
      assert.deepStrictEqual(
        await page.evaluate(() => window.__log),
        ['modale', 'ecran:back', 'sous-vue:back']
      );
      assert.strictEqual(await hash(page), '#historique', 'trois retours sans changer d\'onglet');

      await back(page);
      assert.strictEqual(await hash(page), '#profil');
    },
  },

  {
    name: 'retour : changement d\'onglet avec des couches ouvertes',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await tapTab(page, 'historique');

      // Sous-vue de page ouverte, puis changement d'onglet : la couche est
      // abandonnée sans appel (la page est détruite par le routeur).
      await page.evaluate(async () => {
        const { openPageLayer } = await import('./js/back.js');
        window.__log = [];
        window.__sub = openPageLayer((r) => window.__log.push('sous-vue:' + r));
      });
      await settle(page);
      await tapTab(page, 'exercices');
      assert.deepStrictEqual(await page.evaluate(() => window.__log), []);
      assert.strictEqual(await page.evaluate(() => window.__sub.isOpen), false);
      assert.strictEqual(await layerCount(page), 0);

      // Retour : on revient à l'onglet précédent, sans rester coincé sur
      // l'entrée de la couche abandonnée.
      await back(page);
      await settle(page, 300);
      assert.strictEqual(await hash(page), '#historique');
      await page.waitForSelector('.bottom-nav__item.active[data-route="historique"]');
      assert.strictEqual(await layerCount(page), 0);
      await back(page);
      assert.strictEqual(await hash(page), '#profil');

      // Couche globale : prévenue avec la raison 'route'
      await page.evaluate(async () => {
        const { openLayer } = await import('./js/back.js');
        const { navigate } = await import('./js/router.js');
        window.__log = [];
        openLayer((r) => window.__log.push('ecran:' + r));
        await new Promise((r) => setTimeout(r, 50));
        navigate('mesurer');
      });
      await page.waitForSelector('.bottom-nav__item.active[data-route="mesurer"]');
      assert.deepStrictEqual(await page.evaluate(() => window.__log), ['ecran:route']);
    },
  },

  {
    name: 'retour : fermer une modale puis naviguer aussitôt ne ramène pas en arrière',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await tapTab(page, 'historique');

      await page.evaluate(async () => {
        const { openModal } = await import('./js/components/modal.js');
        openModal('<div class="modal"><p>Modale</p></div>');
      });
      await settle(page);
      await page.evaluate(async () => {
        const { closeModal } = await import('./js/components/modal.js');
        const { navigate } = await import('./js/router.js');
        closeModal();
        navigate('exercices');
      });
      await page.waitForSelector('.bottom-nav__item.active[data-route="exercices"]');
      await settle(page, 400);
      assert.strictEqual(await hash(page), '#exercices', 'la navigation a tenu');

      await back(page);
      assert.strictEqual(await hash(page), '#historique', 'pas d\'entrée de modale résiduelle');
    },
  },

  {
    name: 'retour : dans l\'appli, « retour » ferme le sélecteur d\'exercice sans quitter l\'éditeur',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await page.click('[data-action="new-routine"]');
      await page.fill('#wk-name-input', 'Routine retour');
      await page.click('[data-action="open-picker"]');
      await page.waitForSelector('#modal-overlay .exercise-item');
      await settle(page);

      await back(page);
      assert.strictEqual(await modalOpen(page), false, 'le sélecteur est fermé');
      assert.strictEqual(await hash(page), '#entrainement');
      assert.strictEqual(await page.inputValue('#wk-name-input'), 'Routine retour', 'l\'éditeur est intact');
    },
  },

  {
    name: 'retour : rechargement de la page avec une couche ouverte',
    async run(h) {
      const { page } = h;
      await h.goto('historique');
      await page.evaluate(async () => {
        const { openModal } = await import('./js/components/modal.js');
        openModal('<div class="modal"><p>Modale</p></div>');
      });
      await settle(page);
      assert.strictEqual(await page.evaluate(() => history.state.gmLayers.length), 1);

      await page.reload();
      await page.waitForSelector('#page-container .page');
      assert.strictEqual(await page.evaluate(() => history.state?.gmLayers?.length ?? 0), 0);
      assert.strictEqual(await hash(page), '#historique');
      assert.strictEqual(await layerCount(page), 0);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Messages éphémères
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'toast : texte brut, type, disparition',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.evaluate(async () => {
        const { showToast } = await import('./js/components/toast.js');
        showToast('<b>Enregistré</b> & rangé', 'error', { duration: 1200 });
        window.__dismiss = showToast('Reste affiché', 'success', { duration: 0 });
      });
      const first = page.locator('#toast-container .toast--error');
      assert.strictEqual(await first.innerText(), '<b>Enregistré</b> & rangé');
      assert.strictEqual(await page.locator('#toast-container b').count(), 0, 'pas de HTML interprété');
      assert.strictEqual(await page.locator('#toast-container .toast').count(), 2);
      await shot(h, 'socle-toast');

      await page.waitForTimeout(1300);
      assert.strictEqual(await page.locator('#toast-container .toast').count(), 1, 'le premier a disparu');
      await page.evaluate(() => window.__dismiss());
      await page.waitForTimeout(400);
      assert.strictEqual(await page.locator('#toast-container .toast').count(), 0);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Dialogues
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'dialogues : confirmDialog se résout toujours (bouton, fond, Échap, retour, remplacement)',
    async run(h) {
      const { page } = h;
      await h.goto('historique');

      const ask = (opts = {}) => page.evaluate(async (o) => {
        const { confirmDialog } = await import('./js/components/dialog.js');
        window.__res = 'en attente';
        confirmDialog({
          title: 'Supprimer <i>cet</i> entraînement ?',
          message: 'Cette action est irréversible.\nVraiment.',
          confirmLabel: 'Supprimer',
          danger: true,
          ...o,
        }).then((v) => { window.__res = v; });
      }, opts);
      const res = async () => { await settle(page); return page.evaluate(() => window.__res); };

      // Bouton de confirmation
      await ask();
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await res(), 'en attente');
      assert.strictEqual(
        await page.locator('.dialog__title').innerText(),
        'Supprimer <i>cet</i> entraînement ?',
        'le titre est échappé'
      );
      assert.strictEqual(await page.locator('.dialog i').count(), 0);
      for (const box of await page.locator('.dialog button').evaluateAll(
        (els) => els.map((el) => el.getBoundingClientRect().height))) {
        assert.ok(box >= 44, `bouton d'au moins 44 px de haut (mesuré : ${box})`);
      }
      assert.strictEqual(
        await page.evaluate(() => document.activeElement?.dataset.dialog),
        'cancel',
        'action destructrice : le focus est sur Annuler'
      );
      await shot(h, 'socle-confirm-sombre');
      await page.click('[data-dialog="confirm"]');
      assert.strictEqual(await res(), true);
      assert.strictEqual(await modalOpen(page), false);

      // Bouton d'annulation
      await ask();
      await page.click('[data-dialog="cancel"]');
      assert.strictEqual(await res(), false);

      // Clic sur le fond
      await ask();
      await page.waitForSelector('#modal-overlay .dialog');
      await page.mouse.click(195, 60);
      assert.strictEqual(await res(), false);
      assert.strictEqual(await modalOpen(page), false);

      // Échap
      await ask();
      await page.waitForSelector('#modal-overlay .dialog');
      await page.keyboard.press('Escape');
      assert.strictEqual(await res(), false);

      // Bouton retour
      await ask();
      await page.waitForSelector('#modal-overlay .dialog');
      await settle(page);
      await back(page);
      assert.strictEqual(await res(), false);
      assert.strictEqual(await hash(page), '#historique');

      // Remplacement à chaud par une autre modale
      await ask();
      await page.waitForSelector('#modal-overlay .dialog');
      await page.evaluate(async () => {
        const { openModal } = await import('./js/components/modal.js');
        openModal('<div class="modal"><p>Autre modale</p></div>');
      });
      assert.strictEqual(await res(), false, 'dialogue remplacé : promesse résolue');
      assert.strictEqual(await modalOpen(page), true);
      await page.evaluate(async () => (await import('./js/components/modal.js')).closeModal());

      // Thème clair
      await setTheme(page, 'light');
      await ask({ danger: false, confirmLabel: undefined });
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(
        await page.evaluate(() => document.activeElement?.dataset.dialog),
        'confirm'
      );
      assert.strictEqual(await page.locator('[data-dialog="confirm"]').innerText(), 'Confirmer');
      await shot(h, 'socle-confirm-clair');
      await page.keyboard.press('Enter');
      assert.strictEqual(await res(), true, 'Entrée valide le bouton par défaut');
    },
  },

  {
    name: 'dialogues : alertDialog et choiceDialog',
    async run(h) {
      const { page } = h;
      await h.goto('historique');

      // alertDialog
      await page.evaluate(async () => {
        const { alertDialog } = await import('./js/components/dialog.js');
        window.__res = 'en attente';
        alertDialog({ title: 'Import terminé', message: '12 séances importées.' })
          .then((v) => { window.__res = v === undefined ? 'acquitté' : v; });
      });
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await page.locator('[data-dialog="ok"]').innerText(), 'OK');
      await shot(h, 'socle-alerte-sombre');
      await page.click('[data-dialog="ok"]');
      await settle(page);
      assert.strictEqual(await page.evaluate(() => window.__res), 'acquitté');

      // choiceDialog
      const choose = () => page.evaluate(async () => {
        const { choiceDialog } = await import('./js/components/dialog.js');
        window.__res = 'en attente';
        choiceDialog({
          title: 'Des séries ne sont pas complétées',
          message: 'Que faire des séries non cochées ?',
          choices: [
            { value: 'keep', label: 'Les conserver', icon: 'fa-solid fa-check' },
            { value: 42, label: 'Les retirer', icon: 'fa-solid fa-trash', danger: true },
            { value: 'x', label: 'Sans icône <b>' },
          ],
        }).then((v) => { window.__res = v; });
      });

      await choose();
      await page.waitForSelector('#modal-overlay .dialog--choices');
      assert.strictEqual(await page.locator('.dialog__choice').count(), 3);
      assert.strictEqual(await page.locator('.dialog__choice--danger').count(), 1);
      assert.strictEqual(await page.locator('.dialog b').count(), 0);
      for (const box of await page.locator('.dialog button').evaluateAll(
        (els) => els.map((el) => el.getBoundingClientRect().height))) {
        assert.ok(box >= 44, `bouton d'au moins 44 px de haut (mesuré : ${box})`);
      }
      await shot(h, 'socle-choix-sombre');
      await page.locator('.dialog__choice').nth(1).click();
      await settle(page);
      assert.strictEqual(await page.evaluate(() => window.__res), 42, 'la valeur est rendue telle quelle');

      await choose();
      await page.click('[data-dialog="cancel"]');
      await settle(page);
      assert.strictEqual(await page.evaluate(() => window.__res), null);

      await choose();
      await page.waitForSelector('#modal-overlay .dialog--choices');
      await settle(page);
      await back(page);
      assert.strictEqual(await page.evaluate(() => window.__res), null, 'retour = pas de choix');

      await setTheme(page, 'light');
      await choose();
      await page.waitForSelector('#modal-overlay .dialog--choices');
      await shot(h, 'socle-choix-clair');
      await page.locator('.dialog__choice').first().click();
      await settle(page);
      assert.strictEqual(await page.evaluate(() => window.__res), 'keep');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Routeur
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'routeur : paramètre de route (#exercices/<id>) et navigate(route, param)',
    async run(h) {
      const { page } = h;
      await stubModule(page, 'exercices.js', STUB_PAGE);

      await h.goto('exercices/abc%20d');
      assert.deepStrictEqual(await page.evaluate(() => window.__stub.params), [{ id: 'abc d' }]);
      assert.strictEqual(
        await page.locator('.bottom-nav__item.active').getAttribute('data-route'),
        'exercices',
        'l\'onglet actif reste correct avec un paramètre'
      );
      assert.deepStrictEqual(
        await page.evaluate(async () => {
          const r = await import('./js/router.js');
          return [r.getCurrentRoute(), r.getRouteParam()];
        }),
        ['exercices', 'abc d']
      );

      // Sans paramètre : la page est recréée et reçoit { id: null }
      await page.evaluate(async () => (await import('./js/router.js')).navigate('exercices'));
      await page.waitForSelector('.page[data-stub="2"]');
      assert.strictEqual(await hash(page), '#exercices');
      assert.deepStrictEqual(await page.evaluate(() => window.__stub.params[1]), { id: null });
      assert.strictEqual(await page.evaluate(() => window.__stub.destroyed), 1);

      // navigate(route, param) encode le paramètre
      await page.evaluate(async () => (await import('./js/router.js')).navigate('exercices', 'x/y é'));
      await page.waitForSelector('.page[data-stub="3"]');
      assert.strictEqual(await hash(page), '#exercices/' + encodeURIComponent('x/y é'));
      assert.deepStrictEqual(await page.evaluate(() => window.__stub.params[2]), { id: 'x/y é' });

      // Retour : paramètre précédent (aucun), même onglet
      await back(page);
      await page.waitForSelector('.page[data-stub="4"]');
      assert.strictEqual(await hash(page), '#exercices');

      // Les vraies pages (sans paramètre) fonctionnent à l'identique
      await tapTab(page, 'historique');
      assert.strictEqual(
        await page.evaluate(async () => (await import('./js/router.js')).getRouteParam()),
        null
      );

      // Route inconnue → onglet par défaut, le hash est corrigé
      await page.evaluate(() => { location.hash = 'nimportequoi'; });
      await page.waitForSelector('.bottom-nav__item.active[data-route="profil"]');
      assert.strictEqual(await hash(page), '#profil');
    },
  },

  {
    name: 'routeur : refreshCurrentPage conserve le défilement',
    async run(h) {
      const { page } = h;
      await h.goto('exercices');
      await page.waitForSelector('.exercise-item');
      const before = await page.evaluate(() => {
        const c = document.getElementById('page-container');
        c.scrollTop = 600;
        c.querySelector('.page').setAttribute('data-marque', '1');
        return c.scrollTop;
      });
      assert.ok(before > 300, 'la liste défile');

      await page.evaluate(async () => (await import('./js/router.js')).refreshCurrentPage());
      await page.waitForSelector('.exercise-item');
      assert.strictEqual(await page.locator('[data-marque]').count(), 0, 'la page a été re-rendue');
      assert.strictEqual(
        await page.evaluate(() => document.getElementById('page-container').scrollTop),
        before,
        'défilement conservé'
      );
      assert.strictEqual(
        await page.evaluate(() => document.querySelector('#page-container .page').className.includes('page--')),
        false,
        'pas d\'animation d\'entrée sur un rafraîchissement'
      );
    },
  },

  {
    name: 'routeur : session-complete rafraîchit la page, ou appelle onSessionComplete()',
    async run(h) {
      const { page } = h;
      await stubModule(page, 'mesurer.js', STUB_PAGE);

      // Page réelle sans onSessionComplete : re-rendue
      await h.goto('historique');
      await page.evaluate(() =>
        document.querySelector('#page-container .page').setAttribute('data-marque', '1'));
      await page.evaluate(() =>
        document.dispatchEvent(new CustomEvent('session-complete', { bubbles: true })));
      await page.waitForFunction(() => !document.querySelector('[data-marque]'));
      await page.waitForSelector('#page-container .page');

      // Page qui définit onSessionComplete : appelée, pas recréée
      await tapTab(page, 'mesurer');
      assert.strictEqual(await page.evaluate(() => window.__stub.created), 1);
      await page.evaluate(() =>
        document.dispatchEvent(new CustomEvent('session-complete', { bubbles: true })));
      await settle(page, 200);
      assert.deepStrictEqual(
        await page.evaluate(() => [window.__stub.sessionComplete, window.__stub.created]),
        [1, 1]
      );
    },
  },

  {
    name: 'routeur : la fin d\'une vraie séance met à jour l\'onglet affiché',
    async run(h) {
      const { page } = h;
      await h.goto('historique');
      assert.strictEqual(await page.locator('.hist-card').count(), 0);

      // Séance lancée depuis l'onglet Historique (l'événement de app.js), avec
      // une série cochée : une séance sans série cochée n'est plus enregistrée,
      // et « Terminer » demande confirmation.
      await page.evaluate(() =>
        document.getElementById('app').dispatchEvent(
          new CustomEvent('start-session', { bubbles: true, detail: { routine: {
            name: 'Séance',
            exercises: [{ exerciseId: 'ex_bench_press_barbell', sets: [{ type: 'normal', weight: 50, reps: 5 }] }],
          } } })));
      await page.waitForSelector('#session-overlay [data-action="toggle-set"]');
      await page.click('#session-overlay [data-action="toggle-set"]');
      await page.click('#session-overlay [data-action="finish"]');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.session-summary');
      await page.click('[data-action="close-summary"]');

      // Sans recharger ni changer d'onglet, la séance apparaît
      await page.waitForSelector('.hist-card');
      assert.strictEqual(await page.locator('.hist-card').count(), 1);
    },
  },

  {
    name: 'routeur : le message d\'erreur de chargement est échappé',
    allowErrors: true, // le routeur journalise l'erreur (console.error)
    async run(h) {
      const { page } = h;
      await stubModule(page, 'mesurer.js', `
        export default class {
          async render() { throw new Error('<img src=x onerror="window.__xss = 1"> cassé'); }
        }`);
      await h.goto('mesurer');
      await page.waitForSelector('.empty-state__text');
      assert.match(await page.locator('.empty-state__text').innerText(), /<img src=x/);
      assert.strictEqual(await page.locator('#page-container img').count(), 0);
      assert.strictEqual(await page.evaluate(() => window.__xss), undefined);
      assert.strictEqual(await page.locator('.empty-state__title').innerText(), 'Erreur de chargement');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Thème, installation, stockage
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'thème : appliqué avant le chargement des modules, accent mémorisé conservé',
    allowErrors: true, // app.js volontairement bloqué dans la première partie
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.evaluate(() => {
        localStorage.setItem('gm-theme', 'light');
        localStorage.setItem('gm-accent', '#7c5cbf');
      });

      // Modules bloqués : seul le script en ligne de index.html a pu agir
      await page.route('**/js/app.js', (r) => r.abort());
      await page.reload();
      await page.waitForTimeout(300);
      assert.strictEqual(
        await page.evaluate(() => document.documentElement.getAttribute('data-theme')),
        'light',
        'thème posé sans attendre les modules'
      );
      assert.strictEqual(
        await page.evaluate(() => document.documentElement.getAttribute('data-accent')),
        'purple',
        'accent posé sans attendre les modules'
      );
      await page.unroute('**/js/app.js');

      // Démarrage normal : l'accent de localStorage n'est plus écrasé au chargement
      await page.reload();
      await page.waitForSelector('#page-container .page');
      assert.strictEqual(await page.evaluate(() => localStorage.getItem('gm-accent')), '#7c5cbf');
      assert.strictEqual(await page.evaluate(() => document.documentElement.getAttribute('data-accent')), 'purple');
      // Une couleur hors préréglages est déclinée à la volée, en ligne
      await page.evaluate(async () => (await import('./js/theme.js')).applyAccent('#123456'));
      assert.strictEqual(await page.evaluate(() => document.documentElement.getAttribute('data-accent')), 'system');
      assert.strictEqual(
        await page.evaluate(() => document.documentElement.style.getPropertyValue('--accent')),
        'rgb(18, 52, 86)'
      );
    },
  },

  {
    name: 'identité : polices embarquées, titre en capitales avec point d\'accent, tuile Entraînement, toast inversé',
    options: { keepTextTransform: true },
    async run(h) {
      const { page } = h;
      await h.goto('historique');

      // Polices locales réellement chargées (hors ligne : aucune requête externe)
      const fonts = await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([
          document.fonts.load('900 30px Archivo'),
          document.fonts.load('500 11px "IBM Plex Mono"'),
        ]);
        return {
          archivo: document.fonts.check('900 30px Archivo'),
          mono: document.fonts.check('500 11px "IBM Plex Mono"'),
          body: getComputedStyle(document.body).fontFamily,
        };
      });
      assert.ok(fonts.archivo && fonts.mono, 'Archivo et IBM Plex Mono chargées');
      assert.match(fonts.body, /^Archivo/);

      // Titre : capitales, point final en couleur d'accent (pseudo-élément)
      const title = page.locator('.page-title').first();
      assert.strictEqual(await title.innerText(), 'HISTORIQUE');
      const dot = await title.evaluate((el) => {
        const after = getComputedStyle(el, '::after');
        return { content: after.content, color: after.color };
      });
      assert.strictEqual(dot.content, '"."');
      const accentText = await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--accent-text)';
        document.body.appendChild(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      });
      assert.strictEqual(dot.color, accentText);

      // Onglet Entraînement : tuile d'accent, même quand un autre onglet est actif
      const tile = page.locator('.bottom-nav__item--main .bottom-nav__tile');
      assert.strictEqual(await tile.count(), 1);
      const tileBg = await tile.evaluate((el) => getComputedStyle(el).backgroundColor);
      const accent = await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--accent)';
        document.body.appendChild(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      });
      assert.strictEqual(tileBg, accent);

      // Toast : icône du type + texte, fond = couleur du texte (inversé)
      await page.evaluate(async () => {
        const { showToast } = await import('./js/components/toast.js');
        showToast('Erreur <b>test</b>', 'error', { duration: 0 });
      });
      const toast = page.locator('.toast--error');
      assert.strictEqual(await toast.locator('.toast__icon.fa-circle-exclamation').count(), 1);
      assert.strictEqual(await toast.locator('.toast__text').textContent(), 'Erreur <b>test</b>');
      const inverse = await toast.evaluate((el) => {
        const s = getComputedStyle(el);
        const body = getComputedStyle(document.body);
        return s.backgroundColor === body.color && s.color === body.backgroundColor;
      });
      assert.ok(inverse, 'toast aux couleurs inversées');
    },
  },

  {
    name: 'thème : la page Paramètres change le thème sans importer app.js',
    async run(h) {
      const { page } = h;
      const src = await (await page.request.get(h.url + 'js/pages/profil.js')).text();
      assert.ok(!/from '\.\.\/app\.js'/.test(src), 'profil.js n\'importe plus le point d\'entrée');

      await h.goto('profil');
      await page.click('[data-action="open-settings"]');
      await page.selectOption('select[data-setting="theme"]', 'light');
      await settle(page);
      assert.strictEqual(
        await page.evaluate(() => document.documentElement.getAttribute('data-theme')),
        'light'
      );
      assert.strictEqual(await page.evaluate(() => localStorage.getItem('gm-theme')), 'light');
    },
  },

  {
    name: 'installation : bandeau traduit, getInstallState / requestInstall',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      assert.strictEqual(
        await page.evaluate(async () => (await import('./js/install.js')).getInstallState()),
        'unavailable'
      );

      const fire = (outcome) => page.evaluate((o) => {
        const e = new Event('beforeinstallprompt', { cancelable: true });
        e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; };
        e.userChoice = Promise.resolve({ outcome: o });
        window.dispatchEvent(e);
        return e.defaultPrevented;
      }, outcome);

      assert.strictEqual(await fire('dismissed'), true, 'l\'invite native est retenue');
      await page.waitForSelector('#install-banner.install-banner--visible');
      assert.strictEqual(await page.locator('.install-banner__title').innerText(), 'Installer Gros Monsieur');
      assert.strictEqual(await page.locator('#install-btn').innerText(), 'Installer');
      assert.strictEqual(
        await page.evaluate(async () => (await import('./js/install.js')).getInstallState()),
        'available'
      );
      await shot(h, 'socle-bandeau-installation');

      await page.click('#install-btn');
      await settle(page);
      assert.strictEqual(await page.evaluate(() => window.__prompted), 1);
      assert.strictEqual(await page.locator('#install-banner.install-banner--visible').count(), 0);
      assert.strictEqual(
        await page.evaluate(async () => (await import('./js/install.js')).getInstallState()),
        'unavailable',
        'une invite ne sert qu\'une fois'
      );

      // requestInstall() depuis les Paramètres
      await fire('accepted');
      assert.strictEqual(
        await page.evaluate(async () => (await import('./js/install.js')).requestInstall()),
        'accepted'
      );
      assert.strictEqual(
        await page.evaluate(async () => (await import('./js/install.js')).requestInstall()),
        null
      );

      // En anglais
      await page.evaluate(() => localStorage.setItem('gm-locale', 'en'));
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await fire('dismissed');
      await page.waitForSelector('#install-banner.install-banner--visible');
      assert.strictEqual(await page.locator('.install-banner__title').innerText(), 'Install Gros Monsieur');
      assert.strictEqual(await page.locator('#install-btn').innerText(), 'Install');
    },
  },

  {
    name: 'stockage : persistance demandée au démarrage si elle n\'est pas déjà accordée',
    async run(h) {
      const { page, context } = h;
      await context.addInitScript(() => {
        const granted = localStorage.getItem('test-persisted') === '1';
        window.__persistCalls = 0;
        navigator.storage.persisted = async () => granted;
        navigator.storage.persist = async () => { window.__persistCalls++; return true; };
      });

      await h.goto('profil');
      await settle(page, 200);
      assert.strictEqual(await page.evaluate(() => window.__persistCalls), 1);

      await page.evaluate(() => localStorage.setItem('test-persisted', '1'));
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await settle(page, 200);
      assert.strictEqual(await page.evaluate(() => window.__persistCalls), 0, 'déjà accordée : pas de demande');
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Sélecteur d'exercice
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'sélecteur d\'exercice : regroupement, recherche sans accents, filtre, état vide',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await openPicker(page, PICKER_EXERCISES, 'Remplacer l\'exercice');

      assert.strictEqual(await page.locator('.picker-fullscreen__title').innerText(), 'Remplacer l\'exercice');

      // Hors recherche : alphabétique, groupé par lettre (É rangé sous E), archivé écarté
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .exercises-group__letter').allInnerTexts(),
        ['C', 'D', 'E', 'I', 'R', 'S', 'T']
      );
      assert.deepStrictEqual(await pickerNames(page), [
        'Curl incliné', 'Développé couché', 'Écarté incliné', 'Élévations latérales',
        'Incliné haltères <b>gras</b>', 'Rowing incliné', 'Squat', 'Tirage vertical',
      ]);
      assert.strictEqual(await page.locator('#modal-overlay .picker-fullscreen b').count(), 0, 'nom échappé');

      // Recherche : seul le contenu de la liste change, le champ reste le même nœud
      const input = page.locator('[data-role="picker-search"]');
      await page.evaluate(() => {
        window.__input = document.querySelector('[data-role="picker-search"]');
        window.__list = document.querySelector('[data-role="picker-list"]');
      });
      await input.click();
      await input.pressSequentially('incline');
      assert.deepStrictEqual(await pickerNames(page), [
        'Incliné haltères <b>gras</b>',                       // commence par la saisie
        'Curl incliné', 'Écarté incliné', 'Rowing incliné',   // un mot commence par elle
      ]);
      assert.strictEqual(await page.locator('#modal-overlay .exercises-group__letter').count(), 0);
      assert.deepStrictEqual(
        await page.evaluate(() => [
          document.querySelector('[data-role="picker-search"]') === window.__input,
          document.querySelector('[data-role="picker-list"]') === window.__list,
          document.activeElement === window.__input,
          window.__input.value,
          window.__input.selectionStart,
        ]),
        [true, true, true, 'incline', 7],
        'champ non re-rendu : focus et curseur conservés'
      );

      // Filtre par groupe musculaire, combiné à la recherche
      assert.deepStrictEqual(
        await page.locator('.picker-chips .chip').allInnerTexts(),
        ['Tous', 'Pectoraux', 'Dos', 'Épaules', 'Biceps', 'Jambes']
      );
      await page.locator('.picker-chips .chip', { hasText: 'Dos' }).click();
      assert.deepStrictEqual(await pickerNames(page), ['Rowing incliné']);
      assert.strictEqual(
        await page.locator('.picker-chips .chip--active').innerText(), 'Dos');

      // Plusieurs mots, majuscules et accents indifférents
      await input.fill('ROW inc');
      assert.deepStrictEqual(await pickerNames(page), ['Rowing incliné']);

      // État vide
      await input.fill('zzz');
      assert.strictEqual(await page.locator('#modal-overlay .exercise-item').count(), 0);
      assert.strictEqual(
        await page.locator('#modal-overlay .empty-state__title').innerText(),
        'Aucun exercice trouvé'
      );
      await shot(h, 'socle-selecteur-vide');

      // Filtre seul : regroupement alphabétique conservé
      await input.fill('');
      assert.deepStrictEqual(await pickerNames(page), ['Rowing incliné', 'Tirage vertical']);
      assert.deepStrictEqual(
        await page.locator('#modal-overlay .exercises-group__letter').allInnerTexts(), ['R', 'T']);
      await page.locator('.picker-chips .chip', { hasText: 'Tous' }).click();
      assert.strictEqual((await pickerNames(page)).length, 8);

      // Choix : onPick reçoit l'objet exercice, le sélecteur est fermé
      await input.fill('ecarte');
      await page.locator('#modal-overlay .exercise-item').first().click();
      await settle(page);
      assert.deepStrictEqual(
        await page.evaluate(() => window.__pick),
        { picked: { id: 'b', name: 'Écarté incliné', muscleGroup: 'chest' }, cancelled: 0 }
      );
      assert.strictEqual(await modalOpen(page), false);

      // Fermeture sans choix : bouton retour, puis ✕
      await openPicker(page);
      await settle(page);
      await back(page);
      assert.deepStrictEqual(await page.evaluate(() => window.__pick), { picked: null, cancelled: 1 });
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await hash(page), '#entrainement');

      await openPicker(page);
      await page.click('[data-action="close-picker"]');
      await settle(page);
      assert.deepStrictEqual(await page.evaluate(() => window.__pick), { picked: null, cancelled: 1 });
    },
  },

  {
    name: 'sélecteur d\'exercice : catalogue réel, thèmes sombre et clair',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      const exercises = await h.dbCall('dbGetAllExercises');
      assert.ok(exercises.length > 50);

      await openPicker(page, exercises);
      assert.strictEqual(await page.locator('#modal-overlay .exercise-item').count(), exercises.length);
      assert.ok((await page.locator('.picker-chips .chip').count()) >= 8, 'un filtre par groupe présent');
      await shot(h, 'socle-selecteur-sombre');

      await page.locator('.picker-chips .chip', { hasText: 'Pectoraux' }).click();
      const chest = exercises.filter((e) => e.muscleGroup === 'chest').length;
      assert.strictEqual(await page.locator('#modal-overlay .exercise-item').count(), chest);

      await setTheme(page, 'light');
      await page.locator('[data-role="picker-search"]').fill('press');
      await shot(h, 'socle-selecteur-clair');

      // Clavier : Entrée sur une ligne la choisit
      await page.locator('#modal-overlay .exercise-item').first().focus();
      await page.keyboard.press('Enter');
      await settle(page);
      assert.match(await page.evaluate(() => window.__pick.picked.name), /press/i);
    },
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Menu « type de série »
  // ───────────────────────────────────────────────────────────────────────────
  {
    name: 'menu type de série : entrées, libellés traduits, actions',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');

      await openMenu(page, { current: 'warmup' });
      assert.deepStrictEqual(
        await page.locator('.set-type-menu .set-type-menu__label').allInnerTexts(),
        ['Normale', 'Échauffement', 'Série dégressive', 'Échec', 'Positive (concentrique)',
          'Négative (excentrique)', 'Sous tension (isométrique)', 'Mixte', 'Ajouter un minuteur', 'Supprimer la série']
      );
      assert.strictEqual(
        await page.locator('.set-type-menu [aria-checked="true"]').getAttribute('data-type'), 'warmup');
      assert.strictEqual(
        await page.locator('.set-type-menu [data-type="normal"] .session-type-popup__abbr').innerText(),
        '2',
        'le numéro de série sert de badge à « Normale »'
      );
      for (const box of await page.locator('.set-type-menu button').evaluateAll(
        (els) => els.map((el) => el.getBoundingClientRect().height))) {
        assert.ok(box >= 44, `entrée d'au moins 44 px de haut (mesuré : ${box})`);
      }
      await shot(h, 'socle-menu-serie-sombre');

      // Choix d'un type : action appelée, menu fermé
      await page.click('.set-type-menu [data-type="drop"]');
      assert.strictEqual(await page.locator('.set-type-menu').count(), 0);
      await openMenu(page);
      await page.click('.set-type-menu [data-menu="timer"]');
      await openMenu(page);
      await page.click('.set-type-menu [data-menu="delete"]');
      assert.deepStrictEqual(await page.evaluate(() => window.__menu), ['type:drop', 'timer', 'delete']);
      assert.strictEqual(await layerCount(page), 0);

      // Entrées optionnelles : seulement les types
      await openMenu(page, { timer: false, del: false });
      assert.strictEqual(await page.locator('.set-type-menu button').count(), 8);
      assert.strictEqual(await page.locator('.set-type-menu hr').count(), 0);

      // Appui à l'extérieur : fermé sans action. Sur le titre de la page, qui
      // est inerte (un point fixe tombait sur une carte de l'onglet).
      const title = await page.locator('#page-container .page-title').first().boundingBox();
      await page.touchscreen.tap(title.x + 10, title.y + title.height / 2);
      await settle(page);
      assert.strictEqual(await page.locator('.set-type-menu').count(), 0);
      assert.strictEqual(await page.evaluate(() => window.__menu.length), 3);

      // Un seul menu à la fois
      await openMenu(page);
      await openMenu(page);
      assert.strictEqual(await page.locator('.set-type-menu').count(), 1);
      assert.strictEqual(await layerCount(page), 1);

      // Bouton retour : fermé, onglet inchangé
      await back(page);
      assert.strictEqual(await page.locator('.set-type-menu').count(), 0);
      assert.strictEqual(await hash(page), '#entrainement');

      // Près du bas de l'écran : le menu s'ouvre au-dessus et reste entier
      await openMenu(page, { top: 790 });
      const rect = await page.locator('.set-type-menu').boundingBox();
      assert.ok(rect.y >= 0 && rect.y + rect.height <= 844, 'menu entièrement visible');
      await page.keyboard.press('Escape');
      assert.strictEqual(await page.locator('.set-type-menu').count(), 0);

      await setTheme(page, 'light');
      await openMenu(page, { current: 'normal' });
      await shot(h, 'socle-menu-serie-clair');
    },
  },

  {
    name: 'menu type de série : au-dessus d\'une modale, Échap et retour ne ferment que le menu',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await page.evaluate(async () => {
        const { openModal } = await import('./js/components/modal.js');
        openModal('<div class="modal" style="min-height:70vh"><p>Éditeur de séries</p></div>');
      });
      await settle(page);

      await openMenu(page, { top: 420 });
      // Le menu est réellement cliquable par-dessus la modale
      const onTop = await page.evaluate(() => {
        const r = document.querySelector('.set-type-menu').getBoundingClientRect();
        const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!el.closest('.set-type-menu');
      });
      assert.strictEqual(onTop, true, 'le menu passe au-dessus de la modale');

      await page.keyboard.press('Escape');
      await settle(page);
      assert.strictEqual(await page.locator('.set-type-menu').count(), 0);
      assert.strictEqual(await modalOpen(page), true, 'Échap n\'a fermé que le menu');

      await openMenu(page, { top: 420 });
      await back(page);
      assert.strictEqual(await page.locator('.set-type-menu').count(), 0);
      assert.strictEqual(await modalOpen(page), true, 'retour n\'a fermé que le menu');

      await back(page);
      assert.strictEqual(await modalOpen(page), false);
      assert.strictEqual(await hash(page), '#entrainement');
    },
  },
];
