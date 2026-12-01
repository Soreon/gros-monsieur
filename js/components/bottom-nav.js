/**
 * BottomNav — Barre de navigation basse
 * 5 onglets : Profil | Historique | Entraînement | Exercices | Mesurer
 */

import { t } from '../i18n.js';
import { navigate, getCurrentRoute } from '../router.js';

const NAV_ITEMS = [
  { route: 'profil',       icon: 'fa-solid fa-user',              labelKey: 'nav.profile'   },
  { route: 'historique',   icon: 'fa-solid fa-clock-rotate-left', labelKey: 'nav.history'   },
  { route: 'entrainement', icon: 'fa-solid fa-dumbbell',          labelKey: 'nav.workout', main: true },
  { route: 'exercices',    icon: 'fa-solid fa-list',              labelKey: 'nav.exercises' },
  { route: 'mesurer',      icon: 'fa-solid fa-ruler-vertical',    labelKey: 'nav.measure'   },
];

export class BottomNav {
  constructor(el) {
    this.el = el;

    // Délégation d'événements — liée une seule fois ici : render() peut être
    // rappelé (re-render) sans dupliquer le handler.
    this.el.addEventListener('click', e => {
      const btn = e.target.closest('.bottom-nav__item');
      if (btn?.dataset.route) {
        navigate(btn.dataset.route);
      }
    });
  }

  render() {
    const current = getCurrentRoute();

    this.el.innerHTML = NAV_ITEMS.map(item => {
      const isActive = item.route === current;
      const icon = `<i class="${item.icon} bottom-nav__icon" aria-hidden="true"></i>`;
      // Onglet central : icône posée sur une tuile d'accent, toujours visible
      return `
        <button
          class="bottom-nav__item${item.main ? ' bottom-nav__item--main' : ''}${isActive ? ' active' : ''}"
          data-route="${item.route}"
          aria-label="${t(item.labelKey)}"
          aria-current="${isActive ? 'page' : 'false'}"
          type="button"
        >
          ${item.main ? `<span class="bottom-nav__tile">${icon}</span>` : icon}
          <span class="bottom-nav__label">${t(item.labelKey)}</span>
        </button>`;
    }).join('');
  }
}
