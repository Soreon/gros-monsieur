/**
 * sw.test.cjs — Service worker et mises à jour de l'appli (sw.js, js/sw-update.js).
 *
 * Ces tests laissent le service worker s'enregistrer (options.serviceWorker).
 * Une « publication » est simulée côté serveur avec h.serve : page.route
 * n'intercepte pas les requêtes de mise à jour d'un service worker.
 */
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./lib/harness.cjs');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const SW_SOURCE = read('sw.js');
const VERSION = SW_SOURCE.match(/const CACHE_VERSION = '([^']+)'/)[1];
const PRECACHE = [...SW_SOURCE.match(/const PRECACHE_ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']*)'/g)]
  .map((m) => m[1])
  .sort();
const V2 = 'gm-test-v2';

const BANNER = '.sw-update';
const DRAFT_KEY = 'gm-active-session';

/** Attend que le service worker soit actif et contrôle la page. */
async function waitControlled(page) {
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
}

/** État de l'enregistrement vu depuis la page. */
function swState(page) {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return {
      waiting: !!reg.waiting,
      active: reg.active ? reg.active.state : null,
      caches: (await caches.keys()).sort(),
    };
  });
}

/**
 * Publie une « version 2 » : autre version de cache, titre de page différent,
 * et une page chargée à la demande (exercices) qui laisse une trace.
 */
function publishV2(h) {
  h.serve('sw.js', SW_SOURCE.replace(`'${VERSION}'`, `'${V2}'`));
  h.serve('index.html', read('index.html').replace('<title>Gros Monsieur</title>', '<title>Gros Monsieur v2</title>'));
  h.serve('js/pages/exercices.js', read('js/pages/exercices.js') + '\nwindow.__gmV2 = true;\n');
}

/**
 * Simule un retour au premier plan, `minutesLater` minutes plus tard
 * (décalage de Date.now dans la page, pour passer le délai entre deux
 * vérifications de mise à jour).
 */
function comeBackToForeground(page, minutesLater = 0) {
  return page.evaluate((shift) => {
    if (shift) {
      const real = Date.now.bind(Date);
      Date.now = () => real() + shift;
    }
    document.dispatchEvent(new Event('visibilitychange'));
  }, minutesLater * 60 * 1000);
}

/** Vérification de mise à jour telle que le navigateur la fait de lui-même. */
async function browserUpdateCheck(page) {
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg.update();
  });
  await waitUntil(async () => (await swState(page)).waiting, 'un worker en attente');
}

/** Attend qu'une condition asynchrone évaluée côté test devienne vraie. */
async function waitUntil(condition, label, timeout = 10000) {
  const end = Date.now() + timeout;
  while (!(await condition())) {
    if (Date.now() > end) throw new Error('Délai dépassé en attendant : ' + label);
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function gotoTab(page, route, selector = '#page-container .page') {
  await page.evaluate((r) => { location.hash = r; }, route);
  await page.waitForFunction((r) => document.querySelector('.bottom-nav__item.active')?.dataset.route === r, route);
  await page.waitForSelector(selector);
}

const options = { serviceWorker: true };

module.exports = [
  {
    name: 'premier lancement : worker actif, pas de bandeau, utilisable hors ligne',
    options,
    async run(h) {
      const { page } = h;

      // reset.css servi « cachable 10 min » comme sur GitHub Pages : la page
      // le charge (cache HTTP), puis le pré-cache doit le REdemander au
      // serveur (cache: 'reload') au lieu de le prendre dans le cache HTTP.
      h.serve('css/reset.css', read('css/reset.css'), { headers: { 'Cache-Control': 'max-age=600' } });

      await h.goto('profil');
      await waitControlled(page);

      assert.strictEqual(await page.locator(BANNER).count(), 0, 'pas de bandeau au premier lancement');
      const state = await swState(page);
      assert.strictEqual(state.active, 'activated');
      assert.strictEqual(state.waiting, false);
      assert.deepStrictEqual(state.caches, [VERSION], 'un seul cache, celui de la version de sw.js');
      assert.ok(h.hits('css/reset.css') >= 2, `pré-cache hors cache HTTP (reset.css demandé ${h.hits('css/reset.css')} fois)`);

      // Le cache contient exactement la liste générée — et rien n'y est
      // ajouté au fil de l'eau (README.md existe sur le serveur, hors liste).
      const cachedPaths = () => page.evaluate(async (version) => {
        const cache = await caches.open(version);
        const base = new URL('./', location.href).href;
        return (await cache.keys()).map((r) => r.url.replace(base, '')).sort();
      }, VERSION);
      assert.deepStrictEqual(await cachedPaths(), PRECACHE);
      assert.strictEqual(await page.evaluate(() => fetch('./README.md').then((r) => r.status)), 200);
      assert.deepStrictEqual(await cachedPaths(), PRECACHE, 'pas de mise en cache dynamique');

      // Hors ligne : navigateur coupé ET serveur injoignable.
      await h.context.setOffline(true);
      h.setServerDown(true);

      await page.reload();
      await page.waitForSelector('#page-container .page');
      for (const route of ['historique', 'entrainement', 'exercices', 'mesurer', 'profil']) {
        await gotoTab(page, route);
      }
      await gotoTab(page, 'exercices', '.exercise-item');
      assert.ok((await page.locator('.exercise-item').count()) > 50, 'catalogue chargé hors ligne');
      assert.strictEqual(await page.locator(BANNER).count(), 0);

      // Lancement avec des paramètres d'URL (raccourci, lien partagé)
      await page.goto(h.url + '?source=pwa#mesurer');
      await page.waitForSelector('#page-container .page');
      assert.strictEqual(await page.locator('.bottom-nav__item.active').getAttribute('data-route'), 'mesurer');

      // « Partager vers Gros Monsieur » hors ligne : l'adresse porte le texte
      // (?text=…), le worker sert quand même la page, l'import s'ouvre prérempli
      await page.goto(h.url + '?title=Push&text=' + encodeURIComponent('Push\n\n1. Bench Press (Barre)\n   - 60 kg × 8'));
      await page.waitForSelector('#modal-overlay textarea#wk-prompt-input');
      assert.match(await page.inputValue('#wk-prompt-input'), /^Push\n\n1\. Bench Press/);
      assert.strictEqual(await page.locator('.bottom-nav__item.active').getAttribute('data-route'), 'entrainement');
      await page.click('#modal-overlay [data-prompt="cancel"]');

      assert.deepStrictEqual(h.errors, [], 'aucune erreur hors ligne');

      // Fichier hors cache et hors ligne : échec franc (erreur réseau), pas
      // de requête qui reste en l'air. Le navigateur journalise l'échec.
      const outcome = await page.evaluate(() =>
        Promise.race([
          fetch('./absent.js').then((r) => 'réponse ' + r.status, () => 'erreur réseau'),
          new Promise((r) => setTimeout(() => r('sans réponse'), 3000)),
        ])
      );
      assert.strictEqual(outcome, 'erreur réseau');
      await page.waitForTimeout(200);
      h.errors.length = 0;
    },
  },

  {
    name: 'hébergeur qui redirige /index.html vers / (Cloudflare Pages) : relance en ligne et hors ligne',
    options,
    async run(h) {
      const { page } = h;
      h.setCleanUrls(true);
      await h.goto('profil');
      await waitControlled(page);

      // Une réponse issue d'une redirection ne peut pas servir une navigation :
      // gardée telle quelle en cache, elle empêcherait l'appli de se rouvrir.
      await page.reload();
      await page.waitForSelector('#page-container .page');

      await h.context.setOffline(true);
      h.setServerDown(true);
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await page.goto(h.url + 'index.html#mesurer');
      await page.waitForSelector('#page-container .page');
      assert.deepStrictEqual(h.errors, []);
    },
  },

  {
    name: 'nouvelle version : bandeau, ancien code jusqu\'à l\'accord, puis un seul rechargement',
    options,
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await waitControlled(page);

      publishV2(h);

      // Retour au premier plan juste après le lancement : pas de nouvelle
      // vérification (délai minimal entre deux vérifications).
      const hitsBefore = h.hits('sw.js');
      await comeBackToForeground(page);
      await page.waitForTimeout(400);
      assert.strictEqual(h.hits('sw.js'), hitsBefore, 'pas de vérification rapprochée');
      assert.strictEqual(await page.locator(BANNER).count(), 0);

      // Retour au premier plan plus tard : la nouvelle version est trouvée.
      await comeBackToForeground(page, 11);
      await page.waitForSelector(BANNER + '.sw-update--visible');
      assert.match(await page.locator(BANNER).innerText(), /Nouvelle version disponible/);
      assert.strictEqual((await page.locator(BANNER + ' [data-action="sw-update-reload"]').innerText()).trim(), 'Recharger');

      // Le bandeau ne recouvre pas la barre de navigation et tient dans l'écran.
      // Mesure après la fin de son animation d'entrée (sinon le test échouait de
      // temps en temps, bandeau encore en train de glisser depuis le bas).
      await page.waitForFunction((sel) => document.querySelector(sel).getAnimations().length === 0, BANNER);
      const box = await page.locator(BANNER).boundingBox();
      const nav = await page.locator('#bottom-nav').boundingBox();
      assert.ok(box.y + box.height <= nav.y, 'bandeau au-dessus de la navigation');
      assert.ok(box.x >= 0 && box.x + box.width <= 390, 'bandeau dans la largeur de l\'écran');
      await page.waitForTimeout(350);
      await h.shot('sw-bandeau-sombre');
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
      await h.shot('sw-bandeau-clair');
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));

      // Tant qu'on n'a pas accepté : les deux caches coexistent, et une page
      // chargée à la demande vient toujours de l'ancienne version.
      let state = await swState(page);
      assert.strictEqual(state.waiting, true, 'le nouveau worker attend');
      assert.deepStrictEqual(state.caches, [VERSION, V2].sort());
      await gotoTab(page, 'exercices', '.exercise-item');
      assert.strictEqual(await page.evaluate(() => window.__gmV2), undefined, 'page à la demande : ancienne version');

      // Un rechargement ordinaire reste sur l'ancienne version, bandeau de retour.
      await page.reload();
      await page.waitForSelector(BANNER + '.sw-update--visible');
      assert.strictEqual(await page.title(), 'Gros Monsieur');
      await gotoTab(page, 'exercices', '.exercise-item');
      assert.strictEqual(await page.evaluate(() => window.__gmV2), undefined);

      // Bandeau d'installation visible en même temps : pas de recouvrement.
      await page.evaluate(() => window.dispatchEvent(new Event('beforeinstallprompt')));
      await page.waitForSelector('#install-banner.install-banner--visible');
      await page.waitForTimeout(500);
      const install = await page.locator('#install-banner').boundingBox();
      const lifted = await page.locator(BANNER).boundingBox();
      assert.ok(lifted.y + lifted.height <= install.y, 'bandeau au-dessus du bandeau d\'installation');
      await h.shot('sw-bandeau-et-installation');

      // Accord : un rechargement, un seul, et la nouvelle version partout.
      let loads = 0;
      page.on('load', () => loads++);
      await Promise.all([
        page.waitForEvent('load'),
        page.click(BANNER + ' [data-action="sw-update-reload"]'),
      ]);
      await page.waitForSelector('#page-container .page');
      await waitControlled(page);
      assert.strictEqual(await page.title(), 'Gros Monsieur v2');
      await gotoTab(page, 'exercices', '.exercise-item');
      assert.strictEqual(await page.evaluate(() => window.__gmV2), true, 'page à la demande : nouvelle version');
      state = await swState(page);
      assert.strictEqual(state.waiting, false);
      assert.deepStrictEqual(state.caches, [V2], 'ancien cache supprimé');
      assert.strictEqual(await page.locator(BANNER).count(), 0, 'plus de bandeau après la mise à jour');
      // Plus long que le filet de sécurité de sw-update.js (5 s) serait inutile :
      // il appartient à la page d'avant, détruite par le rechargement.
      await page.waitForTimeout(1500);
      assert.strictEqual(loads, 1, 'un seul rechargement');
    },
  },

  {
    name: 'séance en cours : rien n\'est proposé ; le bandeau vient à la fin de la séance',
    options,
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await waitControlled(page);

      const startSession = async () => {
        await page.evaluate(() =>
          document.getElementById('app').dispatchEvent(new CustomEvent('start-session', { detail: {} }))
        );
        await page.waitForSelector('#session-overlay [data-action="cancel-session"]');
        await page.waitForFunction((k) => localStorage.getItem(k) !== null, DRAFT_KEY);
      };
      const cancelSession = async () => {
        await page.click('#session-overlay [data-action="cancel-session"]');
        await page.click('#modal-overlay [data-dialog="confirm"]');
        await page.waitForFunction((k) => localStorage.getItem(k) === null, DRAFT_KEY);
      };

      await startSession();
      publishV2(h);

      // Retour au premier plan pendant la séance, même longtemps après : pas
      // de vérification (pas de téléchargement en pleine séance).
      const hitsBefore = h.hits('sw.js');
      await comeBackToForeground(page, 60);
      await page.waitForTimeout(400);
      assert.strictEqual(h.hits('sw.js'), hitsBefore, 'pas de vérification pendant la séance');

      // Le navigateur, lui, peut trouver la mise à jour de son côté : elle
      // attend, sans bandeau.
      await browserUpdateCheck(page);
      await comeBackToForeground(page);
      await page.waitForTimeout(400);
      assert.strictEqual(await page.locator(BANNER).count(), 0, 'pas de bandeau pendant la séance');
      await h.shot('sw-seance-sans-bandeau');

      // Fin de séance (ici : annulation) → le bandeau apparaît tout seul.
      await cancelSession();
      await page.waitForSelector(BANNER + '.sw-update--visible');

      // Nouvelle séance alors que le bandeau est affiché → il s'efface.
      await startSession();
      await page.waitForFunction((sel) => !document.querySelector(sel), BANNER);
      await cancelSession();
      await page.waitForSelector(BANNER + '.sw-update--visible');

      // « Plus tard » : masqué pour de bon, rien n'est appliqué.
      await page.click(BANNER + ' [data-action="sw-update-later"]');
      await comeBackToForeground(page);
      await page.waitForTimeout(300);
      assert.strictEqual(await page.locator(BANNER).count(), 0, 'bandeau fermé : il ne revient pas');
      const state = await swState(page);
      assert.strictEqual(state.waiting, true, 'la nouvelle version attend toujours');
      assert.strictEqual(await page.title(), 'Gros Monsieur');
    },
  },
];
