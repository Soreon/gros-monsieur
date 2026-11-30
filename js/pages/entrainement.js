/**
 * entrainement.js — Page Routines/Entraînement
 *
 * Trois vues internes : list | detail | edit
 *   - le détail et l'éditeur sont des sous-vues : chacune ouvre une couche de
 *     page (js/back.js), « retour » les referme une à une (éditeur → détail →
 *     liste, ou éditeur → liste quand on vient de la liste) ;
 *   - l'éditeur travaille sur une copie de la routine ; la quitter avec des
 *     modifications non enregistrées demande une confirmation (bouton
 *     « Annuler », retour, changement d'onglet).
 * Modales : sélecteur d'exercice et menu « type de série » partagés
 * (js/components), éditeur de séries (feuille du bas, propre à la page).
 *
 * Un exercice de routine peut ne plus être dans le catalogue courant :
 *   - archivé  → affiché avec une marque, toujours modifiable ;
 *   - supprimé → affiché comme tel, à retirer depuis l'éditeur.
 * Rien n'est masqué : le nombre d'exercices annoncé est celui des lignes.
 */

import { t, tn } from '../i18n.js';
import {
  uid,
  formatDateShort,
  escapeHtml,
  colorForId,
} from '../utils/helpers.js';
import {
  dbGetAllExercises,
  dbGetAllRoutines,
  dbGetProfile,
  dbPutRoutine,
  dbDelete,
} from '../db.js';
import { openModal, closeModal } from '../components/modal.js';
import { confirmDialog, choiceDialog } from '../components/dialog.js';
import { showToast } from '../components/toast.js';
import { openExercisePicker } from '../components/exercise-picker.js';
import { openSetTypeMenu } from '../components/set-type-menu.js';
import { openPageLayer } from '../back.js';
import { navigate } from '../router.js';

/** Durée d'un minuteur quand le profil n'en fixe pas (secondes). */
const DEFAULT_REST_SECONDS = 90;

/** Déplacement (px) au-delà duquel un appui n'est plus un appui long. */
const LONG_PRESS_SLOP = 10;

// ---------------------------------------------------------------------------
// Class
// ---------------------------------------------------------------------------

export default class EntrainementPage {
  constructor(container) {
    this.container = container;
    this._view = 'list';          // 'list' | 'detail' | 'edit'
    this._routines = [];
    this._exercises = [];          // tous les exercices, archivés compris
    this._exerciseById = new Map();
    this._restDefault = DEFAULT_REST_SECONDS;
    this._selectedRoutine = null;  // routine du détail (reste renseignée sous l'éditeur)
    this._editRoutine = null;      // copie profonde en cours d'édition
    this._editBaseline = null;     // état de la copie à l'ouverture (détection des modifications)
    this._detailLayer = null;      // couches « retour » des sous-vues
    this._editLayer = null;
    this._listScroll = 0;
    this._saving = false;
    this._destroyed = false;
    this._setTypeMenu = null;
    this._longPressTimer = null;
    this._longPressFired = false;
    this._longPressStart = null;
    this._navEl = null;
    this._onNavClick = null;
    this._page = null;
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  async render() {
    await this._loadData();
    this.container.innerHTML = '<div class="page" id="wk-page"></div>';
    this._page = this.container.querySelector('#wk-page');
    this._renderList();
    this._bindGlobalListeners();
  }

  destroy() {
    this._destroyed = true;
    this._setTypeMenu?.close();
    closeModal();
    clearTimeout(this._longPressTimer);
    this._navEl?.removeEventListener('click', this._onNavClick, true);
  }

  /**
   * Fin d'une séance (appelé par le routeur à la place d'une recréation de la
   * page) : les « dernière utilisation » sont périmées, mais une sous-vue
   * ouverte — surtout un éditeur en cours de saisie — doit survivre.
   */
  async onSessionComplete() {
    await this._loadData();
    if (this._destroyed || !this._page) return;

    if (this._view === 'edit' && this._editRoutine) {
      // La copie en cours d'édition ne doit pas réécrire l'ancienne date à
      // l'enregistrement ; le reste de la saisie n'est pas touché.
      const fresh = this._routines.find(r => r.id === this._editRoutine.id);
      if (fresh) this._editRoutine.lastUsedAt = fresh.lastUsedAt ?? null;
      this._reRenderEditorList();
      return;
    }

    if (this._view === 'detail' && this._selectedRoutine) {
      const fresh = this._routines.find(r => r.id === this._selectedRoutine.id);
      if (fresh) {
        this._selectedRoutine = fresh;
        this._renderDetail(fresh);
      } else {
        this._detailLayer?.release();
        this._showList();
      }
      return;
    }

    this._renderList();
  }

  // -------------------------------------------------------------------------
  // Data
  // -------------------------------------------------------------------------

  async _loadData() {
    const [routines, exercises, profile] = await Promise.all([
      dbGetAllRoutines(),
      dbGetAllExercises(),
      dbGetProfile().catch(() => null),
    ]);
    // Archivés compris : une routine peut encore y faire référence. Le
    // sélecteur d'ajout écarte lui-même les archivés.
    this._exercises = exercises;
    this._exerciseById = new Map(exercises.map(ex => [ex.id, ex]));
    const rest = Number(profile?.settings?.restTimer?.defaultSeconds);
    this._restDefault = rest > 0 ? Math.round(rest) : DEFAULT_REST_SECONDS;
    this._routines = routines.sort((a, b) => {
      if (a.lastUsedAt && b.lastUsedAt) return b.lastUsedAt - a.lastUsedAt;
      if (a.lastUsedAt) return -1;
      if (b.lastUsedAt) return 1;
      return b.createdAt - a.createdAt;
    });
  }

  /**
   * État d'une entrée de routine vis-à-vis du catalogue.
   * @returns {{ exercise: object|null, missing: boolean, archived: boolean, name: string }}
   */
  _entryInfo(entry) {
    const exercise = this._exerciseById.get(entry.exerciseId) ?? null;
    if (!exercise) {
      return { exercise: null, missing: true, archived: false, name: t('workout.exercise_deleted') };
    }
    return { exercise, missing: false, archived: !!exercise.isArchived, name: String(exercise.name ?? '') };
  }

  /** Une routine se lance si au moins un de ses exercices existe encore. */
  _isStartable(routine) {
    return (routine.exercises ?? []).some(entry => this._exerciseById.has(entry.exerciseId));
  }

  /** « 3 séries » — les minuteurs intercalés ne sont pas des séries. */
  _setsLabel(entry) {
    const count = (entry.sets ?? []).filter(set => set.type !== 'timer').length;
    return tn('workout.sets_count', count);
  }

  _lastUsedLabel(routine) {
    return routine.lastUsedAt
      ? t('workout.last_used', { date: formatDateShort(routine.lastUsedAt) })
      : t('workout.never_used');
  }

  // -------------------------------------------------------------------------
  // Fragments HTML communs au détail et à l'éditeur
  // -------------------------------------------------------------------------

  /** Pastille de l'exercice : initiale colorée, ou alerte s'il n'existe plus. */
  _entryIconHtml(entry, info, cls) {
    if (info.missing) {
      return `<span class="${cls} ${cls}--missing" aria-hidden="true"><i class="fa-solid fa-triangle-exclamation"></i></span>`;
    }
    const color = colorForId(String(entry.exerciseId));
    const initial = info.name.trim().charAt(0).toUpperCase();
    return `<span class="${cls}" style="background:${color}22;color:${color};" aria-hidden="true">${escapeHtml(initial)}</span>`;
  }

  _archivedBadgeHtml(info) {
    if (!info.archived) return '';
    return `<span class="routine-badge"><i class="fa-solid fa-box-archive" aria-hidden="true"></i>${escapeHtml(t('workout.archived_badge'))}</span>`;
  }

  // -------------------------------------------------------------------------
  // Views
  // -------------------------------------------------------------------------

  _renderList() {
    const routinesHtml = this._routines.length === 0
      ? `<div class="empty-state">
           <i class="fa-solid fa-dumbbell empty-state__icon" aria-hidden="true"></i>
           <p class="empty-state__title">${t('workout.empty')}</p>
           <p class="empty-state__text">${t('workout.empty_sub')}</p>
         </div>`
      : this._routines.map(r => this._buildRoutineCard(r)).join('');

    this._page.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">${t('workout.title')}</h1>
        <div class="page-actions">
          <button type="button" class="btn btn--icon" data-action="new-routine" aria-label="${escapeHtml(t('workout.new_routine'))}">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      <div class="routine-list" id="wk-routine-list">
        <button type="button" class="routine-free-btn" data-action="start-free">
          <i class="fa-solid fa-bolt" style="color:var(--accent);font-size:20px;flex-shrink:0;" aria-hidden="true"></i>
          <div style="flex:1;text-align:left;">
            <div class="routine-free-btn__title">${t('workout.start_empty')}</div>
            <div class="routine-free-btn__sub">${t('workout.free_workout_desc')}</div>
          </div>
          <i class="fa-solid fa-chevron-right" style="color:var(--text-disabled);flex-shrink:0;" aria-hidden="true"></i>
        </button>
        ${routinesHtml}
      </div>`;
  }

  _buildRoutineCard(r) {
    const exCount = r.exercises ? r.exercises.length : 0;
    const exLabel = tn('workout.exercises_count', exCount);
    const id = escapeHtml(r.id);

    // Deux boutons frères : la carte ouvre le détail, « ⋮ » ouvre le menu
    // (qui reste aussi accessible par appui long sur la carte).
    return `
      <div class="routine-card" data-id="${id}">
        <button type="button" class="routine-card__main" data-action="open-routine" data-id="${id}">
          <span class="routine-card__name">${escapeHtml(r.name)}</span>
          <span class="routine-card__meta">
            <i class="fa-regular fa-clock routine-card__meta-icon" aria-hidden="true"></i>
            <span>${escapeHtml(this._lastUsedLabel(r))}</span>
            <span class="routine-card__meta-sep" aria-hidden="true">·</span>
            <span>${exLabel}</span>
          </span>
        </button>
        <button type="button" class="btn btn--icon routine-card__menu" data-action="open-routine-menu" data-id="${id}"
                aria-label="${escapeHtml(t('workout.routine_options', { name: r.name }))}">
          <i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
        </button>
      </div>`;
  }

  _renderDetail(routine) {
    const entries = routine.exercises ?? [];
    const startable = this._isStartable(routine);
    const id = escapeHtml(routine.id);

    const exercisesHtml = entries.length === 0
      ? `<p class="routine-detail__empty">${t('workout.no_exercises')}</p>`
      : entries.map(entry => {
          const info = this._entryInfo(entry);
          const sub = info.missing ? t('workout.exercise_deleted_hint') : this._setsLabel(entry);
          return `
            <div class="routine-detail__exercise-row${info.missing ? ' routine-detail__exercise-row--missing' : ''}">
              ${this._entryIconHtml(entry, info, 'routine-detail__exercise-icon')}
              <div class="routine-detail__exercise-body">
                <div class="routine-detail__exercise-name">
                  <span class="routine-detail__exercise-label">${escapeHtml(info.name)}</span>
                  ${this._archivedBadgeHtml(info)}
                </div>
                <div class="routine-detail__exercise-sets">${escapeHtml(sub)}</div>
              </div>
            </div>`;
        }).join('');

    // Routine vide (ou dont tous les exercices ont disparu) : on dit pourquoi
    // elle ne se lance pas et on offre le chemin pour y remédier.
    const hintHtml = startable ? '' : `
      <div class="routine-detail__hint" id="wk-start-hint">
        <p>${t('workout.start_needs_exercise')}</p>
        <button type="button" class="btn btn--secondary" data-action="edit-selected">
          <i class="fa-solid fa-pen" aria-hidden="true"></i>
          ${t('workout.edit_routine')}
        </button>
      </div>`;

    this._page.innerHTML = `
      <div class="page-header">
        <button type="button" class="btn btn--icon" data-action="back-to-list" aria-label="${escapeHtml(t('action.back'))}">
          <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
        </button>
        <h1 class="page-title">${escapeHtml(routine.name)}</h1>
        <div class="page-actions">
          <button type="button" class="btn btn--icon" data-action="open-routine-menu" data-id="${id}"
                  aria-label="${escapeHtml(t('workout.routine_options', { name: routine.name }))}">
            <i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      <div class="routine-detail">
        <p class="routine-detail__subtitle">
          ${escapeHtml(this._lastUsedLabel(routine))}
          <span aria-hidden="true">·</span>
          <span id="wk-detail-count">${tn('workout.exercises_count', entries.length)}</span>
        </p>
        <div class="routine-detail__exercises">
          ${exercisesHtml}
        </div>
        ${hintHtml}
        <div class="routine-start-wrap">
          <button type="button" class="routine-start-btn" data-action="start-routine" data-id="${id}"
                  ${startable ? '' : 'disabled aria-describedby="wk-start-hint"'}>
            ${t('workout.start_btn')}
          </button>
        </div>
      </div>`;
  }

  _renderEdit() {
    const r = this._editRoutine;
    const title = r.name ? escapeHtml(r.name) : t('workout.new_routine');

    this._page.innerHTML = `
      <div class="page-header">
        <button type="button" class="btn btn--ghost btn--sm" data-action="cancel-edit">
          ${t('action.cancel')}
        </button>
        <h1 class="page-title routine-editor__title">${title}</h1>
        <div class="page-actions">
          <button type="button" class="btn btn--ghost btn--sm" data-action="save-routine">
            ${t('action.save')}
          </button>
        </div>
      </div>
      <div class="routine-editor">
        <div class="input-group">
          <input
            class="input routine-editor__name-input"
            id="wk-name-input"
            type="text"
            placeholder="${escapeHtml(t('workout.routine_name_ph'))}"
            aria-label="${escapeHtml(t('workout.routine_name'))}"
            aria-describedby="wk-name-error"
            value="${escapeHtml(r.name)}"
            autocomplete="off"
            autocorrect="off"
            spellcheck="false"
          >
          <p class="routine-editor__error" id="wk-name-error" role="alert" hidden></p>
        </div>
        <div class="routine-editor__section">
          <div class="routine-editor__section-title">${t('exercises.title')}</div>
          <div class="editor-exercise-list" id="wk-exercise-list">
            ${this._buildEditorExerciseList()}
          </div>
          <button type="button" class="editor-add-exercise-btn" data-action="open-picker">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            ${t('workout.add_exercise')}
          </button>
        </div>
      </div>`;

    const input = this._page.querySelector('#wk-name-input');

    // Focus on name input for new routines
    setTimeout(() => {
      if (input.isConnected && !r.name) input.focus();
    }, 50);

    // Le titre suit la saisie ; le message « nom obligatoire » disparaît dès
    // que l'on tape.
    input.addEventListener('input', () => {
      if (!this._editRoutine) return;
      this._editRoutine.name = input.value;
      const titleEl = this._page.querySelector('.page-title');
      if (titleEl) titleEl.textContent = input.value || t('workout.new_routine');
      this._setNameError(null);
    });
  }

  _buildEditorExerciseList() {
    const entries = this._editRoutine?.exercises ?? [];
    if (entries.length === 0) {
      return `<p class="editor-exercise-list__empty">${t('workout.no_exercises')}</p>`;
    }
    const last = entries.length - 1;
    return entries.map((entry, idx) => {
      const info = this._entryInfo(entry);
      const name = escapeHtml(info.name);
      const icon = this._entryIconHtml(entry, info, 'editor-exercise-item__icon');
      const label = `
        <span class="editor-exercise-item__name">
          <span class="editor-exercise-item__label">${name}</span>
          ${this._archivedBadgeHtml(info)}
        </span>`;

      // Exercice supprimé : plus de séries à régler, la ligne ne sert qu'à
      // être vue, déplacée ou retirée.
      const main = info.missing
        ? `<div class="editor-exercise-item__main">
             ${icon}
             <span class="editor-exercise-item__body">
               ${label}
               <span class="editor-exercise-item__sets">${escapeHtml(t('workout.exercise_deleted_hint'))}</span>
             </span>
           </div>`
        : `<button type="button" class="editor-exercise-item__main" data-action="open-sets-editor" data-idx="${idx}">
             ${icon}
             <span class="editor-exercise-item__body">
               ${label}
               <span class="editor-exercise-item__sets editor-exercise-item__sets--link">
                 ${escapeHtml(this._setsLabel(entry))}
                 <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
               </span>
             </span>
           </button>`;

      return `
        <div class="editor-exercise-item${info.missing ? ' editor-exercise-item--missing' : ''}" data-idx="${idx}">
          ${main}
          <div class="editor-exercise-item__actions">
            <button type="button" class="btn btn--icon editor-exercise-item__move editor-exercise-item__move--up"
                    data-action="move-exercise-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''}
                    aria-label="${escapeHtml(t('workout.move_up', { name: info.name }))}">
              <i class="fa-solid fa-arrow-down" aria-hidden="true"></i>
            </button>
            <button type="button" class="btn btn--icon editor-exercise-item__move"
                    data-action="move-exercise-down" data-idx="${idx}" ${idx === last ? 'disabled' : ''}
                    aria-label="${escapeHtml(t('workout.move_down', { name: info.name }))}">
              <i class="fa-solid fa-arrow-down" aria-hidden="true"></i>
            </button>
            <button type="button" class="btn btn--icon editor-exercise-item__delete"
                    data-action="remove-exercise" data-idx="${idx}"
                    aria-label="${escapeHtml(t('workout.remove_exercise', { name: info.name }))}">
              <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
          </div>
        </div>`;
    }).join('');
  }

  _reRenderEditorList() {
    const listEl = this._page?.querySelector('#wk-exercise-list');
    if (listEl && this._editRoutine) listEl.innerHTML = this._buildEditorExerciseList();
  }

  /** Affiche (ou efface, avec null) le message d'erreur sous le nom. */
  _setNameError(message) {
    const input = this._page?.querySelector('#wk-name-input');
    const errorEl = this._page?.querySelector('#wk-name-error');
    if (!input || !errorEl) return;
    errorEl.textContent = message ?? '';
    errorEl.hidden = !message;
    input.classList.toggle('routine-editor__name-input--invalid', !!message);
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  // -------------------------------------------------------------------------
  // Éditeur : exercices (ajout, ordre)
  // -------------------------------------------------------------------------

  _openExercisePicker() {
    openExercisePicker({
      // Liste complète : le sélecteur écarte lui-même les exercices archivés.
      exercises: this._exercises,
      onPick: (exercise) => {
        if (!this._editRoutine) return;
        this._editRoutine.exercises.push({
          exerciseId: exercise.id,
          sets: [{ type: 'normal', reps: 0, weight: 0 }],
          note: '',
        });
        this._reRenderEditorList();
      },
    });
  }

  /** Échange l'exercice `idx` avec son voisin (`delta` = -1 ou +1). */
  _moveExercise(idx, delta) {
    const list = this._editRoutine?.exercises;
    const to = idx + delta;
    if (!list || idx < 0 || idx >= list.length || to < 0 || to >= list.length) return;
    [list[idx], list[to]] = [list[to], list[idx]];
    this._reRenderEditorList();

    // Le focus suit la ligne déplacée (plusieurs crans d'affilée au clavier) ;
    // en bout de liste le bouton est désactivé, on prend l'autre sens.
    const row = this._page.querySelector(`.editor-exercise-item[data-idx="${to}"]`);
    const same = row?.querySelector(`[data-action="move-exercise-${delta < 0 ? 'up' : 'down'}"]`);
    const other = row?.querySelector(`[data-action="move-exercise-${delta < 0 ? 'down' : 'up'}"]`);
    (same && !same.disabled ? same : other)?.focus({ preventScroll: true });
  }

  // -------------------------------------------------------------------------
  // Sets editor modal (bottom sheet)
  // -------------------------------------------------------------------------

  _openSetsEditor(exIdx) {
    const exEntry = this._editRoutine?.exercises[exIdx];
    if (!exEntry) return;
    const info = this._entryInfo(exEntry);
    if (info.missing) return;
    if (!Array.isArray(exEntry.sets)) exEntry.sets = [];
    const sets = exEntry.sets;

    /** Numéro affiché d'une série : son rang parmi les séries, minuteurs exclus. */
    const setNumber = (si) => sets.slice(0, si + 1).filter(s => s.type !== 'timer').length;

    const typeLabel = (set, si) => {
      if (set.type === 'warmup')  return 'W';
      if (set.type === 'drop')    return 'D';
      if (set.type === 'failure') return 'F';
      return String(setNumber(si));
    };

    const typeClass = (set) => {
      if (set.type === 'warmup')  return 'type-warmup';
      if (set.type === 'drop')    return 'type-drop';
      if (set.type === 'failure') return 'type-failure';
      return 'type-normal';
    };

    const renderSetRow = (set, si) => {
      if (set.type === 'timer') {
        return `
        <div class="sets-editor__set-row sets-editor__set-row--timer" data-si="${si}">
          <span class="sets-editor__timer-icon" aria-hidden="true"><i class="fa-regular fa-stopwatch fa-lg"></i></span>
          <input
            class="sets-editor__input input"
            type="number"
            min="1"
            step="1"
            inputmode="numeric"
            value="${escapeHtml(set.duration ?? this._restDefault)}"
            placeholder="${this._restDefault}"
            aria-label="${escapeHtml(t('workout.timer_duration'))}"
            data-field="duration"
            data-si="${si}"
          >
          <span class="sets-editor__timer-unit">${escapeHtml(t('workout.seconds_short'))}</span>
          <button type="button" class="btn btn--icon sets-editor__remove" data-action="remove-set" data-si="${si}" aria-label="${escapeHtml(t('workout.delete_timer'))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>`;
      }
      const n = setNumber(si);
      return `
        <div class="sets-editor__set-row" data-si="${si}">
          <button type="button" class="sets-editor__set-type ${typeClass(set)}" data-action="show-set-type-picker" data-si="${si}"
                  aria-haspopup="menu" aria-label="${escapeHtml(t('workout.set_type_of', { n }))}">
            ${typeLabel(set, si)}
          </button>
          <input
            class="sets-editor__input input"
            type="number"
            min="0"
            step="0.5"
            inputmode="decimal"
            value="${set.weight > 0 ? escapeHtml(set.weight) : ''}"
            placeholder="—"
            aria-label="${escapeHtml(t('session.col_kg'))}"
            data-field="weight"
            data-si="${si}"
          >
          <input
            class="sets-editor__input input"
            type="number"
            min="0"
            step="1"
            inputmode="numeric"
            value="${set.reps > 0 ? escapeHtml(set.reps) : ''}"
            placeholder="—"
            aria-label="${escapeHtml(t('session.col_reps'))}"
            data-field="reps"
            data-si="${si}"
          >
          <button type="button" class="btn btn--icon sets-editor__remove" data-action="remove-set" data-si="${si}" aria-label="${escapeHtml(t('session.delete_set'))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>`;
    };

    const rowsHtml = () => sets.map(renderSetRow).join('');

    const { el } = openModal(`
      <div class="modal sets-editor" role="dialog" aria-modal="true" aria-label="${escapeHtml(info.name)}">
        <div class="modal__handle"></div>
        <div class="sets-editor__header">
          <span class="sets-editor__title">${escapeHtml(info.name)}</span>
          <button type="button" class="btn btn--icon sets-editor__close" data-action="close-sets-editor" aria-label="${escapeHtml(t('action.close'))}">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
        <div class="sets-editor__body">
          <div class="sets-editor__cols-header">
            <span class="sets-editor__col-side">${t('session.col_set')}</span>
            <span class="sets-editor__col-value">${t('session.col_kg')}</span>
            <span class="sets-editor__col-value">${t('session.col_reps')}</span>
            <span class="sets-editor__col-side"></span>
          </div>
          <div id="wk-sets-rows">${rowsHtml()}</div>
          <button type="button" class="sets-editor__add" data-action="add-set">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            ${t('session.add_series')}
          </button>
        </div>
      </div>`, {
      // Toute fermeture (backdrop, bouton ✗, Escape, retour) resynchronise la
      // liste de l'éditeur
      onClose: () => {
        this._setTypeMenu?.close();
        this._reRenderEditorList();
      },
      onInput: (e) => {
        const field = e.target.dataset.field;
        const si = parseInt(e.target.dataset.si, 10);
        if (!field || isNaN(si) || !sets[si]) return;
        const val = parseFloat(e.target.value) || 0;
        if (field === 'weight')   sets[si].weight = val;
        if (field === 'reps')     sets[si].reps   = val;
        // Champ vidé : la durée par défaut (celle qu'annonce le champ vide)
        if (field === 'duration') sets[si].duration = val >= 1 ? Math.round(val) : this._restDefault;
      },
      onClick: (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;
        const action = target.dataset.action;
        const si = parseInt(target.dataset.si, 10);

        if (action === 'close-sets-editor') {
          closeModal();
          return;
        }
        if (action === 'add-set') {
          const lastSet = [...sets].reverse().find(s => s.type !== 'timer');
          sets.push({
            type: 'normal',
            reps: lastSet ? lastSet.reps : 0,
            weight: lastSet ? lastSet.weight : 0,
          });
          refreshRows();
          return;
        }
        if (action === 'remove-set' && sets[si]) {
          sets.splice(si, 1);
          refreshRows();
          return;
        }
        if (action === 'show-set-type-picker' && sets[si]) {
          showSetTypeMenu(target, si);
          return;
        }
      },
    });
    if (!el) return;

    // Seules les lignes sont redessinées : la feuille ne rejoue pas son
    // animation d'ouverture et garde son défilement.
    const refreshRows = () => {
      const rowsEl = el.querySelector('#wk-sets-rows');
      if (rowsEl) rowsEl.innerHTML = rowsHtml();
    };

    // Menu partagé : il se pose au-dessus de la modale (l'ancien popup maison
    // s'ouvrait derrière elle, invisible).
    const showSetTypeMenu = (btn, si) => {
      this._setTypeMenu = openSetTypeMenu(btn, {
        setNumber: setNumber(si),
        current: sets[si].type || 'normal',
        onType: (type) => {
          if (!sets[si]) return;
          sets[si].type = type;
          refreshRows();
        },
        onAddTimer: () => {
          if (!sets[si]) return;
          if (sets[si + 1]?.type === 'timer') {
            showToast(t('workout.timer_exists'), 'info');
            return;
          }
          sets.splice(si + 1, 0, { type: 'timer', duration: this._restDefault, reps: 0, weight: 0 });
          refreshRows();
        },
      });
    };
  }

  // -------------------------------------------------------------------------
  // Menu d'une routine (bouton « ⋮ » ou appui long)
  // -------------------------------------------------------------------------

  async _openRoutineMenu(id) {
    const routine = this._routines.find(r => r.id === id);
    if (!routine) return;

    const choice = await choiceDialog({
      title: routine.name,
      choices: [
        { value: 'edit',      label: t('workout.edit_routine'),      icon: 'fa-solid fa-pen' },
        { value: 'duplicate', label: t('workout.duplicate_routine'), icon: 'fa-solid fa-copy' },
        { value: 'delete',    label: t('workout.delete_routine'),    icon: 'fa-solid fa-trash', danger: true },
      ],
    });
    if (!choice || this._destroyed || this._view === 'edit') return;

    // La liste a pu être rechargée pendant que le menu était ouvert
    const current = this._routines.find(r => r.id === id);
    if (!current) return;

    if (choice === 'edit') {
      this._showEdit(current);
    } else if (choice === 'duplicate') {
      await this._duplicateRoutine(current);
    } else if (choice === 'delete') {
      const ok = await confirmDialog({
        title: t('workout.delete_confirm'),
        message: t('workout.delete_confirm_sub'),
        confirmLabel: t('action.delete'),
        danger: true,
      });
      if (ok && !this._destroyed) await this._deleteRoutine(id);
    }
  }

  // -------------------------------------------------------------------------
  // Navigation helpers
  // -------------------------------------------------------------------------

  _showList() {
    this._view = 'list';
    this._selectedRoutine = null;
    this._detailLayer = null;
    this._renderList();
    this.container.scrollTop = this._listScroll;
  }

  _showDetail(routine) {
    if (this._view === 'list') this._listScroll = this.container.scrollTop;
    this._view = 'detail';
    this._selectedRoutine = routine;
    // « Retour » et la flèche de l'en-tête passent par le même chemin
    this._detailLayer = openPageLayer(() => this._showList());
    this._renderDetail(routine);
    this.container.scrollTop = 0;
  }

  _showEdit(routine = null) {
    if (this._view === 'list') this._listScroll = this.container.scrollTop;
    this._view = 'edit';
    // _selectedRoutine et la couche du détail restent en place : quitter
    // l'éditeur ouvert depuis le détail y revient.
    this._editRoutine = routine
      ? JSON.parse(JSON.stringify(routine))
      : { id: uid(), name: '', exercises: [], createdAt: Date.now(), updatedAt: Date.now(), lastUsedAt: null };
    if (!Array.isArray(this._editRoutine.exercises)) this._editRoutine.exercises = [];
    this._editBaseline = this._editSnapshot();
    this._editLayer = openPageLayer(() => this._onEditBack());
    this._renderEdit();
    this.container.scrollTop = 0;
  }

  /** Ce qui compte comme « contenu » de la routine en cours d'édition. */
  _editSnapshot() {
    const r = this._editRoutine;
    return JSON.stringify([String(r.name ?? '').trim(), r.exercises]);
  }

  _isDirty() {
    return this._view === 'edit' && !!this._editRoutine && this._editSnapshot() !== this._editBaseline;
  }

  _confirmDiscard() {
    return confirmDialog({
      title: t('workout.discard_title'),
      message: t('workout.discard_message'),
      confirmLabel: t('workout.discard_confirm'),
      cancelLabel: t('workout.discard_cancel'),
      danger: true,
    });
  }

  /**
   * « Retour » a dépilé la couche de l'éditeur. S'il reste des modifications,
   * l'éditeur n'est pas quitté pour autant : sa couche est rouverte (le
   * prochain « retour » repassera ici) et la confirmation est demandée.
   */
  _onEditBack() {
    this._editLayer = null;
    if (this._isDirty()) {
      this._editLayer = openPageLayer(() => this._onEditBack());
    }
    this._requestLeaveEdit();
  }

  /** Quitte l'éditeur, après confirmation s'il y a des modifications. */
  async _requestLeaveEdit() {
    if (this._view !== 'edit') return;
    if (this._isDirty() && !(await this._confirmDiscard())) return;
    if (this._destroyed || this._view !== 'edit') return;
    this._leaveEdit();
  }

  /** Ferme l'éditeur sans rien demander : retour au détail s'il est dessous, sinon à la liste. */
  _leaveEdit() {
    this._editLayer?.release();
    this._editLayer = null;
    this._editRoutine = null;
    this._editBaseline = null;

    if (this._detailLayer?.isOpen && this._selectedRoutine) {
      const routine = this._routines.find(r => r.id === this._selectedRoutine.id);
      if (routine) {
        this._view = 'detail';
        this._selectedRoutine = routine;
        this._renderDetail(routine);
        this.container.scrollTop = 0;
        return;
      }
    }
    this._detailLayer?.release();
    this._showList();
  }

  // -------------------------------------------------------------------------
  // CRUD helpers
  // -------------------------------------------------------------------------

  async _saveRoutine() {
    if (this._saving || !this._editRoutine) return;
    const nameInput = this._page.querySelector('#wk-name-input');
    const name = (nameInput ? nameInput.value : this._editRoutine.name).trim();
    if (!name) {
      this._setNameError(t('workout.name_required'));
      nameInput?.focus();
      return;
    }

    this._saving = true;
    const routine = this._editRoutine;
    try {
      routine.name = name;
      routine.updatedAt = Date.now();
      await dbPutRoutine(routine);
    } catch (err) {
      console.error('[Entrainement] Enregistrement de la routine impossible :', err);
      showToast(t('state.error'), 'error');
      return;
    } finally {
      this._saving = false;
    }
    if (this._destroyed) return;

    const idx = this._routines.findIndex(r => r.id === routine.id);
    if (idx >= 0) this._routines[idx] = { ...routine };
    else this._routines.unshift({ ...routine });
    // Court : le message recouvre l'en-tête de la vue où l'on revient
    showToast(t('state.saved'), 'success', { duration: 2000 });
    this._leaveEdit();
  }

  async _deleteRoutine(id) {
    await dbDelete('routines', id);
    this._routines = this._routines.filter(r => r.id !== id);
    showToast(t('state.deleted'));
    if (this._view === 'detail') {
      // Le détail affichait cette routine : sa couche part avec elle
      this._detailLayer?.release();
      this._showList();
    } else {
      this._renderList();
    }
  }

  async _duplicateRoutine(original) {
    const copy = {
      ...JSON.parse(JSON.stringify(original)),
      id: uid(),
      name: t('workout.copy_name', { name: original.name }),
      lastUsedAt: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await dbPutRoutine(copy);
    this._routines.unshift(copy);
    showToast(t('workout.duplicated'));
    // Depuis le détail, on y reste (le message suffit) ; la copie est en tête de liste.
    if (this._view === 'list' && !this._destroyed) this._renderList();
  }

  // -------------------------------------------------------------------------
  // Event binding
  // -------------------------------------------------------------------------

  _bindGlobalListeners() {
    // ESC : la fermeture des modales est gérée par le composant modal

    // Delegated click handler on the page container
    this._page.addEventListener('click', e => this._onPageClick(e));

    // Long-press on routine cards opens the action menu (raccourci : le
    // bouton « ⋮ » de la carte fait la même chose)
    this._page.addEventListener('pointerdown',  e  => this._onPointerDown(e));
    this._page.addEventListener('pointerup',    ()  => clearTimeout(this._longPressTimer));
    this._page.addEventListener('pointercancel',()  => clearTimeout(this._longPressTimer));
    this._page.addEventListener('pointermove',  e  => this._onPointerMove(e));

    // Changement d'onglet avec un éditeur modifié : le routeur détruirait la
    // page sans prévenir. On intercepte l'appui sur la barre du bas (en
    // capture, avant son propre écouteur) le temps de demander confirmation.
    this._navEl = document.getElementById('bottom-nav');
    this._onNavClick = (e) => {
      if (!this._isDirty()) return;
      const route = e.target.closest?.('.bottom-nav__item')?.dataset.route;
      if (!route) return;
      e.preventDefault();
      e.stopPropagation();
      this._confirmDiscard().then((ok) => {
        if (!ok || this._destroyed) return;
        // Plus rien à perdre : l'éditeur est abandonné, puis on suit l'onglet
        // demandé (navigate attend que l'historique des couches soit stable).
        this._leaveEdit();
        navigate(route);
      });
    };
    this._navEl?.addEventListener('click', this._onNavClick, true);
  }

  _onPointerDown(e) {
    clearTimeout(this._longPressTimer);
    // Nouveau geste : l'appui long précédent est soldé. (Au doigt, aucun clic
    // ne suit un appui long : sans cette remise à zéro, l'appui suivant sur
    // la page serait pris pour son « clic fantôme » et ignoré.)
    this._longPressFired = false;
    this._longPressStart = null;
    const card = e.target.closest('.routine-card');
    // Le bouton « ⋮ » ouvre déjà le menu à l'appui simple
    if (!card || e.target.closest('.routine-card__menu')) return;
    this._longPressStart = { x: e.clientX, y: e.clientY };
    this._longPressTimer = setTimeout(() => {
      this._longPressFired = true;
      this._openRoutineMenu(card.dataset.id);
    }, 500);
  }

  _onPointerMove(e) {
    // Un doigt posé tremble toujours un peu : seul un vrai déplacement
    // (défilement de la liste) annule l'appui long.
    const start = this._longPressStart;
    if (!start) return;
    if (Math.abs(e.clientX - start.x) > LONG_PRESS_SLOP || Math.abs(e.clientY - start.y) > LONG_PRESS_SLOP) {
      clearTimeout(this._longPressTimer);
      this._longPressStart = null;
    }
  }

  _startSession(routineId) {
    this.container.dispatchEvent(
      new CustomEvent('start-session', {
        bubbles: true,
        detail: { routineId },
      })
    );
  }

  _onPageClick(e) {
    // Ignore the ghost click fired on pointer release after a long-press
    if (this._longPressFired) {
      this._longPressFired = false;
      return;
    }

    const target = e.target.closest('[data-action]');
    if (!target) return;

    const action = target.dataset.action;

    switch (action) {
      case 'new-routine':
        this._showEdit(null);
        break;

      case 'open-routine': {
        const routine = this._routines.find(r => r.id === target.dataset.id);
        if (routine) this._showDetail(routine);
        break;
      }

      case 'back-to-list':
        // close() → onClose de la couche → _showList()
        if (!this._detailLayer?.close()) this._showList();
        break;

      case 'cancel-edit':
        this._requestLeaveEdit();
        break;

      case 'save-routine':
        this._saveRoutine();
        break;

      case 'edit-selected':
        if (this._selectedRoutine) this._showEdit(this._selectedRoutine);
        break;

      case 'open-picker':
        this._openExercisePicker();
        break;

      case 'open-sets-editor': {
        const idx = parseInt(target.dataset.idx, 10);
        if (!isNaN(idx)) this._openSetsEditor(idx);
        break;
      }

      case 'move-exercise-up':
      case 'move-exercise-down': {
        const idx = parseInt(target.dataset.idx, 10);
        if (!isNaN(idx)) this._moveExercise(idx, action === 'move-exercise-up' ? -1 : 1);
        break;
      }

      case 'remove-exercise': {
        const idx = parseInt(target.dataset.idx, 10);
        if (!isNaN(idx) && this._editRoutine) {
          this._editRoutine.exercises.splice(idx, 1);
          this._reRenderEditorList();
        }
        break;
      }

      case 'open-routine-menu':
        this._openRoutineMenu(target.dataset.id);
        break;

      case 'start-routine': {
        const routine = this._routines.find(r => r.id === target.dataset.id);
        if (!routine) break;
        if (!this._isStartable(routine)) {
          // Le bouton est désactivé dans ce cas ; filet de sécurité
          showToast(t('workout.start_needs_exercise'), 'warning');
          break;
        }
        this._startSession(routine.id);
        break;
      }

      case 'start-free':
        this._startSession(null);
        break;
    }
  }
}
