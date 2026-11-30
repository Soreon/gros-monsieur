// =============================================================================
// js/back.js — Pile de « couches » fermables par le bouton retour
// =============================================================================
//
// Pourquoi : l'appli est une page unique. Sans ce module, « retour » (bouton
// matériel Android, geste, bouton du navigateur) recule dans l'historique des
// onglets alors qu'une modale, l'écran de séance ou une sous-vue est ouvert.
//
// Principe : toute chose qui se ferme par « retour » déclare une COUCHE.
//   - à l'ouverture, une entrée d'historique est ajoutée sur la MÊME adresse
//     (history.pushState : pas de hashchange, le routeur ne voit rien) ;
//   - « retour » dépile cette entrée → popstate → la couche du dessus est
//     fermée (son onClose est appelé avec la raison 'back') ;
//   - à la fermeture par le code, l'entrée devenue inutile est retirée
//     (history.back) sans redéclencher de fermeture.
//
// API
// ---
//   const couche = openLayer(onClose)        // couche globale (modale, écran de
//                                            // séance, fenêtre de minuteur, menu)
//   const couche = openPageLayer(onClose)    // sous-vue d'une page (détail,
//                                            // réglages, éditeur…)
//
//   onClose(raison) est appelé UNE fois quand la couche se ferme :
//     'back'  — l'utilisateur a fait « retour » ;
//     'close' — couche.close() a été appelé ;
//     'route' — changement d'onglet/de route sous la couche (couches globales
//               seulement : une couche de page est alors abandonnée SANS appel,
//               le routeur détruit la page et son destroy() fait le ménage).
//
//   couche.close()    ferme la couche ET appelle onClose('close') → renvoie true
//                     si la couche était ouverte. À brancher sur le bouton « ← »
//                     affiché à l'écran : la fermeture n'a alors qu'un seul
//                     chemin de code (onClose), que l'on vienne du bouton à
//                     l'écran ou du bouton retour.
//   couche.release()  retire la couche SANS appeler onClose : pour le code qui
//                     a déjà fait lui-même la fermeture (ex. minimize() de la
//                     séance appelé de plusieurs endroits, closeModal()).
//   couche.isOpen     true tant que la couche est dans la pile.
//
//   closeTopLayer()         équivalent programmatique de « retour » → boolean
//   layerCount()            nombre de couches ouvertes
//   dropPageLayers()        abandonne les couches de page sans appeler leur
//                           onClose (utilisé par le routeur quand il recrée la page)
//   afterBackSettled(fn)    exécute fn quand l'historique est stable (tout de
//                           suite s'il l'est déjà). INDISPENSABLE avant de
//                           changer location.hash juste après une fermeture :
//                           le history.back() de la fermeture est asynchrone et
//                           annulerait la navigation. navigate() du routeur s'en
//                           charge : toujours passer par navigate().
//
// Exemple (sous-vue d'une page) :
//   _openDetail(id) {
//     this._view = 'detail'; this._renderDetail(id);
//     this._detailLayer = openPageLayer(() => { this._view = 'list'; this._renderList(); });
//   }
//   // bouton « ← » de la sous-vue :   this._detailLayer.close();
//
// Fonctionnement interne
// ----------------------
// Chaque entrée d'historique ajoutée porte la liste des identifiants des
// couches ouvertes (history.state.gmLayers). La pile JS (_stack) est la
// vérité ; _settle() aligne l'historique dessus, une étape à la fois :
//   - entrée courante qui référence des couches fermées → replaceState si une
//     autre couche prend la place (fermer A puis ouvrir B = remplacement, sans
//     aller-retour), sinon history.back() ;
//   - couches sans entrée → pushState.
// Un seul history.back() est en vol à la fois (les traversées sont
// asynchrones : en lancer deux, ou ouvrir une couche pendant le trajet,
// donnerait un historique incohérent) ; la suite est reprise au popstate.
// Sur un popstate qui n'est pas le nôtre (vrai « retour »), on ferme les
// couches absentes de l'entrée d'arrivée. Une entrée périmée rencontrée en
// chemin (ex. « suivant » du navigateur vers une couche déjà fermée) est
// quittée aussitôt.

/** Identifiants uniques entre deux chargements de la page (history.state survit au rechargement). */
const _sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let _seq = 0;

/** Pile des couches ouvertes, de la plus ancienne à la plus récente. */
const _stack = [];

let _traversing = false;   // un history.back() lancé par nous est en vol
let _travTimer = null;     // filet de sécurité si son popstate n'arrive jamais
let _late = false;         // délai dépassé : le prochain popstate est peut-être encore le nôtre
let _scheduled = false;    // un _settle() est planifié (microtâche)
let _waiters = [];         // fonctions en attente de stabilité (afterBackSettled)
let _lastHash = location.hash;

function _stateIds() {
  const s = history.state;
  return s && Array.isArray(s.gmLayers) ? s.gmLayers : [];
}

function _call(layer, reason) {
  if (typeof layer.onClose !== 'function') return;
  try {
    layer.onClose(reason);
  } catch (err) {
    console.error('[Back] Erreur dans onClose :', err);
  }
}

function _clearTraversing() {
  _traversing = false;
  clearTimeout(_travTimer);
  _travTimer = null;
}

/** Aligne l'historique sur la pile. Sans effet si une traversée est en vol. */
function _settle() {
  if (_traversing) return;
  try {
    _align();
  } catch (err) {
    // API History refusée (quota de pushState de Safari, contexte bridé…) :
    // les couches restent fermables par le code, seul « retour » est dégradé.
    console.warn('[Back] Historique non modifiable :', err);
  }
}

function _align() {
  const ids = _stack.map(l => l.id);
  let state = _stateIds();

  // Longueur du préfixe commun entre l'entrée courante et la pile
  let k = 0;
  while (k < state.length && k < ids.length && state[k] === ids[k]) k++;

  if (state.length > k) {
    // L'entrée courante référence au moins une couche fermée.
    if (state.length <= ids.length) {
      // D'autres couches occupent la place : on réécrit l'entrée.
      state = ids.slice(0, state.length);
      history.replaceState({ gmLayers: state }, '');
    } else {
      // Entrée en trop : on la quitte, la suite au popstate.
      _traversing = true;
      _travTimer = setTimeout(() => {
        // Le popstate tarde ou ne viendra pas (traversée sans effet). On
        // débloque ce qui attend (navigate) sans relancer de traversée ; si
        // le popstate finit par arriver, il sera encore reconnu comme le
        // nôtre (_late) et ne fermera aucune couche.
        _clearTraversing();
        _late = true;
        _flush();
      }, 1500);
      history.back();
      return;
    }
  }

  // Une entrée par couche pas encore représentée : un « retour » = une couche.
  for (let n = state.length + 1; n <= ids.length; n++) {
    history.pushState({ gmLayers: ids.slice(0, n) }, '');
  }
}

function _schedule() {
  if (_scheduled) return;
  _scheduled = true;
  // Microtâche : « fermer A puis ouvrir B » dans le même geste devient un
  // simple remplacement d'entrée, sans traversée.
  queueMicrotask(() => {
    _scheduled = false;
    _settle();
    _flush();
  });
}

function _isSettled() {
  return !_scheduled && !_traversing;
}

function _flush() {
  while (_isSettled() && _waiters.length) {
    const fn = _waiters.shift();
    try {
      fn();
    } catch (err) {
      console.error('[Back] Erreur dans afterBackSettled :', err);
    }
  }
}

/** Retire une couche de la pile. @returns {boolean} false si elle n'y était plus */
function _remove(layer) {
  const i = _stack.indexOf(layer);
  if (i === -1) return false;
  _stack.splice(i, 1);
  layer.isOpen = false;
  _schedule();
  return true;
}

function _onHistoryChange() {
  const ours = _traversing || _late;
  _clearTraversing();
  _late = false;

  const hashChanged = location.hash !== _lastHash;
  _lastHash = location.hash;

  // Notre propre history.back() ne ferme rien : la pile est déjà à jour.
  if (!ours || hashChanged) {
    const target = _stateIds();
    const closing = [];
    for (let i = _stack.length - 1; i >= 0; i--) {
      if (!target.includes(_stack[i].id)) {
        closing.push(_stack[i]);
        _stack.splice(i, 1);
      }
    }
    // Retirées de la pile AVANT les appels : un onClose peut rouvrir une couche.
    for (const layer of closing) {
      layer.isOpen = false;
      // Changement de route : la page est détruite par le routeur, on ne lui
      // demande pas de re-rendre sa vue principale juste avant.
      if (hashChanged && layer.page) continue;
      _call(layer, hashChanged ? 'route' : 'back');
    }
  }

  _settle();
  _flush();
}

window.addEventListener('popstate', _onHistoryChange);
// Filet de sécurité : le popstate précède normalement le hashchange. S'il
// n'a pas été vu (hash différent du dernier connu), on synchronise ici.
window.addEventListener('hashchange', () => {
  if (location.hash !== _lastHash) _onHistoryChange();
});

// Rechargement de la page sur une entrée de couche : history.state a survécu
// mais plus rien n'est ouvert. On neutralise l'entrée sans traversée (un
// history.back() au démarrage pourrait sortir de l'appli).
if (_stateIds().length) {
  history.replaceState(null, '');
}

/**
 * Déclare une couche fermable par « retour ».
 * @param {(reason: 'back'|'close'|'route') => void} [onClose]
 * @param {object}  [opts]
 * @param {boolean} [opts.page=false] - sous-vue d'une page : abandonnée sans
 *   appel de onClose lors d'un changement de route
 * @returns {{ close: () => boolean, release: () => boolean, isOpen: boolean }}
 */
export function openLayer(onClose, opts = {}) {
  const layer = {
    id: `${_sid}-${++_seq}`,
    onClose,
    page: opts.page === true,
    isOpen: true,
    close() {
      if (!_remove(layer)) return false;
      _call(layer, 'close');
      return true;
    },
    release() {
      return _remove(layer);
    },
  };
  _stack.push(layer);
  _schedule();
  return layer;
}

/** Couche de sous-vue de page — cf. openLayer(onClose, { page: true }). */
export function openPageLayer(onClose) {
  return openLayer(onClose, { page: true });
}

/**
 * Ferme la couche du dessus comme le ferait « retour » (onClose('back')).
 * @returns {boolean} false s'il n'y avait aucune couche
 */
export function closeTopLayer() {
  const layer = _stack[_stack.length - 1];
  if (!layer) return false;
  _remove(layer);
  _call(layer, 'back');
  return true;
}

/** @returns {number} nombre de couches ouvertes */
export function layerCount() {
  return _stack.length;
}

/** Abandonne les couches de page sans appeler leur onClose. */
export function dropPageLayers() {
  for (let i = _stack.length - 1; i >= 0; i--) {
    if (_stack[i].page) {
      _stack[i].isOpen = false;
      _stack.splice(i, 1);
      _schedule();
    }
  }
}

/**
 * Exécute fn dès que l'historique est stable (synchrone s'il l'est déjà).
 * @param {Function} fn
 */
export function afterBackSettled(fn) {
  _waiters.push(fn);
  _flush(); // stable : exécuté tout de suite, dans l'ordre des demandes
}
