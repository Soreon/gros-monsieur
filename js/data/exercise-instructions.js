/**
 * exercise-instructions.js — Instructions d'exécution des exercices du catalogue
 *
 * Affichées dans l'onglet « À propos » de la fiche d'un exercice
 * (js/pages/exercice-fiche.js), sous forme d'étapes numérotées.
 *
 * Les textes vivent dans js/data/instructions/{fr,en}.js (un fichier par
 * langue, environ 150 Ko chacun) : ils ne sont chargés qu'à l'ouverture de la
 * première fiche, par import dynamique, jamais au démarrage de l'appli. Ils ne
 * sont pas non plus recopiés en base : corriger un texte ne demande ni
 * synchronisation ni changement de version du catalogue, et les fichiers
 * d'export n'en sont pas alourdis.
 *
 * Source : le jeu de données exercises-dataset (licence MIT, voir
 * js/data/LICENCE-exercises-dataset.txt) pour les exercices qui y ont un
 * équivalent sûr (nom et matériel vérifiés un à un), et quelques textes
 * rédigés pour l'appli. Chaque entrée des fichiers de langue indique la sienne.
 * Un exercice sans instructions n'affiche pas la rubrique : mieux vaut rien
 * qu'un texte qui décrit un autre mouvement.
 *
 * API :
 *   instructionLang(locale) → 'fr' | 'en'
 *   loadExerciseInstructions(exerciseId, locale = 'fr') → Promise<string[]>
 *       étapes dans la langue demandée ; [] si l'exercice n'en a pas (exercice
 *       personnalisé, id inconnu) ou si le fichier n'a pas pu être chargé
 *       (hors ligne sans cache) — ne rejette jamais.
 */

/** Fichiers de langue, chargés à la demande (chemins littéraux pour le pré-cache). */
const LOADERS = {
  fr: () => import('./instructions/fr.js'),
  en: () => import('./instructions/en.js'),
};

/** Table chargée par langue (promesse partagée : un seul import par langue). */
const tables = new Map();

/**
 * Langue des instructions pour une étiquette de langue de l'appli.
 * @param {string} [locale]
 * @returns {'fr'|'en'}
 */
export function instructionLang(locale) {
  return String(locale ?? '').toLowerCase().startsWith('en') ? 'en' : 'fr';
}

function loadTable(lang) {
  if (!tables.has(lang)) {
    const promise = LOADERS[lang]()
      .then((mod) => mod.default ?? {})
      .catch((err) => {
        // Échec de chargement (réseau) : on retentera à la prochaine fiche.
        tables.delete(lang);
        console.warn('[Exercices] Instructions non chargées :', err);
        return {};
      });
    tables.set(lang, promise);
  }
  return tables.get(lang);
}

/**
 * Étapes d'exécution d'un exercice du catalogue.
 * @param {string} exerciseId
 * @param {string} [locale='fr'] - 'fr', 'en' ou une étiquette comme 'en-US'
 * @returns {Promise<string[]>}
 */
export async function loadExerciseInstructions(exerciseId, locale = 'fr') {
  const table = await loadTable(instructionLang(locale));
  const steps = table[exerciseId];
  return Array.isArray(steps) ? [...steps] : [];
}
