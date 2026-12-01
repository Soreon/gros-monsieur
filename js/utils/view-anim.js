/**
 * view-anim.js — Animation d'entrée d'une sous-vue (détail, éditeur, réglages…).
 *
 * Le routeur anime déjà le changement d'onglet (classes `page--slide-*`).
 * Les sous-vues d'une page, elles, remplacent le contenu sur place : cette
 * fonction leur donne le même glissement, dans le même style (apparition en
 * fondu depuis le côté, 200 ms) :
 *   - 'forward' : on avance (ouvrir un détail) → arrive par la droite ;
 *   - 'back'    : on revient (liste, tableau de bord) → arrive par la gauche.
 *
 * Simple Web Animations API, synchrone : le DOM est déjà à jour quand on
 * l'appelle, rien n'est différé et rien ne rend la page inerte (contrairement
 * à document.startViewTransition, qui fige la page le temps de l'animation et
 * rappelle le rendu en asynchrone). Sans effet si « réduire les animations »
 * est demandé dans le système.
 */

const SHIFT_PX = 28;     // même amplitude que les glissements d'onglet (layout.css)
const DURATION_MS = 200; // même durée (--duration)
const EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)'; // --ease-out

/**
 * @param {Element|null|undefined} root - conteneur de page : la page elle-même
 *   (`.page`) ou un élément qui la contient
 * @param {'forward'|'back'} [direction='forward']
 */
export function animateViewIn(root, direction = 'forward') {
  try {
    const el = root?.classList?.contains('page') ? root : root?.querySelector?.('.page');
    if (!el || typeof el.animate !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dx = direction === 'back' ? -SHIFT_PX : SHIFT_PX;
    el.animate(
      [
        { opacity: 0, transform: `translateX(${dx}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      { duration: DURATION_MS, easing: EASING }
    );
  } catch {
    // Décor : une animation qui échoue ne doit jamais gêner l'affichage.
  }
}
