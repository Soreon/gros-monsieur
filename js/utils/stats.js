/**
 * stats.js — Valeurs dérivées des séances
 * Gros Monsieur PWA
 *
 * Les séances stockent des valeurs calculées à partir de leurs séries :
 *   - set.isPR             la série battait le meilleur score de l'exercice
 *   - exercise.bestSet     meilleure série de l'exercice dans la séance
 *   - session.totalVolume  somme poids × répétitions
 *   - session.prCount      nombre de séries marquées record
 * et chaque exercice un `usageCount` (nombre de séances où il a été pratiqué).
 *
 * Ces valeurs dépendent de l'historique : supprimer, modifier ou importer une
 * séance peut déplacer un record ou changer un compteur. Ce module porte LA
 * règle de calcul (fonctions pures ci-dessous) et recomputeDerived(), qui
 * remet toute la base d'aplomb.
 *
 * ── La règle ────────────────────────────────────────────────────────────────
 *
 * Une série COMPTE (volume, meilleure série, records) si elle est cochée,
 * n'est ni une ligne de minuteur ni un ÉCHAUFFEMENT, et est « renseignée »
 * pour la catégorie de son exercice (isSetFilled de set-fields.js). Comme dans
 * Strong, seuls les échauffements sont écartés : une série dégressive ou
 * poussée à l'échec compte comme une série normale.
 *
 * Chaque série qui compte reçoit un SCORE, comparable entre séries d'un même
 * exercice ; la meilleure série est celle au score le plus élevé, et une
 * série est un record si son score dépasse strictement le meilleur antérieur.
 * Le score dépend de la catégorie de l'exercice (`exercise.category`) :
 *
 *   charge (barre, haltère, machine, autre)
 *       1RM estimé (Epley) du poids et des répétitions — règle d'origine.
 *   poids du corps (bodyweight)
 *       1RM estimé de (BODYWEIGHT_REF_KG + lest) : plus de répétitions ou
 *       plus de lest font monter le score, et les deux se comparent entre
 *       eux. Le poids de corps réel n'est pas connu ici : on prend une
 *       référence fixe, qui ne sert qu'à ordonner les séries.
 *   assisté (assisted_bw)
 *       1RM estimé de (BODYWEIGHT_REF_KG − assistance) : moins d'assistance,
 *       ou plus de répétitions, c'est mieux.
 *   répétitions seules (reps_only)
 *       le nombre de répétitions.
 *   durée (duration)
 *       la durée : la plus longue l'emporte.
 *   cardio
 *       la distance : la plus longue l'emporte. Une série sans distance ne
 *       vaut que par sa durée, et ne bat jamais une série qui a une distance.
 *
 * Volume : poids × répétitions des séries qui comptent, pour les exercices à
 * charge et pour le LEST d'un exercice au poids du corps. L'assistance, les
 * répétitions seules, les durées et le cardio n'ajoutent rien au volume.
 *
 * La catégorie retenue est celle de l'exercice AUJOURD'HUI (table passée par
 * l'appelant), pour que toutes les séances d'un exercice soient notées sur la
 * même échelle ; à défaut (exercice supprimé) celle recopiée dans la séance
 * (`block.category`), sinon « charge ».
 */

import { estimate1RM } from './helpers.js';
import { dbTransaction } from '../db.js';
import { fieldMode, fieldValue, isSetFilled } from './set-fields.js';

// ── Règle de calcul (fonctions pures) ─────────────────────────

/**
 * Poids de corps de référence (kg) du score des exercices au poids du corps
 * et assistés. Il ne sert qu'à classer les séries d'un même exercice.
 */
export const BODYWEIGHT_REF_KG = 75;

/**
 * Une série « compte » pour le volume, la meilleure série et les records si
 * elle est cochée, n'est ni une ligne de minuteur ni un échauffement, et
 * porte ce que sa catégorie exige (poids et répétitions pour une charge).
 * @param {object} set
 * @param {string} [category] - catégorie de l'exercice (« charge » par défaut)
 * @returns {boolean}
 */
export function isScoringSet(set, category) {
  return Boolean(
    set && set.completed && set.type !== 'timer' && set.type !== 'warmup' && isSetFilled(set, category)
  );
}

/**
 * Score d'une série dans l'échelle de sa catégorie (voir l'en-tête du
 * fichier), 0 si elle ne compte pas.
 * @param {object} set
 * @param {string} [category]
 * @returns {number}
 */
export function setScore(set, category) {
  if (!isScoringSet(set, category)) return 0;
  const w  = fieldValue(set, 'weight');
  const r  = fieldValue(set, 'reps');
  const d  = fieldValue(set, 'duration');
  const km = fieldValue(set, 'distance');
  switch (fieldMode(category)) {
    case 'bodyweight': return estimate1RM(BODYWEIGHT_REF_KG + w, r);
    case 'assisted':   return estimate1RM(Math.max(1, BODYWEIGHT_REF_KG - w), r);
    case 'reps':       return r;
    case 'duration':   return d;
    // Sans distance, la durée départage, à une échelle qui reste sous toute
    // distance saisie (1 h = 0,0036).
    case 'cardio':     return km > 0 ? km : d / 1e6;
    default:           return estimate1RM(w, r);
  }
}

/**
 * 1RM estimé d'une série à charge (poids × répétitions), 0 si elle ne compte
 * pas. Pour comparer des séries quelle que soit la catégorie, voir setScore.
 * @param {object} set
 * @returns {number}
 */
export function setEstimated1RM(set) {
  return isScoringSet(set) ? estimate1RM(set.weight, set.reps) : 0;
}

/**
 * Volume apporté par une série : poids × répétitions si elle compte, pour une
 * charge ou un lest ; 0 dans les autres catégories.
 * @param {object} set
 * @param {string} [category]
 * @returns {number}
 */
export function setVolume(set, category) {
  if (!isScoringSet(set, category)) return 0;
  const mode = fieldMode(category);
  if (mode !== 'weight' && mode !== 'bodyweight') return 0;
  return fieldValue(set, 'weight') * fieldValue(set, 'reps');
}

/**
 * Meilleure série d'un exercice dans une séance : celle au score le plus
 * élevé (la première en cas d'égalité).
 *
 * Exercice à charge : `{ weight, reps, estimated1RM }` (forme d'origine).
 * Autres catégories : les mêmes champs (estimated1RM vaut 0 sans poids), plus
 * `score`, et `duration` / `distance` quand la série en porte. Pour
 * l'afficher : formatSet(bestSet, category) de set-fields.js.
 *
 * @param {object[]} sets
 * @param {string} [category]
 * @returns {{weight: number, reps: number, estimated1RM: number,
 *   score?: number, duration?: number, distance?: number}|null}
 */
export function computeBestSet(sets, category) {
  const weightMode = fieldMode(category) === 'weight';
  let best = null;
  let bestScore = 0;
  for (const set of (Array.isArray(sets) ? sets : [])) {
    const score = setScore(set, category);
    if (!(score > bestScore)) continue;
    bestScore = score;
    if (weightMode) {
      best = { weight: set.weight, reps: set.reps, estimated1RM: score };
    } else {
      const w  = fieldValue(set, 'weight');
      const r  = fieldValue(set, 'reps');
      const d  = fieldValue(set, 'duration');
      const km = fieldValue(set, 'distance');
      best = { weight: w, reps: r, estimated1RM: estimate1RM(w, r), score };
      if (d > 0)  best.duration = d;
      if (km > 0) best.distance = km;
    }
  }
  return best;
}

/**
 * Table « id d'exercice → catégorie » à passer aux fonctions ci-dessous.
 * @param {object[]} exercises - enregistrements du magasin `exercises`
 * @returns {Map<string, string>}
 */
export function categoryMap(exercises) {
  const map = new Map();
  for (const ex of (Array.isArray(exercises) ? exercises : [])) {
    if (ex && ex.id) map.set(ex.id, ex.category);
  }
  return map;
}

/**
 * Catégorie d'un bloc d'exercice d'une séance : celle de l'exercice dans la
 * table, à défaut celle recopiée dans le bloc.
 * @param {object} block - élément de `session.exercises`
 * @param {Map<string, string>} [categories]
 * @returns {string|undefined}
 */
export function blockCategory(block, categories) {
  return categories?.get(block?.exerciseId) ?? block?.category ?? undefined;
}

/**
 * Volume d'une séance : Σ des volumes des séries (voir setVolume), arrondi au
 * dixième de kilo.
 * @param {object[]} exercises - `session.exercises`
 * @param {Map<string, string>} [categories] - voir categoryMap
 * @returns {number}
 */
export function computeTotalVolume(exercises, categories) {
  let volume = 0;
  for (const ex of (Array.isArray(exercises) ? exercises : [])) {
    const category = blockCategory(ex, categories);
    for (const set of (Array.isArray(ex?.sets) ? ex.sets : [])) {
      volume += setVolume(set, category);
    }
  }
  return Math.round(volume * 10) / 10;
}

/**
 * Un exercice est « pratiqué » dans une séance s'il y a au moins une série
 * cochée qui n'est pas une ligne de minuteur (échauffement compris, et même
 * sans valeur).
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
  return a.weight === b.weight && a.reps === b.reps && a.estimated1RM === b.estimated1RM
    && a.score === b.score && a.duration === b.duration && a.distance === b.distance;
}

/**
 * Calcule les valeurs dérivées d'UNE séance, connaissant le meilleur score
 * atteint par chaque exercice dans les séances antérieures.
 *
 * Record : une série qui compte et dont le score est STRICTEMENT supérieur au
 * meilleur antérieur de l'exercice — séances précédentes, puis séries
 * précédentes de la même séance, dans l'ordre des lignes.
 *
 * `bestByExercise` est mis à jour au passage : on appelle donc cette fonction
 * sur les séances dans l'ordre chronologique.
 *
 * @param {object} session
 * @param {Map<string, number>} bestByExercise - exerciseId → meilleur score antérieur
 * @param {Map<string, string>} [categories] - exerciseId → catégorie (categoryMap) ;
 *   sans elle, la catégorie recopiée dans chaque bloc, sinon « charge »
 * @returns {object|null} Copie corrigée de la séance, ou null si elle est déjà
 *   juste. La séance reçue n'est jamais modifiée.
 */
export function deriveSession(session, bestByExercise, categories) {
  let changed = false;
  let prCount = 0;

  const exercises = (Array.isArray(session.exercises) ? session.exercises : []).map((ex) => {
    if (!ex || !Array.isArray(ex.sets)) return ex;
    const category = blockCategory(ex, categories);
    let exChanged = false;

    const sets = ex.sets.map((set) => {
      let isPR = false;
      const score = setScore(set, category);
      if (score > (bestByExercise.get(ex.exerciseId) ?? 0)) {
        isPR = true;
        bestByExercise.set(ex.exerciseId, score);
      }
      if (isPR) prCount++;
      if (set && Boolean(set.isPR) !== isPR) {
        exChanged = true;
        return { ...set, isPR };
      }
      return set;
    });

    const bestSet = computeBestSet(ex.sets, category);
    if (!_sameBestSet(ex.bestSet, bestSet)) exChanged = true;

    if (!exChanged) return ex;
    changed = true;
    return { ...ex, sets, bestSet };
  });

  const totalVolume = computeTotalVolume(session.exercises, categories);
  if (session.totalVolume !== totalVolume || session.prCount !== prCount) changed = true;

  return changed ? { ...session, exercises, totalVolume, prCount } : null;
}

/**
 * Calcule toutes les valeurs dérivées d'un historique. Fonction pure : rien
 * n'est modifié, seules des copies des enregistrements à réécrire sont
 * renvoyées.
 *
 * @param {object[]} sessions  - Toutes les séances (ordre quelconque)
 * @param {object[]} exercises - Tous les exercices (leur catégorie fixe la
 *   règle de score de leurs séries)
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
  const bestByExercise = new Map(); // exerciseId → meilleur score courant
  const categories     = categoryMap(exercises);
  const usage          = new Map(); // exerciseId → nombre de séances
  const changedSessions = [];
  let prCount = 0;

  for (const session of sortChronologically(sessions)) {
    const fixed = deriveSession(session, bestByExercise, categories);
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
