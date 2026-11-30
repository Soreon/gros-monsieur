/**
 * sw-update.js — Enregistrement du service worker et mises à jour de l'appli.
 *
 * Le service worker (sw.js) sert l'appli depuis un cache figé par version.
 * Quand une nouvelle version est publiée, le nouveau worker s'installe en
 * arrière-plan puis reste EN ATTENTE : la page ouverte continue de tourner,
 * entière, avec l'ancienne version (sinon une page chargée à la demande
 * pourrait venir de la nouvelle version et importer des fonctions absentes
 * des modules déjà chargés).
 *
 * Ce module :
 *  - enregistre le worker (rien dans la coquille Capacitor : les fichiers y
 *    sont locaux à l'APK et sw.js n'y est pas copié) ;
 *  - affiche un bandeau « Nouvelle version disponible — Recharger » quand un
 *    worker attend derrière une version active. Premier lancement : aucun
 *    worker actif, donc pas de bandeau ;
 *  - sur « Recharger » : message SKIP_WAITING au worker en attente, puis UN
 *    rechargement quand il a pris le contrôle (controllerchange) ;
 *  - revérifie la présence d'une mise à jour au retour au premier plan.
 *
 * SÉANCE EN COURS (brouillon localStorage 'gm-active-session') : le bandeau
 * n'est PAS affiché, et aucune vérification n'est lancée. Un rechargement en
 * pleine séance ne perdrait pas le brouillon (il est repris au démarrage)
 * mais coupe minuteurs et saisie en cours : rien ne doit y inciter. Le
 * bandeau apparaît dès la fin (ou l'annulation) de la séance.
 *
 * « Plus tard » (la croix) masque le bandeau jusqu'au prochain lancement. Sans
 * action, la nouvelle version s'active d'elle-même au prochain lancement à
 * froid, quand plus aucune page n'utilise l'ancienne.
 *
 * AUTRE ONGLET : si la mise à jour est acceptée dans un autre onglet, celui-ci
 * passe sous le nouveau worker sans l'avoir demandé. Il n'est pas rechargé
 * d'office (une saisie pourrait être perdue) : le bandeau s'y affiche, et
 * « Recharger » recharge alors directement.
 */

import { t } from './i18n.js';
import { subscribe } from './store.js';

const DRAFT_KEY = 'gm-active-session';

/**
 * Délai minimal entre deux vérifications au retour au premier plan. GitHub
 * Pages sert sw.js avec max-age=600 côté CDN : vérifier plus souvent ne
 * ferait que redemander le même fichier.
 */
const CHECK_INTERVAL_MS = 10 * 60 * 1000;

/** Filet de sécurité : si le worker en attente ne prend jamais le contrôle. */
const RELOAD_FALLBACK_MS = 5000;

/** @type {ServiceWorkerRegistration|null} */
let _reg = null;
/** Une nouvelle version attend (ou a été activée depuis un autre onglet). */
let _updateReady = false;
/** Bandeau fermé par l'utilisateur pour cette ouverture de l'appli. */
let _dismissed = false;
/** L'utilisateur a demandé le rechargement : controllerchange doit recharger. */
let _reloadRequested = false;
/** Garde : un seul rechargement, quoi qu'il arrive. */
let _reloading = false;
let _lastCheck = 0;
/** @type {HTMLElement|null} */
let _banner = null;
/** @type {MutationObserver|null} Suit le bandeau d'installation tant que le nôtre est affiché. */
let _installObserver = null;

/** Enregistre le service worker et met en place le suivi des mises à jour. */
export function initServiceWorker() {
  if (!('serviceWorker' in navigator) || window.Capacitor) return;
  const container = navigator.serviceWorker;

  // La page a-t-elle été chargée sous le contrôle d'un worker ?
  let hadController = !!container.controller;

  container.addEventListener('controllerchange', () => {
    if (_reloadRequested) {
      _reloadOnce();
    } else if (!hadController) {
      // Premier lancement : le worker tout juste installé prend la page en
      // charge (clients.claim) — même version, rien à faire.
      hadController = true;
    } else {
      // Mise à jour acceptée depuis un autre onglet (voir l'en-tête).
      _updateReady = true;
      _refreshBanner();
    }
  });

  container.register('./sw.js')
    .then((reg) => {
      _reg = reg;
      // Le navigateur vérifie de lui-même à chaque chargement de la page :
      // inutile de recommencer avant le délai minimal.
      _lastCheck = Date.now();
      reg.addEventListener('updatefound', () => _watch(reg.installing));
      _watch(reg.installing);
      _evaluate();
    })
    .catch((err) => console.warn('[SW] Échec de l\'enregistrement :', err));

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    _refreshBanner();
    _checkForUpdate();
  });

  // Fin (ou début) de séance → le bandeau peut apparaître (ou doit s'effacer).
  // setTimeout : laisse session.js finir son nettoyage, quel qu'en soit l'ordre.
  const later = () => setTimeout(_refreshBanner, 0);
  subscribe('activeSession', later);
  document.addEventListener('session-complete', later);
  // Séance démarrée ou terminée dans un autre onglet
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === DRAFT_KEY) _refreshBanner();
  });

  window.addEventListener('locale-changed', () => {
    if (_banner) _renderBanner();
  });
}

/** Suit un worker en cours d'installation jusqu'à ce qu'il attende. */
function _watch(worker) {
  if (!worker) return;
  worker.addEventListener('statechange', _evaluate);
}

/**
 * Une mise à jour est prête quand un worker ATTEND derrière un worker ACTIF.
 * Au premier lancement le worker installé s'active aussitôt : les deux ne
 * coexistent jamais, donc pas de bandeau.
 */
function _evaluate() {
  if (_reg && _reg.waiting && _reg.active) {
    _updateReady = true;
    _refreshBanner();
  }
}

function _sessionInProgress() {
  try {
    return localStorage.getItem(DRAFT_KEY) !== null;
  } catch {
    return false;
  }
}

function _checkForUpdate() {
  if (!_reg || _updateReady || _sessionInProgress()) return;
  const now = Date.now();
  if (now - _lastCheck < CHECK_INTERVAL_MS) return;
  _lastCheck = now;
  // Hors ligne ou serveur injoignable : sans importance, on réessaiera.
  _reg.update().catch(() => {});
}

// ── Bandeau ─────────────────────────────────────────────────────

function _refreshBanner() {
  if (_updateReady && !_dismissed && !_sessionInProgress()) _showBanner();
  else _hideBanner();
}

function _showBanner() {
  if (_banner) return;
  _banner = document.createElement('div');
  _banner.className = 'sw-update';
  _banner.setAttribute('role', 'status');
  _banner.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'sw-update-reload') _applyUpdate();
    else if (action === 'sw-update-later') {
      _dismissed = true;
      _hideBanner();
    }
  });
  _renderBanner();
  // Dans #app, après #session-bar et #install-banner : le CSS décale le
  // bandeau au-dessus d'eux quand ils sont visibles (css/sw-update.css).
  (document.getElementById('app') ?? document.body).appendChild(_banner);
  _watchInstallBanner();
  requestAnimationFrame(() =>
    requestAnimationFrame(() => _banner?.classList.add('sw-update--visible'))
  );
}

/**
 * Le bandeau d'installation (#install-banner, géré par app.js) occupe la même
 * place au-dessus de la navigation, avec une hauteur variable : quand il est
 * visible, on remonte le nôtre de sa hauteur (variable CSS --sw-update-lift).
 */
function _watchInstallBanner() {
  const install = document.getElementById('install-banner');
  if (!install) return;
  const sync = () => {
    if (!_banner) return;
    const lift = install.classList.contains('install-banner--visible') ? install.offsetHeight + 8 : 0;
    _banner.style.setProperty('--sw-update-lift', `${lift}px`);
  };
  sync();
  _installObserver = new MutationObserver(sync);
  _installObserver.observe(install, { attributes: true, attributeFilter: ['class'], childList: true });
}

function _renderBanner() {
  _banner.innerHTML = `
    <i class="fa-solid fa-rotate-right sw-update__icon" aria-hidden="true"></i>
    <span class="sw-update__text">${t('update.available')}</span>
    <button type="button" class="sw-update__reload" data-action="sw-update-reload">${t('update.reload')}</button>
    <button type="button" class="sw-update__later" data-action="sw-update-later" aria-label="${t('update.later')}">
      <i class="fa-solid fa-xmark" aria-hidden="true"></i>
    </button>`;
}

function _hideBanner() {
  if (!_banner) return;
  _installObserver?.disconnect();
  _installObserver = null;
  _banner.remove();
  _banner = null;
}

/** « Recharger » : active la version en attente, puis recharge une fois. */
function _applyUpdate() {
  if (_reloadRequested) return;
  // Séance démarrée entre l'affichage et l'appui : on ne recharge pas.
  if (_sessionInProgress()) {
    _hideBanner();
    return;
  }
  _reloadRequested = true;
  _banner?.querySelector('[data-action="sw-update-reload"]')?.setAttribute('disabled', '');

  const waiting = _reg?.waiting;
  if (!waiting) {
    // Déjà activée (autre onglet) : il ne reste qu'à recharger.
    _reloadOnce();
    return;
  }
  waiting.postMessage({ type: 'SKIP_WAITING' });
  // Le rechargement se fait sur controllerchange ; filet si rien ne vient.
  setTimeout(_reloadOnce, RELOAD_FALLBACK_MS);
}

function _reloadOnce() {
  if (_reloading) return;
  _reloading = true;
  location.reload();
}
