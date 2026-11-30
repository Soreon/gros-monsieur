// =============================================================================
// js/components/set-type-menu.js — Menu « type de série » ancré sur un bouton
// =============================================================================
//
// Remplace les deux popups écrits à la main (séance, éditeur de séries d'une
// routine). Chaque entrée n'apparaît que si son action est fournie.
//
// Usage :
//   import { openSetTypeMenu } from '../components/set-type-menu.js';
//
//   openSetTypeMenu(bouton, {
//     setNumber: si + 1,               // numéro affiché sur l'entrée « Normale »
//     current: set.type,               // type actuel (entrée cochée), facultatif
//     onType: (type) => { … },         // 'normal' | 'warmup' | 'drop' | 'failure'
//     onAddTimer: () => { … },         // « Ajouter un minuteur » après la série
//     onDelete: () => { … },           // « Supprimer la série »
//   });
//
// Renvoie { close() }. Un seul menu à la fois : en ouvrir un ferme le précédent.
//
// Le menu se ferme (sans action) au clic/appui à l'extérieur, à Échap, au
// bouton retour ou à la molette ; et après le choix d'une entrée, AVANT
// l'appel de l'action (qui peut donc re-rendre la liste ou ouvrir une
// modale). Échap ne ferme que le menu, pas la modale dessous.
//
// Marquage : .session-type-popup* (css/pages/session.css) + .set-type-menu
// (css/components.css : passe au-dessus des modales, entrée dangereuse, coche).

import { t } from '../i18n.js';
import { escapeHtml } from '../utils/helpers.js';
import { openLayer } from '../back.js';

/** Types de série proposés, avec l'abréviation du badge. */
const SET_TYPES = [
  { id: 'normal',  labelKey: 'session.set_type_normal',  abbr: null },
  { id: 'warmup',  labelKey: 'session.set_type_warmup',  abbr: 'W' },
  { id: 'drop',    labelKey: 'session.set_type_drop',    abbr: 'D' },
  { id: 'failure', labelKey: 'session.set_type_failure', abbr: 'F' },
];

/** Fermeture du menu actuellement ouvert (un seul à la fois). */
let _closeCurrent = null;

/**
 * Ouvre le menu sous (ou au-dessus de) `anchor`.
 * @param {HTMLElement} anchor - bouton qui a déclenché l'ouverture
 * @param {object}   [opts]
 * @param {number|string} [opts.setNumber] - numéro de la série (badge de « Normale »)
 * @param {string}   [opts.current] - type actuel de la série
 * @param {(type: 'normal'|'warmup'|'drop'|'failure') => void} [opts.onType]
 * @param {() => void} [opts.onAddTimer]
 * @param {() => void} [opts.onDelete]
 * @returns {{ close: () => void }}
 */
export function openSetTypeMenu(anchor, opts = {}) {
  _closeCurrent?.();

  const { setNumber, current, onType, onAddTimer, onDelete } = opts;
  const sections = [];

  if (typeof onType === 'function') {
    sections.push(SET_TYPES.map(tp => {
      const abbr = tp.abbr ?? (setNumber !== undefined && setNumber !== null ? String(setNumber) : 'N');
      const isCurrent = tp.id === current;
      return `
        <button type="button" class="session-type-popup__item" role="menuitemradio"
                aria-checked="${isCurrent}" data-menu="type" data-type="${tp.id}">
          <span class="session-type-popup__abbr">${escapeHtml(abbr)}</span>
          <span class="set-type-menu__label">${escapeHtml(t(tp.labelKey))}</span>
          ${isCurrent ? '<i class="fa-solid fa-check set-type-menu__check" aria-hidden="true"></i>' : ''}
        </button>`;
    }).join(''));
  }

  if (typeof onAddTimer === 'function') {
    sections.push(`
      <button type="button" class="session-type-popup__item" role="menuitem" data-menu="timer">
        <span class="session-type-popup__abbr session-type-popup__abbr--timer">
          <i class="fa-regular fa-stopwatch fa-lg" aria-hidden="true"></i>
        </span>
        <span class="set-type-menu__label">${escapeHtml(t('session.add_timer'))}</span>
      </button>`);
  }

  if (typeof onDelete === 'function') {
    sections.push(`
      <button type="button" class="session-type-popup__item set-type-menu__item--danger" role="menuitem" data-menu="delete">
        <span class="session-type-popup__abbr set-type-menu__abbr--danger">
          <i class="fa-solid fa-trash" aria-hidden="true"></i>
        </span>
        <span class="set-type-menu__label">${escapeHtml(t('session.delete_set'))}</span>
      </button>`);
  }

  const popup = document.createElement('div');
  popup.className = 'session-type-popup set-type-menu';
  popup.setAttribute('role', 'menu');
  popup.setAttribute('aria-label', t('session.set_type_menu'));
  popup.innerHTML = sections.join('<hr class="session-type-popup__divider">');
  document.body.appendChild(popup);

  // ── Position : sous le bouton, au-dessus s'il n'y a pas la place ──────────
  const rect = anchor.getBoundingClientRect();
  const margin = 8;
  const popupH = popup.offsetHeight;
  const popupW = popup.offsetWidth;
  const spaceBelow = window.innerHeight - rect.bottom - margin;
  let top = spaceBelow >= popupH ? rect.bottom + 4 : rect.top - popupH - 4;
  // Ni assez de place dessous ni dessus : collé au bord, toujours entier à l'écran
  top = Math.max(margin, Math.min(top, window.innerHeight - popupH - margin));
  popup.style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - popupW - margin))}px`;
  popup.style.top  = `${top}px`;

  // ── Fermeture ─────────────────────────────────────────────────────────────
  let isOpen = true;
  let layer = null;

  /** Démonte le menu. `fromBack` : la couche est déjà dépilée par back.js. */
  const teardown = (fromBack = false) => {
    if (!isOpen) return;
    isOpen = false;
    if (_closeCurrent === close) _closeCurrent = null;
    document.removeEventListener('pointerdown', onOutside, true);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('wheel', onOutside, true);
    popup.remove();
    if (!fromBack) layer.release();
    // Le focus revient au bouton d'origine s'il existe encore (clavier)
    if (anchor.isConnected && document.activeElement === document.body) {
      anchor.focus?.({ preventScroll: true });
    }
  };
  const close = () => teardown(false);

  const onOutside = (e) => {
    if (!popup.contains(e.target)) close();
  };
  const onKey = (e) => {
    if (e.key !== 'Escape') return;
    // Capté avant la modale éventuelle : Échap ne ferme que le menu.
    e.stopPropagation();
    e.preventDefault();
    close();
  };

  layer = openLayer(() => teardown(true));
  _closeCurrent = close;

  window.addEventListener('keydown', onKey, true);
  // Molette hors du menu : la liste défile sous lui, il n'est plus en face
  // de son bouton. (Pas d'écoute de scroll/resize : la fermeture du clavier
  // virtuel en émet et refermerait le menu à peine ouvert.)
  window.addEventListener('wheel', onOutside, { capture: true, passive: true });
  // Différé : l'appui qui a ouvert le menu ne doit pas le refermer aussitôt.
  setTimeout(() => {
    if (isOpen) document.addEventListener('pointerdown', onOutside, true);
  }, 0);

  popup.addEventListener('click', (e) => {
    const item = e.target.closest('[data-menu]');
    if (!item) return;
    const { menu, type } = item.dataset;
    close(); // avant l'action : elle peut re-rendre la liste ou ouvrir une modale
    if (menu === 'type') onType(type);
    else if (menu === 'timer') onAddTimer();
    else if (menu === 'delete') onDelete();
  });

  // Navigation clavier : focus sur le type courant (ou la première entrée)
  (popup.querySelector('[aria-checked="true"]') ?? popup.querySelector('[data-menu]'))
    ?.focus({ preventScroll: true });

  return { close };
}
