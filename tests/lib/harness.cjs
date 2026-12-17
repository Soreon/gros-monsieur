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

/**
 * État du serveur pilotable par un test (via h.serve / h.setServerDown /
 * h.hits), remis à zéro à la fermeture du contexte. Les tests s'exécutent l'un
 * après l'autre sur un seul serveur : un état de module suffit.
 *
 * Sert aux tests du service worker : page.route n'intercepte pas les requêtes
 * de mise à jour d'un service worker, il faut donc que le serveur lui-même
 * « publie » une autre version d'un fichier.
 */
const serverState = {
  /** '/chemin' → { body: Buffer, headers: object } servi à la place du fichier du dépôt. */
  overrides: new Map(),
  /** '/chemin' → nombre de requêtes reçues. */
  hits: new Map(),
  /** true : le serveur coupe toute connexion (panne réseau vue du navigateur). */
  down: false,
  /** Réponse de /api/drive/status : la connexion à Drive existe-t-elle ici ? */
  drive: false,
  /** true : « /index.html » redirige vers « / », comme Cloudflare Pages. */
  cleanUrls: false,
};

function resetServerState() {
  serverState.overrides.clear();
  serverState.hits.clear();
  serverState.down = false;
  serverState.cleanUrls = false;
  serverState.drive = false;
}

/** Normalise 'js/app.js', './js/app.js' ou '/js/app.js' en '/js/app.js'. */
function serverPath(rel) {
  return '/' + String(rel).replace(/^\.?\//, '');
}

/** Démarre le serveur statique sur un port libre. @returns {Promise<{url:string, close:Function}>} */
function startServer() {
  const server = http.createServer((req, res) => {
    if (serverState.down) {
      req.socket.destroy();
      return;
    }
    let rel = decodeURIComponent(req.url.split('?')[0]);
    if (serverState.cleanUrls && rel === '/index.html') {
      res.writeHead(308, { Location: '/' });
      res.end();
      return;
    }
    if (rel === '/') rel = '/index.html';
    // Fonction Cloudflare absente d'un serveur statique (functions/api/drive).
    if (rel === '/api/drive/status') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ configured: serverState.drive, connected: false }));
      return;
    }
    serverState.hits.set(rel, (serverState.hits.get(rel) || 0) + 1);

    const override = serverState.overrides.get(rel);
    if (override) {
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(rel)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        ...override.headers,
      });
      res.end(override.body);
      return;
    }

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

/**
 * Lance un Chromium sans interface : Edge par défaut (installé sur le poste).
 * GM_BROWSER_CHANNEL change de navigateur (ex. « chrome » sur le serveur
 * d'intégration continue, où Chrome est préinstallé et Edge non).
 */
function launchBrowser() {
  return chromium.launch({ channel: process.env.GM_BROWSER_CHANNEL || 'msedge', headless: true });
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
 *   (voir aussi h.serve, h.hits et h.setServerDown pour simuler une publication
 *   ou une panne réseau)
 * @param {'reduce'|'no-preference'} [opts.reducedMotion='reduce'] - réglage
 *   système « réduire les animations » (coupe aussi celles de l'appli)
 * @param {string}  [opts.locale='fr-FR']
 * @param {boolean} [opts.keepTextTransform=false] - garder la mise en
 *   capitales du CSS (neutralisée par défaut, voir plus bas)
 */
async function openApp(browser, baseUrl, opts = {}) {
  resetServerState();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: opts.locale || 'fr-FR',
    timezoneId: opts.timezoneId || 'Europe/Paris',
    serviceWorkers: opts.serviceWorker ? 'allow' : 'block',
    // Animations coupées par défaut (« réduire les animations ») : les tests
    // n'attendent pas la fin d'un glissement. Un test des animations passe
    // `reducedMotion: 'no-preference'`.
    reducedMotion: opts.reducedMotion || 'reduce',
  });
  // La mise en capitales (text-transform) est un choix de style : innerText
  // la reflète, ce qui ferait dépendre les assertions de texte de la
  // typographie. Les tests lisent donc le texte tel qu'il est écrit.
  // opts.keepTextTransform: true pour un test qui vérifie justement la casse.
  if (!opts.keepTextTransform) {
    await context.addInitScript(() => {
      const add = () => {
        const style = document.createElement('style');
        style.dataset.test = 'text-transform';
        style.textContent = '*, *::before, *::after { text-transform: none !important; }';
        (document.head || document.documentElement).appendChild(style);
      };
      if (document.documentElement) add();
      else document.addEventListener('DOMContentLoaded', add, { once: true });
    });
  }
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

    /**
     * Fait servir `content` à la place d'un fichier du dépôt, jusqu'à la fin
     * du test (`null` : retour au fichier réel). `opts.headers` remplace des
     * en-têtes de réponse (ex. { 'Cache-Control': 'max-age=600' }).
     * @param {string} rel - chemin relatif à la racine, ex. 'sw.js'
     * @param {string|Buffer|null} content
     * @param {{headers?: object}} [opts]
     */
    serve(rel, content, opts = {}) {
      if (content === null) serverState.overrides.delete(serverPath(rel));
      else serverState.overrides.set(serverPath(rel), { body: Buffer.from(content), headers: opts.headers || {} });
    },

    /** Nombre de requêtes reçues par le serveur pour ce fichier depuis le début du test. */
    hits: (rel) => serverState.hits.get(serverPath(rel)) || 0,

    /** Coupe (true) ou rétablit (false) le serveur : toute requête échoue comme hors ligne. */
    setServerDown(down) {
      serverState.down = !!down;
    },

    /** Fait rediriger « /index.html » vers « / », comme Cloudflare Pages. */
    setCleanUrls(on) {
      serverState.cleanUrls = !!on;
    },

    /** Rend la connexion à Google Drive disponible (voir tests/drive.test.cjs). */
    setDriveConfigured(on) {
      serverState.drive = !!on;
    },

    close: async () => {
      resetServerState();
      await context.close();
    },
  };
  return h;
}

module.exports = { ROOT, startServer, launchBrowser, openApp };
