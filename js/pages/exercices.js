// =============================================================================
// js/pages/exercices.js — Onglet Exercices : liste, et fiche d'un exercice
// =============================================================================
//
// Deux vues, deux adresses :
//   #exercices        la liste (recherche, filtre par partie du corps, tri, archives)
//   #exercices/<id>   la fiche d'un exercice (js/pages/exercice-fiche.js)
//
// Le routeur recrée la page à chaque changement d'adresse : passer de la liste
// à une fiche puis revenir construit donc une nouvelle instance. Ce qui doit
// survivre à cet aller-retour (recherche, filtre, tri, archives) vit dans
// `listState`, au niveau du module ; le défilement est mémorisé par le routeur.
//
// Création, modification, archivage et suppression passent par
// js/pages/exercice-form.js, partagé avec la fiche.

import { t, tn, getLocale } from '../i18n.js';
import { escapeHtml, colorForId, normalize, groupLetter } from '../utils/helpers.js';
import { dbGetAllExercises } from '../db.js';
import { navigate } from '../router.js';
import { openPageLayer } from '../back.js';
import { isModalOpen } from '../components/modal.js';
import { choiceDialog } from '../components/dialog.js';
import { showToast } from '../components/toast.js';
import ExerciceFiche from './exercice-fiche.js';
import {
  MUSCLE_GROUPS,
  muscleLabel,
  openOptionPicker,
  openExerciseForm,
  setExerciseArchived,
  confirmAndDeleteExercise,
} from './exercice-form.js';

// ── État conservé entre deux instances de la page ────────────────────────────

const listState = {
  searchQuery:  '',     // ce que l'utilisateur a tapé (non normalisé)
  searchOpen:   false,
  filterMuscle: '',     // '' = toutes les parties du corps
  sortMode:     'az',   // 'az' | 'za' | 'usage'
  showArchives: false,
};

/**
 * Id de l'exercice dont la fiche vient d'être ouverte depuis la liste. La
 * fiche construite juste après sait ainsi que l'entrée d'historique précédente
 * est la liste : son bouton « ← » peut faire un vrai retour au lieu d'empiler
 * une nouvelle entrée.
 */
let openedFromList = null;

const SORT_MODES = [
  { value: 'az',    key: 'exercises.sort_az' },
  { value: 'za',    key: 'exercises.sort_za' },
  { value: 'usage', key: 'exercises.sort_usage' },
];

/** Durée d'appui (ms) qui ouvre les actions d'une ligne. */
const LONG_PRESS_MS = 500;

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Trie des exercices selon le mode choisi, dans la langue active.
 * @param {object[]} exercises
 * @param {'az'|'za'|'usage'} sortMode
 * @returns {object[]}
 */
function sortExercises(exercises, sortMode) {
  const collator = new Intl.Collator(getLocale(), { sensitivity: 'base', numeric: true });
  const byName = (a, b) => collator.compare(String(a.name ?? ''), String(b.name ?? ''));
  return [...exercises].sort((a, b) => {
    if (sortMode === 'usage') {
      const diff = (b.usageCount || 0) - (a.usageCount || 0);
      if (diff !== 0) return diff;
    }
    return sortMode === 'za' ? byName(b, a) : byName(a, b);
  });
}

// ── Classe principale ─────────────────────────────────────────────────────────

export default class ExercicesPage {
  /**
   * @param {HTMLElement} container
   * @param {{ id: string|null }} [params] - `id` : exercice dont afficher la fiche
   */
  constructor(container, params = {}) {
    this.container = container;

    const id = params?.id ?? null;
    // Vue « fiche » : tout est délégué à ExerciceFiche.
    this._fiche = id !== null
      ? new ExerciceFiche(container, { id, fromList: openedFromList === id })
      : null;
    openedFromList = null;

    this._exercises   = [];    // tous les exercices chargés
    this._destroyed   = false;
    this._renderToken = 0;     // invalide un rendu dépassé par un plus récent
    this._listeners   = null;  // AbortController des écouteurs de la liste
    this._form        = null;  // formulaire ouvert ({ close })

    // Appui long
    this._longPressTimer = null;
    this._longPressFired = false;
    this._pressStartX = 0;
    this._pressStartY = 0;
  }

  // ── Point d'entrée ──────────────────────────────────────────────────────────

  async render() {
    if (this._fiche) return this._fiche.render();

    // Peut être appelée plusieurs fois : les écouteurs du rendu précédent sont
    // retirés avant d'en poser de nouveaux, et un chargement plus ancien qui
    // aboutirait après coup est ignoré.
    const token = ++this._renderToken;
    this.container.innerHTML = this._buildShell();
    this._bindEvents();

    const exercises = await dbGetAllExercises();
    if (this._destroyed || token !== this._renderToken) return;
    this._exercises = exercises;
    this._renderList();
  }

  /** Fin de séance : les compteurs d'utilisation et les records ont changé. */
  async onSessionComplete() {
    if (this._fiche) return this._fiche.refresh();
    await this._reload();
  }

  destroy() {
    this._destroyed = true;
    if (this._fiche) {
      this._fiche.destroy();
      return;
    }
    this._listeners?.abort();
    this._listeners = null;
    this._form?.close();
    this._form = null;
    this._cancelLongPress();
  }

  // ── Shell HTML ───────────────────────────────────────────────────────────────

  _buildShell() {
    const searching = listState.searchOpen;
    const iconBtn = (id, action, label, icon, extra = '') => `
      <button type="button" class="btn btn--icon ex-icon-btn" id="${id}" data-action="${action}"
              aria-label="${escapeHtml(label)}" ${extra}>
        <i class="fa-solid ${icon}" aria-hidden="true"></i>
      </button>`;

    return `
      <div class="page" id="ex-page">
        <div class="page-header ex-header" id="ex-header">
          <h1 class="page-title${searching ? ' hidden' : ''}" id="ex-title">${escapeHtml(t('exercises.title'))}</h1>
          <div class="search-bar${searching ? ' search-bar--open' : ''}" id="ex-search-bar" role="search">
            <input
              type="search"
              class="search-bar__input"
              id="ex-search-input"
              placeholder="${escapeHtml(t('exercises.search_ph'))}"
              aria-label="${escapeHtml(t('exercises.search_ph'))}"
              value="${escapeHtml(listState.searchQuery)}"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
              enterkeyhint="search"
            >
            ${iconBtn('ex-search-close', 'close-search', t('action.close'), 'fa-xmark')}
          </div>
          <div class="page-actions ex-actions${searching ? ' hidden' : ''}" id="ex-actions">
            ${iconBtn('ex-btn-search', 'open-search', t('action.search'), 'fa-magnifying-glass')}
            ${iconBtn('ex-btn-filter', 'open-filter', t('action.filter'), 'fa-sliders', 'aria-haspopup="dialog"')}
            ${iconBtn('ex-btn-sort', 'open-sort', t('action.sort'), 'fa-arrow-up-arrow-down', 'aria-haspopup="dialog"')}
            ${iconBtn('ex-btn-menu', 'open-menu', t('exercises.menu'), 'fa-ellipsis-vertical', 'aria-haspopup="dialog"')}
          </div>
        </div>
        <div class="ex-chips hidden" id="ex-chips"></div>
        <div id="ex-list-container"></div>
      </div>`;
  }

  // ── Chargement et rendu de la liste ──────────────────────────────────────────

  async _reload() {
    const exercises = await dbGetAllExercises();
    if (this._destroyed) return;
    this._exercises = exercises;
    this._renderList();
  }

  /** Exercices à afficher : archives ou non, filtre, recherche, tri. */
  _visibleExercises() {
    let exercises = this._exercises.filter(
      (ex) => (ex.isArchived === true) === listState.showArchives
    );

    if (listState.filterMuscle) {
      exercises = exercises.filter((ex) => ex.muscleGroup === listState.filterMuscle);
    }

    // Recherche insensible à la casse et aux accents, sur tous les mots saisis
    const tokens = normalize(listState.searchQuery).split(/\s+/).filter(Boolean);
    if (tokens.length > 0) {
      exercises = exercises.filter((ex) => {
        const name = normalize(String(ex.name ?? ''));
        return tokens.every((token) => name.includes(token));
      });
    }

    return sortExercises(exercises, listState.sortMode);
  }

  _renderList() {
    const container = document.getElementById('ex-list-container');
    if (!container) return;

    this._renderChips();

    const exercises = this._visibleExercises();
    const query = listState.searchQuery.trim();

    if (exercises.length === 0) {
      container.innerHTML = this._emptyStateHtml(query);
      return;
    }

    const flat = (items) => `
      <div class="exercises-list">
        <div class="exercises-group">
          <div class="exercises-group__items">
            ${items.map((ex) => this._buildExerciseItem(ex)).join('')}
          </div>
        </div>
      </div>`;

    // Regroupement par lettre seulement pour un tri alphabétique sans
    // recherche : trié par utilisation, deux exercices voisins n'ont pas la
    // même initiale.
    if (query || listState.sortMode === 'usage') {
      container.innerHTML = flat(exercises);
      return;
    }

    const groups = new Map();
    for (const ex of exercises) {
      const letter = groupLetter(String(ex.name ?? ''));
      if (!groups.has(letter)) groups.set(letter, []);
      groups.get(letter).push(ex);
    }

    container.innerHTML = `
      <div class="exercises-list">
        ${[...groups.entries()].map(([letter, items]) => `
          <div class="exercises-group">
            <div class="exercises-group__letter">${escapeHtml(letter)}</div>
            <div class="exercises-group__items">
              ${items.map((ex) => this._buildExerciseItem(ex)).join('')}
            </div>
          </div>`).join('')}
      </div>`;
  }

  /** État vide : dit pourquoi la liste est vide (recherche, filtre, archives). */
  _emptyStateHtml(query) {
    let icon  = 'fa-dumbbell';
    let title = t('exercises.empty_search');
    let text  = '';

    if (query) {
      icon = 'fa-magnifying-glass';
      // La saisie telle que l'utilisateur l'a tapée, pas sa forme normalisée
      text = t('exercises.empty_search_for', { query });
    } else if (listState.filterMuscle) {
      text = t('exercises.empty_filter', { name: muscleLabel(listState.filterMuscle) });
    } else if (listState.showArchives) {
      icon  = 'fa-box-archive';
      title = t('exercises.empty_archives');
      text  = t('exercises.empty_archives_sub');
    }

    return `
      <div class="empty-state">
        <i class="fa-solid ${icon} empty-state__icon" aria-hidden="true"></i>
        <p class="empty-state__title">${escapeHtml(title)}</p>
        ${text ? `<p class="empty-state__text">${escapeHtml(text)}</p>` : ''}
      </div>`;
  }

  _buildExerciseItem(ex) {
    const name    = String(ex.name ?? '');
    const initial = name.trim().charAt(0).toUpperCase() || '?';
    const color   = colorForId(String(ex.id));
    const meta    = [
      muscleLabel(ex.muscleGroup),
      ex.isCustom === true ? t('exercises.detail_custom') : '',
    ].filter(Boolean).join(' · ');
    const count = ex.usageCount > 0
      ? `<span class="exercise-item__count badge badge--accent">
           <span aria-hidden="true">${ex.usageCount}</span>
           <span class="sr-only">${escapeHtml(tn('exercises.usage_count', ex.usageCount))}</span>
         </span>`
      : '';

    // Un vrai bouton : atteignable au clavier, activable par Entrée ou Espace.
    return `
      <button type="button"
              class="exercise-item ex-row${ex.isArchived ? ' exercise-item--archived' : ''}"
              data-action="open-exercise" data-id="${escapeHtml(ex.id)}">
        <span class="exercise-item__icon" style="background:${color}22;color:${color};" aria-hidden="true">${escapeHtml(initial)}</span>
        <span class="exercise-item__body">
          <span class="exercise-item__name">${escapeHtml(name)}</span>
          <span class="exercise-item__meta">${escapeHtml(meta)}</span>
        </span>
        ${count}
        <i class="fa-solid fa-chevron-right ex-row__arrow" aria-hidden="true"></i>
      </button>`;
  }

  // ── Rappel des filtres actifs ────────────────────────────────────────────────

  /** Rangée sous l'en-tête : filtre et mode « archives » actifs, retirables d'un appui. */
  _renderChips() {
    const row = document.getElementById('ex-chips');
    if (!row) return;

    const chips = [];
    if (listState.filterMuscle) {
      const label = muscleLabel(listState.filterMuscle);
      chips.push(`
        <button type="button" class="ex-chip" data-action="clear-filter"
                aria-label="${escapeHtml(t('exercises.clear_filter', { name: label }))}">
          <span>${escapeHtml(label)}</span>
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>`);
    }
    if (listState.showArchives) {
      chips.push(`
        <button type="button" class="ex-chip" data-action="hide-archives"
                aria-label="${escapeHtml(t('exercises.hide_archives'))}">
          <i class="fa-solid fa-box-archive" aria-hidden="true"></i>
          <span>${escapeHtml(t('exercises.archives_title'))}</span>
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>`);
    }

    row.innerHTML = chips.join('');
    row.classList.toggle('hidden', chips.length === 0);
  }

  // ── Écouteurs ────────────────────────────────────────────────────────────────

  _bindEvents() {
    // Un seul jeu d'écouteurs à la fois, même si render() est rappelée.
    this._listeners?.abort();
    this._listeners = new AbortController();
    const { signal } = this._listeners;
    const on = (target, type, handler) => target.addEventListener(type, handler, { signal });

    on(this.container, 'click', (e) => this._onClick(e));

    on(this.container, 'input', (e) => {
      if (e.target.id !== 'ex-search-input') return;
      listState.searchQuery = e.target.value;
      this._renderList();
    });

    // Échap ferme la recherche — sauf si une modale est ouverte : c'est elle
    // que la touche ferme.
    on(document, 'keydown', (e) => {
      if (e.key === 'Escape' && listState.searchOpen && !isModalOpen()) this._closeSearch();
    });

    // Appui long sur une ligne : raccourci vers les actions de l'exercice
    // (toutes accessibles aussi depuis sa fiche).
    on(this.container, 'pointerdown', (e) => this._onPointerDown(e));
    on(this.container, 'pointermove', (e) => {
      if (this._longPressTimer === null) return;
      // Le doigt glisse : c'est un défilement, pas un appui long
      if (Math.abs(e.clientX - this._pressStartX) > 8 || Math.abs(e.clientY - this._pressStartY) > 8) {
        this._cancelLongPress();
      }
    });
    on(this.container, 'pointerup', () => {
      this._cancelLongPress();
      // Le clic de relâchement d'un appui long arrive juste après : passé ce
      // délai, la marque ne doit plus avaler un vrai clic (ou Entrée au clavier).
      if (this._longPressFired) setTimeout(() => { this._longPressFired = false; }, 400);
    });
    on(this.container, 'pointercancel', () => this._cancelLongPress());
    // Pas de menu du navigateur par-dessus nos actions
    on(this.container, 'contextmenu', (e) => {
      if (e.target.closest?.('.ex-row')) e.preventDefault();
    });
  }

  _onClick(e) {
    const target = e.target.closest('[data-action]');
    if (!target || !this.container.contains(target)) return;

    switch (target.dataset.action) {
      case 'open-exercise':
        // Le clic qui suit le relâchement d'un appui long n'ouvre pas la fiche
        if (this._longPressFired) {
          this._longPressFired = false;
          return;
        }
        this._openExercise(target.dataset.id);
        break;
      case 'open-search':
        this._openSearch();
        break;
      case 'close-search':
        this._closeSearch();
        break;
      case 'open-filter':
        this._openFilterPicker();
        break;
      case 'open-sort':
        this._openSortPicker();
        break;
      case 'open-menu':
        this._openMenu();
        break;
      case 'clear-filter':
        listState.filterMuscle = '';
        this._renderList();
        document.getElementById('ex-btn-filter')?.focus({ preventScroll: true });
        break;
      case 'hide-archives':
        listState.showArchives = false;
        this._renderList();
        document.getElementById('ex-btn-menu')?.focus({ preventScroll: true });
        break;
    }
  }

  // ── Fiche ────────────────────────────────────────────────────────────────────

  _openExercise(id) {
    if (!id) return;
    openedFromList = id;
    navigate('exercices', id);
  }

  // ── Recherche ────────────────────────────────────────────────────────────────

  _setSearchOpen(open) {
    listState.searchOpen = open;
    // Recherche ouverte = une couche « retour » : le bouton retour la ferme
    // au lieu de quitter l'onglet.
    if (open && !this._searchLayer) {
      this._searchLayer = openPageLayer(() => {
        this._searchLayer = null;
        this._closeSearch();
      });
    } else if (!open && this._searchLayer) {
      const layer = this._searchLayer;
      this._searchLayer = null;
      layer.release();
    }
    document.getElementById('ex-title')?.classList.toggle('hidden', open);
    document.getElementById('ex-actions')?.classList.toggle('hidden', open);
    document.getElementById('ex-search-bar')?.classList.toggle('search-bar--open', open);
  }

  _openSearch() {
    this._setSearchOpen(true);
    document.getElementById('ex-search-input')?.focus();
  }

  _closeSearch() {
    listState.searchQuery = '';
    const input = document.getElementById('ex-search-input');
    if (input) input.value = '';
    this._setSearchOpen(false);
    this._renderList();
    document.getElementById('ex-btn-search')?.focus({ preventScroll: true });
  }

  // ── Filtre, tri, menu ────────────────────────────────────────────────────────

  _openFilterPicker() {
    openOptionPicker({
      title:   t('exercises.muscle_group'),
      options: [
        { value: '', label: t('exercises.filter_all') },
        ...MUSCLE_GROUPS.map((value) => ({ value, label: muscleLabel(value) })),
      ],
      current: listState.filterMuscle,
      onPick: (value) => {
        listState.filterMuscle = value;
        this._renderList();
        // La modale fermée, le focus revient au bouton qui l'a ouverte (clavier)
        document.getElementById('ex-btn-filter')?.focus({ preventScroll: true });
      },
    });
  }

  _openSortPicker() {
    openOptionPicker({
      title:   t('action.sort'),
      options: SORT_MODES.map(({ value, key }) => ({ value, label: t(key) })),
      current: listState.sortMode,
      onPick: (value) => {
        listState.sortMode = value;
        this._renderList();
        document.getElementById('ex-btn-sort')?.focus({ preventScroll: true });
      },
    });
  }

  async _openMenu() {
    const choice = await choiceDialog({
      title: t('exercises.menu'),
      choices: [
        { value: 'create', label: t('exercises.create'), icon: 'fa-solid fa-plus' },
        {
          value: 'archives',
          label: listState.showArchives ? t('exercises.hide_archives') : t('exercises.archives'),
          icon:  'fa-solid fa-box-archive',
        },
      ],
    });
    if (this._destroyed) return;

    if (choice === 'create') {
      this._openCreateForm();
    } else if (choice === 'archives') {
      listState.showArchives = !listState.showArchives;
      this._renderList();
    }
  }

  // ── Création, modification ───────────────────────────────────────────────────

  _openCreateForm() {
    this._form = openExerciseForm({
      // Pas de message : la nouvelle ligne est amenée à l'écran et surlignée
      onSaved: async (exercise) => {
        if (this._destroyed) return;
        await this._reload();
        this._reveal(exercise.id);
      },
    });
  }

  _openEditForm(exercise) {
    this._form = openExerciseForm({
      exercise,
      onSaved: async () => {
        if (this._destroyed) return;
        await this._reload();
        this._reveal(exercise.id);
      },
    });
  }

  /** Fait défiler jusqu'à un exercice et le signale ; lève les filtres qui le cacheraient. */
  _reveal(id) {
    if (this._destroyed) return;
    const find = () => [...this.container.querySelectorAll('.ex-row')].find((row) => row.dataset.id === id);

    let row = find();
    if (!row) {
      const exercise = this._exercises.find((ex) => ex.id === id);
      if (!exercise) return;
      listState.searchQuery  = '';
      listState.filterMuscle = '';
      listState.showArchives = exercise.isArchived === true;
      const input = document.getElementById('ex-search-input');
      if (input) input.value = '';
      this._setSearchOpen(false);
      this._renderList();
      row = find();
    }
    if (!row) return;

    row.scrollIntoView({ block: 'center' });
    row.classList.add('ex-row--highlight');
    setTimeout(() => row.classList.remove('ex-row--highlight'), 1600);
  }

  // ── Appui long : actions d'une ligne ─────────────────────────────────────────

  _onPointerDown(e) {
    this._cancelLongPress();
    this._longPressFired = false;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const row = e.target.closest('.ex-row');
    if (!row) return;

    this._pressStartX = e.clientX;
    this._pressStartY = e.clientY;
    this._longPressTimer = setTimeout(() => {
      this._longPressTimer = null;
      this._longPressFired = true;
      this._showItemActions(row.dataset.id);
    }, LONG_PRESS_MS);
  }

  _cancelLongPress() {
    clearTimeout(this._longPressTimer);
    this._longPressTimer = null;
  }

  async _showItemActions(id) {
    const exercise = this._exercises.find((ex) => ex.id === id);
    if (!exercise) return;
    const isCustom = exercise.isCustom === true;

    const choices = [
      { value: 'open', label: t('exercises.open_detail'), icon: 'fa-solid fa-chart-line' },
    ];
    if (isCustom) {
      choices.push({ value: 'edit', label: t('action.edit'), icon: 'fa-solid fa-pen' });
    }
    choices.push(exercise.isArchived
      ? { value: 'restore', label: t('action.restore'), icon: 'fa-solid fa-box-archive' }
      : { value: 'archive', label: t('action.archive'), icon: 'fa-solid fa-box-archive' });
    if (isCustom) {
      choices.push({ value: 'delete', label: t('action.delete'), icon: 'fa-solid fa-trash', danger: true });
    }

    const choice = await choiceDialog({ title: exercise.name, choices });
    if (this._destroyed) return;

    switch (choice) {
      case 'open':
        this._openExercise(id);
        break;
      case 'edit':
        this._openEditForm(exercise);
        break;
      case 'archive':
      case 'restore':
        await setExerciseArchived(id, choice === 'archive');
        showToast(t(choice === 'archive' ? 'exercises.archived' : 'exercises.restored'));
        await this._reload();
        break;
      case 'delete':
        if (await confirmAndDeleteExercise(exercise)) await this._reload();
        break;
    }
  }
}
