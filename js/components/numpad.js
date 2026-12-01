// =============================================================================
// js/components/numpad.js — Clavier numérique de l'appli (saisie des séries)
// =============================================================================
//
// Comme le clavier de Strong : de grosses touches, − / + qui ajustent la
// valeur d'un pas adapté au champ, « Suivant » qui passe au champ d'après,
// et une touche pour masquer. Les champs gardent le focus (le curseur reste
// visible, un clavier physique fonctionne toujours) ; ils portent
// inputmode="none" pour que le clavier du téléphone ne s'ouvre pas.
//
// Usage (écran de séance) :
//   const pad = createNumpad({
//     onNext:  (input) => { … },           // « Suivant » / « OK »
//     onStep:  (input, sign) => { … },     // − (sign = -1) / + (sign = 1)
//     onShow:  (height) => { … },          // le clavier vient de s'ouvrir
//     onHide:  () => { … },
//   });
//   pad.open(input);     // au focus d'un champ de série
//   pad.close();         // à la sortie des champs
//   pad.isOpen()
//   pad.destroy()
//
// Une touche ne prend jamais le focus (pointerdown annulé) : le texte est
// modifié dans le champ (setRangeText), puis un événement `input` est émis,
// comme une frappe — l'écran de séance nettoie et enregistre la valeur dans
// son gestionnaire habituel.
//
// Styles : .numpad* (css/components.css).

import { t, getLocale } from '../i18n.js';
import { escapeHtml } from '../utils/helpers.js';

/** Séparateur décimal de la langue de l'appli (« , » en français). */
function decimalSeparator() {
  return (1.5).toLocaleString(getLocale()).charAt(1) || '.';
}

/**
 * @param {object} opts
 * @param {(input: HTMLInputElement) => void} opts.onNext
 * @param {(input: HTMLInputElement, sign: number) => void} opts.onStep
 * @param {(height: number) => void} [opts.onShow]
 * @param {() => void} [opts.onHide]
 */
export function createNumpad({ onNext, onStep, onShow, onHide }) {
  const sep = decimalSeparator();
  const el = document.createElement('div');
  el.className = 'numpad';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', t('numpad.label'));
  el.hidden = true;

  const key = (k, label, extra = '', aria = '') => `
    <button type="button" class="numpad__key${extra}" data-key="${k}" tabindex="-1"
            ${aria ? `aria-label="${escapeHtml(aria)}"` : ''}>${label}</button>`;
  el.innerHTML = `
    ${key('1', '1')}${key('2', '2')}${key('3', '3')}
    ${key('hide', '<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>', ' numpad__key--action', t('numpad.hide'))}
    ${key('4', '4')}${key('5', '5')}${key('6', '6')}
    ${key('minus', '<i class="fa-solid fa-minus" aria-hidden="true"></i>', ' numpad__key--action', t('numpad.minus'))}
    ${key('7', '7')}${key('8', '8')}${key('9', '9')}
    ${key('plus', '<i class="fa-solid fa-plus" aria-hidden="true"></i>', ' numpad__key--action', t('numpad.plus'))}
    ${key('sep', escapeHtml(sep), ' numpad__key--sep', t('numpad.decimal'))}${key('0', '0')}
    ${key('back', '<i class="fa-solid fa-delete-left" aria-hidden="true"></i>', ' numpad__key--action', t('numpad.backspace'))}
    ${key('next', escapeHtml(t('numpad.next')), ' numpad__key--next')}`;
  document.body.appendChild(el);

  let input = null;

  const emit = () => input?.dispatchEvent(new Event('input', { bubbles: true }));

  /** Remplace la sélection (ou insère au curseur) par `text`, maxlength respecté. */
  const insert = (text) => {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const length = input.value.length - (end - start) + text.length;
    if (input.maxLength > 0 && length > input.maxLength) return;
    input.setRangeText(text, start, end, 'end');
    emit();
  };

  const backspace = () => {
    let start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    if (start === end) start = Math.max(0, start - 1);
    if (start === end) return;
    input.setRangeText('', start, end, 'end');
    emit();
  };

  // Une touche ne doit pas retirer le focus du champ (ni ouvrir de sélection)
  el.addEventListener('pointerdown', (e) => e.preventDefault());
  el.addEventListener('mousedown', (e) => e.preventDefault());

  el.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-key]');
    if (!btn || btn.disabled) return;
    // Champ redessiné entre-temps (série cochée, exercice déplacé…) : on ferme
    if (!input?.isConnected) { api.close(); return; }
    const k = btn.dataset.key;
    if (/^\d$/.test(k)) insert(k);
    else if (k === 'sep') insert(sep);
    else if (k === 'back') backspace();
    else if (k === 'minus') onStep(input, -1);
    else if (k === 'plus') onStep(input, 1);
    else if (k === 'next') onNext(input);
    else if (k === 'hide') input.blur();
  });

  /** Touches selon le champ : pas de décimale pour les répétitions ni une durée. */
  const configure = () => {
    const field = input?.dataset.field;
    el.querySelector('[data-key="sep"]').disabled = field === 'reps' || field === 'duration';
    el.querySelector('[data-key="next"]').textContent =
      t(input?.enterKeyHint === 'done' ? 'numpad.done' : 'numpad.next');
  };

  const api = {
    open(target) {
      input = target;
      configure();
      if (el.hidden) {
        el.hidden = false;
        onShow?.(el.offsetHeight);
      }
    },
    close() {
      input = null;
      if (el.hidden) return;
      el.hidden = true;
      onHide?.();
    },
    isOpen: () => !el.hidden,
    height: () => (el.hidden ? 0 : el.offsetHeight),
    destroy() {
      el.remove();
      input = null;
    },
  };
  return api;
}
