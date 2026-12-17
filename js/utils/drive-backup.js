/**
 * drive-backup.js — Sauvegarde automatique sur le Google Drive de l'utilisateur.
 *
 * L'utilisateur se connecte une fois (functions/api/drive/[action].js garde la
 * connexion). Ensuite l'appli envoie d'elle-même une sauvegarde complète, au
 * même format que l'export JSON, dans un dossier « Gros Monsieur » de son Drive :
 * au démarrage, à la fin d'une séance, au retour du réseau. Rien n'est envoyé si
 * les données n'ont pas changé.
 *
 * UNE SAUVEGARDE N'EN ÉCRASE JAMAIS UNE MEILLEURE :
 *   - un fichier par jour et par installation ; seul celui du jour est mis à
 *     jour, et seulement s'il ne contient pas plus de séances ;
 *   - une appli sans séance n'envoie rien (stockage vidé, réinstallation) ;
 *   - le ménage ne touche que les fichiers de cette installation, au-delà des
 *     KEEP_FILES plus récents, et les met à la corbeille.
 *
 * Absent de l'APK (Google refuse la connexion dans une WebView) et de toute
 * adresse sans ces fonctions : voir isDriveAvailable().
 *
 * Émet `drive-backup-changed` sur `document` quand l'état change.
 */
import { buildBackupPayload, rememberExport } from './export.js';
import { uid } from './helpers.js';

const API = './api/drive/';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

const STATE_KEY = 'gm-drive';
const FOLDER_NAME = 'Gros Monsieur';
const KEEP_FILES = 14;

/** Au retour au premier plan, pas plus d'une vérification par heure. */
const RECHECK_MS = 3600 * 1000;
/** Laisse l'appli s'afficher avant de lire toute la base. */
const START_DELAY_MS = 4000;

/**
 * @typedef {Object} DriveState
 * @property {boolean} connected
 * @property {string|null} email        - compte Google connecté
 * @property {number|null} lastBackup   - timestamp de la dernière sauvegarde réussie
 * @property {'disconnected'|'full'|'offline'|'failed'|null} error - dernier échec non résolu
 */

/** Erreur de sauvegarde ; `code` est repris dans DriveState.error. */
class DriveError extends Error {
  constructor(code, message = code) {
    super(message);
    this.code = code;
  }
}

// ── État ────────────────────────────────────────────────────────

function _load() {
  try {
    const state = JSON.parse(localStorage.getItem(STATE_KEY));
    return state && typeof state === 'object' ? state : {};
  } catch {
    return {};
  }
}

function _save(patch) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify({ ..._load(), ...patch }));
  } catch {
    // Stockage indisponible : la sauvegarde se fait quand même, sans mémoire
  }
  document.dispatchEvent(new CustomEvent('drive-backup-changed'));
}

/** @returns {DriveState} */
export function getDriveState() {
  const s = _load();
  return {
    connected: s.connected === true,
    email: s.email ?? null,
    lastBackup: Number(s.lastBackup) || null,
    error: s.error ?? null,
  };
}

let _available = null;

/** La connexion à Drive existe-t-elle à cette adresse ? (réponse gardée) */
export function isDriveAvailable() {
  if (window.Capacitor) return Promise.resolve(false);
  if (!_available) {
    _available = fetch(API + 'status')
      .then((res) => (res.ok ? res.json() : null))
      .then((status) => status?.configured === true)
      .catch(() => {
        _available = null; // hors ligne : on redemandera
        return _load().connected === true;
      });
  }
  return _available;
}

// ── Connexion ───────────────────────────────────────────────────

/** Quitte l'appli pour la page de connexion Google ; retour par captureDriveReturn. */
export function connectDrive() {
  location.assign(API + 'login');
}

/**
 * À appeler au démarrage, avant le routeur : lit le résultat de la connexion
 * (`?drive=…`) et nettoie l'adresse.
 * @returns {'connected'|'refused'|'error'|null}
 */
export function captureDriveReturn() {
  const outcome = new URLSearchParams(location.search).get('drive');
  if (outcome === null) return null;
  history.replaceState(null, '', location.pathname + '#profil');
  if (outcome === 'connected') {
    _save({ connected: true, email: null, error: null });
    return 'connected';
  }
  return outcome === 'refused' ? 'refused' : 'error';
}

/** Oublie la connexion. Les sauvegardes déjà sur Drive y restent. */
export async function disconnectDrive() {
  await fetch(API + 'logout', { method: 'POST' }).catch(() => {});
  _token = null;
  _save({ connected: false, email: null, error: null, folderId: null, today: null, fingerprint: null });
}

// ── Accès à Drive ───────────────────────────────────────────────

/** Jeton d'accès en mémoire seulement. @type {{ value: string, until: number }|null} */
let _token = null;

async function _accessToken() {
  if (_token && Date.now() < _token.until) return _token.value;
  const res = await _fetch(API + 'token', { method: 'POST' });
  if (res.status === 401) throw new DriveError('disconnected');
  if (!res.ok) throw new DriveError('failed', `token ${res.status}`);
  const { accessToken, expiresIn } = await res.json();
  _token = { value: accessToken, until: Date.now() + (expiresIn - 60) * 1000 };
  return accessToken;
}

async function _fetch(url, init) {
  try {
    return await fetch(url, init);
  } catch (err) {
    throw new DriveError('offline', err?.message);
  }
}

/** Requête à l'API Drive. @returns {Promise<Response>} réponse réussie, ou 404 si `allow404` */
async function _drive(url, init = {}, { allow404 = false } = {}) {
  const send = async () => _fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${await _accessToken()}` },
  });
  let res = await send();
  if (res.status === 401) { // jeton périmé plus tôt que prévu
    _token = null;
    res = await send();
  }
  if (res.ok || (allow404 && res.status === 404)) return res;
  const detail = await res.text().catch(() => '');
  throw new DriveError(/storageQuotaExceeded/.test(detail) ? 'full' : 'failed', `Drive ${res.status} ${detail.slice(0, 200)}`);
}

const _json = async (url, init) => (await _drive(url, init)).json();

const _jsonBody = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const _property = (key, value) => `appProperties has { key='${key}' and value='${value}' }`;

/** Dossier des sauvegardes, créé au besoin (ou s'il a été mis à la corbeille). */
async function _folder() {
  const query = new URLSearchParams({ q: `${_property('gm', 'folder')} and trashed = false`, fields: 'files(id)' });
  const { files } = await _json(`${FILES_URL}?${query}`);
  if (files.length > 0) return files[0].id;
  const created = await _json(`${FILES_URL}?fields=id`, _jsonBody('POST', {
    name: FOLDER_NAME,
    mimeType: 'application/vnd.google-apps.folder',
    appProperties: { gm: 'folder' },
  }));
  return created.id;
}

/**
 * Envoi en une requête (multipart, 5 Mo au plus selon Google : le JSON est donc
 * compact, soit plusieurs années de séances).
 */
function _multipart(metadata, text) {
  const boundary = `gm-${uid()}`;
  return {
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: [
      `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(metadata),
      `--${boundary}`, 'Content-Type: application/json', '', text,
      `--${boundary}--`, '',
    ].join('\r\n'),
  };
}

// ── Sauvegarde ──────────────────────────────────────────────────

/** Sauvegarde en cours : un second appel la rejoint. */
let _pending = null;

/**
 * Sauvegarde sur Drive. Ne rejette jamais.
 * @param {{ force?: boolean }} [options] - force : envoyer même sans changement
 * @returns {Promise<{ code: 'ok'|'unchanged'|'empty'|'disconnected'|'full'|'offline'|'failed' }>}
 */
export function backupToDrive({ force = false } = {}) {
  if (!_pending) _pending = _backup(force).finally(() => { _pending = null; });
  return _pending;
}

async function _backup(force) {
  if (!_load().connected) return { code: 'disconnected' };
  try {
    const payload = await buildBackupPayload();
    if (payload.sessions.length === 0) return { code: 'empty' };

    const { exportedAt, ...content } = payload;
    const fingerprint = await _fingerprint(JSON.stringify(content));
    const state = _load();
    if (!force && state.fingerprint === fingerprint && !state.error) return { code: 'unchanged' };

    const installation = state.installation ?? uid();
    await _upload(payload, installation, state.today);
    _save({ installation, fingerprint, lastBackup: exportedAt, error: null });
    rememberExport(exportedAt);

    // Secondaire : un échec ici ne remet pas en cause la sauvegarde.
    await _account().catch(() => {});
    await _cleanUp(installation).catch((err) => console.warn('[Drive] Ménage :', err));
    return { code: 'ok' };
  } catch (err) {
    const code = err instanceof DriveError ? err.code : 'failed';
    if (code !== 'offline') console.warn('[Drive] Sauvegarde impossible :', err);
    _save(code === 'disconnected' ? { connected: false, error: code } : { error: code });
    return { code };
  }
}

/** Crée le fichier du jour, ou met à jour celui que cette installation a créé. */
async function _upload(payload, installation, today) {
  const date = _localDate(payload.exportedAt);
  const count = payload.sessions.length;
  const appProperties = { gm: 'backup', installation, sessions: String(count) };
  const text = JSON.stringify(payload);

  if (today?.date === date && count >= today.sessions) {
    const res = await _drive(
      `${UPLOAD_URL}/${today.id}?uploadType=multipart&fields=id,trashed`,
      { method: 'PATCH', ..._multipart({ appProperties }, text) },
      { allow404: true }
    );
    // Supprimé ou mis à la corbeille entre-temps : on en refait un.
    if (res.ok && !(await res.json()).trashed) {
      _save({ today: { ...today, sessions: count } });
      return;
    }
  }

  const metadata = { name: `gros-monsieur-${date}.json`, parents: [await _folder()], appProperties };
  const { id } = await _json(`${UPLOAD_URL}?uploadType=multipart&fields=id`, {
    method: 'POST', ..._multipart(metadata, text),
  });
  _save({ today: { id, date, sessions: count } });
}

async function _account() {
  if (_load().email) return;
  const { user } = await _json('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)');
  _save({ email: user?.emailAddress ?? null });
}

async function _cleanUp(installation) {
  const old = (await _list(_property('installation', installation))).slice(KEEP_FILES);
  for (const file of old) {
    await _drive(`${FILES_URL}/${file.id}`, _jsonBody('PATCH', { trashed: true }), { allow404: true });
  }
}

async function _fingerprint(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function _localDate(timestamp) {
  const d = new Date(timestamp);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

// ── Restauration ────────────────────────────────────────────────

/** Sauvegardes, la plus récente d'abord. */
async function _list(filter) {
  const query = new URLSearchParams({
    q: `${_property('gm', 'backup')} and trashed = false${filter ? ` and ${filter}` : ''}`,
    fields: 'files(id,modifiedTime,appProperties)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
  });
  return (await _json(`${FILES_URL}?${query}`)).files;
}

/**
 * Sauvegardes présentes sur Drive, toutes installations confondues.
 * @returns {Promise<{ id: string, date: number, sessions: number }[]>}
 * @throws {DriveError}
 */
export async function listDriveBackups() {
  return (await _list()).map((file) => ({
    id: file.id,
    date: Date.parse(file.modifiedTime),
    sessions: Number(file.appProperties?.sessions) || 0,
  }));
}

/** Contenu JSON d'une sauvegarde. @throws {DriveError} */
export async function readDriveBackup(id) {
  return (await _drive(`${FILES_URL}/${encodeURIComponent(id)}?alt=media`)).text();
}

// ── Déclenchement automatique ───────────────────────────────────

/** À appeler une fois au démarrage. */
export function initDriveBackup() {
  let lastCheck = 0;
  const check = () => {
    if (!_load().connected || navigator.onLine === false) return;
    lastCheck = Date.now();
    backupToDrive();
  };
  setTimeout(check, START_DELAY_MS);
  document.addEventListener('session-complete', check);
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastCheck > RECHECK_MS) check();
  });
}
