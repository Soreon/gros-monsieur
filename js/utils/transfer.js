/**
 * transfer.js — Déménagement de soreon.github.io vers gros-monsieur.pages.dev.
 *
 * Les données vivent dans le navigateur, rangées par adresse : la nouvelle
 * adresse ne peut pas lire celles de l'ancienne. L'ancienne appli les lui
 * passe donc dans le lien qui l'ouvre, après le « # » : compressées (400
 * séances ≈ 100 Ko), et jamais envoyées à un serveur, puisqu'un navigateur ne
 * transmet pas cette partie d'une adresse.
 *
 *   https://gros-monsieur.pages.dev/?transfert=fr#<export JSON, gzip, base64url>
 *
 * `?transfert` (valeur : la langue) oblige à recharger l'appli si elle est déjà
 * ouverte, ce que ne ferait pas un simple changement après le « # ».
 *
 * RIEN N'EST PERDU : l'ancienne adresse garde tout, et la nouvelle ne remplace
 * ses données que si elle est vide ; sinon elle ajoute ce qui lui manque.
 *
 * Écrans : js/components/move-dialogs.js.
 */
import { buildBackupPayload, importText, validateExportData } from './export.js';

export const NEW_URL = 'https://gros-monsieur.pages.dev/';
const OLD_ORIGIN = 'https://soreon.github.io';
const PARAM = 'transfert';

/**
 * Longueur maximale du lien. Chrome accepte 2 Mo, mais Android fait passer
 * l'adresse d'une appli à l'autre par un canal limité à 1 Mo (2 octets par
 * caractère). Au-delà, le transfert passe par un fichier.
 */
const MAX_URL_LENGTH = 400_000;

export const isOldAddress = () => location.origin === OLD_ORIGIN;

// ── Envoi (ancienne adresse) ────────────────────────────────────

/** Ce que contient une sauvegarde, ou ce qu'un transfert a ajouté. */
export const countContent = (payload) => ({
  sessions: payload.sessions.length,
  routines: payload.routines.length,
  measurements: payload.measurements.length,
  exercises: payload.exercises.length,
});

export const isEmpty = (counts) => Object.values(counts).every((n) => n === 0);

/**
 * Prépare le transfert.
 * @returns {Promise<{ counts: object, url: string|null }>} `url` null : lien
 *   impossible (navigateur trop ancien, données trop volumineuses)
 */
export async function prepareTransfer() {
  const payload = await buildBackupPayload();
  const counts = countContent(payload);
  if (isEmpty(counts)) return { counts, url: NEW_URL };
  if (typeof CompressionStream !== 'function') return { counts, url: null };
  const locale = localStorage.getItem('gm-locale') || 'fr';
  const url = `${NEW_URL}?${PARAM}=${encodeURIComponent(locale)}#${await _pack(JSON.stringify(payload))}`;
  return { counts, url: url.length <= MAX_URL_LENGTH ? url : null };
}

// ── Réception (nouvelle adresse) ────────────────────────────────

/**
 * À appeler tout au début du démarrage, avant les traductions et le routeur :
 * lit les données reçues, reprend la langue et nettoie l'adresse.
 * @returns {string|null} données reçues (à passer à receiveTransfer), null sans transfert
 */
export function captureTransfer() {
  const locale = new URLSearchParams(location.search).get(PARAM);
  if (locale === null) return null;
  const data = location.hash.slice(1);
  history.replaceState(null, '', location.pathname + '#profil');
  if (['fr', 'en'].includes(locale) && !localStorage.getItem('gm-locale')) localStorage.setItem('gm-locale', locale);
  return data;
}

/**
 * Importe les données reçues. Appli vide : import complet, sans question.
 * Sinon `confirm` est demandé (n'importe quel site peut fabriquer un tel lien)
 * et seuls les éléments absents sont ajoutés ; profil et réglages restent.
 * @param {string} data
 * @param {{ confirm: (counts: object) => Promise<boolean> }} options
 * @returns {Promise<{ code: 'ok'|'nothing'|'cancelled'|'invalid'|'session_active'|'error', counts?: object, message?: string }>}
 */
export async function receiveTransfer(data, { confirm }) {
  let incoming;
  try {
    incoming = JSON.parse(await _unpack(data));
  } catch {
    return { code: 'invalid' }; // lien coupé
  }
  if (!validateExportData(incoming).valid) return { code: 'invalid' };

  const current = await buildBackupPayload();
  if (isEmpty(countContent(current))) {
    const { code, message } = await importText(JSON.stringify(incoming), { confirm: () => true });
    return { code, message, counts: countContent({ ...incoming, exercises: incoming.exercises.filter((ex) => ex.isCustom === true) }) };
  }

  const added = {};
  for (const key of ['exercises', 'routines', 'sessions', 'measurements']) {
    const known = new Set(current[key].map((item) => item.id));
    added[key] = incoming[key].filter((item) => !known.has(item.id) && (key !== 'exercises' || item.isCustom === true));
  }
  const counts = countContent(added);
  if (isEmpty(counts)) return { code: 'nothing' };

  // Import de l'ensemble « actuel + ajouts » : une seule transaction, et les
  // exercices de même nom sont traités comme dans tout import.
  const merged = { ...current };
  for (const key of Object.keys(added)) merged[key] = [...current[key], ...added[key]];
  const { code, message } = await importText(JSON.stringify(merged), { confirm: () => confirm(counts) });
  return { code, message, counts };
}

// ── Compression ─────────────────────────────────────────────────

const _through = async (bytes, transform) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer());

async function _pack(text) {
  const bytes = await _through(new TextEncoder().encode(text), new CompressionStream('gzip'));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** @throws si les données sont coupées ou altérées (gzip porte une somme de contrôle) */
async function _unpack(data) {
  const binary = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await _through(bytes, new DecompressionStream('gzip')));
}
