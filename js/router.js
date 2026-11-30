/**
 * Router — Gros Monsieur
 * Routeur SPA hash-based simple.
 * Routes : #profil | #historique | #entrainement | #exercices | #mesurer
 *
 * Paramètre de route : `#exercices/<id>` charge la page `exercices` et lui
 * passe `{ id }` en second argument du constructeur :
 *     new PageClass(container, params)      // params = { id: string|null }
 * Une route sans paramètre reçoit `{ id: null }`. Passer d'un paramètre à un
 * autre (ou de `#exercices` à `#exercices/<id>`) recrée la page.
 *
 * API :
 *   navigate(route, param?)   change de route (attend que js/back.js ait fini
 *                             de retirer ses entrées d'historique : ne jamais
 *                             écrire location.hash à la main)
 *   getCurrentRoute()         nom de la route active (sans paramètre)
 *   getRouteParam()           paramètre de la route active, ou null
 *   refreshCurrentPage()      recrée la page courante en conservant le
 *                             défilement (l'instance est détruite puis
 *                             reconstruite : une sous-vue ouverte est perdue)
 *
 * Fin de séance : à l'événement `session-complete` (émis sur document par
 * session.js quand le résumé se ferme), le routeur appelle
 * `page.onSessionComplete()` si la page courante la définit (pour une mise à
 * jour fine, sans perdre sa sous-vue), sinon `refreshCurrentPage()`.
 *
 * Phase 10 additions:
 *  - Scroll restoration : mémorise le scrollTop par route, le restaure à la navigation retour.
 *  - Animations directionnelles : slide-right quand on navigue vers un onglet de droite,
 *    slide-left vers un onglet de gauche, basé sur l'ordre de la bottom nav.
 */

import { t } from './i18n.js';
import { escapeHtml } from './utils/helpers.js';
import { afterBackSettled, dropPageLayers } from './back.js';

const ROUTES = {
  'profil':       () => import('./pages/profil.js'),
  'historique':   () => import('./pages/historique.js'),
  'entrainement': () => import('./pages/entrainement.js'),
  'exercices':    () => import('./pages/exercices.js'),
  'mesurer':      () => import('./pages/mesurer.js'),
};

/** Ordre des onglets — détermine la direction de l'animation de transition. */
const ROUTE_ORDER = ['profil', 'historique', 'entrainement', 'exercices', 'mesurer'];

const DEFAULT_ROUTE = 'profil';

let currentPage  = null;
let currentRoute = null;
/** Route + paramètre de la page affichée (clé du défilement mémorisé). */
let currentKey   = null;

/** Positions de scroll mémorisées par route (et par paramètre). */
const _scrollPositions = {};

/** Jeton de génération — invalide les navigations entrelacées (hashchange rapprochés). */
let _navToken = 0;

/**
 * Découpe le hash en route + paramètre.
 * `#exercices/abc%20d` → { route: 'exercices', id: 'abc d' }
 */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const slash = raw.indexOf('/');
  const route = slash === -1 ? raw : raw.slice(0, slash);
  const rest  = slash === -1 ? '' : raw.slice(slash + 1);
  let id = null;
  if (rest) {
    try {
      id = decodeURIComponent(rest);
    } catch {
      id = rest; // séquence % invalide : on garde le texte brut
    }
  }
  return { route, id };
}

/** Initialise le routeur. Doit être appelé après le rendu de la nav. */
export function initRouter() {
  window.addEventListener('hashchange', () => loadPage());

  // Fin de séance : les données affichées (historique, tableau de bord,
  // « dernière utilisation » des routines…) sont périmées.
  document.addEventListener('session-complete', () => {
    const page = currentPage;
    if (page && typeof page.onSessionComplete === 'function') {
      Promise.resolve()
        .then(() => page.onSessionComplete())
        .catch(err => console.error('[Router] Erreur dans onSessionComplete :', err));
    } else {
      refreshCurrentPage();
    }
  });

  loadPage();
}

/**
 * Navigue vers une route.
 * @param {string} route - 'profil' | 'historique' | 'entrainement' | 'exercices' | 'mesurer'
 * @param {string|number|null} [param] - paramètre de route (ex. id d'exercice)
 */
export function navigate(route, param = null) {
  if (!ROUTES[route]) {
    console.warn(`[Router] Route inconnue : "${route}"`);
    return;
  }
  const hash = param !== null && param !== undefined && param !== ''
    ? `${route}/${encodeURIComponent(param)}`
    : route;
  // Une fermeture de couche (modale, sous-vue…) juste avant a peut-être lancé
  // un history.back() : changer le hash maintenant serait annulé par lui.
  afterBackSettled(() => {
    location.hash = hash;
  });
}

/** Retourne le nom de la route active (sans son paramètre). */
export function getCurrentRoute() {
  return parseHash().route || DEFAULT_ROUTE;
}

/** Retourne le paramètre de la route active (`#exercices/<id>` → id), ou null. */
export function getRouteParam() {
  return parseHash().id;
}

/**
 * Recrée la page courante en conservant le défilement (sans animation).
 * @returns {Promise<void>}
 */
export function refreshCurrentPage() {
  return loadPage({ refresh: true });
}

/**
 * Charge et affiche la page correspondant au hash actuel.
 * @param {object}  [opts]
 * @param {boolean} [opts.refresh=false] - même page : défilement conservé, pas d'animation
 */
async function loadPage({ refresh = false } = {}) {
  const { route, id } = parseHash();
  if (!ROUTES[route]) {
    // Hash vide (premier lancement) ou inconnu → onglet par défaut. replace :
    // pas d'entrée d'historique inutile sous le premier onglet (sinon le
    // premier « retour » ne ferait rien de visible au lieu de quitter).
    // Le hashchange qui suit rappelle loadPage().
    location.replace('#' + DEFAULT_ROUTE);
    return;
  }

  const token  = ++_navToken;
  const params = { id };
  const key    = id !== null ? `${route}/${id}` : route;
  const loader = ROUTES[route];
  const container = document.getElementById('page-container');

  // ── Direction de l'animation ──────────────────────────────────────────────
  const prevIdx = ROUTE_ORDER.indexOf(currentRoute);
  const nextIdx = ROUTE_ORDER.indexOf(route);
  let direction = 'none';
  if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
    direction = nextIdx > prevIdx ? 'right' : 'left';
  }

  // ── Mémorise le scroll de la page sortante ────────────────────────────────
  if (currentKey) {
    _scrollPositions[currentKey] = container.scrollTop;
  }

  // Met à jour la nav active
  document.querySelectorAll('.bottom-nav__item').forEach(item => {
    item.classList.toggle('active', item.dataset.route === route);
    item.setAttribute('aria-current', item.dataset.route === route ? 'page' : 'false');
  });

  try {
    // Détruit la page courante. Ses sous-vues ne sont plus affichées : leurs
    // couches « retour » sont abandonnées (déjà fait par back.js sur un
    // changement de hash ; nécessaire ici pour un rafraîchissement).
    dropPageLayers();
    if (currentPage?.destroy) currentPage.destroy();
    currentPage = null;
    // Rafraîchissement : l'ancien rendu reste affiché (inerte) jusqu'à ce que
    // le nouveau le remplace — pas de page blanche le temps de relire la base.
    if (!refresh) container.innerHTML = '';
    currentRoute = route;
    currentKey   = key;

    // Charge et instancie la nouvelle page
    const module = await loader();
    // Une navigation plus récente a pris la main pendant l'import : on abandonne
    // sans toucher au DOM ni à currentPage (sinon la page abandonnée fuirait ses
    // écouteurs, jamais détruite).
    if (token !== _navToken) return;
    const PageClass = module.default;
    const page = new PageClass(container, params);
    currentPage = page;
    await page.render();
    if (token !== _navToken) {
      // Une navigation plus récente est passée pendant le render : on nettoie
      // notre instance seulement si elle est encore la page courante.
      if (currentPage === page) currentPage = null;
      page.destroy?.();
      return;
    }

    // ── Animation directionnelle ──────────────────────────────────────────
    // On applique toujours une classe d'animation (jamais via CSS sur .page directement),
    // et on ne la retire JAMAIS : le DOM est remplacé à la prochaine navigation de toute façon.
    // Retirer la classe déclencherait un re-render de l'animation de base → flash visible.
    const pageEl = container.querySelector('.page');
    if (pageEl && !refresh) {
      pageEl.classList.add(direction !== 'none' ? `page--slide-${direction}` : 'page--enter');
    }

    // ── Restaure le scroll ────────────────────────────────────────────────
    const savedScroll = _scrollPositions[key] ?? 0;
    container.scrollTop = savedScroll;
  } catch (err) {
    console.error('[Router] Erreur de chargement de page :', err);
    container.innerHTML = `
      <div class="page">
        <div class="empty-state">
          <i class="fa-solid fa-triangle-exclamation empty-state__icon"></i>
          <p class="empty-state__title">${escapeHtml(t('state.load_error'))}</p>
          <p class="empty-state__text">${escapeHtml(err?.message ?? String(err))}</p>
        </div>
      </div>`;
  }
}
