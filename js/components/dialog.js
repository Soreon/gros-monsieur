// =============================================================================
// js/components/dialog.js — Dialogues de l'appli (remplacent alert / confirm)
// =============================================================================
//
// Trois dialogues bâtis sur openModal, qui renvoient une promesse :
//
//   const ok = await confirmDialog({
//     title: t('history.delete_confirm'),          // obligatoire
//     message: t('history.delete_confirm_sub'),    // facultatif
//     confirmLabel: t('action.delete'),            // défaut : t('action.confirm')
//     cancelLabel: t('action.cancel'),             // défaut : t('action.cancel')
//     danger: true,                                // bouton de confirmation rouge
//   });                                            // → true | false
//
//   await alertDialog({ title, message, okLabel });   // → undefined
//
//   const choix = await choiceDialog({
//     title, message,
//     choices: [
//       { value: 'keep',   label: 'Conserver', icon: 'fa-solid fa-check' },
//       { value: 'remove', label: 'Retirer',   icon: 'fa-solid fa-trash', danger: true },
//     ],
//     cancelLabel,                                 // défaut : t('action.cancel')
//   });                                            // → value | null
//
// Garanties :
// - La promesse se résout TOUJOURS, quelle que soit la façon dont le dialogue
//   disparaît : bouton, clic sur le fond, Échap, bouton retour, closeModal()
//   appelé par un autre code, ou remplacement à chaud par une autre modale
//   (crochet onReplace de modal.js). Sans choix : false (confirm), undefined
//   (alert), null (choice).
// - title, message et label sont du TEXTE : ils sont échappés ici, l'appelant
//   passe la chaîne brute (un nom d'exercice, err.message…). Les retours à la
//   ligne (\n) du message sont respectés.
// - `icon` est une liste de classes Font Awesome ; l'icône doit faire partie
//   du sous-ensemble embarqué (tools/subset-fontawesome.mjs).
//
// Limite à connaître : il n'y a qu'un seul #modal-overlay. Ouvrir un dialogue
// par-dessus une modale ouverte la REMPLACE (son onClose n'est pas appelé,
// son contenu est perdu). Depuis un formulaire en modale, préférer un message
// dans la modale ou showToast().
//
// Styles : .dialog* dans css/components.css.

import { t } from '../i18n.js';
import { escapeHtml } from '../utils/helpers.js';
import { openModal, closeModal } from './modal.js';

/** Compteur pour des id uniques (aria-labelledby). */
let _seq = 0;

function _header(id, title, message) {
  return `
    ${title ? `<h2 class="dialog__title" id="${id}-title">${escapeHtml(title)}</h2>` : ''}
    ${message ? `<p class="dialog__message" id="${id}-message">${escapeHtml(message)}</p>` : ''}`;
}

function _wrap(id, title, message, body, extraClass = '') {
  return `
    <div class="modal dialog${extraClass}" role="alertdialog" aria-modal="true"
         ${title ? `aria-labelledby="${id}-title"` : ''}
         ${message ? `aria-describedby="${id}-message"` : ''}>
      ${_header(id, title, message)}
      ${body}
    </div>`;
}

/**
 * Ouvre le dialogue et renvoie la promesse de son résultat.
 * @param {string} html
 * @param {*} fallback - résultat si le dialogue disparaît sans choix
 * @param {(btn: HTMLElement) => *} pick - résultat pour un bouton [data-dialog] cliqué
 */
function _run(html, fallback, pick) {
  return new Promise((resolve) => {
    let result = fallback;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve(result);
    };

    const { el } = openModal(html, {
      onClick: (e) => {
        const btn = e.target.closest('[data-dialog]');
        if (!btn) return;
        result = pick(btn);
        closeModal(); // → onClose → finish
      },
      onClose: finish,
      onReplace: finish,
    });

    if (!el) {
      finish(); // pas d'overlay dans la page : on ne laisse pas l'appelant en attente
      return;
    }

    // Focus sur le bouton par défaut : Entrée valide au clavier, et un champ
    // de saisie resté actif derrière perd le focus (le clavier virtuel se ferme).
    el.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
  });
}

/**
 * Demande une confirmation.
 * @param {object}  opts
 * @param {string}  opts.title
 * @param {string}  [opts.message]
 * @param {string}  [opts.confirmLabel] - défaut : t('action.confirm')
 * @param {string}  [opts.cancelLabel]  - défaut : t('action.cancel')
 * @param {boolean} [opts.danger=false] - action destructrice : bouton rouge,
 *   et c'est « Annuler » qui reçoit le focus
 * @returns {Promise<boolean>} true si confirmé
 */
export function confirmDialog({ title, message, confirmLabel, cancelLabel, danger = false } = {}) {
  const id = `dialog-${++_seq}`;
  const html = _wrap(id, title, message, `
    <div class="dialog__actions">
      <button type="button" class="btn dialog__btn dialog__btn--cancel" data-dialog="cancel"
              ${danger ? 'data-autofocus' : ''}>
        ${escapeHtml(cancelLabel ?? t('action.cancel'))}
      </button>
      <button type="button" class="btn ${danger ? 'btn--danger' : 'btn--primary'} dialog__btn" data-dialog="confirm"
              ${danger ? '' : 'data-autofocus'}>
        ${escapeHtml(confirmLabel ?? t('action.confirm'))}
      </button>
    </div>`);
  return _run(html, false, (btn) => btn.dataset.dialog === 'confirm');
}

/**
 * Affiche un message à acquitter.
 * @param {object} opts
 * @param {string} opts.title
 * @param {string} [opts.message]
 * @param {string} [opts.okLabel] - défaut : t('action.ok')
 * @returns {Promise<void>}
 */
export function alertDialog({ title, message, okLabel } = {}) {
  const id = `dialog-${++_seq}`;
  const html = _wrap(id, title, message, `
    <div class="dialog__actions">
      <button type="button" class="btn btn--primary dialog__btn" data-dialog="ok" data-autofocus>
        ${escapeHtml(okLabel ?? t('action.ok'))}
      </button>
    </div>`);
  return _run(html, undefined, () => undefined);
}

/**
 * Propose plusieurs choix (feuille d'actions).
 * @param {object} opts
 * @param {string} [opts.title]
 * @param {string} [opts.message]
 * @param {Array<{ value: *, label: string, icon?: string, danger?: boolean }>} opts.choices
 * @param {string} [opts.cancelLabel] - défaut : t('action.cancel')
 * @returns {Promise<*|null>} la `value` du choix, ou null si fermé sans choisir
 */
export function choiceDialog({ title, message, choices = [], cancelLabel } = {}) {
  const id = `dialog-${++_seq}`;
  const items = choices.map((c, i) => `
    <button type="button" class="dialog__choice${c.danger ? ' dialog__choice--danger' : ''}"
            data-dialog="choice" data-index="${i}">
      ${c.icon ? `<i class="${escapeHtml(c.icon)} dialog__choice-icon" aria-hidden="true"></i>` : ''}
      <span class="dialog__choice-label">${escapeHtml(c.label)}</span>
    </button>`).join('');

  const html = _wrap(id, title, message, `
    <div class="dialog__choices">${items}</div>
    <div class="dialog__actions">
      <button type="button" class="btn dialog__btn dialog__btn--cancel" data-dialog="cancel">
        ${escapeHtml(cancelLabel ?? t('action.cancel'))}
      </button>
    </div>`, ' dialog--choices');

  return _run(html, null, (btn) => {
    if (btn.dataset.dialog !== 'choice') return null;
    const choice = choices[Number(btn.dataset.index)];
    return choice ? choice.value : null;
  });
}
