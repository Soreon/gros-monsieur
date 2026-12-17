/**
 * /api/drive/* — Connexion à Google Drive (Cloudflare Pages Functions).
 *
 * POURQUOI un serveur : un navigateur seul n'obtient de Google que des jetons
 * d'une heure. Pour sauvegarder sans redemander de se connecter, il faut un
 * jeton de renouvellement, que Google ne donne qu'en échange du secret du
 * client. Ces fonctions ne font que cet échange.
 *
 * RIEN N'EST STOCKÉ ICI : le jeton de renouvellement est chiffré (AES-GCM) et
 * rendu au navigateur dans un cookie qu'aucun script ne peut lire. Les
 * séances ne passent pas par ce serveur : l'appli les envoie elle-même à Drive
 * (js/utils/drive-backup.js) avec le jeton d'une heure donné par /token.
 *
 *   GET  /api/drive/status    { configured, connected }
 *   GET  /api/drive/login     → page de connexion Google
 *   GET  /api/drive/callback  retour de Google → /?drive=connected|refused|error
 *   POST /api/drive/token     { accessToken, expiresIn } ; 401 si déconnecté
 *   POST /api/drive/logout    révoque l'accès et efface le cookie
 *
 * Variables (secrets du projet Pages) : GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
 * DRIVE_COOKIE_KEY (32 octets en base64).
 */

/** Accès aux seuls fichiers créés par l'appli, jamais au reste du Drive. */
export const SCOPE = 'https://www.googleapis.com/auth/drive.file';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

const TOKEN_COOKIE = '__Host-gm-drive';
const STATE_COOKIE = '__Host-gm-drive-state';

/** Durée maximale d'un cookie dans Chrome ; repoussée à chaque renouvellement. */
const TOKEN_MAX_AGE = 400 * 24 * 3600;
const STATE_MAX_AGE = 10 * 60;

export async function onRequest({ request, env, params }) {
  const route = `${request.method} ${params.action}`;
  const configured = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.DRIVE_COOKIE_KEY);
  if (route === 'GET status') {
    return json({ configured, connected: configured && readCookie(request, TOKEN_COOKIE) !== null });
  }

  const handler = {
    'GET login': login,
    'GET callback': callback,
    'POST token': token,
    'POST logout': logout,
  }[route];
  if (!handler) return json({ error: 'not_found' }, 404);
  if (!configured) return json({ error: 'not_configured' }, 503);

  // Seule l'appli elle-même peut demander un jeton ou une déconnexion.
  if (request.method === 'POST' && request.headers.get('Origin') !== new URL(request.url).origin) {
    return json({ error: 'forbidden' }, 403);
  }
  return handler(request, env);
}

// ── Routes ──────────────────────────────────────────────────────

/** Envoie vers Google, avec un jeton anti-falsification gardé en cookie. */
function login(request, env) {
  const state = toBase64Url(crypto.getRandomValues(new Uint8Array(24)));
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: callbackUrl(request),
    response_type: 'code',
    scope: SCOPE,
    state,
    access_type: 'offline', // demande un jeton de renouvellement…
    // …que Google ne redonne pas sans nouvel accord ; et laisse choisir le
    // compte, au lieu de prendre celui du navigateur sans demander.
    prompt: 'consent select_account',
  }).toString();
  // Lax : le retour de Google est une navigation venue d'un autre site.
  return redirect(url.href, [cookie(STATE_COOKIE, state, STATE_MAX_AGE, 'Lax')]);
}

async function callback(request, env) {
  const query = new URL(request.url).searchParams;
  const clearState = cookie(STATE_COOKIE, '', 0, 'Lax');
  const back = (outcome, cookies = []) => redirect(`/?drive=${outcome}#profil`, [clearState, ...cookies]);

  const expected = readCookie(request, STATE_COOKIE);
  if (!expected || query.get('state') !== expected) return back('error');
  if (query.get('error') === 'access_denied') return back('refused');
  const code = query.get('code');
  if (!code) return back('error');

  const reply = await googleToken(env, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: callbackUrl(request),
  });
  if (!reply.ok || !reply.data.refresh_token) return back('error');
  // L'utilisateur peut se connecter en décochant l'accès à Drive.
  if (!String(reply.data.scope ?? '').split(' ').includes(SCOPE)) return back('refused');

  const sealed = await seal(env, reply.data.refresh_token);
  return back('connected', [cookie(TOKEN_COOKIE, sealed, TOKEN_MAX_AGE, 'Strict')]);
}

/** Jeton d'accès d'une heure, à partir du jeton de renouvellement du cookie. */
async function token(request, env) {
  const disconnected = () => json({ error: 'disconnected' }, 401, [cookie(TOKEN_COOKIE, '', 0, 'Strict')]);

  const refreshToken = await unseal(env, readCookie(request, TOKEN_COOKIE));
  if (!refreshToken) return disconnected();

  const reply = await googleToken(env, { grant_type: 'refresh_token', refresh_token: refreshToken });
  // invalid_grant : accès retiré par l'utilisateur ou jeton expiré. Toute autre
  // panne est passagère : le cookie est gardé.
  if (reply.data.error === 'invalid_grant') return disconnected();
  if (!reply.ok || !reply.data.access_token) return json({ error: 'google_unavailable' }, 502);

  const sealed = await seal(env, refreshToken);
  return json(
    { accessToken: reply.data.access_token, expiresIn: Number(reply.data.expires_in) || 0 },
    200,
    [cookie(TOKEN_COOKIE, sealed, TOKEN_MAX_AGE, 'Strict')]
  );
}

async function logout(request, env) {
  const refreshToken = await unseal(env, readCookie(request, TOKEN_COOKIE));
  if (refreshToken) {
    // Un échec n'empêche pas d'oublier la connexion sur cet appareil.
    await fetch(REVOKE_URL, { method: 'POST', body: new URLSearchParams({ token: refreshToken }) }).catch(() => {});
  }
  return json({ ok: true }, 200, [cookie(TOKEN_COOKIE, '', 0, 'Strict')]);
}

// ── Google ──────────────────────────────────────────────────────

const callbackUrl = (request) => new URL('/api/drive/callback', request.url).href;

async function googleToken(env, fields) {
  try {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        ...fields,
      }),
    });
    return { ok: res.ok, data: (await res.json()) ?? {} };
  } catch {
    return { ok: false, data: {} };
  }
}

// ── Chiffrement du jeton ────────────────────────────────────────

const importKey = (env) =>
  crypto.subtle.importKey('raw', fromBase64(env.DRIVE_COOKIE_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']);

async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(env), new TextEncoder().encode(text));
  return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(data))}`;
}

/** @returns {Promise<string|null>} null si le cookie est absent, altéré ou d'une autre clé */
async function unseal(env, sealed) {
  try {
    const [iv, data] = sealed.split('.').map(fromBase64);
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await importKey(env), data);
    return new TextDecoder().decode(text) || null;
  } catch {
    return null;
  }
}

const toBase64Url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromBase64 = (text) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// ── HTTP ────────────────────────────────────────────────────────

function readCookie(request, name) {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim() || null;
  }
  return null;
}

const cookie = (name, value, maxAge, sameSite) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=${sameSite}`;

function withHeaders(cookies, extra) {
  const headers = new Headers({ 'Cache-Control': 'no-store', ...extra });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return headers;
}

const json = (body, status = 200, cookies = []) =>
  new Response(JSON.stringify(body), { status, headers: withHeaders(cookies, { 'Content-Type': 'application/json' }) });

const redirect = (location, cookies = []) =>
  new Response(null, { status: 302, headers: withHeaders(cookies, { Location: location }) });
