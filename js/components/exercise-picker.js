// =============================================================================
// js/components/exercise-picker.js — Sélecteur d'exercice plein écran
// =============================================================================
//
// Remplace les trois sélecteurs écrits à la main (séance, éditeur de routine,
// configuration d'un widget du profil).
//
// Usage :
//   import { openExercisePicker } from '../components/exercise-picker.js';
//
//   openExercisePicker({
//     exercises: this._exercises,                 // liste fournie par l'appelant
//     title: t('session.replace_exercise'),       // défaut : t('workout.choose_exercise')
//     onPick: (exercise) => { … },                // l'objet exercice choisi
//     onCancel: () => { … },                      // fermé sans choix (facultatif)
//   });
//
// Options :
//   exercises        Array<{ id, name, muscleGroup?, isArchived? }> — obligatoire
//   onPick(exercise) appelé APRÈS la fermeture du sélecteur : on peut y ouvrir
//                    une autre modale sans précaution
//   onCancel()       ✕, Échap, bouton retour, ou remplacement par une autre modale
//   title            titre de l'en-tête
//   muscleFilter     true (défaut) : rangée de filtres par groupe musculaire,
//                    limitée aux groupes présents dans la liste (masquée s'il
//                    n'y en a qu'un)
//   includeArchived  false (défaut) : les exercices archivés sont écartés
//   autofocus        true (défaut) : le champ de recherche prend le focus
//
// Renvoie { close() } (ferme le sélecteur s'il est encore ouvert ; compte
// comme une fermeture sans choix).
//
// Comportement :
// - recherche insensible à la casse et aux accents, sur tous les mots saisis ;
//   seule la LISTE est re-rendue à chaque frappe (le champ garde focus et curseur) ;
// - sans recherche : ordre alphabétique, regroupé par première lettre ;
// - en recherche : noms qui commencent par la saisie d'abord, puis mots qui
//   commencent par elle, puis le reste — alphabétique dans chaque paquet ;
// - le filtre de groupe musculaire se combine avec la recherche ;
// - état vide : t('exercises.empty_search').
//
// Marquage repris de l'existant (.picker-fullscreen, .exercises-group,
// .exercise-item, data-action="pick-exercise" data-id="…") ; les filtres
// utilisent .picker-chips / .chip (css/components.css).

import { t, getLocale } from '../i18n.js';
import { escapeHtml, normalize, groupLetter, colorForId } from '../utils/helpers.js';
import { openModal, closeModal } from './modal.js';

/** Ordre d'affichage des filtres (celui des libellés `muscle.*`). */
const MUSCLE_ORDER = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms',
  'legs', 'glutes', 'core', 'full_body', 'cardio', 'other',
];

/** Libellé d'un groupe musculaire ; le code brut si la traduction manque. */
function muscleLabel(group) {
  if (!group) return '';
  const key = `muscle.${group}`;
  const label = t(key);
  return label === key ? String(group) : label;
}

function itemHtml(ex) {
  const color   = colorForId(String(ex.id));
  const initial = String(ex.name ?? '').trim().charAt(0).toUpperCase();
  return `
    <div class="exercise-item" role="button" tabindex="0"
         data-action="pick-exercise" data-id="${escapeHtml(ex.id)}">
      <div class="exercise-item__icon" style="background:${color}22;color:${color};">${escapeHtml(initial)}</div>
      <div class="exercise-item__body">
        <div class="exercise-item__name">${escapeHtml(ex.name)}</div>
        <div class="exercise-item__meta">${escapeHtml(muscleLabel(ex.muscleGroup))}</div>
      </div>
    </div>`;
}

/**
 * Rang d'un exercice pour une recherche (plus petit = plus pertinent),
 * ou -1 s'il ne correspond pas. `tokens` : mots de la saisie, normalisés.
 */
function searchRank(name, query, tokens) {
  if (!tokens.every(tk => name.includes(tk))) return -1;
  if (name.startsWith(query)) return 0;
  const words = name.split(/[^a-z0-9]+/);
  if (words.some(w => w.startsWith(tokens[0]))) return 1;
  return 2;
}

/**
 * Ouvre le sélecteur d'exercice.
 * @param {object}   opts
 * @param {Array<object>} opts.exercises
 * @param {(exercise: object) => void} [opts.onPick]
 * @param {() => void} [opts.onCancel]
 * @param {string}   [opts.title]
 * @param {boolean}  [opts.muscleFilter=true]
 * @param {boolean}  [opts.includeArchived=false]
 * @param {boolean}  [opts.autofocus=true]
 * @returns {{ close: () => void }}
 */
export function openExercisePicker(opts = {}) {
  const {
    onPick,
    onCancel,
    title = t('workout.choose_exercise'),
    muscleFilter = true,
    includeArchived = false,
    autofocus = true,
  } = opts;

  const collator = new Intl.Collator(getLocale(), { sensitivity: 'base' });
  const byName = (a, b) => collator.compare(a.name, b.name);

  // Copie triée une fois pour toutes ; le nom normalisé est mis en cache.
  const all = (opts.exercises ?? [])
    .filter(ex => ex && (includeArchived || !ex.isArchived))
    .map(ex => ({ ex, norm: normalize(String(ex.name ?? '')) }))
    .sort((a, b) => byName(a.ex, b.ex));
  const byId = new Map(all.map(({ ex }) => [String(ex.id), ex]));

  // Groupes présents dans la liste, dans l'ordre canonique
  const present = new Set(all.map(({ ex }) => ex.muscleGroup).filter(Boolean));
  const muscles = [
    ...MUSCLE_ORDER.filter(m => present.has(m)),
    ...[...present].filter(m => !MUSCLE_ORDER.includes(m)).sort(),
  ];
  const showChips = muscleFilter && muscles.length > 1;

  let search = '';
  let muscle = null;   // null = tous les groupes
  let open = true;
  let picked = false;

  const buildList = () => {
    let pool = muscle ? all.filter(({ ex }) => ex.muscleGroup === muscle) : all;

    const query = normalize(search.trim());
    if (query) {
      const tokens = query.split(/\s+/).filter(Boolean);
      pool = pool
        .map(entry => ({ ...entry, rank: searchRank(entry.norm, query, tokens) }))
        .filter(entry => entry.rank !== -1)
        .sort((a, b) => a.rank - b.rank || byName(a.ex, b.ex));
    }

    if (pool.length === 0) {
      return `
        <div class="empty-state">
          <i class="fa-solid fa-magnifying-glass empty-state__icon" aria-hidden="true"></i>
          <p class="empty-state__title">${escapeHtml(t('exercises.empty_search'))}</p>
        </div>`;
    }

    if (query) {
      // Résultats de recherche : une seule liste, par pertinence
      return `
        <div class="exercises-list">
          <div class="exercises-group">
            <div class="exercises-group__items">${pool.map(({ ex }) => itemHtml(ex)).join('')}</div>
          </div>
        </div>`;
    }

    // Hors recherche : regroupement par première lettre
    const groups = new Map();
    for (const { ex } of pool) {
      const letter = groupLetter(String(ex.name ?? ''));
      if (!groups.has(letter)) groups.set(letter, []);
      groups.get(letter).push(ex);
    }
    return `
      <div class="exercises-list">
        ${[...groups.entries()].map(([letter, items]) => `
          <div class="exercises-group">
            <div class="exercises-group__letter">${escapeHtml(letter)}</div>
            <div class="exercises-group__items">${items.map(itemHtml).join('')}</div>
          </div>`).join('')}
      </div>`;
  };

  const chip = (value, label) => `
    <button type="button" class="chip${value === (muscle ?? '') ? ' chip--active' : ''}"
            data-action="picker-muscle" data-muscle="${escapeHtml(value)}"
            aria-pressed="${value === (muscle ?? '')}">${escapeHtml(label)}</button>`;

  const html = `
    <div class="picker-fullscreen" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="picker-fullscreen__header">
        <button type="button" class="btn btn--icon" data-action="close-picker" aria-label="${escapeHtml(t('action.close'))}">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
        <span class="picker-fullscreen__title">${escapeHtml(title)}</span>
      </div>
      <div class="picker-fullscreen__search">
        <i class="fa-solid fa-magnifying-glass picker-fullscreen__search-icon" aria-hidden="true"></i>
        <input class="picker-fullscreen__search-input" data-role="picker-search" type="search"
               placeholder="${escapeHtml(t('exercises.search_ph'))}"
               aria-label="${escapeHtml(t('exercises.search_ph'))}"
               autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
      </div>
      ${showChips ? `
      <div class="picker-chips" role="group" aria-label="${escapeHtml(t('exercises.muscle_group'))}">
        ${chip('', t('exercises.filter_all'))}
        ${muscles.map(m => chip(m, muscleLabel(m))).join('')}
      </div>` : ''}
      <div class="picker-fullscreen__list picker-fullscreen__list--padded" data-role="picker-list">${buildList()}</div>
    </div>`;

  const cancel = () => {
    if (!open) return;
    open = false;
    if (!picked && typeof onCancel === 'function') onCancel();
  };

  const pick = (id) => {
    const exercise = byId.get(String(id));
    if (!exercise || !open) return;
    picked = true;
    closeModal(); // → onClose → cancel() : sans effet puisque picked
    if (typeof onPick === 'function') onPick(exercise);
  };

  const { el } = openModal(html, {
    // Plein écran : pas de fond visible à cliquer (fermeture par ✕, Échap, retour)
    dismissible: false,
    onClick: (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      switch (target.dataset.action) {
        case 'close-picker':
          closeModal();
          break;
        case 'pick-exercise':
          pick(target.dataset.id);
          break;
        case 'picker-muscle':
          muscle = target.dataset.muscle || null;
          // Les puces ne sont pas re-rendues (leur défilement horizontal est conservé)
          el.querySelectorAll('[data-action="picker-muscle"]').forEach(btn => {
            const active = (btn.dataset.muscle || null) === muscle;
            btn.classList.toggle('chip--active', active);
            btn.setAttribute('aria-pressed', String(active));
          });
          refreshList();
          break;
      }
    },
    onInput: (e) => {
      if (e.target.dataset?.role !== 'picker-search') return;
      search = e.target.value;
      refreshList();
    },
    onClose: cancel,
    onReplace: cancel,
  });

  if (!el) return { close() {} };

  const listEl = el.querySelector('[data-role="picker-list"]');

  function refreshList() {
    listEl.innerHTML = buildList();
    listEl.scrollTop = 0;
  }

  // Clavier : Entrée / Espace sur une ligne = clic (les lignes sont des div)
  el.querySelector('.picker-fullscreen').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const item = e.target.closest?.('.exercise-item');
    if (!item) return;
    e.preventDefault();
    pick(item.dataset.id);
  });

  if (autofocus) {
    // Après l'animation d'ouverture (sinon le clavier virtuel saccade)
    setTimeout(() => {
      if (open) el.querySelector('[data-role="picker-search"]')?.focus();
    }, 50);
  }

  return {
    close() {
      if (open) closeModal();
    },
  };
}
