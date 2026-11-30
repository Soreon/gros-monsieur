/**
 * harness.cjs — Outillage des tests navigateur de Gros Monsieur.
 *
 * Sert le dépôt en statique sur un port libre et pilote Edge (installé sur le
 * poste, aucun navigateur à télécharger) au format téléphone via
 * playwright-core. Chaque test reçoit un contexte neuf : IndexedDB et
 * localStorage repartent de zéro.
 *
 * Fichier CommonJS volontairement : `require` honore NODE_PATH, ce qui permet
 * de lancer les tests depuis une copie de travail git sans node_modules.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..', '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** Démarre le serveur statique sur un port libre. @returns {Promise<{url:string, close:Function}>} */
function startServer() {
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split('?')[0]);
    if (rel === '/') rel = '/index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('404');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}/`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

/** Lance Edge sans interface. */
function launchBrowser() {
  return chromium.launch({ channel: 'msedge', headless: true });
}

/**
 * Ouvre l'appli dans un contexte neuf (téléphone 390×844, tactile, fr-FR).
 * Le service worker est bloqué par défaut : il masquerait les fichiers
 * modifiés entre deux lancements.
 *
 * @param {import('playwright-core').Browser} browser
 * @param {string} baseUrl
 * @param {object} [opts]
 * @param {boolean} [opts.serviceWorker=false] - laisser le SW s'enregistrer
 * @param {string}  [opts.locale='fr-FR']
 */
async function openApp(browser, baseUrl, opts = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: opts.locale || 'fr-FR',
    timezoneId: opts.timezoneId || 'Europe/Paris',
    serviceWorkers: opts.serviceWorker ? 'allow' : 'block',
  });
  const page = await context.newPage();

  /** Erreurs JS non rattrapées et console.error (hors bruit du SW bloqué). */
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });

  /** Dialogues natifs rencontrés (alert/confirm) — acceptés automatiquement. */
  const dialogs = [];
  page.on('dialog', async (d) => {
    dialogs.push({ type: d.type(), message: d.message() });
    await d.accept();
  });

  const h = {
    page,
    context,
    url: baseUrl,
    errors,
    dialogs,

    /** Va sur un onglet (#profil, #historique, #entrainement, #exercices, #mesurer). */
    async goto(route = '') {
      await page.goto(baseUrl + (route ? '#' + route : ''));
      await page.waitForSelector('#page-container .page');
    },

    /** Appelle une fonction exportée de js/db.js dans la page. */
    dbCall(name, ...args) {
      return page.evaluate(
        async ([n, a]) => {
          const db = await import('./js/db.js');
          return db[n](...a);
        },
        [name, args]
      );
    },

    /** Capture d'écran dans tests/.out/ (dossier ignoré par git). */
    async shot(name) {
      const dir = path.join(ROOT, 'tests', '.out');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, name + '.png');
      await page.screenshot({ path: file });
      return file;
    },

    close: () => context.close(),
  };
  return h;
}

module.exports = { ROOT, startServer, launchBrowser, openApp };
