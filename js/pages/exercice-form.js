// =============================================================================
// js/pages/exercice-form.js — Création, modification et suppression d'un exercice
// =============================================================================
//
// Code partagé par la liste des exercices (js/pages/exercices.js) et la fiche
// d'un exercice (js/pages/exercice-fiche.js) : un seul formulaire pour créer
// et pour modifier, et une seule écriture en base par opération.
//
//   openExerciseForm({ exercise, onSaved })   formulaire (création si `exercise` absent)
//   openOptionPicker({ title, options, current, onPick })   liste de choix en modale
//   createExercise / updateExercise / deleteExercise / setExerciseArchived
//   updateExerciseExtras(id, { note, rest })   note et repos, catalogue compris
//   countExerciseUsage(id) → { routines, sessions }
//   confirmAndDeleteExercise(exercise) → Promise<boolean>
//
// Règles :
// - Seuls les exercices personnalisés (isCustom === true) se modifient et se
//   suppriment : ceux du catalogue sont réalignés sur le catalogue à chaque
//   nouvelle version (syncExerciseCatalog), un renommage serait écrasé.
// - Le nom est unique. L'index `name` de la base compare au caractère près ;
//   on refuse en plus les noms qui ne diffèrent que par la casse, les accents
//   ou les espaces (« Curl marteau » / « curl  marteau »), que l'utilisateur
//   ne distinguerait pas dans une liste.
// - Un renommage réécrit aussi le nom recopié dans les séances
//   (`exercises[].exerciseName`, affiché par l'historique), dans la même
//   transaction : en cas d'échec, ni l'exercice ni les séances ne changent.
// - Une suppression retire l'exercice des routines dans la même transaction.
//   Les séances gardent leur copie du nom : l'historique reste lisible.
// - Modification et suppression sont refusées pendant une séance : l'écran de
//   séance garde une copie des exercices chargée à son démarrage et la réécrit
//   en fin de séance (compteur d'utilisation) — il rétablirait l'ancien nom,
//   ou l'exercice supprimé.

import { t, tn } from '../i18n.js';
import { uid, escapeHtml, normalize } from '../utils/helpers.js';
import {
  dbGetAllExercises,
  dbGetAllRoutines,
  dbGetAllSessions,
  dbPutExercise,
  dbTransaction,
} from '../db.js';
import { getState } from '../store.js';
import { openModal, closeModal } from '../components/modal.js';
import { confirmDialog } from '../components/dialog.js';
import { showToast } from '../components/toast.js';

// ── Listes de référence ──────────────────────────────────────────────────────

/** Catégories d'exercice, dans l'ordre d'affichage (libellés `cat.*`). */
export const CATEGORIES = [
  'barbell', 'dumbbell', 'machine', 'bodyweight',
  'assisted_bw', 'reps_only', 'cardio', 'duration',
];

/** Groupes musculaires, dans l'ordre d'affichage (libellés `muscle.*`). */
export const MUSCLE_GROUPS = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms',
  'legs', 'glutes', 'core', 'full_body', 'cardio', 'other',
];

const DEFAULT_CATEGORY = 'barbell';
const NAME_MAX_LENGTH = 80;

/** Libellé traduit, ou le code brut si la traduction manque (donnée importée). */
function _label(prefix, value) {
  if (!value) return '';
  const key = `${prefix}.${value}`;
  const label = t(key);
  return label === key ? String(value) : label;
}

/** Libellé d'une catégorie ('' si aucune). */
export const categoryLabel = (category) => _label('cat', category);

/** Libellé d'un groupe musculaire ('' si aucun). */
export const muscleLabel = (group) => _label('muscle', group);

// ── Règles de nom ────────────────────────────────────────────────────────────

/** Nom tel qu'il est enregistré : espaces de bord retirés, espaces multiples réduits. */
export function cleanExerciseName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim();
}

/** Clé de comparaison de deux noms (casse, accents et espaces ignorés). */
const _nameKey = (name) => normalize(cleanExerciseName(name));

/**
 * Erreur métier de ce module. `code` :
 *   'name_required' | 'duplicate' | 'duplicate_archived' | 'not_found' |
 *   'not_custom' | 'session_active'
 */
export class ExerciseError extends Error {
  constructor(code) {
    super(`[exercices] ${code}`);
    this.name = 'ExerciseError';
    this.code = code;
  }
}

/** Message à afficher pour une erreur d'enregistrement. */
export function exerciseErrorMessage(err) {
  switch (err?.code) {
    case 'name_required':      return t('exercises.name_required');
    case 'duplicate':          return t('exercises.duplicate_name');
    case 'duplicate_archived': return t('exercises.duplicate_name_archived');
    case 'not_found':          return t('exercises.detail_not_found');
    case 'not_custom':         return t('exercises.detail_catalog_hint');
    case 'session_active':     return t('exercises.session_active');
  }
  // Filet : l'index unique de la base a refusé l'écriture
  if (err?.name === 'ConstraintError') return t('exercises.duplicate_name');
  return err?.message ? `${t('state.error')} : ${err.message}` : t('state.error');
}

/** Lève ExerciseError si un AUTRE exercice porte déjà ce nom. */
async function _assertNameFree(name, selfId) {
  const key = _nameKey(name);
  const clash = (await dbGetAllExercises()).find(
    (ex) => ex.id !== selfId && _nameKey(ex.name) === key
  );
  if (clash) throw new ExerciseError(clash.isArchived ? 'duplicate_archived' : 'duplicate');
}

/** true si une séance est en cours (voir l'en-tête : modification refusée). */
const _sessionActive = () => Boolean(getState('activeSession'));

// ── Écritures en base ────────────────────────────────────────────────────────

/**
 * Crée un exercice personnalisé.
 * @param {{ name: string, category?: string, muscleGroup?: string }} fields
 * @returns {Promise<object>} l'exercice enregistré
 * @throws {ExerciseError} 'name_required' | 'duplicate' | 'duplicate_archived'
 */
export async function createExercise({ name, category, muscleGroup } = {}) {
  const cleanName = cleanExerciseName(name);
  if (!cleanName) throw new ExerciseError('name_required');
  await _assertNameFree(cleanName, null);

  const exercise = {
    id:          uid(),
    name:        cleanName,
    category:    category || DEFAULT_CATEGORY,
    muscleGroup: muscleGroup || '',
    isCustom:    true,
    isArchived:  false,
    usageCount:  0,
    createdAt:   Date.now(),
  };
  try {
    await dbPutExercise(exercise);
  } catch (err) {
    throw err?.name === 'ConstraintError' ? new ExerciseError('duplicate') : err;
  }
  return exercise;
}

/**
 * Modifie un exercice personnalisé (nom, catégorie, groupe musculaire). Si le
 * nom change, il est aussi réécrit dans toutes les séances qui contiennent
 * l'exercice — le tout dans une seule transaction.
 *
 * @param {string} id
 * @param {{ name: string, category?: string, muscleGroup?: string }} fields
 * @returns {Promise<{ exercise: object, sessionsUpdated: number }>}
 * @throws {ExerciseError} 'name_required' | 'duplicate' | 'duplicate_archived' |
 *   'not_found' | 'not_custom' | 'session_active'
 */
export async function updateExercise(id, { name, category, muscleGroup } = {}) {
  if (_sessionActive()) throw new ExerciseError('session_active');
  const cleanName = cleanExerciseName(name);
  if (!cleanName) throw new ExerciseError('name_required');
  await _assertNameFree(cleanName, id);

  let saved = null;
  let sessionsUpdated = 0;
  let failure = null;

  try {
    await dbTransaction(['exercises', 'sessions'], 'readwrite', (tx) => {
      const exStore = tx.objectStore('exercises');
      const getReq  = exStore.get(id);

      getReq.onsuccess = () => {
        try {
          const current = getReq.result;
          if (!current) throw new ExerciseError('not_found');
          if (current.isCustom !== true) throw new ExerciseError('not_custom');

          // Relu dans la transaction : `usageCount` et `isArchived` ne sont
          // pas écrasés par une copie gardée à l'écran.
          saved = {
            ...current,
            name:        cleanName,
            category:    category || current.category || DEFAULT_CATEGORY,
            muscleGroup: muscleGroup || '',
            updatedAt:   Date.now(),
          };
          const putReq = exStore.put(saved);
          // Nom pris entre la vérification et l'écriture : la transaction
          // s'annule d'elle-même, on retient seulement la vraie cause.
          putReq.onerror = () => {
            failure = putReq.error?.name === 'ConstraintError'
              ? new ExerciseError('duplicate')
              : putReq.error;
          };

          if (current.name === cleanName) return;

          const cursorReq = tx.objectStore('sessions').openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) return;
            try {
              const session = cursor.value;
              let touched = false;
              for (const block of (Array.isArray(session.exercises) ? session.exercises : [])) {
                if (block && block.exerciseId === id && block.exerciseName !== cleanName) {
                  block.exerciseName = cleanName;
                  touched = true;
                }
              }
              if (touched) {
                cursor.update(session);
                sessionsUpdated++;
              }
              cursor.continue();
            } catch (err) {
              failure = err;
              tx.abort();
            }
          };
        } catch (err) {
          failure = err;
          tx.abort();
        }
      };
    });
  } catch (err) {
    // L'erreur d'origine est plus parlante que « transaction annulée ».
    throw failure ?? err;
  }

  return { exercise: saved, sessionsUpdated };
}

/**
 * Archive ou restaure un exercice (personnalisé ou du catalogue). Ne touche ni
 * aux routines ni aux séances : un exercice archivé reste dans les routines
 * qui l'utilisent, il n'est simplement plus proposé dans les listes.
 * @param {string} id
 * @param {boolean} archived
 * @returns {Promise<object|null>} l'exercice enregistré, null s'il n'existe plus
 */
export async function setExerciseArchived(id, archived) {
  let saved = null;
  await dbTransaction('exercises', 'readwrite', (tx) => {
    const store = tx.objectStore('exercises');
    const req = store.get(id);
    req.onsuccess = () => {
      if (!req.result) return;
      saved = { ...req.result, isArchived: Boolean(archived) };
      store.put(saved);
    };
  });
  return saved;
}

// ── Note et préférences (tous les exercices, catalogue compris) ──────────────

/** Types de série qui ont leur durée de repos (clés de `exercise.rest`). */
export const REST_KINDS = ['work', 'warmup', 'drop'];

/** Longueur maximale de la note d'un exercice. */
export const NOTE_MAX_LENGTH = 2000;

/** Repos le plus long accepté pour un exercice (secondes). */
const REST_MAX_SECONDS = 3600;

/**
 * Enregistre la note personnelle et/ou les durées de repos d'un exercice.
 *
 * Contrairement au nom, à la catégorie et au groupe musculaire, ces champs
 * appartiennent à l'utilisateur même sur un exercice du catalogue : la
 * synchronisation du catalogue ne les connaît pas et les laisse en place. Ils
 * s'enregistrent aussi pendant une séance (l'exercice est relu et réécrit dans
 * une transaction, comme le fait la fin de séance pour `usageCount`).
 *
 *  - `note` : texte libre ; vide → le champ est retiré.
 *  - `rest` : `{ work, warmup, drop }` en secondes, chaque clé facultative.
 *    Pour une clé : nombre > 0 = durée ; 0 = pas de repos ; `null` = revenir au
 *    réglage par défaut (la clé est retirée). Une clé absente de `rest` n'est
 *    pas modifiée. `exercise.rest` disparaît quand il n'a plus aucune clé.
 *
 * @param {string} id
 * @param {{ note?: string, rest?: { work?: number|null, warmup?: number|null, drop?: number|null } }} patch
 * @returns {Promise<object|null>} l'exercice enregistré, null s'il n'existe plus
 */
export async function updateExerciseExtras(id, patch = {}) {
  let saved = null;
  await dbTransaction('exercises', 'readwrite', (tx) => {
    const store = tx.objectStore('exercises');
    const req = store.get(id);
    req.onsuccess = () => {
      if (!req.result) return;
      const next = { ...req.result };

      if (patch.note !== undefined) {
        const note = String(patch.note ?? '').trim().slice(0, NOTE_MAX_LENGTH);
        if (note) next.note = note;
        else delete next.note;
      }

      if (patch.rest && typeof patch.rest === 'object') {
        const rest = { ...(next.rest && typeof next.rest === 'object' ? next.rest : {}) };
        for (const kind of REST_KINDS) {
          if (!(kind in patch.rest)) continue;
          const seconds = patch.rest[kind];
          if (seconds === null || seconds === undefined || !Number.isFinite(Number(seconds))) {
            delete rest[kind];
          } else {
            rest[kind] = Math.min(REST_MAX_SECONDS, Math.max(0, Math.round(Number(seconds))));
          }
        }
        if (Object.keys(rest).length > 0) next.rest = rest;
        else delete next.rest;
      }

      saved = next;
      store.put(next);
    };
  });
  return saved;
}

/**
 * Nombre de routines et de séances qui contiennent l'exercice.
 * @param {string} id
 * @returns {Promise<{ routines: number, sessions: number }>}
 */
export async function countExerciseUsage(id) {
  const [routines, sessions] = await Promise.all([dbGetAllRoutines(), dbGetAllSessions()]);
  const uses = (record) =>
    Array.isArray(record?.exercises) && record.exercises.some((e) => e && e.exerciseId === id);
  return {
    routines: routines.filter(uses).length,
    sessions: sessions.filter(uses).length,
  };
}

/**
 * Supprime un exercice personnalisé et le retire des routines, dans une seule
 * transaction. Les séances ne sont pas modifiées.
 * @param {string} id
 * @returns {Promise<{ deleted: boolean, routinesUpdated: number }>}
 *   `deleted` vaut false si l'exercice n'existait déjà plus
 * @throws {ExerciseError} 'not_custom' | 'session_active'
 */
export async function deleteExercise(id) {
  if (_sessionActive()) throw new ExerciseError('session_active');

  const result = { deleted: false, routinesUpdated: 0 };
  let failure = null;

  try {
    await dbTransaction(['exercises', 'routines'], 'readwrite', (tx) => {
      const exStore = tx.objectStore('exercises');
      const getReq  = exStore.get(id);

      getReq.onsuccess = () => {
        try {
          const current = getReq.result;
          if (!current) return;
          if (current.isCustom !== true) throw new ExerciseError('not_custom');

          exStore.delete(id);
          result.deleted = true;

          const cursorReq = tx.objectStore('routines').openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) return;
            try {
              const routine = cursor.value;
              if (Array.isArray(routine.exercises)) {
                const kept = routine.exercises.filter((e) => !(e && e.exerciseId === id));
                if (kept.length !== routine.exercises.length) {
                  cursor.update({ ...routine, exercises: kept, updatedAt: Date.now() });
                  result.routinesUpdated++;
                }
              }
              cursor.continue();
            } catch (err) {
              failure = err;
              tx.abort();
            }
          };
        } catch (err) {
          failure = err;
          tx.abort();
        }
      };
    });
  } catch (err) {
    throw failure ?? err;
  }

  return result;
}

/**
 * Demande confirmation (en indiquant combien de routines et de séances
 * utilisent l'exercice), puis supprime. Affiche un message de résultat.
 * @param {object} exercise
 * @returns {Promise<boolean>} true si l'exercice a été supprimé
 */
export async function confirmAndDeleteExercise(exercise) {
  if (!exercise || exercise.isCustom !== true) return false;
  if (_sessionActive()) {
    showToast(t('exercises.session_active'), 'warning', { duration: 5000 });
    return false;
  }

  const usage = await countExerciseUsage(exercise.id);
  const lines = [];
  if (usage.routines > 0) lines.push(tn('exercises.delete_routines', usage.routines));
  if (usage.sessions > 0) lines.push(tn('exercises.delete_sessions', usage.sessions));
  if (lines.length === 0) lines.push(t('exercises.delete_unused'));
  lines.push(t('exercises.delete_final'));

  const confirmed = await confirmDialog({
    title:        t('exercises.delete_title', { name: exercise.name }),
    message:      lines.join('\n'),
    confirmLabel: t('action.delete'),
    danger:       true,
  });
  if (!confirmed) return false;

  try {
    await deleteExercise(exercise.id);
  } catch (err) {
    console.error('[Exercices] Suppression impossible :', err);
    showToast(exerciseErrorMessage(err), 'error', { duration: 5000 });
    return false;
  }
  showToast(t('exercises.deleted'));
  return true;
}

// ── Liste de choix en modale ─────────────────────────────────────────────────

/**
 * Ouvre une liste de choix (un seul choix possible) dans la modale.
 *
 * @param {object}   opts
 * @param {string}   opts.title
 * @param {Array<{ value: string, label: string }>} opts.options
 * @param {string}   [opts.current]    - valeur cochée
 * @param {(value: string) => void} opts.onPick
 * @param {() => void} [opts.onCancel] - fermée sans choix (fond, Échap, retour)
 * @param {() => void} [opts.onReplace] - remplacée par une autre modale
 * @param {boolean}  [opts.closeOnPick=true] - false : `onPick` ouvre lui-même la
 *   modale suivante (enchaînement sans refermer le fond)
 */
export function openOptionPicker({
  title, options, current = '', onPick, onCancel, onReplace, closeOnPick = true,
}) {
  let picked = false;

  const html = `
    <div class="modal picker-modal" role="dialog" aria-modal="true" aria-labelledby="ex-picker-title">
      <div class="modal__handle" aria-hidden="true"></div>
      <h2 class="modal__title" id="ex-picker-title">${escapeHtml(title)}</h2>
      <div class="picker-modal__options" role="radiogroup" aria-labelledby="ex-picker-title">
        ${options.map((opt) => {
          const selected = opt.value === current;
          return `
            <button type="button" role="radio" aria-checked="${selected}"
                    class="picker-option${selected ? ' picker-option--selected' : ''}"
                    data-value="${escapeHtml(opt.value)}">
              <span class="picker-option__label">${escapeHtml(opt.label)}</span>
              <i class="fa-solid fa-check picker-option__check" aria-hidden="true"></i>
            </button>`;
        }).join('')}
      </div>
    </div>`;

  const { el } = openModal(html, {
    onClick: (e) => {
      const opt = e.target.closest('.picker-option');
      if (!opt || picked) return;
      picked = true;
      if (closeOnPick) closeModal();
      onPick(opt.dataset.value);
    },
    onClose: () => {
      if (!picked && typeof onCancel === 'function') onCancel();
    },
    onReplace,
  });
  if (!el) return;

  // Clavier : le choix courant reçoit le focus, les flèches parcourent la liste.
  const buttons = [...el.querySelectorAll('.picker-option')];
  el.querySelector('.picker-modal__options')?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const index = buttons.indexOf(document.activeElement);
    if (index === -1) return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].focus();
  });
  (el.querySelector('.picker-option--selected') ?? buttons[0])?.focus({ preventScroll: true });
  el.querySelector('.picker-option--selected')?.scrollIntoView({ block: 'nearest' });
}

// ── Formulaire (création et modification) ────────────────────────────────────

/**
 * Ouvre le formulaire d'un exercice : création si `exercise` est absent,
 * modification sinon (exercice personnalisé seulement).
 *
 * Les listes « catégorie » et « partie du corps » remplacent le formulaire
 * dans la modale puis y reviennent, choix fait ou non : « retour » depuis une
 * liste ramène au formulaire (saisie conservée), « retour » depuis le
 * formulaire le ferme.
 *
 * @param {object} [opts]
 * @param {object} [opts.exercise] - exercice à modifier
 * @param {(exercise: object, info: { created: boolean, sessionsUpdated: number }) => void} [opts.onSaved]
 * @returns {{ close: () => void } | null} null si le formulaire n'a pas pu
 *   s'ouvrir (exercice du catalogue, séance en cours : un message est affiché)
 */
export function openExerciseForm({ exercise = null, onSaved } = {}) {
  const editing = Boolean(exercise);

  if (editing && exercise.isCustom !== true) {
    showToast(t('exercises.detail_catalog_hint'), 'info', { duration: 5000 });
    return null;
  }
  if (editing && _sessionActive()) {
    showToast(t('exercises.session_active'), 'warning', { duration: 5000 });
    return null;
  }

  const form = {
    name:        exercise?.name ?? '',
    category:    exercise?.category || DEFAULT_CATEGORY,
    muscleGroup: exercise?.muscleGroup || '',
  };
  let error    = '';     // message affiché sous le nom
  let saving   = false;
  let disposed = false;  // le formulaire est fermé pour de bon
  let swapping = false;  // remplacement de modale voulu par nous (formulaire ⇄ liste)

  /** Ouvre une de NOS modales ; un remplacement par une modale étrangère nous clôt. */
  const show = (open) => {
    swapping = true;
    try {
      return open(() => { if (!swapping) disposed = true; });
    } finally {
      swapping = false;
    }
  };

  const showForm = (focus = 'name') => {
    if (disposed) return;
    const title = editing ? t('exercises.edit_title') : t('exercises.new_title');

    const { el } = show((onReplace) => openModal(`
      <div class="modal exercise-form" role="dialog" aria-modal="true" aria-labelledby="ex-form-title">
        <form id="ex-form" novalidate autocomplete="off">
          <div class="exercise-form__header">
            <button type="button" class="btn btn--ghost exercise-form__btn" data-action="form-cancel">
              ${escapeHtml(t('action.cancel'))}
            </button>
            <h2 class="exercise-form__title" id="ex-form-title">${escapeHtml(title)}</h2>
            <button type="submit" class="btn btn--ghost exercise-form__btn exercise-form__btn--save"
                    data-action="form-save" ${cleanExerciseName(form.name) ? '' : 'disabled'}>
              ${escapeHtml(t('action.save'))}
            </button>
          </div>
          <div class="exercise-form__body">
            <div class="input-group">
              <label class="input-label" for="ex-form-name">${escapeHtml(t('exercises.name'))}</label>
              <input class="input" id="ex-form-name" name="name" type="text"
                     maxlength="${NAME_MAX_LENGTH}"
                     placeholder="${escapeHtml(t('exercises.name_ph'))}"
                     value="${escapeHtml(form.name)}"
                     aria-describedby="ex-form-error" ${error ? 'aria-invalid="true"' : ''}
                     autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
              <p class="exercise-form__error${error ? '' : ' hidden'}" id="ex-form-error" role="alert">${escapeHtml(error)}</p>
            </div>
            <div class="input-group">
              <span class="input-label" id="ex-form-cat-label">${escapeHtml(t('exercises.category'))}</span>
              <button type="button" class="select-btn" data-action="form-pick-category"
                      aria-haspopup="dialog" aria-labelledby="ex-form-cat-label ex-form-cat-value">
                <span id="ex-form-cat-value">${escapeHtml(categoryLabel(form.category))}</span>
                <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </button>
            </div>
            <div class="input-group">
              <span class="input-label" id="ex-form-muscle-label">${escapeHtml(t('exercises.muscle_group'))}</span>
              <button type="button" class="select-btn" data-action="form-pick-muscle"
                      aria-haspopup="dialog" aria-labelledby="ex-form-muscle-label ex-form-muscle-value">
                <span id="ex-form-muscle-value">${escapeHtml(muscleLabel(form.muscleGroup) || t('muscle.none'))}</span>
                <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
              </button>
            </div>
          </div>
        </form>
      </div>`, {
      onClick: (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn || saving) return;
        switch (btn.dataset.action) {
          case 'form-cancel':
            closeModal();
            break;
          case 'form-pick-category':
            showPicker('category');
            break;
          case 'form-pick-muscle':
            showPicker('muscle');
            break;
        }
      },
      onInput: (e) => {
        if (e.target.id !== 'ex-form-name') return;
        form.name = e.target.value;
        const saveBtn = el.querySelector('[data-action="form-save"]');
        if (saveBtn) saveBtn.disabled = !cleanExerciseName(form.name);
        if (error) setError(''); // l'erreur concernait l'ancien nom
      },
      onClose: () => { disposed = true; },
      onReplace,
    }));
    if (!el) {
      disposed = true;
      return;
    }

    // Entrée dans le champ et bouton « Enregistrer » : même chemin (submit).
    el.querySelector('#ex-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      submit();
    });

    // Au retour d'une liste, le focus revient sur le bouton qui l'a ouverte
    // (le remettre sur le nom rouvrirait le clavier virtuel à chaque choix).
    const target = focus === 'name'
      ? el.querySelector('#ex-form-name')
      : el.querySelector(`[data-action="form-pick-${focus}"]`);
    target?.focus({ preventScroll: true });
    // Curseur en fin de nom : une modification commence le plus souvent par là.
    if (focus === 'name') target?.setSelectionRange?.(form.name.length, form.name.length);
  };

  const setError = (message) => {
    error = message;
    const errorEl = document.getElementById('ex-form-error');
    const input   = document.getElementById('ex-form-name');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.classList.toggle('hidden', !message);
    }
    if (input) {
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  };

  const showPicker = (which) => {
    const isCategory = which === 'category';
    const options = isCategory
      ? CATEGORIES.map((value) => ({ value, label: categoryLabel(value) }))
      : [{ value: '', label: t('muscle.none') },
         ...MUSCLE_GROUPS.map((value) => ({ value, label: muscleLabel(value) }))];

    show((onReplace) => openOptionPicker({
      title:   isCategory ? t('exercises.category') : t('exercises.muscle_group'),
      options,
      current: isCategory ? form.category : form.muscleGroup,
      closeOnPick: false,
      onPick: (value) => {
        if (isCategory) form.category = value || DEFAULT_CATEGORY;
        else form.muscleGroup = value;
        showForm(which);
      },
      // Fond, Échap ou bouton retour : on revient au formulaire, choix inchangé.
      onCancel: () => showForm(which),
      onReplace,
    }));
  };

  const submit = async () => {
    if (saving || disposed) return;
    const name = cleanExerciseName(form.name);
    if (!name) {
      setError(t('exercises.name_required'));
      return;
    }

    saving = true;
    const saveBtn = document.querySelector('#ex-form [data-action="form-save"]');
    if (saveBtn) saveBtn.disabled = true;

    try {
      const fields = { name, category: form.category, muscleGroup: form.muscleGroup };
      let saved;
      let sessionsUpdated = 0;
      if (editing) {
        ({ exercise: saved, sessionsUpdated } = await updateExercise(exercise.id, fields));
      } else {
        saved = await createExercise(fields);
      }
      // Fermé par l'utilisateur pendant l'écriture : la modale courante n'est
      // plus la nôtre, on n'y touche pas — mais l'enregistrement a eu lieu.
      if (!disposed) {
        disposed = true;
        closeModal();
      }
      if (typeof onSaved === 'function') onSaved(saved, { created: !editing, sessionsUpdated });
    } catch (err) {
      if (!(err instanceof ExerciseError)) console.error('[Exercices] Enregistrement impossible :', err);
      if (disposed) {
        showToast(exerciseErrorMessage(err), 'error', { duration: 5000 });
      } else {
        setError(exerciseErrorMessage(err));
        if (saveBtn?.isConnected) saveBtn.disabled = false;
        document.getElementById('ex-form-name')?.focus({ preventScroll: true });
      }
    } finally {
      saving = false;
    }
  };

  showForm('name');
  if (disposed) return null;

  return {
    /** Ferme le formulaire (ou sa liste de choix) s'il est encore affiché. */
    close() {
      if (disposed) return;
      disposed = true;
      closeModal();
    },
  };
}
