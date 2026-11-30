/**
 * stats.js — Valeurs dérivées des séances
 * Gros Monsieur PWA
 *
 * Les séances stockent des valeurs calculées à partir de leurs séries :
 *   - set.isPR             la série battait le meilleur 1RM estimé de l'exercice
 *   - exercise.bestSet     meilleure série de l'exercice dans la séance
 *   - session.totalVolume  somme poids × répétitions
 *   - session.prCount      nombre de séries marquées record
 * et chaque exercice un `usageCount` (nombre de séances où il a été pratiqué).
 *
 * Ces valeurs dépendent de l'historique : supprimer, modifier ou importer une
 * séance peut déplacer un record ou changer un compteur. Ce module porte LA
 * règle de calcul (fonctions pures ci-dessous) et recomputeDerived(), qui
 * remet toute la base d'aplomb.
 */

import { estimate1RM } from './helpers.js';
import { dbTransaction } from '../db.js';

// ── Règle de calcul (fonctions pures) ─────────────────────────

/**
 * Une série « compte » pour le volume, la meilleure série et les records si
 * elle est cochée, n'est pas une ligne de minuteur, et porte un poids et un
 * nombre de répétitions strictement positifs.
 * @param {object} set
 * @returns {boolean}
 */
export function isScoringSet(set) {
  return Boolean(
    set && set.completed && set.type !== 'timer' && set.weight > 0 && set.reps > 0
  );
}

/**
 * 1RM estimé d'une série, 0 si elle ne compte pas (voir isScoringSet).
 * @param {object} set
 * @returns {number}
 */
export function setEstimated1RM(set) {
  return isScoringSet(set) ? estimate1RM(set.weight, set.reps) : 0;
}

/**
 * Meilleure série d'un exercice dans une séance : celle au 1RM estimé le plus
 * élevé (la première en cas d'égalité).
 * @param {object[]} sets
 * @returns {{weight: number, reps: number, estimated1RM: number}|null}
 */
export function computeBestSet(sets) {
  let best = null;
  for (const set of (Array.isArray(sets) ? sets : [])) {
    const e1rm = setEstimated1RM(set);
    if (e1rm > (best ? best.estimated1RM : 0)) {
      best = { weight: set.weight, reps: set.reps, estimated1RM: e1rm };
    }
  }
  return best;
}

/**
 * Volume d'une séance : Σ poids × répétitions des séries qui comptent,
 * arrondi au dixième de kilo.
 * @param {object[]} exercises - `session.exercises`
 * @returns {number}
 */
export function computeTotalVolume(exercises) {
  let volume = 0;
  for (const ex of (Array.isArray(exercises) ? exercises : [])) {
    for (const set of (Array.isArray(ex?.sets) ? ex.sets : [])) {
      if (isScoringSet(set)) volume += set.weight * set.reps;
    }
  }
  return Math.round(volume * 10) / 10;
}

/**
 * Un exercice est « pratiqué » dans une séance s'il y a au moins une série
 * cochée qui n'est pas une ligne de minuteur (poids et répétitions peuvent
 * être nuls : gainage, cardio…).
 * @param {object[]} sets
 * @returns {boolean}
 */
export function hasCompletedSet(sets) {
  return (Array.isArray(sets) ? sets : []).some(
    (set) => set && set.completed && set.type !== 'timer'
  );
}

/**
 * Trie des séances par ordre chronologique (startTime, puis createdAt, puis
 * id pour un ordre stable). Ne modifie pas le tableau reçu.
 * @param {object[]} sessions
 * @returns {object[]}
 */
export function sortChronologically(sessions) {
  return [...sessions].sort((a, b) =>
    ((a.startTime || 0) - (b.startTime || 0)) ||
    ((a.createdAt || 0) - (b.createdAt || 0)) ||
    String(a.id).localeCompare(String(b.id))
  );
}

/** Deux `bestSet` désignent-ils la même série ? (null et undefined se valent) */
function _sameBestSet(a, b) {
  if (!a || !b) return !a && !b;
  return a.weight === b.weight && a.reps === b.reps && a.estimated1RM === b.estimated1RM;
}

/**
 * Calcule les valeurs dérivées d'UNE séance, connaissant le meilleur 1RM
 * estimé atteint par chaque exercice dans les séances antérieures.
 *
 * Record : une série qui compte et dont le 1RM estimé est STRICTEMENT
 * supérieur au meilleur antérieur de l'exercice — séances précédentes, puis
 * séries précédentes de la même séance, dans l'ordre des lignes.
 *
 * `bestByExercise` est mis à jour au passage : on appelle donc cette fonction
 * sur les séances dans l'ordre chronologique.
 *
 * @param {object} session
 * @param {Map<string, number>} bestByExercise - exerciseId → meilleur 1RM estimé antérieur
 * @returns {object|null} Copie corrigée de la séance, ou null si elle est déjà
 *   juste. La séance reçue n'est jamais modifiée.
 */
export function deriveSession(session, bestByExercise) {
  let changed = false;
  let prCount = 0;

  const exercises = (Array.isArray(session.exercises) ? session.exercises : []).map((ex) => {
    if (!ex || !Array.isArray(ex.sets)) return ex;
    let exChanged = false;

    const sets = ex.sets.map((set) => {
      let isPR = false;
      const e1rm = setEstimated1RM(set);
      if (e1rm > (bestByExercise.get(ex.exerciseId) ?? 0)) {
        isPR = true;
        bestByExercise.set(ex.exerciseId, e1rm);
      }
      if (isPR) prCount++;
      if (set && Boolean(set.isPR) !== isPR) {
        exChanged = true;
        return { ...set, isPR };
      }
      return set;
    });

    const bestSet = computeBestSet(ex.sets);
    if (!_sameBestSet(ex.bestSet, bestSet)) exChanged = true;

    if (!exChanged) return ex;
    changed = true;
    return { ...ex, sets, bestSet };
  });

  const totalVolume = computeTotalVolume(session.exercises);
  if (session.totalVolume !== totalVolume || session.prCount !== prCount) changed = true;

  return changed ? { ...session, exercises, totalVolume, prCount } : null;
}

/**
 * Calcule toutes les valeurs dérivées d'un historique. Fonction pure : rien
 * n'est modifié, seules des copies des enregistrements à réécrire sont
 * renvoyées.
 *
 * @param {object[]} sessions  - Toutes les séances (ordre quelconque)
 * @param {object[]} exercises - Tous les exercices
 * @returns {{
 *   sessions: object[],
 *   exercises: object[],
 *   prCount: number,
 * }}
 *  - sessions  : copies corrigées des seules séances dont une valeur change
 *  - exercises : copies corrigées des seuls exercices dont `usageCount` change
 *  - prCount   : nombre total de records sur tout l'historique
 */
export function computeDerived(sessions, exercises) {
  const bestByExercise = new Map(); // exerciseId → meilleur 1RM estimé courant
  const usage          = new Map(); // exerciseId → nombre de séances
  const changedSessions = [];
  let prCount = 0;

  for (const session of sortChronologically(sessions)) {
    const fixed = deriveSession(session, bestByExercise);
    if (fixed) changedSessions.push(fixed);
    prCount += (fixed ?? session).prCount || 0;

    // Un exercice présent en deux blocs dans la même séance ne compte qu'une fois.
    const practised = new Set();
    for (const ex of (Array.isArray(session.exercises) ? session.exercises : [])) {
      if (ex && ex.exerciseId && hasCompletedSet(ex.sets)) practised.add(ex.exerciseId);
    }
    for (const id of practised) usage.set(id, (usage.get(id) ?? 0) + 1);
  }

  const changedExercises = [];
  for (const exercise of exercises) {
    if (!exercise || !exercise.id) continue;
    const count = usage.get(exercise.id) ?? 0;
    if ((exercise.usageCount || 0) !== count) {
      changedExercises.push({ ...exercise, usageCount: count });
    }
  }

  return { sessions: changedSessions, exercises: changedExercises, prCount };
}

// ── Recalcul en base ──────────────────────────────────────────

/**
 * Recalcule toutes les valeurs dérivées de la base : relit les séances dans
 * l'ordre chronologique et réécrit les marques de record (`set.isPR`),
 * `prCount`, `bestSet` et `totalVolume` de chaque séance, puis `usageCount`
 * de chaque exercice.
 *
 * À appeler après toute suppression ou modification d'une séance.
 *
 * Lecture et écriture se font dans UNE transaction : en cas d'erreur, rien
 * n'est modifié. Seuls les enregistrements dont une valeur change sont
 * réécrits (un second appel consécutif n'écrit donc rien).
 *
 * @returns {Promise<{
 *   sessions: number,
 *   sessionsUpdated: number,
 *   exercisesUpdated: number,
 *   prCount: number,
 * }>}
 *  - sessions         : nombre de séances relues
 *  - sessionsUpdated  : séances réécrites
 *  - exercisesUpdated : exercices dont `usageCount` a été corrigé
 *  - prCount          : nombre total de records après recalcul
 */
export async function recomputeDerived() {
  const report = { sessions: 0, sessionsUpdated: 0, exercisesUpdated: 0, prCount: 0 };
  let failure = null;

  try {
    await dbTransaction(['sessions', 'exercises'], 'readwrite', (tx) => {
      const sessionStore  = tx.objectStore('sessions');
      const exerciseStore = tx.objectStore('exercises');
      const sessionsReq   = sessionStore.getAll();
      const exercisesReq  = exerciseStore.getAll();

      // Les requêtes d'une transaction aboutissent dans l'ordre d'émission :
      // quand celle des exercices répond, celle des séances a déjà répondu.
      exercisesReq.onsuccess = () => {
        try {
          const derived = computeDerived(sessionsReq.result, exercisesReq.result);
          for (const session of derived.sessions)   sessionStore.put(session);
          for (const exercise of derived.exercises) exerciseStore.put(exercise);

          report.sessions         = sessionsReq.result.length;
          report.sessionsUpdated  = derived.sessions.length;
          report.exercisesUpdated = derived.exercises.length;
          report.prCount          = derived.prCount;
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

  return report;
}
