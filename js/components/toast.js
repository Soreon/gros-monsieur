// =============================================================================
// js/components/toast.js — Messages éphémères (#toast-container)
// =============================================================================
//
// Remplace les copies locales de showToast (session.js, historique.js).
//
// Usage :
//   import { showToast } from '../components/toast.js';
//   showToast(t('state.saved'));                       // succès, 3 s
//   showToast(t('history.session_active'), 'error');
//   showToast('Import terminé', 'success', { duration: 6000 });
//
//   showToast(message, type = 'success', opts) → () => void   (fermeture anticipée)
//     type          'success' | 'error' | 'warning' | 'info'
//     opts.duration durée d'affichage en ms (défaut 3000) ; 0 = reste affiché
//                   jusqu'à l'appel de la fonction renvoyée
//
// Le message est du TEXTE (posé via textContent) : pas d'échappement à faire
// par l'appelant, pas de HTML interprété. Un appui sur le message le ferme.
// Styles : .toast, .toast--<type>, .toast__icon, .toast__text, .toast--leaving
// (css/layout.css) : message inversé au-dessus de la barre d'onglets.

const TYPES = ['success', 'error', 'warning', 'info'];

/** Icône de chaque type (sous-ensemble Font Awesome embarqué). */
const ICONS = {
  success: 'fa-solid fa-circle-check',
  error:   'fa-solid fa-circle-exclamation',
  warning: 'fa-solid fa-triangle-exclamation',
  info:    'fa-solid fa-circle-info',
};

/** Durée de l'animation de sortie (.toast--leaving dans layout.css). */
const LEAVE_MS = 200;

/**
 * Affiche un message éphémère.
 * @param {string} message
 * @param {'success'|'error'|'warning'|'info'} [type='success']
 * @param {object} [opts]
 * @param {number} [opts.duration=3000] - ms ; 0 = pas de fermeture automatique
 * @returns {() => void} fonction qui ferme le message tout de suite
 */
export function showToast(message, type = 'success', opts = {}) {
  const container = document.getElementById('toast-container');
  if (!container) return () => {};

  const duration = Number.isFinite(opts.duration) ? opts.duration : 3000;

  const kind = TYPES.includes(type) ? type : 'success';
  const toast = document.createElement('div');
  toast.className = `toast toast--${kind}`;
  // Une erreur doit être annoncée tout de suite par les lecteurs d'écran
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  // Icône du type (le type ne passe pas par la seule couleur), puis le texte
  const icon = document.createElement('i');
  icon.className = `${ICONS[kind]} toast__icon`;
  icon.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.className = 'toast__text';
  text.textContent = String(message ?? '');
  toast.append(icon, text);
  container.appendChild(toast);

  let timer = null;
  let gone = false;
  const dismiss = () => {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    toast.classList.add('toast--leaving');
    setTimeout(() => toast.remove(), LEAVE_MS);
  };

  toast.addEventListener('click', dismiss);
  if (duration > 0) timer = setTimeout(dismiss, duration);

  return dismiss;
}
