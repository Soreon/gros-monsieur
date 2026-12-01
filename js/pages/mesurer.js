// =============================================================================
// js/pages/mesurer.js — Page Mesurer
// =============================================================================
//
// Deux vues dans le même conteneur :
//   'tabs'    — grille des types de mesure (Général / Partie du corps), avec
//               la dernière valeur de chacun ;
//   'history' — historique d'un type : graphique et liste des mesures (date,
//               et heure de saisie quand la mesure a été notée le jour même).
//               Sous-vue : elle ouvre une couche de js/back.js, « retour » la
//               referme.
//
// Ajout et modification passent par la même modale (_showEntryModal) ; un tap
// sur une mesure de l'historique l'ouvre en modification, avec la suppression.
//
// Les dates sont des jours du calendrier LOCAL (toDateInputValue /
// fromDateInputValue) : passer par l'ISO/UTC décale d'un jour juste après
// minuit.

import { t, getLocale } from '../i18n.js';
import {
  uid,
  formatDateShort,
  formatNumber,
  isSameDay,
  toDateInputValue,
  fromDateInputValue,
  escapeHtml,
} from '../utils/helpers.js';
import { lineChart } from '../utils/chart.js';
import {
  dbGetAllMeasurements,
  dbPutMeasurement,
  dbDelete,
} from '../db.js';
import { openPageLayer } from '../back.js';
import { animateViewIn } from '../utils/view-anim.js';
import { openModal, closeModal } from '../components/modal.js';
import { confirmDialog } from '../components/dialog.js';
import { showToast } from '../components/toast.js';

// ---------------------------------------------------------------------------
// Types de mesure
// ---------------------------------------------------------------------------

const GENERAL_TYPES = [
  { key: 'weight',   unit: 'kg',   icon: 'fa-solid fa-weight-scale' },
  { key: 'body_fat', unit: '%',    icon: 'fa-solid fa-droplet' },
  { key: 'calories', unit: 'kcal', icon: 'fa-solid fa-fire' },
];

const BODY_TYPES = [
  { key: 'neck',          unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'shoulders',     unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'chest',         unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'bicep_left',    unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'bicep_right',   unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'forearm_left',  unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'forearm_right', unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'upper_abs',     unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'waist',         unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'lower_abs',     unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'hips',          unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'thigh_left',    unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'thigh_right',   unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'calf_left',     unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
  { key: 'calf_right',    unit: 'cm', icon: 'fa-solid fa-ruler-horizontal' },
];

/** Unité enregistrée → suffixe de la clé de traduction `unit.*`. */
const UNIT_KEYS = { kg: 'kg', '%': 'pct', kcal: 'kcal', cm: 'cm' };

/** Libellé traduit d'une unité (l'unité brute si elle est inconnue). */
function unitLabel(unit) {
  return UNIT_KEYS[unit] ? t('unit.' + UNIT_KEYS[unit]) : String(unit ?? '');
}

/**
 * Heure à laquelle une mesure a été notée (« 07:42 »), ou '' si on ne la
 * connaît pas. Une mesure porte un JOUR (`date`, minuit local) et l'instant de
 * sa saisie (`createdAt`) : l'heure n'a de sens que si elle a été saisie le
 * jour qu'elle décrit — une mesure antidatée n'en a pas. Un `createdAt` égal à
 * `date` (enregistrement importé ou ancien, où l'un a été copié sur l'autre)
 * ne dit rien non plus de l'heure.
 */
function entryTimeLabel(entry) {
  if (!Number.isFinite(entry?.createdAt) || entry.createdAt === entry.date) return '';
  if (!isSameDay(entry.createdAt, entry.date)) return '';
  return new Date(entry.createdAt).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
}

/**
 * Écart entre deux valeurs, arrondi au centième : 82,3 − 82 donne
 * 0,29999999999999716 en virgule flottante.
 */
function roundedDelta(value, previous) {
  return Math.round((Number(value) - Number(previous)) * 100) / 100;
}

// =============================================================================
// Page
// =============================================================================

export default class MesurerPage {
  constructor(container) {
    this.container = container;

    this._view         = 'tabs';      // 'tabs' | 'history'
    this._activeTab    = 'general';   // 'general' | 'body_parts'
    this._selectedType = null;        // type affiché dans la vue 'history'
    this._measurements = [];
    this._destroyed    = false;

    this._historyLayer = null;        // couche « retour » de l'historique
    this._tabsScroll   = 0;           // défilement de la grille, retrouvé au retour
    this._saving       = false;
  }

  // ---------------------------------------------------------------------------
  // API publique (routeur)
  // ---------------------------------------------------------------------------

  async render() {
    await this._loadMeasurements();
    this._render();
  }

  /**
   * Fin d'une séance : rien de ce qui est affiché ici n'en dépend. Défini pour
   * que le routeur ne recrée pas la page (l'historique ouvert serait perdu).
   */
  onSessionComplete() {}

  destroy() {
    this._destroyed = true;
  }

  // ---------------------------------------------------------------------------
  // Données
  // ---------------------------------------------------------------------------

  async _loadMeasurements() {
    this._measurements = await dbGetAllMeasurements();
  }

  /** Mesures d'un type, de la plus récente à la plus ancienne. */
  _entriesForType(typeKey) {
    return this._measurements
      .filter(m => m.type === typeKey)
      .sort((a, b) => (b.date - a.date) || ((b.createdAt || 0) - (a.createdAt || 0)));
  }

  _typeDef(typeKey) {
    return (
      GENERAL_TYPES.find(def => def.key === typeKey) ||
      BODY_TYPES.find(def => def.key === typeKey)
    );
  }

  /** « 82,5 kg » */
  _valueLabel(entry, typeDef) {
    return `${formatNumber(entry.value)} ${unitLabel(typeDef?.unit ?? entry.unit)}`;
  }

  /** Pastille « +0,5 » / « -1,2 » d'une mesure par rapport à la précédente ('' si égales). */
  _deltaHtml(entry, previous, className) {
    if (!previous) return '';
    const delta = roundedDelta(entry.value, previous.value);
    if (delta === 0) return '';
    const up    = delta > 0;
    const label = t(up ? 'measure.delta_up' : 'measure.delta_down', { v: formatNumber(Math.abs(delta)) });
    return `<span class="${className} measure-card__delta--${up ? 'up' : 'down'}">${escapeHtml(label)}</span>`;
  }

  // ---------------------------------------------------------------------------
  // Aiguillage des vues
  // ---------------------------------------------------------------------------

  _render() {
    if (this._view === 'history' && this._selectedType) this._renderHistory();
    else {
      this._view = 'tabs';
      this._renderTabs();
    }
  }

  // ---------------------------------------------------------------------------
  // VUE GRILLE
  // ---------------------------------------------------------------------------

  _renderTabs() {
    const types = this._activeTab === 'general' ? GENERAL_TYPES : BODY_TYPES;

    const tabHtml = (tab, icon, label) => {
      const active = this._activeTab === tab;
      return `
        <button type="button" id="measure-tab-${tab}"
                class="measure-tab${active ? ' measure-tab--active' : ''}"
                data-tab="${tab}" role="tab" aria-selected="${active}" aria-controls="measure-panel">
          <i class="${icon}" aria-hidden="true"></i>
          ${t(label)}
        </button>`;
    };

    this.container.innerHTML = `
      <div class="page">
        <div class="page-header">
          <h1 class="page-title">${t('measure.title')}</h1>
        </div>
        <div class="measure-tabs" role="tablist">
          ${tabHtml('general', 'fa-solid fa-ruler-vertical', 'measure.general')}
          ${tabHtml('body_parts', 'fa-solid fa-ruler-horizontal', 'measure.body_parts')}
        </div>
        <div class="measure-grid" id="measure-panel" role="tabpanel"
             aria-labelledby="measure-tab-${this._activeTab}">
          ${types.map(typeDef => this._metricCardHtml(typeDef)).join('')}
        </div>
      </div>`;

    this._bindTabsEvents();
  }

  /**
   * Carte d'un type : deux boutons CÔTE À CÔTE dans un cadre (pas l'un dans
   * l'autre) — la carte elle-même ouvre l'historique, le « + » ajoute une
   * mesure. Tous deux sont de vrais boutons, donc utilisables au clavier.
   */
  _metricCardHtml(typeDef) {
    const entries  = this._entriesForType(typeDef.key);
    const typeName = t('mtype.' + typeDef.key);

    const valueHtml = entries.length > 0
      ? `<span class="measure-card__value">${escapeHtml(this._valueLabel(entries[0], typeDef))}</span>
         ${this._deltaHtml(entries[0], entries[1], 'measure-card__delta')}`
      : `<span class="measure-card__no-data">${t('measure.no_data')}</span>`;

    return `
      <div class="measure-card" data-type="${escapeHtml(typeDef.key)}">
        <button type="button" class="measure-card__main" data-open-type="${escapeHtml(typeDef.key)}">
          <i class="${escapeHtml(typeDef.icon)} measure-card__icon" aria-hidden="true"></i>
          <span class="measure-card__label">${escapeHtml(typeName)}</span>
          ${valueHtml}
        </button>
        <button type="button" class="measure-card__add-btn" data-add-type="${escapeHtml(typeDef.key)}"
                aria-label="${escapeHtml(t('measure.add_entry_for', { type: typeName }))}">
          <span class="measure-card__add-icon"><i class="fa-solid fa-plus" aria-hidden="true"></i></span>
        </button>
      </div>`;
  }

  _bindTabsEvents() {
    const page = this.container.querySelector('.page');
    if (!page) return;

    page.addEventListener('click', e => {
      const tabBtn = e.target.closest('.measure-tab');
      if (tabBtn) {
        const tab = tabBtn.dataset.tab;
        if (tab && tab !== this._activeTab) {
          this._activeTab = tab;
          this._renderTabs();
          // Le rendu a remplacé le bouton : le focus suit l'onglet choisi (clavier)
          this.container.querySelector('.measure-tab--active')?.focus({ preventScroll: true });
        }
        return;
      }

      const addBtn = e.target.closest('[data-add-type]');
      if (addBtn) {
        this._showEntryModal(addBtn.dataset.addType);
        return;
      }

      const card = e.target.closest('[data-open-type]');
      if (card) this._openHistory(card.dataset.openType);
    });
  }

  // ---------------------------------------------------------------------------
  // VUE HISTORIQUE D'UN TYPE
  // ---------------------------------------------------------------------------

  _openHistory(typeKey) {
    if (!this._typeDef(typeKey)) return;
    this._tabsScroll   = this.container.scrollTop;
    this._selectedType = typeKey;
    this._view         = 'history';
    this._renderHistory();
    this.container.scrollTop = 0;
    animateViewIn(this.container, 'forward');
    // « Retour » (bouton à l'écran ou bouton matériel) → grille
    this._historyLayer = openPageLayer(() => this._showTabs());
  }

  /** Revient à la grille (fermeture de l'historique). */
  _showTabs() {
    const typeKey = this._selectedType;
    this._view         = 'tabs';
    this._selectedType = null;
    this._historyLayer = null;
    this._renderTabs();
    this.container.scrollTop = this._tabsScroll;
    animateViewIn(this.container, 'back');
    // Le focus revient sur la carte d'où l'on venait (clavier)
    this.container.querySelector(`[data-open-type="${typeKey}"]`)?.focus({ preventScroll: true });
  }

  _renderHistory() {
    const typeKey  = this._selectedType;
    const typeDef  = this._typeDef(typeKey);
    const entries  = this._entriesForType(typeKey);
    const typeName = t('mtype.' + typeKey);

    const contentHtml = entries.length === 0
      ? `<div class="empty-state">
           <i class="fa-solid fa-ruler-vertical empty-state__icon" aria-hidden="true"></i>
           <p class="empty-state__title">${t('measure.no_data')}</p>
           <button type="button" class="btn btn--primary measure-history__empty-add" data-add-type="${escapeHtml(typeKey)}">
             <i class="fa-solid fa-plus" aria-hidden="true"></i>
             ${t('measure.add_entry')}
           </button>
         </div>`
      : `${this._historyChartHtml(entries, typeDef)}
         <div class="measure-history__list">
           ${entries.map((entry, idx) => this._historyEntryHtml(entry, entries[idx + 1], typeDef)).join('')}
         </div>`;

    this.container.innerHTML = `
      <div class="page">
        <div class="measure-history__header">
          <button type="button" class="icon-btn" id="measure-back-btn" aria-label="${escapeHtml(t('action.back'))}">
            <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
          </button>
          <h1 class="measure-history__title">${escapeHtml(typeName)}</h1>
          <button type="button" class="icon-btn" id="measure-history-add-btn" data-add-type="${escapeHtml(typeKey)}"
                  aria-label="${escapeHtml(t('measure.add_entry_for', { type: typeName }))}">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
          </button>
        </div>
        <div class="measure-history">
          ${contentHtml}
        </div>
      </div>`;

    this._bindHistoryEvents();
  }

  /** Graphique de progression au-dessus de la liste ('' sous deux mesures). */
  _historyChartHtml(entries, typeDef) {
    if (entries.length < 2) return '';

    const points = entries
      .map(e => ({ x: e.date, y: Number(e.value) }))
      .reverse(); // ordre chronologique

    const unit = unitLabel(typeDef ? typeDef.unit : entries[0].unit);
    const svg  = lineChart(points, {
      ariaLabel:   t('chart.progress_aria'),
      formatValue: v => `${formatNumber(v)}${unit ? ' ' + unit : ''}`,
    });
    if (!svg) return '';

    return `<div class="measure-history__chart">${svg}</div>`;
  }

  /**
   * Ligne d'une mesure : un bouton, le tap ouvre sa modification.
   * @param {object} entry
   * @param {object|undefined} previous - mesure précédente (plus ancienne)
   * @param {object|undefined} typeDef
   */
  _historyEntryHtml(entry, previous, typeDef) {
    const dateStr  = formatDateShort(entry.date);
    const timeStr  = entryTimeLabel(entry);
    const valueStr = this._valueLabel(entry, typeDef);

    return `
      <button type="button" class="measure-entry" data-entry-id="${escapeHtml(entry.id)}"
              aria-label="${escapeHtml(t('measure.edit_entry_aria', { date: dateStr, value: valueStr }))}">
        <span class="measure-entry__when">
          <span class="measure-entry__date">${escapeHtml(dateStr)}</span>
          ${timeStr ? `<span class="measure-entry__time">${escapeHtml(timeStr)}</span>` : ''}
        </span>
        <span class="measure-entry__right">
          <span class="measure-entry__value">${escapeHtml(valueStr)}</span>
          ${this._deltaHtml(entry, previous, 'measure-entry__delta')}
        </span>
        <i class="fa-solid fa-pen measure-entry__edit" aria-hidden="true"></i>
      </button>`;
  }

  _bindHistoryEvents() {
    const page = this.container.querySelector('.page');
    if (!page) return;

    page.addEventListener('click', e => {
      if (e.target.closest('#measure-back-btn')) {
        // Un seul chemin de fermeture : celui de la couche (→ _showTabs)
        this._historyLayer?.close();
        return;
      }

      const addBtn = e.target.closest('[data-add-type]');
      if (addBtn) {
        this._showEntryModal(addBtn.dataset.addType);
        return;
      }

      const row = e.target.closest('.measure-entry');
      if (row) {
        const entry = this._measurements.find(m => m.id === row.dataset.entryId);
        if (entry) this._showEntryModal(entry.type, entry);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // MODALE D'AJOUT / DE MODIFICATION
  // ---------------------------------------------------------------------------

  /**
   * @param {string} typeKey
   * @param {object|null} [entry] - mesure à modifier ; null : nouvelle mesure
   * @param {{ value: string, date: string }|null} [typed] - saisie à remettre
   *   dans les champs (retour d'une suppression annulée)
   */
  _showEntryModal(typeKey, entry = null, typed = null) {
    const typeDef = this._typeDef(typeKey);
    if (!typeDef) return;

    const typeName = t('mtype.' + typeKey);
    const today    = toDateInputValue();
    const valueStr = typed?.value ?? (entry ? String(entry.value) : '');
    const dateStr  = typed?.date ?? toDateInputValue(entry ? entry.date : Date.now());
    const title    = t(entry ? 'measure.edit_entry' : 'measure.add_entry');

    const deleteHtml = entry
      ? `<button type="button" class="btn btn--danger measure-modal__delete" id="measure-modal-delete">
           <i class="fa-solid fa-trash" aria-hidden="true"></i>
           ${t('action.delete')}
         </button>`
      : '';

    const { el } = openModal(`
      <div class="modal measure-modal" role="dialog" aria-modal="true" aria-labelledby="measure-modal-title">
        <form id="measure-form" novalidate>
          <h2 class="modal__title" id="measure-modal-title">
            ${escapeHtml(title)} — ${escapeHtml(typeName)}
          </h2>
          <div class="measure-modal__field">
            <label class="measure-modal__label" for="measure-value-input">
              ${escapeHtml(typeName)} (${escapeHtml(unitLabel(typeDef.unit))})
            </label>
            <input class="form-input" id="measure-value-input" type="number" inputmode="decimal"
                   min="0" step="any" placeholder="0" autocomplete="off"
                   value="${escapeHtml(valueStr)}" aria-describedby="measure-modal-error">
          </div>
          <div class="measure-modal__field">
            <label class="measure-modal__label" for="measure-date-input">${t('measure.date')}</label>
            <input class="form-input" id="measure-date-input" type="date"
                   value="${escapeHtml(dateStr)}" max="${escapeHtml(today)}" aria-describedby="measure-modal-error">
          </div>
          <p class="measure-modal__error" id="measure-modal-error" role="alert" hidden></p>
          <div class="measure-modal__footer">
            ${deleteHtml}
            <button type="button" class="btn btn--ghost" id="measure-modal-cancel">
              ${t('action.cancel')}
            </button>
            <button type="submit" class="btn btn--primary" id="measure-modal-save">
              ${t('action.save')}
            </button>
          </div>
        </form>
      </div>`, {
      onClick: (e) => {
        if (e.target.closest('#measure-modal-cancel')) {
          closeModal();
        } else if (entry && e.target.closest('#measure-modal-delete')) {
          this._confirmDeleteEntry(entry, {
            value: el.querySelector('#measure-value-input').value,
            date:  el.querySelector('#measure-date-input').value,
          });
        }
      },
    });
    if (!el) return;

    const form       = el.querySelector('#measure-form');
    const valueInput = el.querySelector('#measure-value-input');
    const dateInput  = el.querySelector('#measure-date-input');
    const errorEl    = el.querySelector('#measure-modal-error');

    const fail = (message, field) => {
      errorEl.textContent = message;
      errorEl.hidden = false;
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    };

    // « Enregistrer » ou Entrée dans un champ
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this._saving) return;

      valueInput.removeAttribute('aria-invalid');
      dateInput.removeAttribute('aria-invalid');

      const raw   = valueInput.value.trim();
      const value = Number(raw);
      // badInput : texte que le champ numérique n'a pas su lire (sa valeur est alors vide)
      if (raw === '' || valueInput.validity.badInput || !Number.isFinite(value) || value <= 0) {
        fail(t('measure.error_value'), valueInput);
        return;
      }

      const day = fromDateInputValue(dateInput.value);
      if (day === null) {
        fail(t('measure.error_date'), dateInput);
        return;
      }
      if (dateInput.value > toDateInputValue()) {
        fail(t('measure.error_date_future'), dateInput);
        return;
      }

      const record = entry
        ? {
            ...entry,
            value,
            // Jour inchangé : on garde l'horodatage d'origine
            date: dateInput.value === toDateInputValue(entry.date) ? entry.date : day,
          }
        : {
            id:        uid(),
            type:      typeKey,
            value,
            unit:      typeDef.unit,
            date:      day,
            createdAt: Date.now(),
          };

      this._saving = true;
      try {
        await dbPutMeasurement(record);
        await this._loadMeasurements();
      } catch (err) {
        console.error('[Mesurer] Enregistrement impossible :', err);
        errorEl.textContent = t('state.error');
        errorEl.hidden = false;
        return;
      } finally {
        this._saving = false;
      }
      closeModal();
      if (!this._destroyed) this._render();
    });

    // Saisie directe : le clavier s'ouvre sur la valeur
    setTimeout(() => {
      if (!valueInput.isConnected) return;
      valueInput.focus();
      if (entry) valueInput.select();
    }, 50);
  }

  // ---------------------------------------------------------------------------
  // SUPPRESSION
  // ---------------------------------------------------------------------------

  /**
   * Confirme puis supprime une mesure. Le dialogue remplace la modale de
   * modification (un seul fond de modale) : si l'on annule, elle est rouverte
   * avec ce qui y était saisi.
   */
  async _confirmDeleteEntry(entry, typed) {
    const typeDef = this._typeDef(entry.type);
    const ok = await confirmDialog({
      title:        t('measure.delete_confirm'),
      message:      t('measure.delete_confirm_sub', {
        type:  t('mtype.' + entry.type),
        value: this._valueLabel(entry, typeDef),
        date:  formatDateShort(entry.date),
      }),
      confirmLabel: t('action.delete'),
      danger:       true,
    });
    if (this._destroyed) return;

    if (!ok) {
      this._showEntryModal(entry.type, entry, typed);
      return;
    }

    try {
      await dbDelete('measurements', entry.id);
      await this._loadMeasurements();
    } catch (err) {
      console.error('[Mesurer] Suppression impossible :', err);
      showToast(t('state.error'), 'error');
      return;
    }
    if (this._destroyed) return;
    showToast(t('state.deleted'));
    this._render();
  }
}
