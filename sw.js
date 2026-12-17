/**
 * Service Worker — Gros Monsieur
 *
 * Stratégie : « cache d'abord » sur une liste fermée de fichiers, pré-cachés à
 * l'installation. Un fichier hors liste passe par le réseau et n'est jamais
 * mis en cache : le cache contient exactement une version de l'appli.
 *
 * Mise à jour : le nouveau service worker reste EN ATTENTE tant que la page
 * ouverte tourne avec l'ancien code (les pages sont des modules chargés à la
 * demande : changer de cache sous une page ouverte mélangerait deux versions).
 * C'est la page (js/sw-update.js) qui propose de recharger, puis envoie
 * { type: 'SKIP_WAITING' }. Sans action, le nouveau worker s'active de
 * lui-même au prochain lancement à froid (plus aucune page ouverte).
 *
 * La liste des fichiers et la version sont GÉNÉRÉES : après toute modification
 * de l'appli, lancer « npm run sw » (tools/build-sw.mjs) et committer sw.js.
 */

// @generated-begin precache — bloc écrit par tools/build-sw.mjs (« npm run sw ») : ne pas modifier à la main
const CACHE_VERSION = 'gm-9fc2f3f8db7a';
const PRECACHE_ASSETS = [
  './assets/fontawesome/css/fa-subset.min.css',
  './assets/fontawesome/webfonts/fa-regular-400.subset.woff2',
  './assets/fontawesome/webfonts/fa-solid-900.subset.woff2',
  './assets/fonts/archivo-latin.woff2',
  './assets/fonts/ibm-plex-mono-400-latin.woff2',
  './assets/fonts/ibm-plex-mono-500-latin.woff2',
  './assets/fonts/ibm-plex-mono-600-latin.woff2',
  './assets/icons/icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/icon-monochrome-512.png',
  './assets/icons/icon.svg',
  './css/components.css',
  './css/fonts.css',
  './css/layout.css',
  './css/pages/entrainement.css',
  './css/pages/exercices.css',
  './css/pages/historique.css',
  './css/pages/mesurer.css',
  './css/pages/profil.css',
  './css/pages/session.css',
  './css/reset.css',
  './css/sw-update.css',
  './css/variables.css',
  './',
  './js/app.js',
  './js/back.js',
  './js/components/backup-dialogs.js',
  './js/components/bottom-nav.js',
  './js/components/dialog.js',
  './js/components/exercise-picker.js',
  './js/components/modal.js',
  './js/components/move-dialogs.js',
  './js/components/numpad.js',
  './js/components/set-type-menu.js',
  './js/components/toast.js',
  './js/data/LICENCE-exercises-dataset.txt',
  './js/data/exercise-instructions.js',
  './js/data/exercises-seed.js',
  './js/data/instructions/en.js',
  './js/data/instructions/fr.js',
  './js/data/locales/en.js',
  './js/data/locales/fr.js',
  './js/data/routines-exemples.js',
  './js/db.js',
  './js/i18n.js',
  './js/install.js',
  './js/pages/entrainement.js',
  './js/pages/exercice-fiche.js',
  './js/pages/exercice-form.js',
  './js/pages/exercices.js',
  './js/pages/historique.js',
  './js/pages/mesurer.js',
  './js/pages/profil.js',
  './js/pages/session.js',
  './js/router.js',
  './js/store.js',
  './js/sw-update.js',
  './js/theme.js',
  './js/utils/chart.js',
  './js/utils/drive-backup.js',
  './js/utils/export.js',
  './js/utils/helpers.js',
  './js/utils/set-fields.js',
  './js/utils/shared-text.js',
  './js/utils/stats.js',
  './js/utils/strong-import.js',
  './js/utils/supersets.js',
  './js/utils/transfer.js',
  './js/utils/view-anim.js',
  './manifest.json',
];
// @generated-end precache

/** Préfixe commun à toutes les versions du cache de l'appli. */
const CACHE_PREFIX = 'gm-';
/**
 * URL absolue de la racine de l'appli (dossier qui contient sw.js), et clé de
 * cache de la page : toute navigation vers la racine la reçoit. La page est
 * demandée sous « ./ » et non « ./index.html », que Cloudflare Pages redirige
 * vers « ./ » : le navigateur refuse pour une navigation une réponse issue
 * d'une redirection, l'appli ne se rouvrirait plus.
 */
const SCOPE_URL = new URL('./', self.location).href;

// ── Installation : pré-cache de la liste générée ───────────────
// `cache: 'reload'` contourne le cache HTTP du navigateur (GitHub Pages sert
// avec max-age=600) : sans cela, un nouveau worker pourrait figer d'anciens
// fichiers. addAll est atomique : un seul fichier en échec et l'installation
// est abandonnée, l'ancienne version reste en place (nouvel essai à la
// prochaine vérification de mise à jour).
// Pas de skipWaiting() ici : voir l'en-tête.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(cache =>
      cache.addAll(PRECACHE_ASSETS.map(url => new Request(url, { cache: 'reload' })))
    )
  );
});

// ── Activation : suppression des anciens caches ────────────────
// N'arrive que lorsque plus aucune page n'utilise l'ancienne version (ou sur
// SKIP_WAITING, juste avant que la page se recharge). claim() sert au tout
// premier lancement : la page déjà ouverte passe sous contrôle, donc hors
// ligne utilisable sans attendre un rechargement.
// Seuls les caches « gm-… » sont supprimés : sur GitHub Pages l'origine
// (compte.github.io) est partagée avec les autres sites du même compte.
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// ── Message de la page : activer la version en attente ─────────
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// ── Fetch : cache d'abord, réseau sinon (sans mise en cache) ───
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.href.startsWith(SCOPE_URL + 'api/')) return; // connexion à Drive : toujours le serveur

  event.respondWith(respond(request, url));
});

async function respond(request, url) {
  // On ne lit que le cache de CETTE version (caches.match chercherait aussi
  // dans celui d'une version en cours d'installation).
  const cache = await caches.open(CACHE_VERSION);

  // La racine (« ./ », avec ou sans paramètres : « ./?source=pwa ») et
  // « ./index.html » sont la même page. Les paramètres d'URL sont ignorés partout : le site est
  // statique, ils ne changent jamais le contenu (ni l'en-tête Vary).
  const path = url.origin + url.pathname;
  const isRoot = path === SCOPE_URL || path === SCOPE_URL + 'index.html';
  const cached = await cache.match(isRoot ? SCOPE_URL : request, { ignoreSearch: true, ignoreVary: true });
  if (cached) return cached;

  try {
    return await fetch(request);
  } catch {
    // Hors ligne et hors cache. Une navigation retombe sur l'appli ; toute
    // autre requête échoue franchement (erreur réseau), comme sans worker.
    if (request.mode === 'navigate') {
      const index = await cache.match(SCOPE_URL);
      if (index) return index;
    }
    return Response.error();
  }
}

// ── Notification de fin de minuteur : un tap ramène dans l'app ─────────────
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      // includeUncontrolled ramène aussi d'autres pages de la même origine
      // (sur GitHub Pages : les autres sites du même compte) : on ne retient
      // que celles de l'appli.
      const client = list.find(c => c.url.startsWith(SCOPE_URL) && 'focus' in c);
      if (client) return client.focus();
      return self.clients.openWindow(SCOPE_URL);
    })
  );
});
