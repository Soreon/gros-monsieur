// =============================================================================
// js/pages/profil.js — Page Profil : tableau de bord à widgets + Paramètres
// Gros Monsieur PWA
// =============================================================================
//
// Deux vues dans la même page :
//   - 'dashboard' : carte de profil, rappel de sauvegarde, widgets ;
//   - 'settings'  : sous-vue Paramètres (couche « retour » de js/back.js).
//
// Écritures du profil : la page ne réenregistre JAMAIS sa copie en mémoire.
// Chaque réglage passe par dbUpdateProfile(mutate), qui relit le profil en
// base, applique la modification et renvoie le profil enregistré ; this._profile
// est remplacé par ce retour. L'écran de séance écrit lui aussi dans le profil
// (durées de minuteur…) : réenregistrer une copie gardée ici écraserait ses
// écritures.

import { t, tn, getLocale } from '../i18n.js';
import {
  formatWeight,
  formatNumber,
  formatDate,
  getLastWeeks,
  startOfWeek,
  firstDayOfWeek,
  isSameDay,
  escapeHtml,
} from '../utils/helpers.js';
import { setEstimated1RM } from '../utils/stats.js';
import { lineChart } from '../utils/chart.js';
import { getInstallState, requestInstall } from '../install.js';
import {
  dbGetProfile,
  dbUpdateProfile,
  defaultProfile,
  dbGetAllSessions,
  dbGetAllMeasurements,
  dbGetAllExercises,
} from '../db.js';
import { setTheme, getThemePref, applyAccent, getAccentPref, supportsSystemAccent } from '../theme.js';
import {
  exportData, importData, getLastExportTime, exportCsv, exportMeasurementsCsv, canShareBackup,
} from '../utils/export.js';
import {
  getDriveState, isDriveAvailable, connectDrive, disconnectDrive, backupToDrive,
} from '../utils/drive-backup.js';
import { confirmImport, driveErrorMessage, restoreFromDrive } from '../components/backup-dialogs.js';
import { pickCsvFile, parseStrongCsv, suggestMatches, runImport } from '../utils/strong-import.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { alertDialog, confirmDialog } from '../components/dialog.js';
import { openExercisePicker } from '../components/exercise-picker.js';
import { openPageLayer } from '../back.js';
import { animateViewIn } from '../utils/view-anim.js';
import { navigate } from '../router.js';

// =============================================================================
// Constantes et fonctions locales
// =============================================================================

/** Catalogue des widgets disponibles. */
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
    // L'identifiant date de l'époque où ce widget devait afficher les
    // macronutriments. Il n'affiche que les calories du jour : son nom le dit,
    // l'identifiant reste pour ne pas casser les tableaux de bord enregistrés.
    id: 'daily_macros',
    icon: 'fa-solid fa-apple-whole',
    titleKey: 'widget.daily_calories',
    descKey: 'widget.daily_calories_desc',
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

// Types de mesure connus — mêmes clés que celles enregistrées par mesurer.js
// (GENERAL_TYPES + BODY_TYPES). Libellés : clés 'mtype.*'.
const MEASURE_TYPES = [
  'weight', 'body_fat', 'calories',
  'neck', 'shoulders', 'chest',
  'bicep_left', 'bicep_right',
  'forearm_left', 'forearm_right',
  'waist', 'hips',
  'thigh_left', 'thigh_right',
  'calf_left', 'calf_right',
];

// Anciennes configurations de widget (identifiants français) → clés de
// mesurer.js. Les identifiants ambigus (tour_de_bras, tour_de_cuisses,
// tour_de_mollets, masse_musculaire) restent tels quels : ils n'ont jamais eu
// de données et affichent « Pas encore de données ».
const LEGACY_MEASURE_TYPE_MAP = {
  poids:            'weight',
  masse_grasse:     'body_fat',
  tour_de_taille:   'waist',
  tour_de_poitrine: 'chest',
  tour_de_hanches:  'hips',
};

/** Durée de repos par défaut : bornes du réglage (secondes). */
const REST_MIN_SECONDS = 5;
const REST_MAX_SECONDS = 30 * 60;

/**
 * Au-delà de ce délai sans export, la page rappelle de sauvegarder (si des
 * séances ont été faites depuis).
 */
const BACKUP_REMINDER_DAYS = 30;

/** Même rappel quand Google Drive est connecté : la sauvegarde devrait être récente. */
const DRIVE_REMINDER_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Durée d'affichage du message « Widget retiré — Annuler ». */
const UNDO_TOAST_MS = 6000;

/** Valeurs acceptées des réglages à liste (une valeur inconnue n'est pas enregistrée). */
const SELECT_SETTINGS = {
  previousSets:         ['same_routine', 'any'],
  manageIncompleteSets: ['ask', 'keep', 'delete'],
};
const TOGGLE_SETTINGS = ['soundEffects', 'lockCompletedSets', 'confirmDeleteSet'];
const THEMES = ['dark', 'light', 'auto'];

/** Libellé d'un type de mesure (clé 'mtype.*'), ou l'identifiant brut à défaut. */
function measureTypeLabel(type) {
  const key   = 'mtype.' + type;
  const label = t(key);
  return label === key ? type : label;
}

/**
 * Copie d'affichage du profil : jamais réenregistrée, on peut donc y combler
 * les champs absents (profil d'une ancienne version) avec les valeurs par
 * défaut sans risquer de les écrire en base.
 */
function displayProfile(profile) {
  const defaults = defaultProfile();
  const p = profile ? structuredClone(profile) : defaults;
  p.settings = { ...defaults.settings, ...(p.settings ?? {}) };
  p.settings.restTimer = { ...defaults.settings.restTimer, ...(p.settings.restTimer ?? {}) };
  if (!Array.isArray(p.dashboardWidgets)) p.dashboardWidgets = [];
  return p;
}

/**
 * Nom à afficher. Le profil par défaut est créé avec un nom en français
 * (db.js) : tant que l'utilisateur ne l'a pas changé, on affiche sa traduction.
 */
function displayName(profile) {
  const name = profile?.name;
  return !name || name === defaultProfile().name ? t('profile.default_name') : name;
}

/** Deux entrées de `dashboardWidgets` décrivent-elles le même widget ? */
function sameWidget(a, b) {
  return Boolean(a && b) && a.id === b.id &&
    JSON.stringify(a.config ?? {}) === JSON.stringify(b.config ?? {});
}

/**
 * Position d'un widget dans une liste relue en base : à l'index attendu s'il
 * y est toujours, sinon à sa première occurrence. -1 s'il n'y est plus.
 * (Les widgets n'ont pas d'identifiant d'instance : on les reconnaît à leur
 * type et à leur configuration.)
 */
function locateWidget(list, index, expected) {
  if (sameWidget(list[index], expected)) return index;
  return list.findIndex(w => sameWidget(w, expected));
}

/** Jour et mois d'un timestamp dans la langue active (« 16/02 », « 02/16 »). */
function formatDayMonth(timestamp) {
  return new Intl.DateTimeFormat(getLocale(), { day: '2-digit', month: '2-digit' })
    .format(new Date(timestamp));
}

// =============================================================================
// ProfilPage
// =============================================================================

export default class ProfilPage {
  constructor(container) {
    this.container = container;

    // ── État ───────────────────────────────────────────────
    this._view         = 'dashboard'; // 'dashboard' | 'settings'
    this._profile      = displayProfile(null);
    this._sessions     = [];
    this._measurements = [];
    this._exercises    = [];

    // Tableau de bord : mode « organiser » (monter / descendre / retirer)
    this._organizing = false;

    // Paramètres : formulaire nom + initiales ouvert
    this._settingsEditingProfile = false;
    // Couche « retour » de la sous-vue Paramètres (js/back.js)
    this._settingsLayer = null;
    // Défilement du tableau de bord, rendu au retour des paramètres
    this._dashboardScroll = 0;

    // Écritures du profil en cours (voir _updateProfile / _onProfileChanged)
    this._pendingWrites = 0;

    // Garde de réentrance de l'import Strong (double appui sur Importer)
    this._strongImporting = false;

    // Fermeture du message « Widget retiré — Annuler » affiché, s'il y en a un
    this._dismissUndoToast = null;
    // Sélecteur d'exercice ouvert par la page (fermé si on la quitte)
    this._exercisePicker = null;

    this._destroyed = false;

    // Écouteurs délégués sur le conteneur, posés une fois (_bindEvents)
    this._handlers = {};
    // Le profil peut être modifié ailleurs pendant que la page est affichée
    // (écran de séance par-dessus) : on suit ses changements.
    this._onProfileChanged = (e) => this._handleProfileChanged(e);
    this._onDriveChanged = () => {
      this._refreshDrive();
      this._refreshBackupInfo();
    };
  }

  // ===========================================================================
  // API publique (routeur)
  // ===========================================================================

  async render() {
    await this._loadData();
    if (this._destroyed) return;
    this._bindEvents();
    this._render();
  }

  /**
   * Fin d'une séance (appelé par le routeur à la place d'une recréation de la
   * page) : recharge les données sans quitter la vue affichée.
   */
  async onSessionComplete() {
    await this._loadData();
    if (this._destroyed) return;
    if (this._view === 'settings') {
      // On ne redessine pas les paramètres (une saisie peut être en cours) :
      // seul le rappel de sauvegarde dépend des séances.
      this._refreshBackupInfo();
    } else {
      this._renderDashboard();
    }
  }

  destroy() {
    this._destroyed = true;

    for (const [event, handler] of Object.entries(this._handlers)) {
      this.container.removeEventListener(event, handler);
    }
    this._handlers = {};
    document.removeEventListener('profile-changed', this._onProfileChanged);
    document.removeEventListener('drive-backup-changed', this._onDriveChanged);

    this._dismissUndoToast?.();
    this._exercisePicker?.close();

    // Modales propres à la page encore ouvertes (choix de widget, import Strong)
    if (document.getElementById('picker-modal-title') ||
        document.getElementById('strong-map-title')) {
      closeModal();
    }
  }

  // ===========================================================================
  // Données
  // ===========================================================================

  async _loadData() {
    const [profile, sessions, measurements, exercises] = await Promise.all([
      dbGetProfile(),
      dbGetAllSessions(),
      dbGetAllMeasurements(),
      dbGetAllExercises(),
    ]);
    if (this._destroyed) return;

    this._profile      = displayProfile(profile);
    this._sessions     = sessions;
    this._measurements = measurements;
    this._exercises    = exercises;
  }

  /**
   * Seul chemin d'écriture du profil : `mutate(profile)` est appliqué au
   * profil relu en base, et la copie d'affichage est remplacée par le profil
   * enregistré (qui contient aussi ce que d'autres écrans ont écrit).
   * @param {(profile: object) => void} mutate - synchrone, modifie en place
   * @returns {Promise<object|null>} le profil enregistré, null en cas d'échec
   */
  async _updateProfile(mutate) {
    this._pendingWrites++;
    try {
      const saved = await dbUpdateProfile(mutate);
      this._profile = displayProfile(saved);
      return saved;
    } catch (err) {
      console.error('[profil] Écriture du profil impossible :', err);
      showToast(t('settings.save_error'), 'error');
      return null;
    } finally {
      this._pendingWrites--;
      // Dernière écriture terminée : les contrôles reprennent l'état enregistré
      // (une écriture échouée est ainsi annulée à l'écran).
      if (this._pendingWrites === 0 && !this._destroyed) this._syncSettingsControls();
    }
  }

  /** `profile-changed` (émis par dbUpdateProfile, d'ici ou d'un autre écran). */
  _handleProfileChanged(e) {
    const profile = e.detail?.profile;
    if (!profile) return;
    this._profile = displayProfile(profile);
    // Pendant nos propres écritures, on attend la dernière : resynchroniser à
    // chaque étape ferait clignoter un interrupteur basculé juste après un autre.
    if (this._pendingWrites === 0) this._syncSettingsControls();
  }

  // ===========================================================================
  // Événements (délégués sur le conteneur, posés une seule fois)
  // ===========================================================================

  _bindEvents() {
    if (this._handlers.click) return; // déjà posés

    this._handlers.click  = (e) => this._handleClick(e);
    this._handlers.change = (e) => this._handleChange(e);
    // Sortie des champs de durée de repos (voir _settleRestInputs)
    this._handlers.focusout = (e) => {
      if (e.target.dataset?.rest) setTimeout(() => this._settleRestInputs(), 0);
    };
    this._handlers.submit = (e) => {
      // Entrée dans le formulaire du profil = Enregistrer
      if (e.target.closest('[data-form="profile"]')) {
        e.preventDefault();
        this._saveProfileForm();
      }
    };

    for (const [event, handler] of Object.entries(this._handlers)) {
      this.container.addEventListener(event, handler);
    }
    document.addEventListener('profile-changed', this._onProfileChanged);
    document.addEventListener('drive-backup-changed', this._onDriveChanged);
  }

  _handleClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el || !this.container.contains(el)) return;
    const index = Number(el.dataset.widgetIndex);

    switch (el.dataset.action) {
      // ── Tableau de bord ──
      case 'open-settings':   this._openSettings(); break;
      case 'add-widget':      this._openWidgetPicker(); break;
      case 'toggle-organize': this._toggleOrganize(); break;
      case 'remove-widget':   this._removeWidget(index); break;
      case 'move-widget':     this._moveWidget(index, Number(el.dataset.dir)); break;
      case 'open-widget':     this._openWidgetTarget(index); break;

      // ── Paramètres ──
      case 'settings-back':       this._settingsLayer?.close(); break;
      case 'set-accent':          this._setAccent(el.dataset.accent); break;
      case 'edit-profile':        this._setProfileEditing(true); break;
      case 'cancel-profile-edit': this._setProfileEditing(false); break;
      case 'install-app':         this._installApp(); break;
      // importData doit être appelée dans le gestionnaire du clic lui-même :
      // le sélecteur de fichiers ne s'ouvre pas hors d'un geste de l'utilisateur.
      case 'import-data':         this._importData(); break;
      case 'import-strong':       this._importStrong(); break;
      case 'export-csv':          this._exportCsv(exportCsv); break;
      case 'export-measures-csv': this._exportCsv(exportMeasurementsCsv); break;

      // ── Les deux vues (bouton des paramètres et rappel du tableau de bord) ──
      case 'export-data':         this._exportData(); break;
      case 'share-data':          this._exportData({ share: true }); break;

      // ── Google Drive ──
      case 'drive-connect':       connectDrive(); break;
      case 'drive-backup':        this._backupToDrive(el); break;
      case 'drive-restore':       this._restoreFromDrive(); break;
      case 'drive-disconnect':    this._disconnectDrive(); break;
    }
  }

  _handleChange(e) {
    if (this._view !== 'settings') return;
    const target = e.target;

    // Durée de repos par défaut (deux champs : minutes, secondes)
    if (target.dataset.rest) {
      this._saveRestDuration();
      return;
    }

    const key = target.dataset.setting;
    if (!key) return;

    if (key === 'theme') {
      const value = target.value;
      if (!THEMES.includes(value)) return;
      setTheme(value);
      this._updateProfile((p) => { p.theme = value; });
      return;
    }

    if (key === 'language') {
      // La langue n'est mémorisée que sur l'appareil ; le rechargement
      // réinitialise les traductions de toute l'appli.
      localStorage.setItem('gm-locale', target.value);
      window.location.reload();
      return;
    }

    if (TOGGLE_SETTINGS.includes(key) && target.type === 'checkbox') {
      const checked = target.checked;
      this._updateProfile((p) => { p.settings[key] = checked; });
      return;
    }

    // Clavier de l'appli : actif par défaut (absent des anciens profils)
    if (key === 'customKeypad' && target.type === 'checkbox') {
      const checked = target.checked;
      this._updateProfile((p) => { p.settings.customKeypad = checked; });
      return;
    }

    // Repos automatique : rangé avec les autres réglages du minuteur
    if (key === 'restAutoStart' && target.type === 'checkbox') {
      const checked = target.checked;
      this._updateProfile((p) => {
        p.settings.restTimer = { ...(p.settings.restTimer ?? {}), autoStart: checked };
      });
      return;
    }

    if (key === 'firstDayOfWeek') {
      const value = target.value === '0' ? 0 : 1;
      this._updateProfile((p) => { p.settings.firstDayOfWeek = value; });
      return;
    }

    if (SELECT_SETTINGS[key]?.includes(target.value)) {
      const value = target.value;
      this._updateProfile((p) => { p.settings[key] = value; });
    }
  }

  // ===========================================================================
  // Aiguillage des vues
  // ===========================================================================

  _render() {
    if (this._view === 'settings') {
      this._renderSettings();
    } else {
      this._view = 'dashboard';
      this._renderDashboard();
    }
  }

  _openSettings() {
    if (this._view === 'settings') return;
    this._dismissUndoToast?.();
    this._dashboardScroll = this.container.scrollTop;
    this._view = 'settings';
    this._organizing = false;
    this._settingsEditingProfile = false;
    this._renderSettings();
    this.container.scrollTop = 0;
    animateViewIn(this.container, 'forward');

    // Sous-vue : « retour » (bouton à l'écran, bouton matériel, navigateur)
    // ramène au tableau de bord au lieu de changer d'onglet.
    this._settingsLayer = openPageLayer(() => {
      this._settingsLayer = null;
      this._view = 'dashboard';
      this._renderDashboard();
      this.container.scrollTop = this._dashboardScroll;
      animateViewIn(this.container, 'back');
    });
  }

  // ===========================================================================
  // TABLEAU DE BORD
  // ===========================================================================

  _renderDashboard() {
    const p        = this._profile;
    const name     = displayName(p);
    const initials = p.avatarInitials || name.charAt(0).toUpperCase() || '?';
    const widgets  = p.dashboardWidgets;
    if (widgets.length === 0) this._organizing = false;

    const emptyDash = widgets.length === 0
      ? `<div class="dashboard__empty">
           <p class="empty-state__title">${escapeHtml(t('profile.no_widgets'))}</p>
           <p class="empty-state__text">${escapeHtml(t('profile.no_widgets_sub'))}</p>
         </div>`
      : '';

    const organizeBtn = widgets.length > 0
      ? `<button type="button" class="btn btn--ghost dashboard__organize-btn" data-action="toggle-organize"
                 aria-pressed="${this._organizing}">
           <i class="fa-solid ${this._organizing ? 'fa-check' : 'fa-arrow-up-arrow-down'}" aria-hidden="true"></i>
           ${escapeHtml(this._organizing ? t('action.done') : t('profile.organize'))}
         </button>`
      : '';

    const addBtn = this._organizing
      ? ''
      : `<button type="button" class="icon-btn dashboard__add-btn" data-action="add-widget"
                 aria-label="${escapeHtml(t('profile.add_widget'))}">
           <i class="fa-solid fa-plus" aria-hidden="true"></i>
         </button>`;

    this.container.innerHTML = `
      <div class="page profil-page">

        <div class="page-header">
          <h1 class="page-title">${escapeHtml(t('profile.title'))}</h1>
          <div class="page-actions">
            <button type="button" class="icon-btn" data-action="open-settings"
                    aria-label="${escapeHtml(t('profile.settings'))}">
              <i class="fa-solid fa-gear" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <div class="profile-header">
          <div class="profile-avatar" aria-hidden="true">${escapeHtml(initials)}</div>
          <div class="profile-info">
            <p class="profile-name">${escapeHtml(name)}</p>
            <p class="profile-workouts">
              <i class="fa-solid fa-trophy" aria-hidden="true"></i>
              ${escapeHtml(tn('profile.workouts_count', this._sessions.length))}
            </p>
          </div>
        </div>

        ${this._backupReminderHtml()}

        <div class="dashboard${this._organizing ? ' dashboard--organizing' : ''}">
          <div class="dashboard__header">
            <h2 class="dashboard__title">${escapeHtml(t('profile.dashboard'))}</h2>
            <div class="dashboard__actions">
              ${organizeBtn}
              ${addBtn}
            </div>
          </div>

          ${emptyDash}

          <div class="dashboard__list">
            ${widgets.map((widget, index) => this._renderWidget(widget, index)).join('')}
          </div>
        </div>

      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Rappel de sauvegarde
  // ---------------------------------------------------------------------------

  /**
   * État de la sauvegarde. L'export est la seule sauvegarde des données :
   * on la rappelle quand il y a des séances à perdre et aucun export depuis
   * plus de BACKUP_REMINDER_DAYS jours (ou jamais). Pas de rappel si aucune
   * séance n'a été faite depuis le dernier export (partir en vacances ne
   * doit pas déclencher d'alerte).
   * Avec Google Drive, la sauvegarde est censée se faire seule : une connexion
   * perdue est signalée tout de suite, des échecs répétés plus tôt.
   * @returns {{ last: number|null, overdue: boolean, message: string, driveLost?: boolean }}
   */
  _backupState() {
    const last = getLastExportTime();
    if (this._sessions.length === 0) return { last, overdue: false, message: '' };
    const drive = getDriveState();
    if (drive.error === 'disconnected') {
      return { last, overdue: true, message: driveErrorMessage('disconnected'), driveLost: true };
    }
    if (last === null) return { last, overdue: true, message: t('profile.backup_never') };

    const elapsed = Date.now() - last;
    if (elapsed <= (drive.connected ? DRIVE_REMINDER_DAYS : BACKUP_REMINDER_DAYS) * DAY_MS) return { last, overdue: false, message: '' };
    const newest = this._sessions.reduce((max, s) => Math.max(max, Number(s?.startTime) || 0), 0);
    if (newest <= last) return { last, overdue: false, message: '' };
    return { last, overdue: true, message: tn('profile.backup_overdue', Math.floor(elapsed / DAY_MS)) };
  }

  /** Bandeau discret du tableau de bord (rien si la sauvegarde est récente). */
  _backupReminderHtml() {
    const { overdue, message, driveLost } = this._backupState();
    if (!overdue) return '';
    // Sur téléphone, le bouton ouvre la feuille de partage : un geste pour
    // mettre la sauvegarde sur Drive (sinon, simple téléchargement du fichier).
    const share = canShareBackup();
    const [action, label] = driveLost
      ? ['drive-connect', 'drive.reconnect_short']
      : share ? ['share-data', 'settings.share_data_short'] : ['export-data', 'action.export'];
    return `
      <div class="backup-reminder" data-role="backup-reminder">
        <i class="fa-solid fa-triangle-exclamation backup-reminder__icon" aria-hidden="true"></i>
        <p class="backup-reminder__text">${escapeHtml(message)}</p>
        <button type="button" class="btn btn--secondary backup-reminder__btn" data-action="${action}">
          ${escapeHtml(t(label))}
        </button>
      </div>`;
  }

  /** Bloc « Dernier export » de la section Données des paramètres. */
  _backupInfoHtml() {
    const { last, overdue, message } = this._backupState();
    const lastLabel = last === null
      ? t('settings.backup_never')
      : t('settings.backup_last', { date: formatDate(last, { weekday: undefined }) });
    return `
      <p class="settings-row__label">${escapeHtml(lastLabel)}</p>
      ${overdue ? `
      <p class="settings-backup__warning" data-role="backup-warning">
        <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
        <span>${escapeHtml(message)}</span>
      </p>` : ''}
      ${getDriveState().connected ? '' : `<p class="settings-row__sub">${escapeHtml(t('settings.backup_hint'))}</p>`}`;
  }

  /** Bloc Google Drive de la section Données (rempli par _refreshDrive). */
  _driveHtml() {
    const { connected, email, lastBackup, error } = getDriveState();
    const button = (action, icon, label) => `
      <button type="button" class="btn btn--secondary settings-action" data-action="${action}">
        <i class="${icon}" aria-hidden="true"></i>
        <span>${escapeHtml(t(label))}</span>
      </button>`;
    const warning = error && error !== 'offline' ? `
      <p class="settings-backup__warning" data-role="drive-warning">
        <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
        <span>${escapeHtml(driveErrorMessage(error))}</span>
      </p>` : '';

    if (!connected) {
      return `
        <p class="settings-row__label">${escapeHtml(t('drive.title'))}</p>
        ${warning}
        <p class="settings-row__sub">${escapeHtml(t('drive.hint'))}</p>
        ${button('drive-connect', 'fa-solid fa-arrow-up-from-bracket', error ? 'drive.reconnect' : 'drive.connect')}
        ${error ? button('drive-disconnect', 'fa-solid fa-xmark', 'drive.forget') : ''}
        <a class="settings-row__sub settings-link" href="./confidentialite" target="_blank" rel="noopener">${escapeHtml(t('drive.privacy'))}</a>`;
    }
    const last = lastBackup === null
      ? t('drive.last_never')
      : t('drive.last', { date: formatDate(lastBackup, { weekday: undefined, hour: '2-digit', minute: '2-digit' }) });
    return `
      <p class="settings-row__label">${escapeHtml(t('drive.title'))}</p>
      <p class="settings-row__sub" data-role="drive-status">${[email, last].filter(Boolean).map(escapeHtml).join('<br>')}</p>
      ${warning}
      ${button('drive-backup', 'fa-solid fa-arrow-up-from-bracket', 'drive.backup_now')}
      ${button('drive-restore', 'fa-solid fa-file-import', 'drive.restore')}
      ${button('drive-disconnect', 'fa-solid fa-xmark', 'drive.disconnect')}`;
  }

  /** Remplit le bloc Google Drive, ou le laisse caché si la connexion n'existe pas ici. */
  async _refreshDrive() {
    const available = await isDriveAvailable();
    if (this._destroyed || this._view !== 'settings') return;
    const el = this.container.querySelector('[data-role="drive"]');
    if (!el) return;
    el.hidden = !available;
    if (available) el.innerHTML = this._driveHtml();
  }

  async _backupToDrive(button) {
    button.disabled = true;
    const { code } = await backupToDrive({ force: true });
    button.disabled = false;
    if (code === 'ok') showToast(t('drive.backup_done'), 'success');
    else if (code === 'empty') showToast(t('drive.backup_empty'), 'info');
    else alertDialog({ title: t('drive.title'), message: driveErrorMessage(code) });
  }

  async _restoreFromDrive() {
    const message = await restoreFromDrive();
    if (message === null || this._destroyed) return;
    await this._reloadAfterImport();
    showToast(message, 'success', { duration: 5000 });
  }

  async _disconnectDrive() {
    // Connexion déjà perdue : il ne reste qu'à effacer le rappel.
    const confirmed = !getDriveState().connected || await confirmDialog({
      title: t('drive.disconnect_title'),
      message: t('drive.disconnect_message'),
      confirmLabel: t('drive.disconnect'),
    });
    if (confirmed) await disconnectDrive();
  }

  /** Met à jour l'affichage de l'état de la sauvegarde dans la vue courante. */
  _refreshBackupInfo() {
    if (this._destroyed) return;
    if (this._view === 'settings') {
      const el = this.container.querySelector('[data-role="backup-info"]');
      if (el) el.innerHTML = this._backupInfoHtml();
    } else {
      this._renderDashboard();
    }
  }

  // ---------------------------------------------------------------------------
  // Rendu des widgets
  // ---------------------------------------------------------------------------

  /**
   * Précision affichée à côté du titre d'un widget configuré (nom de
   * l'exercice, type de mesure) : distingue deux widgets du même type.
   */
  _widgetDetail(widget) {
    if (widget.id === 'exercise_progress') {
      return widget.config?.exerciseId ? this._exerciseName(widget.config.exerciseId) : '';
    }
    if (widget.id === 'measure') {
      const type = widget.config?.measureType;
      return type ? measureTypeLabel(LEGACY_MEASURE_TYPE_MAP[type] || type) : '';
    }
    return '';
  }

  /** Nom d'un exercice ; à défaut (exercice supprimé) celui gardé par ses séances. */
  _exerciseName(exerciseId) {
    const exercise = this._exercises.find(e => e.id === exerciseId);
    if (exercise?.name) return exercise.name;
    for (const session of this._sessions) {
      const entry = session.exercises?.find?.(e => e.exerciseId === exerciseId);
      if (entry?.exerciseName) return entry.exerciseName;
    }
    return t('widget.exercise_missing');
  }

  _renderWidget(widget, index) {
    const def = WIDGET_CATALOG.find(d => d.id === widget.id);
    if (!def) return '';

    const title = t(def.titleKey);
    const icon  = `<span class="widget-card__icon"><i class="${escapeHtml(def.icon)}" aria-hidden="true"></i></span>`;

    if (this._organizing) {
      // Carte réduite à une ligne : la liste entière tient à l'écran, on voit
      // l'ordre d'un coup d'œil.
      const detail = this._widgetDetail(widget);
      const name   = detail ? `${title} – ${detail}` : title;
      const last   = this._profile.dashboardWidgets.length - 1;
      return `
        <div class="widget-card widget-card--organizing" data-widget-id="${escapeHtml(widget.id)}">
          <div class="widget-card__header">
            ${icon}
            <span class="widget-card__names">
              <span class="widget-card__title">${escapeHtml(title)}</span>
              ${detail ? `<span class="widget-card__detail">${escapeHtml(detail)}</span>` : ''}
            </span>
          </div>
          <div class="widget-card__tools">
            <button type="button" class="icon-btn" data-action="move-widget" data-dir="-1"
                    data-widget-index="${index}" ${index === 0 ? 'disabled' : ''}
                    aria-label="${escapeHtml(t('widget.move_up', { name }))}">
              <i class="fa-solid fa-chevron-down widget-card__up" aria-hidden="true"></i>
            </button>
            <button type="button" class="icon-btn" data-action="move-widget" data-dir="1"
                    data-widget-index="${index}" ${index === last ? 'disabled' : ''}
                    aria-label="${escapeHtml(t('widget.move_down', { name }))}">
              <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
            </button>
            <button type="button" class="icon-btn widget-card__remove" data-action="remove-widget"
                    data-widget-index="${index}"
                    aria-label="${escapeHtml(t('widget.remove', { name }))}">
              <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
          </div>
        </div>`;
    }

    const linkLabel = this._widgetLinkLabel(widget);
    return `
      <div class="widget-card" data-widget-id="${escapeHtml(widget.id)}">
        <div class="widget-card__header">
          ${icon}
          <span class="widget-card__title">${escapeHtml(title)}</span>
        </div>
        <div class="widget-card__body">
          ${this._renderWidgetBody(widget)}
        </div>
        ${linkLabel ? `
        <button type="button" class="widget-card__link" data-action="open-widget" data-widget-index="${index}">
          <span>${escapeHtml(linkLabel)}</span>
          <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
        </button>` : ''}
      </div>`;
  }

  /** Libellé du lien d'un widget vers l'écran qui détaille ses données, ou ''. */
  _widgetLinkLabel(widget) {
    if (widget.id === 'exercise_progress') {
      const id = widget.config?.exerciseId;
      // Pas de fiche à ouvrir pour un exercice qui n'existe plus
      return id && this._exercises.some(e => e.id === id) ? t('widget.open_exercise') : '';
    }
    if (widget.id === 'measure') return t('widget.open_measure');
    return '';
  }

  _openWidgetTarget(index) {
    const widget = this._profile.dashboardWidgets[index];
    if (!widget) return;
    if (widget.id === 'exercise_progress' && widget.config?.exerciseId) {
      navigate('exercices', widget.config.exerciseId);
    } else if (widget.id === 'measure') {
      navigate('mesurer');
    }
  }

  _renderWidgetBody(widget) {
    switch (widget.id) {
      case 'weekly_workouts':   return this._bodyWeeklyWorkouts();
      case 'exercise_progress': return this._bodyExerciseProgress(widget.config);
      case 'weekly_calories':   return this._bodyCalories(m => m.date >= startOfWeek(Date.now(), firstDayOfWeek(this._profile)));
      case 'daily_macros':      return this._bodyCalories(m => isSameDay(m.date, Date.now()));
      case 'measure':           return this._bodyMeasure(widget.config);
      default:                  return this._noData();
    }
  }

  _noData(extra = '') {
    return `
      ${extra}
      <div class="widget-stat">
        <span class="widget-stat__label">${escapeHtml(t('widget.no_data'))}</span>
      </div>`;
  }

  // ── weekly_workouts ────────────────────────────────────────────────────────

  _bodyWeeklyWorkouts() {
    // Bornes calendaires [lundi 00:00, lundi suivant 00:00[ (ou dimanche selon
    // le réglage) : une semaine dure 167 h ou 169 h aux changements d'heure,
    // « début + 7 × 24 h » compterait une séance du lundi matin dans deux semaines.
    const weeks  = getLastWeeks(8, Date.now(), firstDayOfWeek(this._profile));
    const counts = weeks.map(({ start, end }) =>
      this._sessions.filter(s => s.startTime >= start && s.startTime < end).length);
    const max = Math.max(...counts, 1); // pas de division par zéro

    const barsHtml = weeks.map(({ start }, i) => {
      const isCurrent = i === weeks.length - 1;
      const heightPx  = Math.max(4, Math.round((counts[i] / max) * 56));
      return `
        <div class="widget-bar${isCurrent ? ' widget-bar--current' : ''}" data-count="${counts[i]}">
          <div class="widget-bar__fill" style="height:${heightPx}px"></div>
          <span class="widget-bar__label">${escapeHtml(formatDayMonth(start))}</span>
        </div>`;
    }).join('');

    return `
      <div class="widget-bars">${barsHtml}</div>
      <div class="widget-stat">
        <span class="widget-stat__label">${escapeHtml(tn('widget.workouts_this_week', counts[counts.length - 1]))}</span>
      </div>`;
  }

  // ── exercise_progress ──────────────────────────────────────────────────────

  _bodyExerciseProgress(config) {
    const exerciseId = config?.exerciseId;
    if (!exerciseId) return this._noData();

    const nameHtml = `<div class="widget-progress__exercise">${escapeHtml(this._exerciseName(exerciseId))}</div>`;

    // Meilleure série des 3 séances les plus récentes qui contiennent l'exercice
    const sessionsWithEx = this._sessions
      .filter(s => Array.isArray(s.exercises) && s.exercises.some(e => e.exerciseId === exerciseId))
      .sort((a, b) => b.startTime - a.startTime)
      .slice(0, 3);

    if (sessionsWithEx.length === 0) return this._noData(nameHtml);

    const rowsHtml = sessionsWithEx.map(session => {
      const bestSet = session.exercises.find(e => e.exerciseId === exerciseId)?.bestSet;
      const bestStr = bestSet
        ? `${formatWeight(bestSet.weight)} × ${formatNumber(bestSet.reps)}`
        : '—';
      return `
        <div class="widget-progress__best">
          <span>${escapeHtml(formatDayMonth(session.startTime))}</span>
          <span>${escapeHtml(bestStr)}</span>
        </div>`;
    }).join('');

    return `
      ${nameHtml}
      ${rowsHtml}
      ${this._exerciseProgressChart(exerciseId)}`;
  }

  /**
   * Courbe du 1RM estimé (Epley) d'un exercice : le meilleur de chaque séance
   * (séries qui comptent, voir utils/stats.js), 60 points les plus récents.
   * '' s'il y a moins de 2 séances exploitables.
   * @param {string} exerciseId
   * @returns {string} HTML du graphique, ou ''
   */
  _exerciseProgressChart(exerciseId) {
    const points = this._sessions
      .filter(s => Array.isArray(s.exercises))
      .sort((a, b) => a.startTime - b.startTime)
      .map(session => {
        const entry = session.exercises.find(e => e.exerciseId === exerciseId);
        if (!entry || !Array.isArray(entry.sets)) return null;
        const best = Math.max(0, ...entry.sets.map(setEstimated1RM));
        return best > 0 ? { x: session.startTime, y: best } : null;
      })
      .filter(Boolean)
      .slice(-60);

    if (points.length < 2) return '';

    const svg = lineChart(points, {
      ariaLabel:   t('chart.progress_aria'),
      formatValue: v => formatWeight(v),
    });
    return svg ? `<div class="widget-chart">${svg}</div>` : '';
  }

  // ── weekly_calories / daily_macros (calories du jour) ──────────────────────

  /**
   * Somme des mesures « calories » retenues par `keep`. La période est dans
   * le titre du widget : la valeur n'a pas besoin d'un second libellé.
   */
  _bodyCalories(keep) {
    const total = this._measurements
      .filter(m => m.type === 'calories' && keep(m))
      .reduce((sum, m) => sum + (Number(m.value) || 0), 0);

    return `
      <div class="widget-stat">
        <span class="widget-stat__value">${escapeHtml(formatNumber(total, 0))}</span>
        <span class="widget-stat__unit">${escapeHtml(t('unit.kcal'))}</span>
      </div>`;
  }

  // ── measure ────────────────────────────────────────────────────────────────

  _bodyMeasure(config) {
    const rawType = config?.measureType;
    if (!rawType) return this._noData();

    const measureType = LEGACY_MEASURE_TYPE_MAP[rawType] || rawType;
    const label       = measureTypeLabel(measureType);

    const latest = this._measurements
      .filter(m => m.type === measureType)
      .sort((a, b) => b.date - a.date)[0];

    if (!latest) {
      return `
        <div class="widget-stat">
          <span class="widget-stat__label">${escapeHtml(label)}</span>
          <span class="widget-stat__sub">${escapeHtml(t('widget.no_data'))}</span>
        </div>`;
    }

    return `
      <div class="widget-stat">
        <span class="widget-stat__value">${escapeHtml(formatNumber(latest.value) || String(latest.value ?? ''))}</span>
        <span class="widget-stat__unit">${escapeHtml(latest.unit || '')}</span>
        <span class="widget-stat__label">${escapeHtml(label)}</span>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Gestion des widgets (ajout, retrait annulable, ordre)
  // ---------------------------------------------------------------------------

  _toggleOrganize() {
    this._organizing = !this._organizing;
    this._renderDashboard();
    this.container.querySelector('[data-action="toggle-organize"]')?.focus({ preventScroll: true });
  }

  async _addWidget(widgetId, config = {}) {
    const saved = await this._updateProfile((p) => {
      if (!Array.isArray(p.dashboardWidgets)) p.dashboardWidgets = [];
      p.dashboardWidgets.push({ id: widgetId, config });
    });
    if (!saved || this._destroyed || this._view !== 'dashboard') return;
    this._renderDashboard();
    // Le widget est ajouté en bas de liste : on le montre
    this.container.querySelector('.dashboard__list .widget-card:last-child')
      ?.scrollIntoView({ block: 'nearest' });
  }

  /** Retire un widget ; un message propose d'annuler pendant quelques secondes. */
  async _removeWidget(index) {
    const removed = this._profile.dashboardWidgets[index];
    if (!removed) return;

    let removedAt = -1;
    const saved = await this._updateProfile((p) => {
      const list = Array.isArray(p.dashboardWidgets) ? p.dashboardWidgets : [];
      removedAt = locateWidget(list, index, removed);
      if (removedAt !== -1) list.splice(removedAt, 1);
    });
    if (!saved || this._destroyed) return;
    if (this._view === 'dashboard') this._renderDashboard();
    if (removedAt === -1) return;

    this._showUndoToast(t('widget.removed'), async () => {
      const restored = await this._updateProfile((p) => {
        if (!Array.isArray(p.dashboardWidgets)) p.dashboardWidgets = [];
        const at = Math.min(removedAt, p.dashboardWidgets.length);
        p.dashboardWidgets.splice(at, 0, removed);
      });
      if (restored && !this._destroyed && this._view === 'dashboard') this._renderDashboard();
    });
  }

  /** Déplace un widget d'un cran (dir = -1 : monter, +1 : descendre). */
  async _moveWidget(index, dir) {
    const moved = this._profile.dashboardWidgets[index];
    if (!moved || (dir !== 1 && dir !== -1)) return;

    let to = -1;
    const saved = await this._updateProfile((p) => {
      const list = Array.isArray(p.dashboardWidgets) ? p.dashboardWidgets : [];
      const from = locateWidget(list, index, moved);
      if (from === -1 || from + dir < 0 || from + dir >= list.length) return;
      to = from + dir;
      [list[from], list[to]] = [list[to], list[from]];
    });
    if (!saved || this._destroyed || this._view !== 'dashboard') return;
    this._renderDashboard();
    if (to === -1) return;

    // Le focus suit le widget déplacé (clavier, lecteur d'écran) ; en bout de
    // liste le bouton utilisé est désactivé, on passe à celui du sens inverse.
    const button = (d) => this.container.querySelector(
      `[data-action="move-widget"][data-widget-index="${to}"][data-dir="${d}"]:not([disabled])`);
    (button(dir) ?? button(-dir))?.focus({ preventScroll: true });
  }

  /**
   * Message éphémère avec un bouton d'action. showToast n'affiche que du
   * texte : ce message reprend son conteneur et ses classes (.toast) pour
   * apparaître au même endroit, avec un vrai bouton.
   * @param {string} message
   * @param {() => void} onUndo
   */
  _showUndoToast(message, onUndo) {
    this._dismissUndoToast?.();
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast toast--info profil-undo';
    toast.setAttribute('role', 'status');

    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-trash toast__icon';
    icon.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.className = 'toast__text profil-undo__text';
    text.textContent = message;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'profil-undo__btn';
    button.textContent = t('widget.undo');

    toast.append(icon, text, button);
    container.appendChild(toast);

    let gone = false;
    const dismiss = () => {
      if (gone) return;
      gone = true;
      clearTimeout(timer);
      if (this._dismissUndoToast === dismiss) this._dismissUndoToast = null;
      toast.classList.add('toast--leaving');
      setTimeout(() => toast.remove(), 200);
    };
    const timer = setTimeout(dismiss, UNDO_TOAST_MS);

    button.addEventListener('click', () => {
      if (gone) return;
      dismiss();
      onUndo();
    });
    this._dismissUndoToast = dismiss;
  }

  // ---------------------------------------------------------------------------
  // Ajout d'un widget : choix du type, puis de l'exercice ou de la mesure
  // ---------------------------------------------------------------------------

  _openWidgetPicker() {
    const itemsHtml = WIDGET_CATALOG.map(def => `
      <button type="button" class="widget-picker__item" data-widget-def-id="${escapeHtml(def.id)}">
        <span class="widget-picker__item-icon"><i class="${escapeHtml(def.icon)}" aria-hidden="true"></i></span>
        <span class="widget-picker__item-text">
          <span class="widget-picker__item-label">${escapeHtml(t(def.titleKey))}</span>
          <span class="widget-picker__item-sub">${escapeHtml(t(def.descKey))}</span>
        </span>
      </button>`).join('');

    // Gestionnaire réassignable : l'étape « choix de la mesure » remplace la
    // logique de clic sans rouvrir la modale (contenu mis à jour en place).
    let onStepClick;

    const { el } = openModal(`
      <div class="modal widget-picker" role="dialog" aria-modal="true" aria-labelledby="picker-modal-title">
        <div class="modal__header">
          <h2 class="modal__title" id="picker-modal-title">${escapeHtml(t('profile.add_widget'))}</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="${escapeHtml(t('action.close'))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
        <div class="modal__body">
          <div class="widget-picker__list">
            ${itemsHtml}
          </div>
        </div>
      </div>`, {
      onClick: (e) => onStepClick(e),
    });
    if (!el) return;

    onStepClick = (e) => {
      if (e.target.closest('[data-action="close-modal"]')) {
        closeModal();
        return;
      }

      const item = e.target.closest('.widget-picker__item');
      const def  = item && WIDGET_CATALOG.find(d => d.id === item.dataset.widgetDefId);
      if (!def) return;

      if (def.configType === 'exercise') {
        // Le sélecteur d'exercice (recherche, filtres) remplace cette modale
        this._exercisePicker = openExercisePicker({
          exercises: this._exercises,
          onPick: (exercise) => {
            this._exercisePicker = null;
            this._addWidget(def.id, { exerciseId: exercise.id });
          },
          onCancel: () => { this._exercisePicker = null; },
        });
      } else if (def.configType === 'measureType') {
        onStepClick = this._renderMeasureTypeStep(el, def);
      } else {
        closeModal();
        this._addWidget(def.id, {});
      }
    };
  }

  /**
   * Étape « quelle mesure ? » affichée dans la modale déjà ouverte : met le
   * contenu à jour en place et renvoie le nouveau gestionnaire de clic.
   * @param {HTMLElement} el - Élément renvoyé par openModal
   * @param {object} def - Définition du widget (WIDGET_CATALOG)
   * @returns {Function}
   */
  _renderMeasureTypeStep(el, def) {
    // Types connus, plus ceux déjà enregistrés par l'utilisateur
    const usedTypes = this._measurements.map(m => m.type).filter(Boolean);
    const collator  = new Intl.Collator(getLocale(), { sensitivity: 'base' });
    const allTypes  = [...new Set([...MEASURE_TYPES, ...usedTypes])]
      .sort((a, b) => collator.compare(measureTypeLabel(a), measureTypeLabel(b)));

    el.querySelector('.modal__body').innerHTML = `
      <div class="widget-picker__list">
        ${allTypes.map(type => `
          <button type="button" class="widget-picker__item" data-config-value="${escapeHtml(type)}">
            <span class="widget-picker__item-label">${escapeHtml(measureTypeLabel(type))}</span>
          </button>`).join('')}
      </div>`;
    el.querySelector('.modal__title').textContent = t('widget.choose_measure');

    return (e) => {
      if (e.target.closest('[data-action="close-modal"]')) {
        closeModal();
        return;
      }
      const item = e.target.closest('.widget-picker__item');
      if (!item) return;
      closeModal();
      this._addWidget(def.id, { measureType: item.dataset.configValue });
    };
  }

  // ===========================================================================
  // PARAMÈTRES
  // ===========================================================================

  _renderSettings() {
    const p   = this._profile;
    const s   = p.settings;
    const loc = getLocale();
    const theme = THEMES.includes(p.theme) ? p.theme : getThemePref();
    const rest  = this._restParts(s.restTimer.defaultSeconds);

    const option = (value, current, label) =>
      `<option value="${escapeHtml(value)}" ${value === current ? 'selected' : ''}>${escapeHtml(label)}</option>`;

    this.container.innerHTML = `
      <div class="page profil-page settings-page">

        <div class="page-header settings-header">
          <button type="button" class="icon-btn" data-action="settings-back" aria-label="${escapeHtml(t('action.back'))}">
            <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
          </button>
          <h1 class="page-title">${escapeHtml(t('settings.title'))}</h1>
        </div>

        <!-- Profil -->
        <section class="settings-section">
          <h2 class="settings-section__title">${escapeHtml(t('settings.profile'))}</h2>
          <div class="settings-card" data-role="profile-card">
            ${this._profileCardHtml()}
          </div>
        </section>

        <!-- Apparence -->
        <section class="settings-section">
          <h2 class="settings-section__title">${escapeHtml(t('settings.appearance'))}</h2>
          <div class="settings-card">
            <div class="settings-row">
              <label class="settings-row__label" for="setting-theme">${escapeHtml(t('settings.theme'))}</label>
              <select class="settings-select" id="setting-theme" data-setting="theme">
                ${option('dark', theme, t('settings.theme_dark'))}
                ${option('light', theme, t('settings.theme_light'))}
                ${option('auto', theme, t('settings.theme_auto'))}
              </select>
            </div>

            <div class="settings-row settings-row--stacked">
              <span class="settings-row__label" id="setting-accent-label">${escapeHtml(t('settings.accent'))}</span>
              <div class="accent-swatches" role="group" aria-labelledby="setting-accent-label">
                ${this._accentSwatchesHtml()}
              </div>
            </div>

            <div class="settings-row">
              <label class="settings-row__label" for="setting-language">${escapeHtml(t('settings.language'))}</label>
              <select class="settings-select" id="setting-language" data-setting="language">
                ${option('fr', loc, 'Français')}
                ${option('en', loc, 'English')}
              </select>
            </div>

            <div class="settings-row settings-row--stacked">
              <label class="settings-row__label" for="setting-firstDayOfWeek">${escapeHtml(t('settings.first_day'))}</label>
              <p class="settings-row__sub">${escapeHtml(t('settings.first_day_desc'))}</p>
              <select class="settings-select" id="setting-firstDayOfWeek" data-setting="firstDayOfWeek">
                ${option('1', String(firstDayOfWeek(p)), t('settings.first_day_monday'))}
                ${option('0', String(firstDayOfWeek(p)), t('settings.first_day_sunday'))}
              </select>
            </div>
          </div>
        </section>

        <!-- Entraînement -->
        <section class="settings-section">
          <h2 class="settings-section__title">${escapeHtml(t('settings.workout'))}</h2>
          <div class="settings-card">
            ${this._toggleRow('soundEffects', s.soundEffects, 'settings.sound', 'settings.sound_desc')}
            ${this._toggleRow('lockCompletedSets', s.lockCompletedSets, 'settings.lock_sets')}
            ${this._toggleRow('confirmDeleteSet', s.confirmDeleteSet, 'settings.confirm_delete_set')}
            ${this._toggleRow('customKeypad', s.customKeypad !== false, 'settings.custom_keypad', 'settings.custom_keypad_desc')}

            <div class="settings-row settings-row--stacked">
              <label class="settings-row__label" for="setting-previousSets">${escapeHtml(t('settings.prev_sets'))}</label>
              <p class="settings-row__sub">${escapeHtml(t('settings.prev_sets_desc'))}</p>
              <select class="settings-select" id="setting-previousSets" data-setting="previousSets">
                ${option('same_routine', s.previousSets, t('settings.prev_sets_same'))}
                ${option('any', s.previousSets, t('settings.prev_sets_any'))}
              </select>
            </div>

            <div class="settings-row settings-row--stacked">
              <label class="settings-row__label" for="setting-manageIncompleteSets">${escapeHtml(t('settings.incomplete_sets'))}</label>
              <p class="settings-row__sub">${escapeHtml(t('settings.incomplete_sets_desc'))}</p>
              <select class="settings-select" id="setting-manageIncompleteSets" data-setting="manageIncompleteSets">
                ${option('ask', s.manageIncompleteSets, t('settings.incomplete_ask'))}
                ${option('keep', s.manageIncompleteSets, t('settings.incomplete_keep'))}
                ${option('delete', s.manageIncompleteSets, t('settings.incomplete_delete'))}
              </select>
            </div>
          </div>
        </section>

        <!-- Minuteur de repos -->
        <section class="settings-section">
          <h2 class="settings-section__title">${escapeHtml(t('settings.rest_timer'))}</h2>
          <div class="settings-card">
            <div class="settings-row settings-row--stacked">
              <span class="settings-row__label" id="setting-rest-label">${escapeHtml(t('settings.rest_default'))}</span>
              <p class="settings-row__sub">${escapeHtml(t('settings.rest_default_desc'))}</p>
              <div class="settings-duration" role="group" aria-labelledby="setting-rest-label">
                <input class="form-input settings-duration__input" type="number" inputmode="numeric"
                       min="0" max="${REST_MAX_SECONDS / 60}" step="1" data-rest="min"
                       value="${rest.min}" aria-label="${escapeHtml(t('settings.rest_minutes'))}" />
                <span class="settings-duration__unit" aria-hidden="true">${escapeHtml(t('settings.rest_unit_min'))}</span>
                <input class="form-input settings-duration__input" type="number" inputmode="numeric"
                       min="0" max="59" step="1" data-rest="sec"
                       value="${rest.sec}" aria-label="${escapeHtml(t('settings.rest_seconds'))}" />
                <span class="settings-duration__unit" aria-hidden="true">${escapeHtml(t('settings.rest_unit_sec'))}</span>
              </div>
            </div>
            ${this._toggleRow('restAutoStart', s.restTimer?.autoStart !== false, 'settings.rest_autostart', 'settings.rest_autostart_desc')}
          </div>
        </section>

        ${getInstallState() !== 'installed' ? `
        <!-- Application -->
        <section class="settings-section">
          <h2 class="settings-section__title">${escapeHtml(t('settings.app'))}</h2>
          <div class="settings-card">
            <div class="settings-row settings-row--stacked">
              <button type="button" class="btn btn--secondary settings-action" data-action="install-app">
                <i class="fa-solid fa-mobile-screen" aria-hidden="true"></i>
                <span>${escapeHtml(t('settings.install'))}</span>
              </button>
            </div>
          </div>
        </section>` : ''}

        <!-- Données -->
        <section class="settings-section">
          <h2 class="settings-section__title">${escapeHtml(t('settings.data'))}</h2>
          <div class="settings-card">
            <div class="settings-row settings-row--stacked" data-role="drive" hidden></div>

            <div class="settings-row settings-row--stacked">
              <div class="settings-backup" data-role="backup-info">
                ${this._backupInfoHtml()}
              </div>
              <button type="button" class="btn btn--secondary settings-action" data-action="export-data">
                <i class="fa-solid fa-file-export" aria-hidden="true"></i>
                <span>${escapeHtml(t('settings.export_data'))}</span>
              </button>
            </div>

            ${canShareBackup() ? `
            <div class="settings-row settings-row--stacked">
              <button type="button" class="btn btn--secondary settings-action" data-action="share-data">
                <i class="fa-solid fa-arrow-up-from-bracket" aria-hidden="true"></i>
                <span>${escapeHtml(t('settings.share_data'))}</span>
              </button>
              <p class="settings-row__sub">${escapeHtml(t('settings.share_data_hint'))}</p>
            </div>` : ''}

            <div class="settings-row settings-row--stacked">
              <button type="button" class="btn btn--secondary settings-action" data-action="import-data">
                <i class="fa-solid fa-file-import" aria-hidden="true"></i>
                <span>${escapeHtml(t('settings.import_data'))}</span>
              </button>
              <p class="settings-row__sub">${escapeHtml(t('settings.import_warning'))}</p>
            </div>

            <div class="settings-row settings-row--stacked">
              <button type="button" class="btn btn--secondary settings-action" data-action="export-csv">
                <i class="fa-solid fa-file-export" aria-hidden="true"></i>
                <span>${escapeHtml(t('settings.export_csv'))}</span>
              </button>
              <p class="settings-row__sub">${escapeHtml(t('settings.export_csv_hint'))}</p>
              <button type="button" class="btn btn--secondary settings-action" data-action="export-measures-csv">
                <i class="fa-solid fa-file-export" aria-hidden="true"></i>
                <span>${escapeHtml(t('settings.export_measures_csv'))}</span>
              </button>
            </div>

            <div class="settings-row settings-row--stacked">
              <button type="button" class="btn btn--secondary settings-action" data-action="import-strong">
                <i class="fa-solid fa-file-import" aria-hidden="true"></i>
                <span>${escapeHtml(t('settings.strong_import'))}</span>
              </button>
              <p class="settings-row__sub">${escapeHtml(t('settings.strong_import_hint'))}</p>
            </div>
          </div>
        </section>

      </div>`;
    this._refreshDrive();
  }

  /**
   * Remet les contrôles des paramètres à l'état du profil enregistré, sans
   * tout redessiner (une saisie en cours ailleurs dans la page est conservée).
   * Le contrôle qui a le focus n'est pas touché.
   */
  _syncSettingsControls() {
    if (this._view !== 'settings') return;
    const p = this._profile;
    const s = p.settings;
    const active = document.activeElement;

    this.container.querySelectorAll('[data-setting]').forEach((el) => {
      if (el === active) return;
      const key = el.dataset.setting;
      if (key === 'theme') {
        if (THEMES.includes(p.theme)) el.value = p.theme;
      } else if (TOGGLE_SETTINGS.includes(key)) {
        el.checked = Boolean(s[key]);
      } else if (key === 'restAutoStart') {
        el.checked = s.restTimer?.autoStart !== false;
      } else if (key === 'customKeypad') {
        el.checked = s.customKeypad !== false;
      } else if (key === 'firstDayOfWeek') {
        el.value = String(firstDayOfWeek(p));
      } else if (SELECT_SETTINGS[key]?.includes(s[key])) {
        el.value = s[key];
      }
    });

    const rest = this._restParts(s.restTimer.defaultSeconds);
    for (const part of ['min', 'sec']) {
      const input = this.container.querySelector(`[data-rest="${part}"]`);
      if (input && input !== active) input.value = String(rest[part]);
    }
  }

  // ---------------------------------------------------------------------------
  // Profil (nom, initiales)
  // ---------------------------------------------------------------------------

  _profileCardHtml() {
    return this._settingsEditingProfile ? this._renderProfileEditForm() : this._renderProfileRow();
  }

  _renderProfileRow() {
    const p    = this._profile;
    const name = displayName(p);
    return `
      <div class="settings-row settings-profile">
        <div class="profile-avatar profile-avatar--small" aria-hidden="true">
          ${escapeHtml(p.avatarInitials || name.charAt(0).toUpperCase() || '?')}
        </div>
        <span class="settings-row__label settings-profile__name">${escapeHtml(name)}</span>
        <button type="button" class="btn btn--ghost settings-profile__edit" data-action="edit-profile">
          ${escapeHtml(t('settings.profile_edit'))}
        </button>
      </div>`;
  }

  _renderProfileEditForm() {
    const p = this._profile;
    return `
      <form class="settings-row settings-row--stacked settings-profile-form" data-form="profile" novalidate>
        <label class="form-label" for="profile-name-input">${escapeHtml(t('settings.profile_name'))}</label>
        <input class="form-input" id="profile-name-input" type="text"
               value="${escapeHtml(displayName(p))}"
               placeholder="${escapeHtml(t('settings.profile_name_ph'))}"
               autocomplete="off" maxlength="40" />
        <label class="form-label" for="profile-initials-input">${escapeHtml(t('settings.profile_initials'))}</label>
        <input class="form-input" id="profile-initials-input" type="text"
               value="${escapeHtml(p.avatarInitials || '')}"
               placeholder="AB" autocomplete="off" autocapitalize="characters" maxlength="3" />
        <div class="settings-profile-form__actions">
          <button type="button" class="btn btn--ghost" data-action="cancel-profile-edit">
            ${escapeHtml(t('action.cancel'))}
          </button>
          <button type="submit" class="btn btn--primary">
            ${escapeHtml(t('action.save'))}
          </button>
        </div>
      </form>`;
  }

  /** Ouvre ou ferme le formulaire du profil (seule sa carte est redessinée). */
  _setProfileEditing(editing) {
    this._settingsEditingProfile = editing;
    const card = this.container.querySelector('[data-role="profile-card"]');
    if (!card) return;
    card.innerHTML = this._profileCardHtml();
    if (editing) {
      card.querySelector('#profile-name-input')?.focus();
    } else {
      card.querySelector('[data-action="edit-profile"]')?.focus({ preventScroll: true });
    }
  }

  async _saveProfileForm() {
    const nameInput     = this.container.querySelector('#profile-name-input');
    const initialsInput = this.container.querySelector('#profile-initials-input');
    if (!nameInput) return;

    // Un nom vidé — ou laissé au nom par défaut affiché, qui est une traduction —
    // garde le nom enregistré ; des initiales vides reprennent la première lettre du nom
    const typed    = nameInput.value.trim();
    const name     = !typed || typed === displayName(this._profile)
      ? (this._profile.name || defaultProfile().name)
      : typed;
    const initials = initialsInput?.value.trim().toUpperCase().slice(0, 3) ||
                     name.charAt(0).toUpperCase();

    const saved = await this._updateProfile((p) => {
      p.name           = name;
      p.avatarInitials = initials;
    });
    if (saved && !this._destroyed && this._view === 'settings') this._setProfileEditing(false);
  }

  // ---------------------------------------------------------------------------
  // Lignes de réglage
  // ---------------------------------------------------------------------------

  /**
   * Interrupteur : toute la ligne est le <label>, on peut appuyer sur le texte.
   */
  _toggleRow(settingKey, value, labelKey, subKey = null) {
    return `
      <label class="settings-row settings-row--toggle">
        <span class="settings-row__text">
          <span class="settings-row__label">${escapeHtml(t(labelKey))}</span>
          ${subKey ? `<span class="settings-row__sub">${escapeHtml(t(subKey))}</span>` : ''}
        </span>
        <span class="settings-toggle">
          <input class="settings-toggle__input" type="checkbox"
                 data-setting="${escapeHtml(settingKey)}" ${value ? 'checked' : ''} />
          <span class="settings-toggle__slider"></span>
        </span>
      </label>`;
  }

  /**
   * Pastilles de couleur d'accent : Système (couleur de l'OS via le mot-clé
   * CSS AccentColor, masquée si non supporté), défaut, puis préréglages.
   */
  _accentSwatchesHtml() {
    const current = getAccentPref();
    // Teintes = --accent de css/variables.css pour chaque data-accent
    // (les valeurs enregistrées restent les anciennes, cf. ACCENT_PRESETS).
    const swatches = [
      { value: 'default', label: t('settings.accent_default'), css: 'oklch(0.82 0.13 205)', icon: '' },
      { value: '#7c5cbf', label: t('settings.accent_violet'), css: 'oklch(0.74 0.16 300)', icon: '' },
      { value: '#3fae62', label: t('settings.accent_green'),  css: 'oklch(0.82 0.17 150)', icon: '' },
      { value: '#e8892e', label: t('settings.accent_orange'), css: 'oklch(0.77 0.16 55)',  icon: '' },
      { value: '#e05585', label: t('settings.accent_pink'),   css: 'oklch(0.76 0.16 355)', icon: '' },
    ];
    if (supportsSystemAccent()) {
      swatches.push({ value: 'system', label: t('settings.accent_system'),
        css: 'conic-gradient(oklch(0.8 0.08 265), oklch(0.8 0.08 150), oklch(0.8 0.08 30), oklch(0.8 0.08 265))',
        icon: '<i class="fa-solid fa-gear" aria-hidden="true"></i>' });
    }
    // Le bouton fait 44 px (cible tactile) ; la pastille visible est son contenu.
    return swatches.map(s => `
      <button type="button" class="accent-swatch${s.value === current ? ' accent-swatch--active' : ''}"
              data-action="set-accent" data-accent="${escapeHtml(s.value)}"
              title="${escapeHtml(s.label)}" aria-label="${escapeHtml(s.label)}"
              aria-pressed="${s.value === current}">
        <span class="accent-swatch__dot" style="background:${s.css};">${s.icon}</span>
      </button>`).join('');
  }

  _setAccent(value) {
    if (!value) return;
    applyAccent(value);
    this.container.querySelectorAll('[data-action="set-accent"]').forEach((btn) => {
      const active = btn.dataset.accent === value;
      btn.classList.toggle('accent-swatch--active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    this._updateProfile((p) => { p.settings.accentColor = value; });
  }

  // ---------------------------------------------------------------------------
  // Minuteur de repos : durée par défaut
  // ---------------------------------------------------------------------------

  /** Découpe une durée en minutes et secondes (valeur absente ou invalide : 90 s). */
  _restParts(seconds) {
    const total = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 90;
    return { min: Math.floor(total / 60), sec: total % 60 };
  }

  /**
   * Enregistre settings.restTimer.defaultSeconds depuis les deux champs.
   * Seul ce champ est modifié : les durées personnalisées (customDurations),
   * gérées par l'écran de séance, sont laissées telles quelles.
   */
  async _saveRestDuration() {
    const read = (part) => {
      const value = parseInt(this.container.querySelector(`[data-rest="${part}"]`)?.value, 10);
      return Number.isFinite(value) && value > 0 ? value : 0;
    };
    const typed = read('min') * 60 + read('sec');

    // Zéro partout : rien à enregistrer. On ne touche pas aux champs — c'est
    // l'état de passage de quelqu'un qui remplace « 30 min 0 s » par « 0 min
    // 5 s » ; _settleRestInputs rétablit l'affichage s'il en reste là.
    if (typed <= 0) return;

    const total = Math.min(REST_MAX_SECONDS, Math.max(REST_MIN_SECONDS, typed));
    // Affichage normalisé tout de suite (0 min 90 s → 1 min 30 s ; bornes appliquées)
    this._showRestValue(total);

    await this._updateProfile((p) => {
      p.settings.restTimer = { ...(p.settings.restTimer ?? {}), defaultSeconds: total };
    });
  }

  /**
   * Le focus a quitté les deux champs de durée : s'ils sont restés vides ou à
   * zéro (rien n'a été enregistré), ils réaffichent la valeur enregistrée.
   */
  _settleRestInputs() {
    if (this._destroyed || this._view !== 'settings') return;
    const inputs = [...this.container.querySelectorAll('[data-rest]')];
    if (inputs.length === 0 || inputs.includes(document.activeElement)) return;
    const typed = inputs.reduce((sum, input) => sum + (parseInt(input.value, 10) > 0 ? 1 : 0), 0);
    if (typed === 0) this._showRestValue(this._profile.settings.restTimer.defaultSeconds);
  }

  _showRestValue(seconds) {
    const rest = this._restParts(seconds);
    for (const part of ['min', 'sec']) {
      const input = this.container.querySelector(`[data-rest="${part}"]`);
      if (input) input.value = String(rest[part]);
    }
  }

  // ---------------------------------------------------------------------------
  // Installation de l'appli
  // ---------------------------------------------------------------------------

  /** Chemin manuel : contourne le bandeau d'installation et son délai. */
  async _installApp() {
    const state = getInstallState();
    if (state === 'available') {
      const outcome = await requestInstall();
      if (outcome === 'accepted' && !this._destroyed && this._view === 'settings') this._renderSettings();
    } else if (state === 'ios') {
      alertDialog({ title: t('settings.install'), message: t('settings.install_hint_ios') });
    } else if (state === 'unavailable') {
      alertDialog({ title: t('settings.install'), message: t('settings.install_unavailable') });
    }
  }

  // ---------------------------------------------------------------------------
  // Export / import des données (JSON)
  // ---------------------------------------------------------------------------

  async _exportData({ share = false } = {}) {
    // exportData ne rejette jamais : c'est `code` qui dit ce qui s'est passé.
    const result = await exportData({ share });
    if (result.code === 'ok') {
      showToast(result.message, 'success', { duration: 5000 });
      this._refreshBackupInfo();
    } else if (result.code === 'error') {
      // L'export est la seule sauvegarde : son échec reste affiché jusqu'à être lu.
      alertDialog({ title: t('settings.export_failed'), message: result.message });
    }
    // 'cancelled' : l'utilisateur a fermé le sélecteur de documents, rien à dire.
  }

  /** Export CSV (séances ou mesures) : mêmes codes de résultat que exportData, plus 'empty'. */
  async _exportCsv(run) {
    const result = await run();
    if (result.code === 'ok') {
      showToast(result.message, 'success', { duration: 5000 });
    } else if (result.code === 'empty') {
      showToast(result.message, 'info');
    } else if (result.code === 'error') {
      alertDialog({ title: t('settings.export_failed'), message: result.message });
    }
  }

  async _importData() {
    const result = await importData({ confirm: confirmImport });

    switch (result.code) {
      case 'ok':
        await this._reloadAfterImport();
        showToast(result.message, 'success', { duration: 5000 });
        break;
      case 'no_file':
      case 'cancelled':
        break; // choix de l'utilisateur : rien à afficher
      default:
        // session_active, invalid, error : le message dit quoi faire
        alertDialog({ title: t('settings.import_failed'), message: result.message });
    }
  }

  /**
   * Après un import réussi, tout ce qui est affiché est périmé, profil compris.
   * importData écrit le profil directement en base : dbUpdateProfile, sans
   * rien modifier, le relit et émet `profile-changed` pour les autres écrans.
   */
  async _reloadAfterImport() {
    await this._updateProfile(() => {});
    await this._loadData();
    if (this._destroyed) return;

    // Thème et couleur d'accent du profil importé (même règle qu'au démarrage, app.js)
    setTheme(THEMES.includes(this._profile.theme) ? this._profile.theme : getThemePref());
    applyAccent(this._profile.settings.accentColor ?? getAccentPref());

    this._settingsEditingProfile = false;
    this._render();
  }

  // ---------------------------------------------------------------------------
  // Import Strong (CSV)
  // ---------------------------------------------------------------------------

  /**
   * Sélection du fichier CSV → lecture → modale de correspondance des
   * exercices → import atomique → résumé et rechargement des données.
   */
  async _importStrong() {
    let parsed;
    try {
      const text = await pickCsvFile();
      if (text === null) return; // sélection annulée
      parsed = parseStrongCsv(text);
    } catch (err) {
      console.error('[profil] Import Strong :', err);
      alertDialog({ title: t('strong.error_title'), message: err?.message ?? String(err) });
      return;
    }

    if (parsed.workouts.length === 0) {
      alertDialog({ title: t('strong.error_title'), message: t('strong.empty') });
      return;
    }

    // Données fraîches pour les suggestions, la déduplication et les records
    const [exercises, sessions] = await Promise.all([
      dbGetAllExercises(),
      dbGetAllSessions(),
    ]);
    if (this._destroyed) return;

    const suggestions = suggestMatches(parsed.exerciseNames, exercises);
    this._openStrongMappingModal(parsed, exercises, sessions, suggestions);
  }

  /**
   * Modale de correspondance : une ligne par exercice importé (nom + badge
   * « ×N séances ») avec une liste (créer l'exercice / exercice existant,
   * suggestion présélectionnée).
   * @param {{workouts: object[], exerciseNames: {name: string, workoutCount: number}[]}} parsed
   * @param {object[]} exercises   - Exercices existants (catalogue + personnalisés)
   * @param {object[]} sessions    - Séances existantes
   * @param {Map<string, string|null>} suggestions - nom importé → id suggéré
   */
  _openStrongMappingModal(parsed, exercises, sessions, suggestions) {
    const collator = new Intl.Collator(getLocale(), { sensitivity: 'base' });
    const sorted = exercises
      .filter(ex => ex && ex.id && ex.name)
      .sort((a, b) => collator.compare(a.name, b.name));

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
            <option value="create" ${suggestion ? '' : 'selected'}>${escapeHtml(t('strong.create_exercise'))}</option>
            ${optionsHtml}
          </select>
        </div>`;
    }).join('');

    // La modale peut être fermée par « retour » pendant l'import : on ne
    // refermera alors pas une autre modale à sa place.
    const state = { open: true };

    const { el } = openModal(`
      <div class="modal strong-map" role="dialog" aria-modal="true" aria-labelledby="strong-map-title">
        <div class="modal__header">
          <h2 class="modal__title" id="strong-map-title">${escapeHtml(t('strong.map_title'))}</h2>
          <button type="button" class="icon-btn" data-action="strong-cancel" aria-label="${escapeHtml(t('action.close'))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
        <p class="strong-map__sub">${escapeHtml(t('strong.map_sub', { sessions: tn('strong.map_sessions', parsed.workouts.length), exercises: tn('strong.map_exercises', parsed.exerciseNames.length) }))}</p>
        <div class="strong-map__list">
          ${rowsHtml}
        </div>
        <p class="strong-map__error" role="alert" hidden></p>
        <div class="strong-map__footer">
          <button type="button" class="btn btn--ghost" data-action="strong-cancel">${escapeHtml(t('action.cancel'))}</button>
          <button type="button" class="btn btn--primary" data-action="strong-confirm">
            ${escapeHtml(tn('strong.import_btn', parsed.workouts.length))}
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
          this._confirmStrongImport(el, state, parsed, exercises, sessions);
        }
      },
      onClose:   () => { state.open = false; },
      onReplace: () => { state.open = false; },
    });
  }

  /**
   * Lance l'import avec les correspondances choisies. Pendant l'import les
   * boutons sont désactivés ; à la fin, résumé et rechargement des données.
   * En cas d'échec (rien n'est écrit : la transaction est atomique), l'erreur
   * s'affiche DANS la modale, qui reste utilisable — un dialogue la
   * remplacerait et ferait perdre les correspondances choisies.
   * @param {HTMLElement} el - Élément renvoyé par openModal
   * @param {{open: boolean}} state - La modale est-elle encore affichée ?
   */
  async _confirmStrongImport(el, state, parsed, exercises, sessions) {
    if (this._strongImporting) return;
    this._strongImporting = true;

    // Correspondances choisies (nom importé → id | 'create')
    const mapping = new Map();
    el.querySelectorAll('.strong-map__row').forEach(row => {
      const entry  = parsed.exerciseNames[Number(row.dataset.strongIndex)];
      const select = row.querySelector('.strong-map__select');
      if (entry && select) mapping.set(entry.name, select.value);
    });

    const confirmBtn = el.querySelector('[data-action="strong-confirm"]');
    const cancelBtns = el.querySelectorAll('[data-action="strong-cancel"]');
    const errorEl    = el.querySelector('.strong-map__error');
    if (errorEl) errorEl.hidden = true;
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
      if (state.open) closeModal();

      if (!this._destroyed) {
        await this._loadData();
        if (!this._destroyed) this._render();
      }
      alertDialog({
        title: t('strong.done_title'),
        message: t('strong.done', {
          sessions:   tn('strong.done_sessions', result.imported),
          exercises:  tn('strong.done_exercises', result.createdExercises),
          duplicates: tn('strong.done_duplicates', result.skipped),
        }),
      });
    } catch (err) {
      console.error('[profil] Import Strong :', err);
      this._strongImporting = false;
      const message = t('strong.import_error', { error: err?.message ?? String(err) });

      if (!state.open) {
        // Modale fermée entre-temps (bouton retour) : le message s'affiche à part
        alertDialog({ title: t('strong.error_title'), message });
        return;
      }
      if (confirmBtn) {
        confirmBtn.disabled    = false;
        confirmBtn.textContent = tn('strong.import_btn', parsed.workouts.length);
      }
      cancelBtns.forEach(btn => { btn.disabled = false; });
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = false;
        errorEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }
}
