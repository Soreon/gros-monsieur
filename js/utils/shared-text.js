/**
 * shared-text.js — Texte reçu par « Partager vers Gros Monsieur ».
 *
 * Le manifeste déclare une cible de partage (`share_target`, méthode GET) :
 * sur Android, l'appli installée apparaît dans la feuille de partage, et le
 * texte partagé arrive dans l'adresse (`?title=…&text=…&url=…`). Ici on le
 * lit une seule fois au démarrage, on nettoie l'adresse (un rechargement ne
 * doit pas rouvrir le partage) et on le garde pour la page Entraînement, qui
 * l'ouvre dans l'import de routine.
 *
 * Le texte n'est jamais interprété ici : il remplit un champ que
 * l'utilisateur relit et valide.
 */

/**
 * Longueur maximale gardée : un texte de routine tient dans quelques Ko, et
 * une adresse plus longue (~8 Ko) est de toute façon refusée par les serveurs.
 */
const MAX_LENGTH = 8000;

/** Texte en attente d'être repris par la page Entraînement. */
let pending = null;

/**
 * À appeler au démarrage, avant le routeur. Si l'adresse porte un partage :
 * met le texte de côté, retire la requête et pointe sur l'onglet Entraînement.
 * @returns {boolean} true si un texte a été reçu
 */
export function captureSharedText() {
  const params = new URLSearchParams(location.search);
  if (!['title', 'text', 'url'].some((key) => params.has(key))) return false;

  // Certaines applis mettent tout dans `text`, d'autres seulement titre et lien.
  const raw = params.get('text')
    || [params.get('title'), params.get('url')].filter(Boolean).join('\n');
  const text = String(raw ?? '').trim().slice(0, MAX_LENGTH);

  history.replaceState(null, '', location.pathname + '#entrainement');
  if (!text) return false;
  pending = text;
  return true;
}

/**
 * Reprend le texte reçu (une seule fois).
 * @returns {string|null}
 */
export function takeSharedText() {
  const text = pending;
  pending = null;
  return text;
}
