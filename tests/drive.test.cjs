/**
 * drive.test.cjs — Sauvegarde automatique sur Google Drive.
 *
 * Deux moitiés, chacune testée contre un faux Google :
 *   - l'appli (js/utils/drive-backup.js et les paramètres), avec un Drive en
 *     mémoire servi par context.route ;
 *   - les fonctions Cloudflare (functions/api/drive/[action].js), appelées
 *     directement dans Node avec un `fetch` remplacé.
 */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./lib/harness.cjs');

const DAY_MS = 24 * 3600 * 1000;

function makeSession(id, startTime) {
  return {
    id, routineId: null, name: `Séance ${id}`, startTime, endTime: startTime + 3600_000,
    duration: 3600, exercises: [], totalVolume: 0, prCount: 0, createdAt: startTime,
  };
}

/**
 * Drive en mémoire : dossiers et fichiers, recherche par appProperties,
 * création, mise à jour, corbeille, lecture. `drive.fail(status, body)` fait
 * échouer les requêtes suivantes, `drive.connected = false` la demande de jeton.
 */
async function fakeDrive(h) {
  const drive = { files: new Map(), connected: true, failure: null, logouts: 0, tokens: 0, uploads: 0, clock: Date.now() };
  let nextId = 1;
  h.setDriveConfigured(true);

  const reply = (route, body, status = 200) => route.fulfill({
    status,
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

  await h.context.route('**/api/drive/token', (route) => {
    drive.tokens++;
    return drive.connected ? reply(route, { accessToken: 'jeton', expiresIn: 3600 }) : reply(route, { error: 'disconnected' }, 401);
  });
  await h.context.route('**/api/drive/logout', (route) => { drive.logouts++; return reply(route, { ok: true }); });

  await h.context.route('https://www.googleapis.com/**', (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: {
        'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, Authorization', 'Access-Control-Allow-Methods': '*',
      } });
    }
    if (request.headers().authorization !== 'Bearer jeton') return reply(route, {}, 401);
    if (drive.failure) return reply(route, drive.failure.body, drive.failure.status);

    const url = new URL(request.url());
    const id = url.pathname.split('/files/')[1];
    if (url.pathname.endsWith('/about')) return reply(route, { user: { emailAddress: 'essai@example.com' } });
    if (id && !drive.files.has(id)) return reply(route, {}, 404);

    const upload = url.pathname.startsWith('/upload/');
    if (method === 'GET' && id) return reply(route, drive.files.get(id).content);
    if (method === 'GET') {
      const q = url.searchParams.get('q');
      const wanted = [...q.matchAll(/key='([^']+)' and value='([^']+)'/g)];
      assert.ok(q.includes('trashed = false'));
      const files = [...drive.files.values()]
        .filter((f) => !f.trashed && wanted.every(([, k, v]) => f.appProperties?.[k] === v))
        .sort((a, b) => b.modified - a.modified)
        .map((f) => ({ ...f, content: undefined, modifiedTime: new Date(f.modified).toISOString() }));
      return reply(route, { files });
    }

    let metadata;
    let content;
    if (upload) {
      drive.uploads++;
      const boundary = request.headers()['content-type'].match(/boundary=(.+)$/)[1];
      const parts = request.postDataBuffer().toString('utf8').split(`--${boundary}`).slice(1, 3)
        .map((part) => part.slice(part.indexOf('\r\n\r\n') + 4, -2));
      metadata = JSON.parse(parts[0]);
      content = parts[1];
      JSON.parse(content);
    } else {
      metadata = JSON.parse(request.postData());
    }
    const file = method === 'POST' ? { id: `f${nextId++}`, trashed: false } : drive.files.get(id);
    Object.assign(file, metadata, { modified: drive.clock++ }, content === undefined ? {} : { content });
    drive.files.set(file.id, file);
    return reply(route, { id: file.id, trashed: file.trashed });
  });

  drive.fail = (status, body = {}) => { drive.failure = { status, body }; };
  drive.backups = () => [...drive.files.values()].filter((f) => f.appProperties?.gm === 'backup' && !f.trashed);
  drive.sessionsOf = (file) => JSON.parse(file.content).sessions.map((s) => s.id).sort();
  return drive;
}

/** Retour de la page de connexion de Google. */
async function comeBack(h, outcome = 'connected') {
  await h.page.goto(`${h.url}?drive=${outcome}#profil`);
  await h.page.waitForSelector('#page-container .page');
}

/** Sauvegarde déclenchée à la main. @returns {Promise<string>} code de résultat */
const backup = (h, options) => h.page.evaluate(
  async (o) => (await (await import('./js/utils/drive-backup.js')).backupToDrive(o)).code, options
);
const driveState = (h) => h.page.evaluate(async () => (await import('./js/utils/drive-backup.js')).getDriveState());

async function openSettings(page) {
  await page.click('[data-action="open-settings"]');
  await page.waitForSelector('.settings-page');
}

const toastText = async (page) => (await page.waitForSelector('#toast-container .toast')).textContent();

async function dialogMessage(page) {
  await page.waitForSelector('#modal-overlay .dialog__message');
  return (await page.textContent('#modal-overlay .dialog__message')).trim();
}

// ── Fonctions Cloudflare ────────────────────────────────────────

const ENV = {
  GOOGLE_CLIENT_ID: 'client-test',
  GOOGLE_CLIENT_SECRET: 'secret-test',
  DRIVE_COOKIE_KEY: Buffer.alloc(32, 7).toString('base64'),
};
const SITE = 'https://gm.test';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';

/** Le module est en ESM dans un dépôt sans "type": "module" : import par son contenu. */
async function loadFunctions() {
  const source = fs.readFileSync(path.join(ROOT, 'functions', 'api', 'drive', '[action].js'));
  return import(`data:text/javascript;base64,${source.toString('base64')}`);
}

/** Appelle une fonction comme le ferait Cloudflare. */
async function call(mod, method, action, { cookies = {}, query = '', origin = SITE, env = ENV } = {}) {
  const headers = { Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') };
  if (method === 'POST' && origin) headers.Origin = origin;
  const request = new Request(`${SITE}/api/drive/${action}${query}`, { method, headers });
  const res = await mod.onRequest({ request, env, params: { action } });
  const set = {};
  const attributes = {};
  for (const line of res.headers.getSetCookie()) {
    const [pair, ...rest] = line.split('; ');
    const eq = pair.indexOf('=');
    set[pair.slice(0, eq)] = pair.slice(eq + 1);
    attributes[pair.slice(0, eq)] = rest;
  }
  return { res, set, attributes, location: res.headers.get('Location') };
}

/** Remplace fetch le temps de `run`. `answer(url, champs)` → { status?, body }. */
async function withGoogle(answer, run) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const fields = Object.fromEntries(init.body);
    calls.push({ url: String(url), fields });
    const { status = 200, body = {} } = answer(String(url), fields);
    return new Response(JSON.stringify(body), { status });
  };
  try {
    await run(calls);
  } finally {
    globalThis.fetch = real;
  }
}

const TOKEN = '__Host-gm-drive';
const STATE = '__Host-gm-drive-state';

module.exports = [
  {
    name: 'sans connexion possible à cette adresse : rien dans les paramètres, rien au démarrage',
    async run(h) {
      await h.goto('profil');
      await openSettings(h.page);
      await h.page.waitForTimeout(300);
      assert.strictEqual(await h.page.locator('[data-role="drive"]').isVisible(), false);
      assert.strictEqual(await backup(h), 'disconnected');
    },
  },

  {
    name: 'connexion : première sauvegarde complète, compte affiché, adresse nettoyée',
    async run(h) {
      const { page } = h;
      const drive = await fakeDrive(h);
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('a', Date.now() - DAY_MS));
      await h.dbCall('dbPutSession', makeSession('é', Date.now() - 2 * DAY_MS));

      await openSettings(page);
      const button = page.locator('[data-action="drive-connect"]');
      await button.waitFor();
      assert.match(await button.textContent(), /Connecter Google Drive/);
      await button.scrollIntoViewIfNeeded();
      await h.shot('drive-non-connecte');
      const [login] = await Promise.all([
        page.waitForRequest('**/api/drive/login'),
        h.context.route('**/api/drive/login', (route) => route.fulfill({ status: 302, headers: { Location: '/?drive=connected#profil' } }))
          .then(() => button.click()),
      ]);
      assert.ok(login.isNavigationRequest());

      assert.match(await toastText(page), /première sauvegarde envoyée/);
      assert.strictEqual(page.url(), h.url + '#profil');

      const [file] = drive.backups();
      assert.strictEqual(drive.backups().length, 1);
      assert.match(file.name, /^gros-monsieur-\d{4}-\d\d-\d\d\.json$/);
      assert.deepStrictEqual(drive.sessionsOf(file), ['a', 'é']);
      assert.strictEqual(file.appProperties.sessions, '2');
      assert.strictEqual(drive.files.get(file.parents[0]).name, 'Gros Monsieur');

      await openSettings(page);
      await page.waitForFunction(() => /essai@example\.com/.test(document.querySelector('[data-role="drive-status"]')?.textContent));
      assert.match(await page.textContent('[data-role="drive-status"]'), /Dernière sauvegarde : /);
      await page.locator('[data-action="drive-disconnect"]').scrollIntoViewIfNeeded();
      await h.shot('drive-connecte');
      // La sauvegarde sur Drive compte comme un export : plus de rappel.
      assert.strictEqual(await page.locator('[data-role="backup-warning"]').count(), 0);
    },
  },

  {
    name: 'rien n\'est envoyé sans changement ni sans séance ; un fichier par jour',
    async run(h) {
      const drive = await fakeDrive(h);
      await h.goto('profil');
      await comeBack(h);
      assert.match(await toastText(h.page), /commencera à votre première séance/);
      assert.strictEqual(await backup(h, { force: true }), 'empty');
      assert.strictEqual(drive.files.size, 0);

      await h.dbCall('dbPutSession', makeSession('a', Date.now()));
      assert.strictEqual(await backup(h), 'ok');
      assert.strictEqual(await backup(h), 'unchanged');
      assert.strictEqual(drive.uploads, 1);

      // Nouvelle séance le même jour : le même fichier est mis à jour.
      await h.dbCall('dbPutSession', makeSession('b', Date.now()));
      assert.strictEqual(await backup(h), 'ok');
      assert.strictEqual(drive.backups().length, 1);
      assert.deepStrictEqual(drive.sessionsOf(drive.backups()[0]), ['a', 'b']);

      // Fichier mis à la corbeille depuis Drive : un autre est créé.
      drive.backups()[0].trashed = true;
      await h.dbCall('dbPutSession', makeSession('c', Date.now()));
      assert.strictEqual(await backup(h), 'ok');
      assert.deepStrictEqual(drive.sessionsOf(drive.backups()[0]), ['a', 'b', 'c']);
    },
  },

  {
    name: 'moins de séances qu\'avant : la sauvegarde du jour n\'est pas écrasée',
    async run(h) {
      const drive = await fakeDrive(h);
      await h.goto('profil');
      for (const id of ['a', 'b', 'c']) await h.dbCall('dbPutSession', makeSession(id, Date.now()));
      await comeBack(h);
      await toastText(h.page);
      await h.dbCall('dbDelete', 'sessions', 'a');
      await h.dbCall('dbDelete', 'sessions', 'b');
      assert.strictEqual(await backup(h), 'ok');
      assert.deepStrictEqual(drive.backups().map(drive.sessionsOf), [['a', 'b', 'c'], ['c']]);

      // Stockage vidé puis une nouvelle séance : même chose.
      await h.page.evaluate(() => localStorage.removeItem('gm-drive'));
      await comeBack(h);
      await toastText(h.page);
      assert.strictEqual(drive.backups().length, 3);
      assert.deepStrictEqual(drive.sessionsOf(drive.backups()[0]), ['a', 'b', 'c']);
    },
  },

  {
    name: 'ménage : 14 sauvegardes gardées, celles des autres appareils intactes',
    async run(h) {
      const drive = await fakeDrive(h);
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('a', Date.now()));
      await comeBack(h);
      await toastText(h.page);
      await h.page.waitForFunction(() => JSON.parse(localStorage.getItem('gm-drive')).email);
      const { installation } = drive.backups()[0].appProperties;
      for (let i = 0; i < 20; i++) {
        drive.files.set(`v${i}`, { id: `v${i}`, trashed: false, modified: i, content: '{}',
          appProperties: { gm: 'backup', installation: i < 4 ? 'autre' : installation, sessions: '1' } });
      }
      assert.strictEqual(await backup(h, { force: true }), 'ok');
      const left = drive.backups();
      assert.strictEqual(left.filter((f) => f.appProperties.installation === 'autre').length, 4);
      const mine = left.filter((f) => f.appProperties.installation === installation);
      assert.strictEqual(mine.length, 14);
      assert.ok(!mine.some((f) => ['v4', 'v5', 'v6'].includes(f.id)), 'les plus anciennes partent');
    },
  },

  {
    name: 'envoi automatique à la fin d\'une séance',
    async run(h) {
      const drive = await fakeDrive(h);
      await h.goto('profil');
      await comeBack(h);
      await toastText(h.page);
      await h.dbCall('dbPutSession', makeSession('a', Date.now()));
      await h.page.evaluate(() => document.dispatchEvent(new CustomEvent('session-complete')));
      await h.page.waitForFunction(() => JSON.parse(localStorage.getItem('gm-drive')).lastBackup);
      assert.deepStrictEqual(drive.sessionsOf(drive.backups()[0]), ['a']);
    },
  },

  {
    name: 'envoi automatique au démarrage',
    async run(h) {
      const drive = await fakeDrive(h);
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('a', Date.now()));
      await h.page.evaluate(() => localStorage.setItem('gm-drive', JSON.stringify({ connected: true })));
      await h.page.reload();
      await h.page.waitForFunction(() => JSON.parse(localStorage.getItem('gm-drive')).lastBackup, null, { timeout: 10_000 });
      assert.deepStrictEqual(drive.sessionsOf(drive.backups()[0]), ['a']);
    },
  },

  {
    name: 'connexion perdue : signalée sur le tableau de bord, abandon possible',
    allowErrors: true,
    async run(h) {
      const { page } = h;
      const drive = await fakeDrive(h);
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('a', Date.now()));
      await comeBack(h);
      await toastText(page);
      await page.reload();
      await page.waitForSelector('#page-container .page');
      assert.strictEqual(await page.locator('[data-role="backup-reminder"]').count(), 0);

      drive.connected = false;
      assert.strictEqual(await backup(h, { force: true }), 'disconnected');
      const reminder = page.locator('[data-role="backup-reminder"]');
      await reminder.waitFor();
      assert.match(await reminder.textContent(), /Google Drive est déconnecté/);
      assert.strictEqual(await reminder.locator('[data-action="drive-connect"]').count(), 1);
      await h.shot('drive-connexion-perdue');

      await openSettings(page);
      await page.waitForSelector('[data-role="drive-warning"]');
      await page.locator('[data-role="drive"] .btn', { hasText: 'Ne plus utiliser Drive' }).click();
      await page.waitForFunction(() => !document.querySelector('[data-role="drive-warning"]'));
      assert.deepStrictEqual(await driveState(h), {
        connected: false, email: null, lastBackup: (await driveState(h)).lastBackup, error: null,
      });
      assert.ok(!h.errors.some((e) => e.startsWith('pageerror')));
    },
  },

  {
    name: 'Drive plein, en panne ou hors ligne : message, puis reprise sans perte',
    allowErrors: true,
    async run(h) {
      const drive = await fakeDrive(h);
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('a', Date.now()));
      await comeBack(h);
      await toastText(h.page);

      drive.fail(403, { error: { errors: [{ reason: 'storageQuotaExceeded' }] } });
      assert.strictEqual(await backup(h, { force: true }), 'full');
      assert.strictEqual((await driveState(h)).connected, true);
      await openSettings(h.page);
      await h.page.click('[data-action="drive-backup"]');
      assert.match(await dialogMessage(h.page), /Drive est plein/);
      await h.page.click('#modal-overlay [data-dialog="ok"]');

      drive.fail(500);
      assert.strictEqual(await backup(h, { force: true }), 'failed');
      await h.context.setOffline(true);
      drive.failure = null;
      await h.context.unroute('https://www.googleapis.com/**');
      assert.strictEqual(await backup(h, { force: true }), 'offline');
      await h.context.setOffline(false);
      assert.strictEqual((await driveState(h)).error, 'offline');
      assert.strictEqual((await driveState(h)).connected, true);
      assert.ok(!h.errors.some((e) => e.startsWith('pageerror')));
    },
  },

  {
    name: 'appli réinstallée, donc vide : la connexion propose de restaurer',
    async run(h) {
      const { page } = h;
      const drive = await fakeDrive(h);
      await h.goto('profil');
      for (const id of ['a', 'b', 'c']) await h.dbCall('dbPutSession', makeSession(id, Date.now() - DAY_MS));
      await comeBack(h);
      await toastText(page);

      for (const id of ['a', 'b', 'c']) await h.dbCall('dbDelete', 'sessions', id);
      await page.evaluate(() => localStorage.clear());
      await comeBack(h);
      const option = page.locator('#modal-overlay', { hasText: 'Quelle sauvegarde restaurer ?' }).getByText(/3 séances/);
      await option.waitFor();
      await h.shot('drive-restauration');
      await option.click();
      await page.waitForSelector('#modal-overlay .dialog');
      assert.match(await dialogMessage(page), /3 séances/);
      await Promise.all([page.waitForEvent('load'), page.click('#modal-overlay [data-dialog="confirm"]')]);
      await page.waitForSelector('#page-container .page');
      assert.deepStrictEqual((await h.dbCall('dbGetAllSessions')).map((s) => s.id).sort(), ['a', 'b', 'c']);
      assert.strictEqual(drive.backups().length, 1, 'rien n\'a été écrasé');
    },
  },

  {
    name: 'déconnexion : accès retiré, sauvegardes laissées sur Drive',
    async run(h) {
      const { page } = h;
      const drive = await fakeDrive(h);
      await h.goto('profil');
      await h.dbCall('dbPutSession', makeSession('a', Date.now()));
      await comeBack(h);
      await toastText(page);
      await openSettings(page);
      await page.click('[data-action="drive-disconnect"]');
      assert.match(await dialogMessage(page), /y restent/);
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('[data-action="drive-connect"]');
      assert.strictEqual(drive.logouts, 1);
      assert.strictEqual(drive.backups().length, 1);
      assert.strictEqual(await backup(h, { force: true }), 'disconnected');
    },
  },

  {
    name: 'accès refusé chez Google : expliqué, rien n\'est connecté',
    async run(h) {
      await fakeDrive(h);
      await h.goto('profil');
      await comeBack(h, 'refused');
      assert.match(await dialogMessage(h.page), /Sans l'accès demandé/);
      assert.strictEqual((await driveState(h)).connected, false);
    },
  },

  {
    name: 'fonctions : état, page de connexion et protections',
    async run() {
      const mod = await loadFunctions();
      const status = async (options) => (await call(mod, 'GET', 'status', options)).res.json();
      assert.deepStrictEqual(await status({ env: {} }), { configured: false, connected: false });
      assert.deepStrictEqual(await status(), { configured: true, connected: false });
      assert.deepStrictEqual(await status({ cookies: { [TOKEN]: 'x.y' } }), { configured: true, connected: true });

      assert.strictEqual((await call(mod, 'GET', 'login', { env: {} })).res.status, 503);
      assert.strictEqual((await call(mod, 'GET', 'token')).res.status, 404, 'le jeton ne se demande qu\'en POST');
      assert.strictEqual((await call(mod, 'GET', 'toString')).res.status, 404);
      assert.strictEqual((await call(mod, 'POST', 'token', { origin: 'https://ailleurs.test' })).res.status, 403);
      assert.strictEqual((await call(mod, 'POST', 'logout', { origin: null })).res.status, 403);

      const login = await call(mod, 'GET', 'login');
      assert.strictEqual(login.res.status, 302);
      const url = new URL(login.location);
      assert.strictEqual(url.origin, 'https://accounts.google.com');
      assert.strictEqual(url.searchParams.get('scope'), SCOPE);
      assert.strictEqual(url.searchParams.get('redirect_uri'), `${SITE}/api/drive/callback`);
      assert.strictEqual(url.searchParams.get('access_type'), 'offline');
      assert.strictEqual(url.searchParams.get('prompt'), 'consent select_account');
      assert.strictEqual(url.searchParams.get('state'), login.set[STATE]);
      assert.ok(!login.location.includes('secret-test'));
    },
  },

  {
    name: 'fonctions : connexion, renouvellement, accès retiré, déconnexion',
    async run() {
      const mod = await loadFunctions();
      const good = { refresh_token: 'renouvellement', access_token: 'a1', scope: SCOPE, expires_in: 3599 };
      const back = (body, options) => {
        let out;
        return withGoogle(() => ({ body }), async (calls) => {
          out = { ...(await call(mod, 'GET', 'callback', { query: '?code=c&state=s', cookies: { [STATE]: 's' }, ...options })), calls };
        }).then(() => out);
      };

      const ok = await back(good);
      assert.strictEqual(ok.location, '/?drive=connected#profil');
      assert.deepStrictEqual(ok.calls[0].fields, {
        client_id: 'client-test', client_secret: 'secret-test', grant_type: 'authorization_code',
        code: 'c', redirect_uri: `${SITE}/api/drive/callback`,
      });
      const sealed = ok.set[TOKEN];
      assert.ok(sealed && !Buffer.from(sealed.split('.')[1], 'base64url').toString('latin1').includes('renouvellement'), 'jeton chiffré');
      for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) assert.ok(ok.attributes[TOKEN].includes(flag), flag);
      assert.ok(ok.attributes[STATE].includes('Max-Age=0'), 'état à usage unique');

      // Retours refusés
      const forged = await back(good, { cookies: { [STATE]: 'autre' } });
      assert.strictEqual(forged.location, '/?drive=error#profil');
      assert.strictEqual(forged.calls.length, 0, 'Google n\'est pas appelé');
      assert.strictEqual((await back(good, { cookies: {} })).location, '/?drive=error#profil');
      assert.strictEqual((await back(good, { query: '?error=access_denied&state=s' })).location, '/?drive=refused#profil');
      const unchecked = await back({ ...good, scope: 'openid' });
      assert.strictEqual(unchecked.location, '/?drive=refused#profil', 'accès à Drive décoché');
      assert.strictEqual(unchecked.set[TOKEN], undefined);

      // Renouvellement
      await withGoogle(() => ({ body: { access_token: 'a2', expires_in: 3599 } }), async (calls) => {
        const { res, set } = await call(mod, 'POST', 'token', { cookies: { [TOKEN]: sealed } });
        assert.deepStrictEqual(await res.json(), { accessToken: 'a2', expiresIn: 3599 });
        assert.strictEqual(res.headers.get('Cache-Control'), 'no-store');
        assert.strictEqual(calls[0].fields.refresh_token, 'renouvellement');
        assert.ok(set[TOKEN] && set[TOKEN] !== sealed, 'cookie prolongé');

        // Cookie absent, altéré ou d'une autre clé : déconnecté sans appeler Google.
        const other = { ...ENV, DRIVE_COOKIE_KEY: Buffer.alloc(32, 8).toString('base64') };
        assert.strictEqual((await call(mod, 'POST', 'token')).res.status, 401);
        assert.strictEqual((await call(mod, 'POST', 'token', { cookies: { [TOKEN]: 'n.importe' } })).res.status, 401);
        assert.strictEqual((await call(mod, 'POST', 'token', { cookies: { [TOKEN]: sealed }, env: other })).res.status, 401);
        assert.strictEqual(calls.length, 1);
      });

      // Accès retiré : cookie effacé. Panne passagère de Google : cookie gardé.
      await withGoogle(() => ({ status: 400, body: { error: 'invalid_grant' } }), async () => {
        const { res, set } = await call(mod, 'POST', 'token', { cookies: { [TOKEN]: sealed } });
        assert.strictEqual(res.status, 401);
        assert.strictEqual(set[TOKEN], '');
      });
      await withGoogle(() => ({ status: 500 }), async () => {
        const { res, set } = await call(mod, 'POST', 'token', { cookies: { [TOKEN]: sealed } });
        assert.strictEqual(res.status, 502);
        assert.strictEqual(set[TOKEN], undefined);
      });

      await withGoogle(() => ({}), async (calls) => {
        const { res, set } = await call(mod, 'POST', 'logout', { cookies: { [TOKEN]: sealed } });
        assert.strictEqual(res.status, 200);
        assert.strictEqual(set[TOKEN], '');
        assert.strictEqual(calls[0].url, 'https://oauth2.googleapis.com/revoke');
        assert.strictEqual(calls[0].fields.token, 'renouvellement');
      });
    },
  },
];
