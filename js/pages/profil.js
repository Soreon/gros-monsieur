// =============================================================================
// js/pages/profil.js — Profile + Dashboard + Settings page
// Gros Monsieur PWA
// =============================================================================

import { t, tn } from '../i18n.js';
import {
  uid,
  formatDuration,
  formatWeight,
  formatMonthYear,
  groupBy,
  getLast8Weeks,
  startOfWeek,
  isSameDay,
  escapeHtml,
  estimate1RM,
} from '../utils/helpers.js';
import { lineChart } from '../utils/chart.js';
import { getInstallState, requestInstall } from '../install.js';
import {
  dbGetProfile,
  dbSaveProfile,
  dbGetAllSessions,
  dbGetAllMeasurements,
  dbGetAllExercises,
} from '../db.js';
import { setTheme, applyAccent, getAccentPref, supportsSystemAccent } from '../theme.js';
import { exportData, importData } from '../utils/export.js';
import { pickCsvFile, parseStrongCsv, suggestMatches, runImport } from '../utils/strong-import.js';
import { openModal, closeModal } from '../components/modal.js';

// =============================================================================
// Local helpers
// =============================================================================

/** Default profile skeleton (in case initDB hasn't run yet). */
function _defaultProfile() {
  return {
    id: 'singleton',
    name: 'Utilisateur',
    avatarInitials: 'U',
    totalWorkouts: 0,
    theme: 'dark',
    settings: {
      soundEffects: true,
      lockCompletedSets: false,
      confirmDeleteSet: true,
      previousSets: 'same_routine',
      manageIncompleteSets: 'ask',
      availableBars: [
        { name: 'Olympique', weight: 20 },
        { name: 'EZ', weight: 10 },
      ],
      availablePlates: [
        { weight: 25,   count: 4 },
        { weight: 20,   count: 4 },
        { weight: 15,   count: 4 },
        { weight: 10,   count: 4 },
        { weight: 5,    count: 4 },
        { weight: 2.5,  count: 4 },
        { weight: 1.25, count: 4 },
      ],
      restTimer: { simpleTimers: false, defaultSeconds: 90 },
    },
    dashboardWidgets: [{ id: 'weekly_workouts', config: {} }],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/** All available widget definitions. */
const WIDGET_CATALOG = [
  {
    id: 'weekly_workouts',
    icon: 'fa-solid fa-dumbbell',
    titleKey: 'widget.weekly_workouts',
    descKey: 'widget.weekly_workouts_desc',
    needsConfig: false,
  },
  {
    id: 'exercise_progress',
    icon: 'fa-solid fa-chart-line',
    titleKey: 'widget.exercise_progress',
    descKey: 'widget.exercise_progress_desc',
    needsConfig: true,
    configType: 'exercise',
  },
  {
    id: 'weekly_calories',
    icon: 'fa-solid fa-fire',
    titleKey: 'widget.weekly_calories',
    descKey: 'widget.weekly_calories_desc',
    needsConfig: false,
  },
  {
    id: 'daily_macros',
    icon: 'fa-solid fa-apple-whole',
    titleKey: 'widget.daily_macros',
    descKey: 'widget.daily_macros_desc',
    needsConfig: false,
  },
  {
    id: 'measure',
    icon: 'fa-solid fa-ruler-horizontal',
    titleKey: 'widget.measure',
    descKey: 'widget.measure_desc',
    needsConfig: true,
    configType: 'measureType',
  },
];

// Known measurement types — must match the keys recorded by mesurer.js
// (GENERAL_TYPES + BODY_TYPES). Labels come from the 'mtype.*' locale keys.
const MEASURE_TYPES = [
  'weight', 'body_fat', 'calories',
  'neck', 'shoulders', 'chest',
  'bicep_left', 'bicep_right',
  'forearm_left', 'forearm_right',
  'waist', 'hips',
  'thigh_left', 'thigh_right',
  'calf_left', 'calf_right',
];

// Migration of legacy widget configs (old French slugs → mesurer.js keys).
// Ambiguous slugs (tour_de_bras, tour_de_cuisses, tour_de_mollets,
// masse_musculaire) are left as-is: they never had recorded data and
// display a clean "no data" state.
const LEGACY_MEASURE_TYPE_MAP = {
  poids:            'weight',
  masse_grasse:     'body_fat',
  tour_de_taille:   'waist',
  tour_de_poitrine: 'chest',
  tour_de_hanches:  'hips',
};

/** Human label for a measure type: 'mtype.*' locale key, or raw slug fallback. */
function measureTypeLabel(type) {
  const key   = 'mtype.' + type;
  const label = t(key);
  return label === key ? type : label;
}

// =============================================================================
// ProfilPage
// =============================================================================

export default class ProfilPage {
  constructor(container) {
    this.container = container;

    // ── State ──────────────────────────────────────────────
    this._view         = 'dashboard'; // 'dashboard' | 'settings'
    this._profile      = null;
    this._sessions     = [];
    this._measurements = [];
    this._exercises    = [];

    // Settings sub-view
    this._settingsEditingProfile = false;

    // Garde de réentrance de l'import Strong (double-clic sur Importer)
    this._strongImporting = false;

    // Container-level delegated listeners, bound once per instance
    // (in _bindEvents) and removed in destroy()
    this._handlers = {};
  }

  // ===========================================================================
  // Public API
  // ===========================================================================

  async render() {
    const [profile, sessions, measurements, exercises] = await Promise.all([
      dbGetProfile(),
      dbGetAllSessions(),
      dbGetAllMeasurements(),
      dbGetAllExercises(),
    ]);

    this._profile      = profile ?? _defaultProfile();
    this._sessions     = sessions;
    this._measurements = measurements;
    this._exercises    = exercises;

    // Ensure required nested objects exist (defensive)
    if (!this._profile.settings) this._profile.settings = _defaultProfile().settings;
    if (!Array.isArray(this._profile.dashboardWidgets)) this._profile.dashboardWidgets = [];

    this._bindEvents();
    this._render();
  }

  destroy() {
    for (const [event, handler] of Object.entries(this._handlers)) {
      this.container.removeEventListener(event, handler);
    }
    this._handlers = {};

    // Clean up the widget picker / strong mapping modal if still open
    if (document.getElementById('picker-modal-title') ||
        document.getElementById('strong-map-title')) {
      closeModal();
    }
  }

  // ===========================================================================
  // Event binding (once per instance — delegated on the container)
  // ===========================================================================

  _bindEvents() {
    if (this._handlers.click) return; // already bound

    this._handlers.click = (e) => {
      if (this._view === 'settings') {
        this._handleSettingsClick(e);
      } else {
        this._handleDashboardClick(e);
      }
    };
    this._handlers.change = (e) => {
      if (this._view === 'settings') this._handleSettingsChange(e);
    };

    this.container.addEventListener('click',  this._handlers.click);
    this.container.addEventListener('change', this._handlers.change);
  }

  // ===========================================================================
  // Internal routing
  // ===========================================================================

  _render() {
    if (this._view === 'settings') {
      this._renderSettings();
    } else {
      this._view = 'dashboard';
      this._renderDashboard();
    }
  }

  // ===========================================================================
  // DASHBOARD VIEW
  // ===========================================================================

  _renderDashboard() {
    const p       = this._profile;
    const initials = escapeHtml(p.avatarInitials || p.name?.charAt(0).toUpperCase() || '?');
    const name     = escapeHtml(p.name || '');
    const count    = this._sessions.length;
    const countLabel = tn('profile.workouts_count', count);

    const widgetsHtml = this._renderWidgets();

    const emptyDash = p.dashboardWidgets.length === 0
      ? `<div class="dashboard__empty">
           <p class="empty-state__title">${t('profile.no_widgets')}</p>
           <p class="empty-state__text">${t('profile.no_widgets_sub')}</p>
         </div>`
      : '';

    this.container.innerHTML = `
      <div class="page">

        <!-- Page header -->
        <div class="page-header">
          <h1 class="page-title">${t('profile.title')}</h1>
          <div class="page-actions">
            <button class="icon-btn" data-action="open-settings" aria-label="${t('profile.settings')}">
              <i class="fa-solid fa-gear"></i>
            </button>
          </div>
        </div>

        <!-- Profile header card -->
        <div class="profile-header">
          <div class="profile-avatar" aria-hidden="true">${initials}</div>
          <div class="profile-info">
            <p class="profile-name">${name}</p>
            <p class="profile-workouts">
              <i class="fa-solid fa-trophy"></i>
              ${escapeHtml(countLabel)}
            </p>
          </div>
        </div>

        <!-- Dashboard section -->
        <div class="dashboard">
          <div class="dashboard__header">
            <h2 class="dashboard__title">${t('profile.dashboard')}</h2>
            <button class="icon-btn dashboard__add-btn" data-action="add-widget"
                    aria-label="${t('profile.add_widget')}">
              <i class="fa-solid fa-plus"></i>
            </button>
          </div>

          ${emptyDash}

          <div class="dashboard__list">
            ${widgetsHtml}
          </div>
        </div>

      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Widget rendering
  // ---------------------------------------------------------------------------

  _renderWidgets() {
    return this._profile.dashboardWidgets
      .map((widget, index) => this._renderWidget(widget, index))
      .join('');
  }

  _renderWidget(widget, index) {
    const def = WIDGET_CATALOG.find(d => d.id === widget.id);
    if (!def) return '';

    const title  = t(def.titleKey);
    const icon   = def.icon;
    const body   = this._renderWidgetBody(widget, def);

    return `
      <div class="widget-card" data-widget-id="${escapeHtml(widget.id)}">
        <div class="widget-card__header">
          <span class="widget-card__icon"><i class="${escapeHtml(icon)}"></i></span>
          <span class="widget-card__title">${escapeHtml(title)}</span>
          <button class="widget-card__remove icon-btn"
                  data-action="remove-widget"
                  data-widget-index="${index}"
                  aria-label="${t('action.close')}">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div class="widget-card__body">
          ${body}
        </div>
      </div>`;
  }

  _renderWidgetBody(widget, def) {
    switch (widget.id) {
      case 'weekly_workouts':   return this._bodyWeeklyWorkouts();
      case 'exercise_progress': return this._bodyExerciseProgress(widget.config);
      case 'weekly_calories':   return this._bodyWeeklyCalories();
      case 'daily_macros':      return this._bodyDailyMacros();
      case 'measure':           return this._bodyMeasure(widget.config);
      default:                  return `<p class="widget-stat">${t('widget.no_data')}</p>`;
    }
  }

  // ── weekly_workouts ────────────────────────────────────────────────────────

  _bodyWeeklyWorkouts() {
    const weeks        = getLast8Weeks(); // 8 timestamps (monday 00:00)
    const DAY_MS       = 7 * 24 * 60 * 60 * 1000;
    const currentWeekStart = startOfWeek(Date.now());

    // Count sessions per week
    const counts = weeks.map(weekStart => {
      const weekEnd = weekStart + DAY_MS;
      return this._sessions.filter(
        s => s.startTime >= weekStart && s.startTime < weekEnd
      ).length;
    });

    const max = Math.max(...counts, 1); // avoid div by 0

    // Current week count (last element)
    const currentCount = counts[counts.length - 1];
    const currentLabel = tn('widget.workouts_this_week', currentCount);

    const barsHtml = weeks.map((weekStart, i) => {
      const isCurrent = weekStart === currentWeekStart;
      const heightPx  = Math.max(4, Math.round((counts[i] / max) * 56));
      const date      = new Date(weekStart);
      // Label: show day/month (e.g. "03/02")
      const label     = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;

      return `
        <div class="widget-bar${isCurrent ? ' widget-bar--current' : ''}">
          <div class="widget-bar__fill" style="height:${heightPx}px"></div>
          <span class="widget-bar__label">${escapeHtml(label)}</span>
        </div>`;
    }).join('');

    return `
      <div class="widget-bars">${barsHtml}</div>
      <div class="widget-stat">
        <span class="widget-stat__label">${escapeHtml(currentLabel)}</span>
      </div>`;
  }

  // ── exercise_progress ──────────────────────────────────────────────────────

  _bodyExerciseProgress(config) {
    const exerciseId = config?.exerciseId;
    if (!exerciseId) {
      return `
        <div class="widget-stat">
          <span class="widget-stat__label">${t('widget.no_data')}</span>
        </div>`;
    }

    const exercise = this._exercises.find(e => e.id === exerciseId);
    const name     = exercise ? escapeHtml(exercise.name) : escapeHtml(exerciseId);

    // Collect best sets for this exercise across sessions (most recent 3)
    const sessionsWithEx = this._sessions
      .filter(s => Array.isArray(s.exercises) && s.exercises.some(e => e.exerciseId === exerciseId))
      .sort((a, b) => b.startTime - a.startTime)
      .slice(0, 3);

    if (sessionsWithEx.length === 0) {
      return `
        <div class="widget-progress__exercise">${name}</div>
        <div class="widget-stat">
          <span class="widget-stat__label">${t('widget.no_data')}</span>
        </div>`;
    }

    const rowsHtml = sessionsWithEx.map(session => {
      const exEntry  = session.exercises.find(e => e.exerciseId === exerciseId);
      const bestSet  = exEntry?.bestSet;
      const dateStr  = new Date(session.startTime).toLocaleDateString('fr-FR', {
        day: '2-digit', month: '2-digit',
      });
      const bestStr  = bestSet
        ? `${bestSet.weight} kg × ${bestSet.reps}`
        : '—';

      return `
        <div class="widget-progress__best">
          <span>${escapeHtml(dateStr)}</span>
          <span>${escapeHtml(bestStr)}</span>
        </div>`;
    }).join('');

    return `
      <div class="widget-progress__exercise">${name}</div>
      ${rowsHtml}
      ${this._exerciseProgressChart(exerciseId)}`;
  }

  /**
   * Builds the e1RM progression chart for an exercise: max estimated 1RM
   * (Epley) per session, across all sessions containing the exercise
   * (completed non-timer sets only), limited to the 60 most recent points.
   * Returns '' when fewer than 2 sessions have usable data.
   * @param {string} exerciseId
   * @returns {string} HTML (chart wrapper) or ''
   */
  _exerciseProgressChart(exerciseId) {
    const points = this._sessions
      .filter(s => Array.isArray(s.exercises))
      .sort((a, b) => a.startTime - b.startTime)
      .map(session => {
        const exEntry = session.exercises.find(e => e.exerciseId === exerciseId);
        if (!exEntry || !Array.isArray(exEntry.sets)) return null;
        let best = 0;
        for (const set of exEntry.sets) {
          if (!set.completed || set.type === 'timer') continue;
          const e1rm = estimate1RM(set.weight, set.reps);
          if (e1rm > best) best = e1rm;
        }
        return best > 0 ? { x: session.startTime, y: best } : null;
      })
      .filter(Boolean)
      .slice(-60);

    if (points.length < 2) return '';

    const svg = lineChart(points, {
      ariaLabel:   t('chart.progress_aria'),
      formatValue: v => `${v} kg`,
    });
    if (!svg) return '';

    return `<div class="widget-chart">${svg}</div>`;
  }

  // ── weekly_calories ────────────────────────────────────────────────────────

  _bodyWeeklyCalories() {
    const weekStart = startOfWeek(Date.now());
    const total     = this._measurements
      .filter(m => m.type === 'calories' && m.date >= weekStart)
      .reduce((sum, m) => sum + (Number(m.value) || 0), 0);

    return `
      <div class="widget-stat">
        <span class="widget-stat__value">${total.toLocaleString('fr-FR')}</span>
        <span class="widget-stat__unit">kcal</span>
        <span class="widget-stat__label">${t('widget.weekly_calories')}</span>
      </div>`;
  }

  // ── daily_macros ───────────────────────────────────────────────────────────

  _bodyDailyMacros() {
    const now   = Date.now();
    const today = this._measurements
      .filter(m => m.type === 'calories' && isSameDay(m.date, now))
      .reduce((sum, m) => sum + (Number(m.value) || 0), 0);

    return `
      <div class="widget-stat">
        <span class="widget-stat__value">${today.toLocaleString('fr-FR')}</span>
        <span class="widget-stat__unit">kcal</span>
        <span class="widget-stat__label">${t('widget.daily_macros')}</span>
      </div>`;
  }

  // ── measure ────────────────────────────────────────────────────────────────

  _bodyMeasure(config) {
    const rawType = config?.measureType;
    if (!rawType) {
      return `
        <div class="widget-stat">
          <span class="widget-stat__label">${t('widget.no_data')}</span>
        </div>`;
    }

    // Migrate legacy slugs (old widget configs) to mesurer.js keys
    const measureType = LEGACY_MEASURE_TYPE_MAP[rawType] || rawType;
    const label       = measureTypeLabel(measureType);

    const latest = this._measurements
      .filter(m => m.type === measureType)
      .sort((a, b) => b.date - a.date)[0];

    if (!latest) {
      return `
        <div class="widget-stat">
          <span class="widget-stat__label">${escapeHtml(label)}</span>
          <span class="widget-stat__sub">${t('widget.no_data')}</span>
        </div>`;
    }

    return `
      <div class="widget-stat">
        <span class="widget-stat__value">${escapeHtml(String(latest.value))}</span>
        <span class="widget-stat__unit">${escapeHtml(latest.unit || '')}</span>
        <span class="widget-stat__label">${escapeHtml(label)}</span>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Dashboard events (delegated — bound once in _bindEvents)
  // ---------------------------------------------------------------------------

  _handleDashboardClick(e) {
    // Settings button
    if (e.target.closest('[data-action="open-settings"]')) {
      this._view = 'settings';
      this._settingsEditingProfile = false;
      this._render();
      return;
    }

    // Add widget
    if (e.target.closest('[data-action="add-widget"]')) {
      this._openWidgetPicker();
      return;
    }

    // Remove widget (by instance index, not by type id)
    const removeBtn = e.target.closest('[data-action="remove-widget"]');
    if (removeBtn) {
      const index = Number(removeBtn.dataset.widgetIndex);
      if (Number.isInteger(index)) this._removeWidget(index);
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // Widget management
  // ---------------------------------------------------------------------------

  async _removeWidget(index) {
    if (index < 0 || index >= this._profile.dashboardWidgets.length) return;
    this._profile.dashboardWidgets.splice(index, 1);
    await dbSaveProfile(this._profile).catch(console.error);
    this._renderDashboard();
  }

  async _addWidget(widgetId, config = {}) {
    this._profile.dashboardWidgets.push({ id: widgetId, config });
    await dbSaveProfile(this._profile).catch(console.error);
    this._renderDashboard();
  }

  // ---------------------------------------------------------------------------
  // Widget picker modal
  // ---------------------------------------------------------------------------

  _openWidgetPicker() {
    const itemsHtml = WIDGET_CATALOG.map(def => `
      <button class="widget-picker__item" data-widget-def-id="${escapeHtml(def.id)}">
        <span class="widget-picker__item-icon"><i class="${escapeHtml(def.icon)}"></i></span>
        <div style="flex:1;min-width:0;">
          <div class="widget-picker__item-label">${escapeHtml(t(def.titleKey))}</div>
          <div class="widget-picker__item-sub">${escapeHtml(t(def.descKey))}</div>
        </div>
      </button>`).join('');

    // Handler réassignable : l'étape de config remplace la logique de clic
    // sans rouvrir la modale (le contenu est mis à jour en place).
    let onStepClick;

    const { el } = openModal(`
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="picker-modal-title">
        <div class="modal__header">
          <h2 class="modal__title" id="picker-modal-title">${t('profile.add_widget')}</h2>
          <button class="icon-btn" data-action="close-modal" aria-label="${t('action.close')}">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div class="modal__body">
          <div class="widget-picker__list">
            ${itemsHtml}
          </div>
        </div>
      </div>`, {
      // Backdrop → fermeture (dismissible par défaut)
      onClick: (e) => onStepClick(e),
    });

    onStepClick = async (e) => {
      if (e.target.closest('[data-action="close-modal"]')) {
        closeModal();
        return;
      }

      const item = e.target.closest('.widget-picker__item');
      if (!item) return;

      const defId = item.dataset.widgetDefId;
      const def   = WIDGET_CATALOG.find(d => d.id === defId);
      if (!def) return;

      if (def.needsConfig) {
        onStepClick = this._renderWidgetConfigStep(el, def);
      } else {
        closeModal();
        await this._addWidget(defId, {});
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Widget config step (inside the modal after picking a widget)
  // ---------------------------------------------------------------------------

  /**
   * Étape de configuration (choix d'exercice ou de type de mesure) affichée
   * dans la modale déjà ouverte : met à jour le contenu en place et retourne
   * le nouveau handler de clic à utiliser.
   * @param {HTMLElement} el - Élément retourné par openModal (conteneur de la modale)
   * @param {object} def - Définition du widget (WIDGET_CATALOG)
   * @returns {Function} Handler de clic de l'étape config
   */
  _renderWidgetConfigStep(el, def) {
    let listHtml = '';

    if (def.configType === 'exercise') {
      if (this._exercises.length === 0) {
        listHtml = `<p>${t('widget.no_data')}</p>`;
      } else {
        listHtml = this._exercises
          .filter(ex => !ex.isArchived)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(ex => `
            <button class="widget-picker__item" data-config-value="${escapeHtml(ex.id)}">
              ${escapeHtml(ex.name)}
            </button>`).join('');
      }
    } else if (def.configType === 'measureType') {
      // Build list from known types + any used in measurements
      const usedTypes = [...new Set(this._measurements.map(m => m.type))];
      const allTypes  = [...new Set([...MEASURE_TYPES, ...usedTypes])]
        .sort((a, b) => measureTypeLabel(a).localeCompare(measureTypeLabel(b)));

      listHtml = allTypes.map(type => `
        <button class="widget-picker__item" data-config-value="${escapeHtml(type)}">
          ${escapeHtml(measureTypeLabel(type))}
        </button>`).join('');
    }

    el.querySelector('.modal__body').innerHTML = `
      <div class="widget-picker__list">
        ${listHtml}
      </div>`;

    // Update header to reflect the sub-step
    el.querySelector('.modal__title').textContent = t(def.titleKey);

    // Handler de clic de l'étape config (le backdrop reste géré par le composant)
    return async (e) => {
      if (e.target.closest('[data-action="close-modal"]')) {
        closeModal();
        return;
      }

      const item = e.target.closest('.widget-picker__item');
      if (!item) return;

      const value = item.dataset.configValue;
      closeModal();

      const config = def.configType === 'exercise'
        ? { exerciseId: value }
        : { measureType: value };

      await this._addWidget(def.id, config);
    };
  }

  // ===========================================================================
  // SETTINGS VIEW
  // ===========================================================================

  _renderSettings() {
    const p   = this._profile;
    const s   = p.settings;
    const loc = localStorage.getItem('gm-locale') || 'fr';

    this.container.innerHTML = `
      <div class="page">

        <!-- Settings header -->
        <div class="page-header">
          <button class="icon-btn" data-action="settings-back" aria-label="${t('action.back')}">
            <i class="fa-solid fa-chevron-left"></i>
          </button>
          <h1 class="page-title">${t('settings.title')}</h1>
        </div>

        <!-- Section: Profile -->
        <section class="settings-section">
          <h2 class="settings-section__title">${t('settings.profile')}</h2>
          ${this._settingsEditingProfile
            ? this._renderProfileEditForm()
            : this._renderProfileRow()}
        </section>

        <!-- Section: Appearance -->
        <section class="settings-section">
          <h2 class="settings-section__title">${t('settings.appearance')}</h2>

          <!-- Theme -->
          <div class="settings-row">
            <label class="settings-row__label">${t('settings.theme')}</label>
            <div class="settings-row__control">
              <select class="settings-select" data-setting="theme">
                <option value="dark"  ${p.theme === 'dark'  ? 'selected' : ''}>${t('settings.theme_dark')}</option>
                <option value="light" ${p.theme === 'light' ? 'selected' : ''}>${t('settings.theme_light')}</option>
                <option value="auto"  ${p.theme === 'auto'  ? 'selected' : ''}>${t('settings.theme_auto')}</option>
              </select>
            </div>
          </div>

          <!-- Accent color -->
          <div class="settings-row">
            <label class="settings-row__label">${t('settings.accent')}</label>
            <div class="settings-row__control accent-swatches">
              ${this._accentSwatchesHtml()}
            </div>
          </div>

          <!-- Language -->
          <div class="settings-row">
            <label class="settings-row__label">${t('settings.language')}</label>
            <div class="settings-row__control">
              <select class="settings-select" data-setting="language">
                <option value="fr" ${loc === 'fr' ? 'selected' : ''}>Français</option>
                <option value="en" ${loc === 'en' ? 'selected' : ''}>English</option>
              </select>
            </div>
          </div>
        </section>

        <!-- Section: Workout -->
        <section class="settings-section">
          <h2 class="settings-section__title">${t('settings.workout')}</h2>

          <!-- Sound effects -->
          ${this._toggleRow('soundEffects', s.soundEffects, 'settings.sound', 'settings.sound_desc')}

          <!-- Lock completed sets -->
          ${this._toggleRow('lockCompletedSets', s.lockCompletedSets, 'settings.lock_sets')}

          <!-- Confirm delete set -->
          ${this._toggleRow('confirmDeleteSet', s.confirmDeleteSet, 'settings.confirm_delete_set')}

          <!-- Previous sets -->
          <div class="settings-row">
            <label class="settings-row__label">${t('settings.prev_sets')}</label>
            <div class="settings-row__control">
              <select class="settings-select" data-setting="previousSets">
                <option value="same_routine" ${s.previousSets === 'same_routine' ? 'selected' : ''}>
                  ${t('settings.prev_sets_same')}
                </option>
                <option value="any" ${s.previousSets === 'any' ? 'selected' : ''}>
                  ${t('settings.prev_sets_any')}
                </option>
              </select>
            </div>
          </div>

          <!-- Manage incomplete sets -->
          <div class="settings-row">
            <label class="settings-row__label">${t('settings.incomplete_sets')}</label>
            <div class="settings-row__control">
              <select class="settings-select" data-setting="manageIncompleteSets">
                <option value="ask"    ${s.manageIncompleteSets === 'ask'    ? 'selected' : ''}>
                  ${t('settings.incomplete_ask')}
                </option>
                <option value="keep"   ${s.manageIncompleteSets === 'keep'   ? 'selected' : ''}>
                  ${t('settings.incomplete_keep')}
                </option>
                <option value="delete" ${s.manageIncompleteSets === 'delete' ? 'selected' : ''}>
                  ${t('settings.incomplete_delete')}
                </option>
              </select>
            </div>
          </div>
        </section>

        ${getInstallState() !== 'installed' ? `
        <!-- Section: Application -->
        <section class="settings-section">
          <h2 class="settings-section__title">${t('settings.app')}</h2>
          <div class="settings-row">
            <button class="btn btn--ghost" data-action="install-app">
              <i class="fa-solid fa-mobile-screen"></i>
              ${t('settings.install')}
            </button>
          </div>
        </section>` : ''}

        <!-- Section: Data -->
        <section class="settings-section">
          <h2 class="settings-section__title">${t('settings.data')}</h2>

          <div class="settings-row">
            <button class="btn btn--ghost" data-action="export-data">
              <i class="fa-solid fa-file-export"></i>
              ${t('settings.export_data')}
            </button>
          </div>

          <div class="settings-row">
            <button class="btn btn--ghost" data-action="import-data">
              <i class="fa-solid fa-file-import"></i>
              ${t('settings.import_data')}
            </button>
            <p class="settings-row__sub">${t('settings.import_warning')}</p>
          </div>

          <div class="settings-row">
            <button class="btn btn--ghost" data-action="import-strong">
              <i class="fa-solid fa-file-import"></i>
              ${t('settings.strong_import')}
            </button>
            <p class="settings-row__sub">${t('settings.strong_import_hint')}</p>
          </div>
        </section>

      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Profile display row (read-only)
  // ---------------------------------------------------------------------------

  _renderProfileRow() {
    const p = this._profile;
    return `
      <div class="settings-row settings-profile-edit">
        <div class="settings-row__label">
          <div class="profile-avatar profile-avatar--small" aria-hidden="true">
            ${escapeHtml(p.avatarInitials || '?')}
          </div>
          <span>${escapeHtml(p.name || '')}</span>
        </div>
        <div class="settings-row__control">
          <button class="btn btn--ghost" data-action="edit-profile">
            ${t('settings.profile_edit')}
          </button>
        </div>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Profile edit form (inline)
  // ---------------------------------------------------------------------------

  _renderProfileEditForm() {
    const p = this._profile;
    return `
      <div class="form-group">
        <label class="form-label" for="profile-name-input">${t('settings.profile')}</label>
        <input class="form-input" id="profile-name-input" type="text"
               value="${escapeHtml(p.name || '')}"
               placeholder="Votre nom"
               maxlength="40" />
      </div>
      <div class="form-group">
        <label class="form-label" for="profile-initials-input">Initiales</label>
        <input class="form-input" id="profile-initials-input" type="text"
               value="${escapeHtml(p.avatarInitials || '')}"
               placeholder="AB"
               maxlength="3" />
      </div>
      <div class="settings-row" style="gap: 0.5rem; margin-top: 0.75rem;">
        <button class="btn btn--primary" data-action="save-profile">
          ${t('action.save')}
        </button>
        <button class="btn btn--ghost" data-action="cancel-profile-edit">
          ${t('action.back')}
        </button>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Toggle row helper
  // ---------------------------------------------------------------------------

  _toggleRow(settingKey, value, labelKey, subKey = null) {
    const subHtml = subKey
      ? `<span class="settings-row__sub">${t(subKey)}</span>`
      : '';

    return `
      <div class="settings-row">
        <div class="settings-row__label">
          ${t(labelKey)}
          ${subHtml}
        </div>
        <div class="settings-row__control">
          <label class="settings-toggle">
            <input class="settings-toggle__input" type="checkbox"
                   data-setting="${escapeHtml(settingKey)}"
                   ${value ? 'checked' : ''} />
            <span class="settings-toggle__slider"></span>
          </label>
        </div>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Settings events (delegated — bound once in _bindEvents)
  // ---------------------------------------------------------------------------

  /**
   * Pastilles de couleur d'accent : Système (couleur de l'OS via le mot-clé
   * CSS AccentColor, masquée si non supporté), défaut, puis préréglages.
   */
  _accentSwatchesHtml() {
    const current = getAccentPref();
    const swatches = [];
    if (supportsSystemAccent()) {
      swatches.push({ value: 'system', label: t('settings.accent_system'), css: 'AccentColor', icon: '<i class="fa-solid fa-gear"></i>' });
    }
    swatches.push(
      { value: 'default', label: t('settings.accent_default'), css: '#3decec', icon: '' },
      { value: '#7c5cbf', label: t('settings.accent_violet'), css: '#7c5cbf', icon: '' },
      { value: '#3fae62', label: t('settings.accent_green'),  css: '#3fae62', icon: '' },
      { value: '#e8892e', label: t('settings.accent_orange'), css: '#e8892e', icon: '' },
      { value: '#e05585', label: t('settings.accent_pink'),   css: '#e05585', icon: '' },
    );
    return swatches.map(s => `
      <button class="accent-swatch${s.value === current ? ' accent-swatch--active' : ''}"
              data-action="set-accent" data-accent="${s.value}"
              title="${escapeHtml(s.label)}" aria-label="${escapeHtml(s.label)}"
              style="background:${s.css};">${s.icon}</button>`).join('');
  }

  _handleSettingsClick(e) {
    // Accent color swatch
    const swatch = e.target.closest('[data-action="set-accent"]');
    if (swatch) {
      const value = swatch.dataset.accent;
      applyAccent(value);
      this._profile.settings = this._profile.settings || {};
      this._profile.settings.accentColor = value;
      dbSaveProfile(this._profile).catch(console.error);
      this._renderSettings();
      return;
    }

    // Back to dashboard
    if (e.target.closest('[data-action="settings-back"]')) {
      this._view = 'dashboard';
      this._renderDashboard();
      return;
    }

    // Edit profile
    if (e.target.closest('[data-action="edit-profile"]')) {
      this._settingsEditingProfile = true;
      this._renderSettings();
      return;
    }

    // Save profile edits
    if (e.target.closest('[data-action="save-profile"]')) {
      const nameInput     = this.container.querySelector('#profile-name-input');
      const initialsInput = this.container.querySelector('#profile-initials-input');
      const newName       = nameInput?.value.trim() || this._profile.name;
      const newInitials   = initialsInput?.value.trim().toUpperCase().slice(0, 3) ||
                            newName.charAt(0).toUpperCase();

      this._profile.name           = newName;
      this._profile.avatarInitials = newInitials;
      this._profile.updatedAt      = Date.now();
      dbSaveProfile(this._profile).catch(console.error);

      this._settingsEditingProfile = false;
      this._renderSettings();
      return;
    }

    // Cancel profile edit
    if (e.target.closest('[data-action="cancel-profile-edit"]')) {
      this._settingsEditingProfile = false;
      this._renderSettings();
      return;
    }

    // Install the PWA (manual path — bypasses the banner and its cooldown)
    if (e.target.closest('[data-action="install-app"]')) {
      const state = getInstallState();
      if (state === 'available') {
        requestInstall().then(outcome => {
          if (outcome === 'accepted') this._renderSettings();
        });
      } else if (state === 'ios') {
        alert(t('settings.install_hint_ios'));
      } else if (state === 'unavailable') {
        alert(t('settings.install_unavailable'));
      }
      return;
    }

    // Export data
    if (e.target.closest('[data-action="export-data"]')) {
      exportData().catch(err => {
        console.error('[profil] Export error:', err);
        alert(`Erreur lors de l'export : ${err.message}`);
      });
      return;
    }

    // Import data
    if (e.target.closest('[data-action="import-data"]')) {
      importData().then(result => {
        if (result.success) {
          alert(result.message);
          // Reload page data after successful import
          this.render();
        } else if (result.message && result.message !== 'Aucun fichier sélectionné.' && result.message !== "Import annulé par l'utilisateur.") {
          alert(result.message);
        }
      }).catch(err => {
        console.error('[profil] Import error:', err);
        alert(`Erreur lors de l'import : ${err.message}`);
      });
      return;
    }

    // Import Strong (CSV)
    if (e.target.closest('[data-action="import-strong"]')) {
      this._importStrong();
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // Import Strong (CSV)
  // ---------------------------------------------------------------------------

  /**
   * Flux d'import Strong : sélection du fichier CSV → parsing → modale de
   * correspondance des exercices → import atomique → résumé + re-render.
   */
  async _importStrong() {
    let parsed;
    try {
      const text = await pickCsvFile();
      if (text === null) return; // sélection annulée
      parsed = parseStrongCsv(text);
    } catch (err) {
      console.error('[profil] Import Strong :', err);
      alert(err.message);
      return;
    }

    if (parsed.workouts.length === 0) {
      alert(t('strong.done', {
        sessions:   tn('strong.done_sessions', 0),
        exercises:  tn('strong.done_exercises', 0),
        duplicates: tn('strong.done_duplicates', 0),
      }));
      return;
    }

    // Données fraîches pour les suggestions, la déduplication et les PRs
    const [exercises, sessions] = await Promise.all([
      dbGetAllExercises(),
      dbGetAllSessions(),
    ]);

    const suggestions = suggestMatches(parsed.exerciseNames, exercises);
    this._openStrongMappingModal(parsed, exercises, sessions, suggestions);
  }

  /**
   * Modale de correspondance : une ligne par exercice importé (nom + badge
   * « ×N séances ») avec un select (créer l'exercice / exercice existant,
   * suggestion présélectionnée).
   * @param {{workouts: object[], exerciseNames: {name: string, workoutCount: number}[]}} parsed
   * @param {object[]} exercises   - Exercices existants (seed + personnalisés)
   * @param {object[]} sessions    - Sessions existantes
   * @param {Map<string, string|null>} suggestions - nom importé → id suggéré
   */
  _openStrongMappingModal(parsed, exercises, sessions, suggestions) {
    const sorted = exercises
      .filter(ex => ex && ex.id && ex.name)
      .sort((a, b) => a.name.localeCompare(b.name));

    const rowsHtml = parsed.exerciseNames.map((entry, index) => {
      const suggestion  = suggestions.get(entry.name) ?? null;
      const optionsHtml = sorted.map(ex => `
              <option value="${escapeHtml(ex.id)}" ${ex.id === suggestion ? 'selected' : ''}>${escapeHtml(ex.name)}</option>`).join('');

      return `
        <div class="strong-map__row" data-strong-index="${index}">
          <div class="strong-map__info">
            <span class="strong-map__name">${escapeHtml(entry.name)}</span>
            <span class="strong-map__count">${escapeHtml(tn('strong.sessions_count', entry.workoutCount))}</span>
          </div>
          <select class="settings-select strong-map__select" aria-label="${escapeHtml(entry.name)}">
            <option value="create" ${suggestion ? '' : 'selected'}>${t('strong.create_exercise')}</option>
            ${optionsHtml}
          </select>
        </div>`;
    }).join('');

    const { el } = openModal(`
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="strong-map-title">
        <div class="modal__header">
          <h2 class="modal__title" id="strong-map-title">${t('strong.map_title')}</h2>
          <button class="icon-btn" data-action="strong-cancel" aria-label="${t('action.close')}">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <p class="strong-map__sub">${t('strong.map_sub', { sessions: tn('strong.map_sessions', parsed.workouts.length), exercises: tn('strong.map_exercises', parsed.exerciseNames.length) })}</p>
        <div class="strong-map__list">
          ${rowsHtml}
        </div>
        <div class="strong-map__footer">
          <button class="btn btn--ghost" data-action="strong-cancel">${t('action.cancel')}</button>
          <button class="btn btn--primary" data-action="strong-confirm">
            ${tn('strong.import_btn', parsed.workouts.length)}
          </button>
        </div>
      </div>`, {
      dismissible: false,
      onClick: (e) => {
        if (e.target.closest('[data-action="strong-cancel"]')) {
          if (!this._strongImporting) closeModal();
          return;
        }
        if (e.target.closest('[data-action="strong-confirm"]')) {
          this._confirmStrongImport(el, parsed, exercises, sessions);
        }
      },
    });
  }

  /**
   * Confirme l'import : construit la Map de mapping depuis les selects,
   * lance runImport (bouton désactivé + état de chargement pendant l'import),
   * puis affiche le résumé et rafraîchit la page.
   * @param {HTMLElement} el - Élément retourné par openModal
   */
  async _confirmStrongImport(el, parsed, exercises, sessions) {
    if (this._strongImporting) return;
    this._strongImporting = true;

    // Correspondances choisies dans les selects (nom importé → id | 'create')
    const mapping = new Map();
    el.querySelectorAll('.strong-map__row').forEach(row => {
      const entry  = parsed.exerciseNames[Number(row.dataset.strongIndex)];
      const select = row.querySelector('.strong-map__select');
      if (entry && select) mapping.set(entry.name, select.value);
    });

    const confirmBtn = el.querySelector('[data-action="strong-confirm"]');
    const cancelBtns = el.querySelectorAll('[data-action="strong-cancel"]');
    if (confirmBtn) {
      confirmBtn.disabled    = true;
      confirmBtn.textContent = t('state.loading');
    }
    cancelBtns.forEach(btn => { btn.disabled = true; });

    try {
      const result = await runImport({
        workouts:          parsed.workouts,
        mapping,
        existingSessions:  sessions,
        existingExercises: exercises,
      });

      this._strongImporting = false;
      closeModal();
      alert(t('strong.done', {
        sessions:   tn('strong.done_sessions', result.imported),
        exercises:  tn('strong.done_exercises', result.createdExercises),
        duplicates: tn('strong.done_duplicates', result.skipped),
      }));
      this.render();
    } catch (err) {
      console.error('[profil] Import Strong :', err);
      this._strongImporting = false;
      // Transaction atomique : rien n'a été écrit — la modale redevient utilisable
      if (confirmBtn) {
        confirmBtn.disabled    = false;
        confirmBtn.textContent = tn('strong.import_btn', parsed.workouts.length);
      }
      cancelBtns.forEach(btn => { btn.disabled = false; });
      alert(`Erreur lors de l'import : ${err.message}`);
    }
  }

  _handleSettingsChange(e) {
    const target      = e.target;
    const settingKey  = target.dataset.setting;
    if (!settingKey) return;

    // ── Theme ──────────────────────────────────────────────
    if (settingKey === 'theme') {
      const value = target.value; // 'dark' | 'light' | 'auto'
      this._profile.theme       = value;
      this._profile.updatedAt   = Date.now();
      setTheme(value);
      dbSaveProfile(this._profile).catch(console.error);
      return;
    }

    // ── Language ───────────────────────────────────────────
    if (settingKey === 'language') {
      const lang = target.value;
      localStorage.setItem('gm-locale', lang);
      // Reload to reinitialise i18n
      window.location.reload();
      return;
    }

    // ── Boolean toggles (checkboxes) ───────────────────────
    if (target.type === 'checkbox') {
      const boolKeys = ['soundEffects', 'lockCompletedSets', 'confirmDeleteSet'];
      if (boolKeys.includes(settingKey)) {
        this._profile.settings[settingKey] = target.checked;
        this._profile.updatedAt            = Date.now();
        dbSaveProfile(this._profile).catch(console.error);
        return;
      }
    }

    // ── Select-based settings ──────────────────────────────
    const selectKeys = ['previousSets', 'manageIncompleteSets'];
    if (selectKeys.includes(settingKey)) {
      this._profile.settings[settingKey] = target.value;
      this._profile.updatedAt            = Date.now();
      dbSaveProfile(this._profile).catch(console.error);
      return;
    }
  }
}
