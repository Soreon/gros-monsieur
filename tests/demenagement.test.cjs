/**
 * demenagement.test.cjs — Passage de soreon.github.io à gros-monsieur.pages.dev
 * (js/utils/transfer.js, js/components/move-dialogs.js).
 *
 * Les deux vraies adresses sont servies depuis le dépôt par context.route :
 * chacune a donc son propre stockage, comme chez l'utilisateur.
 */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./lib/harness.cjs');

const OLD = 'https://soreon.github.io/gros-monsieur/';
const NEW = 'https://gros-monsieur.pages.dev/';
const DAY_MS = 24 * 3600 * 1000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

const makeSession = (id, age = 1) => {
  const startTime = Date.now() - age * DAY_MS;
  return { id, routineId: null, name: `Séance ${id}`, startTime, endTime: startTime + 3600_000, duration: 3600,
    exercises: [], totalVolume: 0, prCount: 0, createdAt: startTime };
};

/** Sert le dépôt aux deux adresses. Renvoie la liste des adresses de pages demandées au serveur. */
async function serveBoth(h) {
  const requested = [];
  for (const base of [OLD, NEW]) {
    await h.context.route((url) => url.href.startsWith(base), (route) => {
      const url = new URL(route.request().url());
      if (route.request().isNavigationRequest()) requested.push(url.href);
      const rel = url.href.slice(base.length).split(/[?#]/)[0] || 'index.html';
      const file = path.join(ROOT, rel);
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '404' });
      return route.fulfill({ contentType: TYPES[path.extname(file)], body: fs.readFileSync(file) });
    });
  }
  return requested;
}

async function open(h, url) {
  await h.page.goto(url);
  await h.page.waitForSelector('#page-container .page');
}

/** Remplit l'adresse ouverte sans passer par l'interface. */
async function fill(h, { sessions = [], routines = [] }) {
  for (const s of sessions) await h.dbCall('dbPutSession', s);
  for (const r of routines) await h.dbCall('dbPutRoutine', r);
}

const ids = async (h) => (await h.dbCall('dbGetAllSessions')).map((s) => s.id).sort();
const routine = (id) => ({ id, name: `Routine ${id}`, exercises: [], createdAt: 1, updatedAt: 1 });

async function dialog(page, title) {
  await page.locator('#modal-overlay .dialog__title', { hasText: title }).waitFor();
  return (await page.textContent('#modal-overlay .dialog__message')).trim();
}
const answer = (page, which) => page.click(`#modal-overlay [data-dialog="${which}"]`);

/** Prépare l'ancienne adresse avec des données et ouvre la nouvelle, vide ou non. */
async function setup(h, oldData, newData) {
  const requested = await serveBoth(h);
  if (newData) {
    await open(h, NEW);
    await fill(h, newData);
  }
  // Une appli vide file directement à la nouvelle adresse : on la remplit
  // depuis une page de l'ancienne adresse qui ne lance pas l'appli.
  await h.page.goto(`${OLD}manifest.json`);
  await h.page.evaluate(async () => { const db = await import('./js/db.js'); await db.initDB(); });
  await fill(h, oldData);
  requested.length = 0;
  return requested;
}

module.exports = [
  {
    name: 'transfert en un appui vers la nouvelle adresse vide, guide d\'installation, puis données identiques',
    async run(h) {
      const { page } = h;
      const requested = await setup(h, { sessions: [makeSession('é1'), makeSession('b', 2)], routines: [routine('r1')] });
      await h.dbCall('dbPutExercise', { id: 'perso', name: 'Tirage maison', isCustom: true, isArchived: false, usageCount: 0 });
      await page.evaluate(() => localStorage.setItem('gm-locale', 'fr'));
      await h.dbCall('dbSaveProfile', { ...(await h.dbCall('dbGetProfile')), name: 'Léo' });

      await open(h, OLD);
      const notice = await dialog(page, 'Gros Monsieur a déménagé');
      assert.match(notice, /2 séances, 1 routine et 1 exercice personnalisé/);
      assert.strictEqual(await page.locator('#install-banner.install-banner--visible').count(), 0);
      await h.shot('demenagement-annonce');
      await answer(page, 'confirm');

      const done = await dialog(page, 'Transfert terminé');
      assert.match(done, /2 séances, 1 routine et 1 exercice personnalisé/);
      assert.match(done, /installez cette nouvelle appli/);
      await h.shot('demenagement-termine');
      assert.strictEqual(page.url(), `${NEW}#profil`, 'adresse nettoyée');
      assert.deepStrictEqual(await ids(h), ['b', 'é1']);
      assert.strictEqual((await h.dbCall('dbGetProfile')).name, 'Léo');
      assert.ok((await h.dbCall('dbGetAllExercises')).some((ex) => ex.id === 'perso'));

      // « Installer » sans invite du navigateur : on explique le menu.
      await answer(page, 'confirm');
      assert.match(await dialog(page, 'Installer Gros Monsieur'), /menu ⋮/);
      await answer(page, 'ok');

      // Le serveur n'a vu passer aucune donnée.
      const toNew = requested.filter((url) => url.startsWith(NEW));
      assert.ok(toNew.length > 0);
      for (const url of toNew) assert.ok(url.length < 60, url.slice(0, 120));

      // Rien ne réapparaît au lancement suivant.
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await page.waitForTimeout(300);
      assert.strictEqual(await page.locator('#modal-overlay .dialog').count(), 0);
    },
  },

  {
    name: 'ancienne adresse : rien n\'y est effacé, et un second passage n\'ajoute que le nouveau',
    async run(h) {
      const { page } = h;
      await setup(h, { sessions: [makeSession('a')] });
      await open(h, OLD);
      await dialog(page, 'a déménagé');
      await answer(page, 'confirm');
      await dialog(page, 'Transfert terminé');
      await answer(page, 'cancel');
      await fill(h, { sessions: [makeSession('neuve', 0)] });

      // Retour à l'ancienne, sans changement : rien à ajouter.
      await open(h, OLD);
      assert.match(await dialog(page, 'a déménagé'), /Vous avez transféré vos données le/);
      assert.deepStrictEqual(await ids(h), ['a']);
      await answer(page, 'confirm');
      await page.locator('#toast-container .toast', { hasText: 'déjà toutes ici' }).waitFor();
      assert.deepStrictEqual(await ids(h), ['a', 'neuve']);

      // Une séance faite entre-temps à l'ancienne adresse.
      await open(h, OLD);
      await dialog(page, 'a déménagé');
      await answer(page, 'cancel');
      await fill(h, { sessions: [makeSession('tardive', 0)] });
      await open(h, OLD);
      await dialog(page, 'a déménagé');
      await answer(page, 'confirm');
      assert.match(await dialog(page, 'Ajouter ces données ?'), /: 1 séance\. Rien/);
      await h.shot('demenagement-ajout');
      await answer(page, 'confirm');
      await dialog(page, 'Transfert terminé');
      assert.deepStrictEqual(await ids(h), ['a', 'neuve', 'tardive']);
    },
  },

  {
    name: 'nouvelle adresse déjà utilisée : sans accord, rien n\'est ajouté',
    async run(h) {
      const { page } = h;
      await setup(h, { sessions: [makeSession('a')] }, { sessions: [makeSession('z')], routines: [routine('r')] });
      await open(h, OLD);
      await dialog(page, 'a déménagé');
      await answer(page, 'confirm');
      await dialog(page, 'Ajouter ces données ?');
      await answer(page, 'cancel');
      await page.waitForTimeout(300);
      assert.deepStrictEqual(await ids(h), ['z']);
    },
  },

  {
    name: 'lien coupé ou fabriqué : refusé, rien n\'est changé',
    async run(h) {
      const { page } = h;
      await serveBoth(h);
      for (const data of ['', 'H4sIAAAAAAAAA6tWKkktLlGyUlAqS8wpTtVRUCpILE', btoa('{"version":3}')]) {
        await page.goto('about:blank');
        await open(h, `${NEW}?transfert=fr#${data}`);
        assert.match(await dialog(page, 'Transfert impossible'), /incomplètes/);
        await answer(page, 'ok');
        assert.deepStrictEqual(await ids(h), []);
        assert.strictEqual(page.url(), `${NEW}#profil`);
      }
    },
  },

  {
    name: 'ancienne adresse vide : direction la nouvelle, sans question',
    async run(h) {
      await serveBoth(h);
      await h.page.goto(OLD);
      await h.page.waitForURL((url) => url.href.startsWith(NEW));
      await h.page.waitForSelector('#page-container .page');
      assert.strictEqual(await h.page.locator('#modal-overlay .dialog').count(), 0);
    },
  },

  {
    name: 'séance en cours à l\'ancienne adresse : pas d\'interruption',
    async run(h) {
      const { page } = h;
      await setup(h, { sessions: [makeSession('a')] });
      await open(h, OLD);
      await dialog(page, 'a déménagé');
      await answer(page, 'cancel');
      await page.evaluate(() => document.getElementById('app').dispatchEvent(new CustomEvent('start-session', { detail: {} })));
      await page.waitForFunction(() => localStorage.getItem('gm-active-session') !== null);
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await page.waitForTimeout(400);
      assert.strictEqual(await page.locator('#modal-overlay .dialog__title').count(), 0);
    },
  },

  {
    name: 'iPhone installé : passage par un fichier, étapes affichées',
    async run(h) {
      const { page } = h;
      await setup(h, { sessions: [makeSession('a')] });
      await h.context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      await open(h, OLD);
      assert.match(await dialog(page, 'a déménagé'), /enregistrez d'abord un fichier/);
      const [download] = await Promise.all([page.waitForEvent('download'), answer(page, 'confirm')]);
      const saved = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
      assert.deepStrictEqual(saved.sessions.map((s) => s.id), ['a']);
      assert.match(await dialog(page, 'Fichier enregistré'), /Sur l'écran d'accueil/);
      await h.shot('demenagement-iphone');
    },
  },

  {
    name: 'dans la fenêtre de l\'ancienne appli : installation par le menu, ou déjà faite',
    async run(h) {
      const { page } = h;
      await setup(h, { sessions: [makeSession('a')] });
      await h.context.addInitScript(() => {
        const real = window.matchMedia.bind(window);
        window.matchMedia = (q) => (q === '(display-mode: standalone)' ? { matches: true, addEventListener() {} } : real(q));
        navigator.getInstalledRelatedApps = async () => JSON.parse(localStorage.getItem('test-apps') || '[]');
      });
      const transfer = async () => {
        await open(h, OLD);
        await dialog(page, 'a déménagé');
        await answer(page, 'confirm');
      };
      await transfer();
      assert.match(await dialog(page, 'Transfert terminé'), /menu ⋮ en haut à droite/);
      await h.shot('demenagement-menu');

      await page.evaluate(() => localStorage.setItem('test-apps', '[{"platform":"webapp"}]'));
      await h.dbCall('dbClearSessions');
      await transfer();
      assert.match(await dialog(page, 'Transfert terminé'), /déjà installée/);
    },
  },
];
