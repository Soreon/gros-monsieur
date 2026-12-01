// =============================================================================
// js/components/set-type-menu.js — Menu « type de série » ancré sur un bouton
// =============================================================================
//
// Remplace les deux popups écrits à la main (séance, éditeur de séries d'une
// routine). Chaque entrée n'apparaît que si son action est fournie.
//
// Usage :
//   import { openSetTypeMenu, openTempoEditor } from '../components/set-type-menu.js';
//
//   openSetTypeMenu(bouton, {
//     setNumber: si + 1,               // numéro affiché sur l'entrée « Normale »
//     current: set.type,               // type actuel (entrée cochée), facultatif
//     tempo: set.tempo,                // durées actuelles (entrée « Durées »)
//     onType: (type) => { … },         // 'normal' | 'warmup' | 'drop' | 'failure'
//                                      // | 'positive' | 'negative' | 'isometric' | 'tempo'
//     onTempo: () => { … },            // « Durées : … » (type à durée seulement)
//     rpe: set.rpe,                    // RPE actuel (entrée « RPE »)
//     onRpe: () => { … },              // « Ajouter un RPE » / « RPE : 8 »
//     onAddTimer: () => { … },         // « Ajouter un minuteur » après la série
//     onDelete: () => { … },           // « Supprimer la série »
//   });
//
//   openTempoEditor(bouton, {
//     type: set.type,                  // type à durée (voir set-fields.js)
//     tempo: set.tempo,
//     onChange: (tempo) => { … },      // à chaque appui sur − / + : { pos, hold, neg }
//   });
//
// Renvoient { close() }. Un seul menu à la fois : en ouvrir un ferme le précédent.
//
// Le menu se ferme (sans action) au clic/appui à l'extérieur, à Échap, au
// bouton retour ou à la molette ; et après le choix d'une entrée, AVANT
// l'appel de l'action (qui peut donc re-rendre la liste ou ouvrir une
// modale). Échap ne ferme que le menu, pas la modale dessous.
//
// Ce ne sont PAS des modales : l'éditeur de séries d'une routine en est une,
// et il n'y a qu'un #modal-overlay (une modale l'aurait remplacé).
//
// Marquage : .session-type-popup* (css/pages/session.css) + .set-type-menu
// et .tempo-editor (css/components.css : passent au-dessus des modales).

import { t } from '../i18n.js';
import { escapeHtml, formatNumber } from '../utils/helpers.js';
import { openLayer } from '../back.js';
import {
  setTypeAbbr, tempoPhases, isTempoType, normalizeTempo, formatTempo, TEMPO_MAX,
  RPE_VALUES, normalizeRpe,
} from '../utils/set-fields.js';

/** Types de série proposés, dans l'ordre du menu. */
const SET_TYPES = [
  { id: 'normal',    labelKey: 'session.set_type_normal' },
  { id: 'warmup',    labelKey: 'session.set_type_warmup' },
  { id: 'drop',      labelKey: 'session.set_type_drop' },
  { id: 'failure',   labelKey: 'session.set_type_failure' },
  { id: 'positive',  labelKey: 'session.set_type_positive' },
  { id: 'negative',  labelKey: 'session.set_type_negative' },
  { id: 'isometric', labelKey: 'session.set_type_isometric' },
  { id: 'tempo',     labelKey: 'session.set_type_tempo' },
];

/** Libellés des phases (éditeur de durées). */
const PHASE_LABEL_KEYS = { pos: 'tempo.phase_pos', hold: 'tempo.phase_hold', neg: 'tempo.phase_neg' };

/** Fermeture du menu actuellement ouvert (un seul à la fois). */
let _closeCurrent = null;

/**
 * Pose un menu flottant sous (ou au-dessus de) `anchor` et gère sa fermeture.
 * @param {HTMLElement} anchor
 * @param {object} opts
 * @param {string} opts.className
 * @param {string} opts.role
 * @param {string} opts.label - libellé accessible
 * @param {string} opts.html
 * @param {(e: MouseEvent, close: () => void) => void} opts.onClick
 * @param {string} [opts.focus] - sélecteur de l'élément qui reçoit le focus
 * @returns {{ close: () => void }}
 */
function _openPopover(anchor, { className, role, label, html, onClick, focus }) {
  _closeCurrent?.();

  const popup = document.createElement('div');
  popup.className = className;
  popup.setAttribute('role', role);
  popup.setAttribute('aria-label', label);
  popup.innerHTML = html;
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

  popup.addEventListener('click', (e) => onClick(e, close));

  if (focus) popup.querySelector(focus)?.focus({ preventScroll: true });

  return { close };
}

/**
 * Ouvre le menu sous (ou au-dessus de) `anchor`.
 * @param {HTMLElement} anchor - bouton qui a déclenché l'ouverture
 * @param {object}   [opts]
 * @param {number|string} [opts.setNumber] - numéro de la série (badge de « Normale »)
 * @param {string}   [opts.current] - type actuel de la série
 * @param {object}   [opts.tempo] - durées actuelles (type à durée)
 * @param {(type: string) => void} [opts.onType]
 * @param {() => void} [opts.onTempo] - proposé si `current` est un type à durée
 * @param {() => void} [opts.onAddTimer]
 * @param {() => void} [opts.onDelete]
 * @returns {{ close: () => void }}
 */
export function openSetTypeMenu(anchor, opts = {}) {
  const { setNumber, current, tempo, rpe, onType, onTempo, onRpe, onAddTimer, onDelete } = opts;
  const sections = [];

  if (typeof onType === 'function') {
    sections.push(SET_TYPES.map(tp => {
      const abbr = setTypeAbbr(tp.id)
        || (setNumber !== undefined && setNumber !== null ? String(setNumber) : 'N');
      const isCurrent = tp.id === current;
      return `
        <button type="button" class="session-type-popup__item" role="menuitemradio"
                aria-checked="${isCurrent}" data-menu="type" data-type="${tp.id}">
          <span class="session-type-popup__abbr type-${tp.id}">${escapeHtml(abbr)}</span>
          <span class="set-type-menu__label">${escapeHtml(t(tp.labelKey))}</span>
          ${isCurrent ? '<i class="fa-solid fa-check set-type-menu__check" aria-hidden="true"></i>' : ''}
        </button>`;
    }).join(''));
  }

  if (typeof onTempo === 'function' && isTempoType(current)) {
    sections.push(`
      <button type="button" class="session-type-popup__item" role="menuitem" data-menu="tempo">
        <span class="session-type-popup__abbr session-type-popup__abbr--timer">
          <i class="fa-regular fa-stopwatch fa-lg" aria-hidden="true"></i>
        </span>
        <span class="set-type-menu__label">${escapeHtml(t('session.set_tempo', { v: formatTempo({ type: current, tempo }) }))}</span>
      </button>`);
  }

  if (typeof onRpe === 'function') {
    const value = normalizeRpe(rpe);
    sections.push(`
      <button type="button" class="session-type-popup__item" role="menuitem" data-menu="rpe">
        <span class="session-type-popup__abbr set-type-menu__abbr--rpe">${escapeHtml(t('rpe.abbr'))}</span>
        <span class="set-type-menu__label">${escapeHtml(value === null
          ? t('rpe.add')
          : t('rpe.current', { v: formatNumber(value) }))}</span>
      </button>`);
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

  return _openPopover(anchor, {
    className: 'session-type-popup set-type-menu',
    role: 'menu',
    label: t('session.set_type_menu'),
    html: sections.join('<hr class="session-type-popup__divider">'),
    // Navigation clavier : focus sur le type courant (ou la première entrée)
    focus: current && onType ? '[aria-checked="true"]' : '[data-menu]',
    onClick: (e, close) => {
      const item = e.target.closest('[data-menu]');
      if (!item) return;
      const { menu, type } = item.dataset;
      close(); // avant l'action : elle peut re-rendre la liste ou ouvrir une modale
      if (menu === 'type') onType(type);
      else if (menu === 'tempo') onTempo();
      else if (menu === 'rpe') onRpe();
      else if (menu === 'timer') onAddTimer();
      else if (menu === 'delete') onDelete();
    },
  });
}

/**
 * Choix du RPE d'une série (effort ressenti, 6 à 10 par demi-point) : une
 * grille de valeurs et « Effacer ». Le choix ferme le sélecteur.
 * @param {HTMLElement} anchor
 * @param {object} opts
 * @param {number} [opts.value] - RPE actuel
 * @param {(rpe: number|null) => void} opts.onChange - null : RPE retiré
 * @returns {{ close: () => void }}
 */
export function openRpePicker(anchor, { value, onChange }) {
  const current = normalizeRpe(value);
  const chips = RPE_VALUES.map((v) => `
    <button type="button" class="rpe-picker__value${v === current ? ' rpe-picker__value--on' : ''}"
            data-rpe="${v}" aria-pressed="${v === current}">${escapeHtml(formatNumber(v))}</button>`).join('');
  return _openPopover(anchor, {
    className: 'tempo-editor rpe-picker',
    role: 'group',
    label: t('rpe.title'),
    html: `
      <div class="tempo-editor__title">${escapeHtml(t('rpe.title'))}</div>
      <p class="rpe-picker__hint">${escapeHtml(t('rpe.hint'))}</p>
      <div class="rpe-picker__grid">${chips}</div>
      ${current === null ? '' : `<button type="button" class="btn btn--ghost rpe-picker__clear" data-rpe="">${escapeHtml(t('rpe.clear'))}</button>`}`,
    focus: current === null ? '[data-rpe="8"]' : '.rpe-picker__value--on',
    onClick: (e, close) => {
      const btn = e.target.closest('[data-rpe]');
      if (!btn) return;
      close();
      onChange(btn.dataset.rpe === '' ? null : normalizeRpe(btn.dataset.rpe));
    },
  });
}

/**
 * Réglage des durées d'une série à durée : une ligne − valeur + par phase.
 * Chaque appui s'applique aussitôt (onChange) ; le menu se ferme comme
 * l'autre (appui à l'extérieur, Échap, retour).
 * @param {HTMLElement} anchor
 * @param {object} opts
 * @param {string} opts.type
 * @param {object} [opts.tempo]
 * @param {(tempo: object) => void} opts.onChange
 * @returns {{ close: () => void }|null} null si le type ne porte pas de durée
 */
export function openTempoEditor(anchor, { type, tempo, onChange }) {
  const phases = tempoPhases(type);
  if (phases.length === 0) return null;
  const value = normalizeTempo(type, tempo);

  const rows = phases.map((phase) => {
    const label = t(PHASE_LABEL_KEYS[phase]);
    return `
      <div class="tempo-editor__row" data-phase="${phase}">
        <span class="tempo-editor__label">${escapeHtml(label)}</span>
        <button type="button" class="tempo-editor__step" data-step="-1" data-phase="${phase}"
                aria-label="${escapeHtml(t('tempo.minus_aria', { phase: label }))}">
          <i class="fa-solid fa-minus" aria-hidden="true"></i>
        </button>
        <output class="tempo-editor__value" data-value="${phase}" aria-live="polite"
                aria-label="${escapeHtml(t('tempo.value_aria', { phase: label }))}">${value[phase]}</output>
        <span class="tempo-editor__unit">${escapeHtml(t('set.unit_s'))}</span>
        <button type="button" class="tempo-editor__step" data-step="1" data-phase="${phase}"
                aria-label="${escapeHtml(t('tempo.plus_aria', { phase: label }))}">
          <i class="fa-solid fa-plus" aria-hidden="true"></i>
        </button>
      </div>`;
  }).join('');

  // Une seule phase : au moins 1 s (0 s n'aurait pas de sens) ; le mixte
  // peut se passer d'une phase (pas de maintien, par exemple).
  const min = phases.length === 1 ? 1 : 0;

  return _openPopover(anchor, {
    className: `tempo-editor type-${type}`,
    role: 'group',
    label: t('tempo.title'),
    html: `
      <div class="tempo-editor__title">${escapeHtml(t('tempo.title'))}</div>
      ${rows}
      <button type="button" class="btn btn--primary tempo-editor__done" data-done>${escapeHtml(t('action.ok'))}</button>`,
    focus: '[data-step="1"]',
    onClick: (e, close) => {
      if (e.target.closest('[data-done]')) { close(); return; }
      const btn = e.target.closest('[data-step]');
      if (!btn) return;
      const phase = btn.dataset.phase;
      const next = Math.max(min, Math.min(TEMPO_MAX, value[phase] + Number(btn.dataset.step)));
      if (next === value[phase]) return;
      value[phase] = next;
      const out = btn.closest('.tempo-editor')?.querySelector(`[data-value="${phase}"]`);
      if (out) out.textContent = String(next);
      onChange({ ...value });
    },
  });
}
