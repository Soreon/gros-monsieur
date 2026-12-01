/**
 * routines-exemples.js — Routines d'exemple prêtes à l'emploi
 *
 * Proposées dans l'onglet Entraînement, sous les routines de l'utilisateur
 * (équivalent des « Example Templates » de Strong). Elles ne sont PAS écrites
 * en base : la page les construit à l'affichage. L'utilisateur peut les
 * démarrer telles quelles, les copier dans ses routines (la copie devient une
 * routine ordinaire) ou les masquer (identifiants retenus dans le profil).
 *
 * Règles :
 *  - Un `id` d'exemple ne change JAMAIS : les exemples masqués sont retenus
 *    par cet identifiant.
 *  - Les exercices viennent du catalogue de base (js/data/exercises-seed.js),
 *    dont les identifiants sont stables. Un exercice que l'utilisateur aurait
 *    supprimé s'affiche « supprimé », comme dans une routine ordinaire.
 *  - Noms et notes sont des clés de traduction (`workout.example.*`).
 *  - Pas de poids cible : seul le nombre de séries et de répétitions est
 *    proposé, la charge dépend de chacun.
 */

/** [exerciseId, nombre de séries, répétitions] */
const UPPER = [
  ['ex_bench_press_barbell', 3, 8],
  ['ex_bent_over_row_barbell', 3, 8],
  ['ex_shoulder_press_dumbbell', 3, 10],
  ['ex_lat_pulldown_machine', 3, 10],
  ['ex_bicep_curl_dumbbell', 3, 12],
  ['ex_tricep_pushdown_machine', 3, 12],
];

const LOWER = [
  ['ex_squat_barbell', 3, 8],
  ['ex_romanian_deadlift_barbell', 3, 8],
  ['ex_leg_press_machine', 3, 10],
  ['ex_leg_curl_machine', 3, 12],
  ['ex_leg_extension_machine', 3, 12],
  ['ex_crunch', 3, 15],
];

const FULL = [
  ['ex_squat_barbell', 3, 5],
  ['ex_bench_press_barbell', 3, 5],
  ['ex_bent_over_row_barbell', 3, 5],
  ['ex_military_press_barbell', 3, 8],
  ['ex_romanian_deadlift_barbell', 3, 8],
  ['ex_crunch', 3, 15],
];

const PUSH = [
  ['ex_bench_press_barbell', 4, 8],
  ['ex_incline_dumbbell_press', 3, 10],
  ['ex_military_press_barbell', 3, 8],
  ['ex_lateral_raise_dumbbell', 3, 15],
  ['ex_tricep_pushdown_machine', 3, 12],
  ['ex_dips', 3, 10],
];

const PULL = [
  ['ex_deadlift_barbell', 3, 5],
  ['ex_pullup_wide', 3, 8],
  ['ex_bent_over_row_barbell', 3, 8],
  ['ex_face_pull_machine', 3, 15],
  ['ex_bicep_curl_barbell', 3, 10],
  ['ex_hammer_curl_dumbbell', 3, 12],
];

const LEGS = [
  ['ex_squat_barbell', 4, 8],
  ['ex_leg_press_machine', 3, 10],
  ['ex_romanian_deadlift_barbell', 3, 10],
  ['ex_leg_extension_machine', 3, 12],
  ['ex_leg_curl_machine', 3, 12],
  ['ex_hip_thrust_barbell', 3, 10],
];

/**
 * @typedef {object} ExampleRoutineDef
 * @property {string} id       - identifiant stable (préfixe `exr_`)
 * @property {string} nameKey  - clé de traduction du nom
 * @property {string} noteKey  - clé de traduction de la note
 * @property {Array<[string, number, number]>} plan - [exerciseId, séries, répétitions]
 */

/** @type {ExampleRoutineDef[]} */
export const EXAMPLE_ROUTINES = [
  { id: 'exr_upper', nameKey: 'workout.example.upper', noteKey: 'workout.example.upper_note', plan: UPPER },
  { id: 'exr_lower', nameKey: 'workout.example.lower', noteKey: 'workout.example.lower_note', plan: LOWER },
  { id: 'exr_full',  nameKey: 'workout.example.full',  noteKey: 'workout.example.full_note',  plan: FULL },
  { id: 'exr_push',  nameKey: 'workout.example.push',  noteKey: 'workout.example.ppl_note',   plan: PUSH },
  { id: 'exr_pull',  nameKey: 'workout.example.pull',  noteKey: 'workout.example.ppl_note',   plan: PULL },
  { id: 'exr_legs',  nameKey: 'workout.example.legs',  noteKey: 'workout.example.ppl_note',   plan: LEGS },
];

/**
 * Exercices d'un exemple, au format d'une routine enregistrée.
 * Renvoie des objets neufs à chaque appel : l'appelant peut les modifier.
 * @param {ExampleRoutineDef} def
 * @returns {Array<{ exerciseId: string, sets: Array<{ type: string, reps: number, weight: number }>, note: string }>}
 */
export function exampleExercises(def) {
  return def.plan.map(([exerciseId, sets, reps]) => ({
    exerciseId,
    sets: Array.from({ length: sets }, () => ({ type: 'normal', reps, weight: 0 })),
    note: '',
  }));
}
