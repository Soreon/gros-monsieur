// =============================================================================
// js/pages/exercice-fiche.js — Fiche d'un exercice (#exercices/<id>)
// =============================================================================
//
// Affichée par js/pages/exercices.js quand la route porte un id d'exercice.
// Tout est calculé à partir des séances enregistrées :
//   - en-tête : nom, catégorie, partie du corps, exercice personnalisé / archivé ;
//   - actions : modifier et supprimer (exercice personnalisé), archiver / restaurer ;
//   - records : meilleur 1RM estimé, charge la plus lourde, meilleure série,
//     nombre de séances, dernière fois ;
//   - courbe du meilleur 1RM estimé de chaque séance ;
//   - historique : les séances où l'exercice a été pratiqué, la plus récente
//     d'abord, avec leurs séries (records marqués).
//
// Les règles sont celles de js/utils/stats.js : une séance compte si
// l'exercice y a au moins une série cochée qui n'est pas une ligne de minuteur
// (même règle que `usageCount`) ; une série entre dans les records si elle est
// cochée avec un poids et des répétitions > 0. Les marques de record viennent
// de `set.isPR`, tenu à jour par recomputeDerived() : la fiche et l'onglet
// Historique marquent donc les mêmes séries.
//
// Les séries sans charge (poids du corps, durée importée) ne font pas planter
// la fiche : elles sont listées, et « meilleure série » donne alors le plus
// grand nombre de répétitions, à défaut la plus longue durée.
//
// Retour : la fiche est une route. Le bouton retour du téléphone passe par le
// routeur ; le bouton « ← » de l'écran fait la même chose quand on vient de la
// liste (history.back : pas d'entrée d'historique en plus), et navigue vers la
// liste sinon (fiche ouverte par son adresse ou depuis un autre onglet).

import { t, tn, getLocale } from '../i18n.js';
import {
  escapeHtml,
  colorForId,
  formatWeight,
  formatNumber,
  formatDate,
  formatDateShort,
  formatDuration,
} from '../utils/helpers.js';
import { dbGet, dbGetAllSessions } from '../db.js';
import { navigate } from '../router.js';
import { afterBackSettled } from '../back.js';
import { lineChart } from '../utils/chart.js';
import {
  isScoringSet,
  computeBestSet,
  hasCompletedSet,
  sortChronologically,
} from '../utils/stats.js';
import {
  categoryLabel,
  muscleLabel,
  openExerciseForm,
  setExerciseArchived,
  confirmAndDeleteExercise,
} from './exercice-form.js';

/** Nombre de séances de l'historique affichées d'emblée, puis ajoutées par « Afficher plus ». */
const HISTORY_PAGE = 20;

// ── Calcul (fonction pure) ───────────────────────────────────────────────────

/**
 * Historique et records d'un exercice, à partir des séances enregistrées.
 *
 * @param {string}   exerciseId
 * @param {object[]} sessions - toutes les séances (ordre quelconque)
 * @returns {{
 *   entries: { session: object, sets: object[], bestSet: object|null, notes: string[] }[],
 *   best: { weight: number, reps: number, estimated1RM: number, date: number }|null,
 *   heaviest: { weight: number, reps: number, date: number }|null,
 *   maxReps: { reps: number, date: number }|null,
 *   maxDuration: { duration: number, date: number }|null,
 *   lastTime: number|null,
 *   points: { x: number, y: number }[],
 * }}
 *  - entries     : une entrée par séance où l'exercice a été pratiqué, dans
 *                  l'ordre chronologique ; `sets` réunit les séries de tous
 *                  les blocs de l'exercice dans la séance, sans les minuteurs
 *  - best        : série au meilleur 1RM estimé (la plus ancienne en cas d'égalité)
 *  - heaviest    : série la plus lourde (à charge égale, le plus de répétitions)
 *  - maxReps / maxDuration : pour les séries sans charge
 *  - points      : meilleur 1RM estimé de chaque séance (x = date, y = kg)
 */
export function computeExerciseStats(exerciseId, sessions) {
  const stats = {
    entries: [], best: null, heaviest: null, maxReps: null, maxDuration: null,
    lastTime: null, points: [],
  };

  for (const session of sortChronologically(Array.isArray(sessions) ? sessions : [])) {
    const blocks = (Array.isArray(session?.exercises) ? session.exercises : [])
      .filter((block) => block && block.exerciseId === exerciseId);
    if (blocks.length === 0) continue;

    const sets = blocks
      .flatMap((block) => (Array.isArray(block.sets) ? block.sets : []))
      .filter((set) => set && set.type !== 'timer');
    if (!hasCompletedSet(sets)) continue;

    const date    = session.startTime;
    const bestSet = computeBestSet(sets);

    if (bestSet) {
      stats.points.push({ x: date, y: bestSet.estimated1RM });
      if (bestSet.estimated1RM > (stats.best?.estimated1RM ?? 0)) {
        stats.best = { ...bestSet, date };
      }
    }

    for (const set of sets) {
      if (!set.completed) continue;
      if (isScoringSet(set)) {
        const h = stats.heaviest;
        if (!h || set.weight > h.weight || (set.weight === h.weight && set.reps > h.reps)) {
          stats.heaviest = { weight: set.weight, reps: set.reps, date };
        }
      } else if (!(set.weight > 0)) {
        if (set.reps > (stats.maxReps?.reps ?? 0)) {
          stats.maxReps = { reps: set.reps, date };
        }
        if (set.duration > (stats.maxDuration?.duration ?? 0)) {
          stats.maxDuration = { duration: set.duration, date };
        }
      }
    }

    stats.entries.push({
      session,
      sets,
      bestSet,
      notes: blocks.map((block) => block.note).filter(Boolean),
    });
    stats.lastTime = date;
  }

  return stats;
}

// ── Formatage ────────────────────────────────────────────────────────────────

/** « 80 kg × 8 », « 12 rép. » (sans charge), « 1m 30s » (durée), ou « — ». */
function setValueText(set) {
  const weight   = Number(set.weight) || 0;
  const reps     = Number(set.reps) || 0;
  const duration = Number(set.duration) || 0;
  if (weight > 0) return `${formatWeight(weight)} × ${formatNumber(reps)}`;
  if (reps > 0) return `${formatNumber(reps)} ${t('unit.reps')}`;
  if (duration > 0) return formatDuration(duration, true);
  return '—';
}

/** Numéro de jour calendaire local (les jours de 23 h ou 25 h comptent pour un). */
function dayIndex(timestamp) {
  const d = new Date(timestamp);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** « Aujourd'hui », « Hier », « Il y a 3 jours », « Il y a 2 semaines »… */
function relativeDay(timestamp, now = Date.now()) {
  const days = dayIndex(timestamp) - dayIndex(now); // négatif dans le passé
  const abs  = Math.abs(days);
  let text;
  try {
    const rtf = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' });
    if (abs < 14)       text = rtf.format(days, 'day');
    else if (abs < 60)  text = rtf.format(Math.round(days / 7), 'week');
    else if (abs < 730) text = rtf.format(Math.round(days / 30.44), 'month');
    else                text = rtf.format(Math.round(days / 365.25), 'year');
  } catch {
    text = formatDateShort(timestamp);
  }
  return text.charAt(0).toLocaleUpperCase(getLocale()) + text.slice(1);
}

const SET_TYPE_ABBR  = { warmup: 'W', drop: 'D', failure: 'F' };
const SET_TYPE_LABEL = {
  warmup:  'session.set_type_warmup',
  drop:    'session.set_type_drop',
  failure: 'session.set_type_failure',
};

// ── Vue ──────────────────────────────────────────────────────────────────────

export default class ExerciceFiche {
  /**
   * @param {HTMLElement} container
   * @param {object}  opts
   * @param {string}  opts.id - id de l'exercice
   * @param {boolean} [opts.fromList=false] - la fiche vient d'être ouverte
   *   depuis la liste : l'entrée d'historique précédente est `#exercices`
   */
  constructor(container, { id, fromList = false } = {}) {
    this.container = container;
    this._id       = id;
    this._fromList = fromList;

    this._exercise     = null;
    this._stats        = null;
    this._historyShown = HISTORY_PAGE;

    this._destroyed   = false;
    this._renderToken = 0;
    this._listeners   = null;
    this._form        = null;
  }

  async render() {
    const token = ++this._renderToken;
    const [exercise, sessions] = await Promise.all([
      dbGet('exercises', this._id),
      dbGetAllSessions(),
    ]);
    if (this._destroyed || token !== this._renderToken) return;

    this._exercise = exercise ?? null;
    this._stats    = exercise ? computeExerciseStats(this._id, sessions) : null;

    this.container.innerHTML = exercise ? this._html() : this._notFoundHtml();
    this._bindEvents();
  }

  /** Relit la base et redessine la fiche (après une modification, une fin de séance). */
  refresh() {
    return this.render();
  }

  destroy() {
    this._destroyed = true;
    this._listeners?.abort();
    this._listeners = null;
    this._form?.close();
    this._form = null;
  }

  // ── Rendu ───────────────────────────────────────────────────────────────────

  _barHtml() {
    return `
      <div class="ex-fiche__bar">
        <button type="button" class="ex-fiche__back" data-action="fiche-back"
                aria-label="${escapeHtml(t('action.back'))}">
          <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
        </button>
      </div>`;
  }

  _notFoundHtml() {
    return `
      <div class="page ex-fiche" id="ex-fiche" data-state="not-found">
        ${this._barHtml()}
        <div class="empty-state">
          <i class="fa-solid fa-triangle-exclamation empty-state__icon" aria-hidden="true"></i>
          <h1 class="empty-state__title">${escapeHtml(t('exercises.detail_not_found'))}</h1>
          <p class="empty-state__text">${escapeHtml(t('exercises.detail_not_found_sub'))}</p>
          <button type="button" class="btn btn--secondary ex-fiche__empty-btn" data-action="fiche-all">
            ${escapeHtml(t('exercises.detail_all'))}
          </button>
        </div>
      </div>`;
  }

  _html() {
    const ex       = this._exercise;
    const stats    = this._stats;
    const isCustom = ex.isCustom === true;
    const archived = ex.isArchived === true;
    const name     = String(ex.name ?? '');
    const color    = colorForId(String(ex.id));
    const meta     = [categoryLabel(ex.category), muscleLabel(ex.muscleGroup)].filter(Boolean).join(' · ');

    const badges = [
      isCustom ? `<span class="badge badge--accent">${escapeHtml(t('exercises.detail_custom'))}</span>` : '',
      archived
        ? `<span class="badge badge--warning" data-badge="archived">
             <i class="fa-solid fa-box-archive" aria-hidden="true"></i>
             ${escapeHtml(t('exercises.detail_archived'))}
           </span>`
        : '',
    ].join('');

    const action = (name_, icon, label, cls = 'btn--secondary') => `
      <button type="button" class="btn ${cls} ex-fiche__action" data-action="${name_}">
        <i class="fa-solid ${icon}" aria-hidden="true"></i>
        <span>${escapeHtml(label)}</span>
      </button>`;

    const hints = [
      archived ? t('exercises.detail_archived_hint') : '',
      isCustom ? '' : t('exercises.detail_catalog_hint'),
    ].filter(Boolean);

    return `
      <div class="page ex-fiche" id="ex-fiche" data-state="${stats.entries.length ? 'ready' : 'empty'}">
        ${this._barHtml()}

        <header class="ex-fiche__head">
          <span class="exercise-item__icon ex-fiche__icon" style="background:${color}22;color:${color};" aria-hidden="true">
            ${escapeHtml(name.trim().charAt(0).toUpperCase() || '?')}
          </span>
          <div class="ex-fiche__identity">
            <h1 class="ex-fiche__name">${escapeHtml(name)}</h1>
            ${meta ? `<p class="ex-fiche__meta">${escapeHtml(meta)}</p>` : ''}
            ${badges ? `<p class="ex-fiche__badges">${badges}</p>` : ''}
          </div>
        </header>

        <div class="ex-fiche__actions">
          ${isCustom ? action('fiche-edit', 'fa-pen', t('action.edit')) : ''}
          ${archived
            ? action('fiche-restore', 'fa-box-archive', t('action.restore'))
            : action('fiche-archive', 'fa-box-archive', t('action.archive'))}
          ${isCustom ? action('fiche-delete', 'fa-trash', t('action.delete'), 'btn--danger') : ''}
        </div>
        ${hints.map((hint) => `<p class="ex-fiche__hint">${escapeHtml(hint)}</p>`).join('')}

        ${stats.entries.length === 0 ? this._emptyHtml() : `
          ${this._recordsHtml()}
          ${this._chartHtml()}
          <section class="ex-fiche__section" id="ex-fiche-history">${this._historyHtml()}</section>`}
      </div>`;
  }

  _emptyHtml() {
    return `
      <div class="empty-state ex-fiche__empty">
        <i class="fa-solid fa-chart-line empty-state__icon" aria-hidden="true"></i>
        <p class="empty-state__title">${escapeHtml(t('exercises.detail_empty'))}</p>
        <p class="empty-state__text">${escapeHtml(t('exercises.detail_empty_sub'))}</p>
      </div>`;
  }

  _recordsHtml() {
    const { best, heaviest, maxReps, maxDuration, entries, lastTime } = this._stats;

    const tile = (id, label, value, sub = '', wide = false) => `
      <div class="ex-record${wide ? ' ex-record--wide' : ''}" data-record="${id}">
        <dt class="ex-record__label">${escapeHtml(label)}</dt>
        <dd class="ex-record__value">${escapeHtml(value)}</dd>
        ${sub ? `<dd class="ex-record__sub">${escapeHtml(sub)}</dd>` : ''}
      </div>`;

    const tiles = [];
    if (best) {
      tiles.push(tile('e1rm', t('exercises.detail_e1rm'),
        formatWeight(best.estimated1RM), formatDateShort(best.date)));
    }
    if (heaviest) {
      tiles.push(tile('heaviest', t('exercises.detail_heaviest'),
        formatWeight(heaviest.weight),
        `× ${formatNumber(heaviest.reps)} · ${formatDateShort(heaviest.date)}`));
    }
    if (best) {
      tiles.push(tile('best-set', t('exercises.detail_best_set'),
        `${formatWeight(best.weight)} × ${formatNumber(best.reps)}`, formatDateShort(best.date)));
    } else if (maxReps) {
      // Exercice sans charge : la meilleure série est la plus longue
      tiles.push(tile('best-set', t('exercises.detail_best_set'),
        `${formatNumber(maxReps.reps)} ${t('unit.reps')}`, formatDateShort(maxReps.date)));
    } else if (maxDuration) {
      tiles.push(tile('best-set', t('exercises.detail_best_set'),
        formatDuration(maxDuration.duration, true), formatDateShort(maxDuration.date)));
    }
    tiles.push(tile('sessions', t('exercises.detail_sessions'), formatNumber(entries.length)));
    tiles.push(tile('last', t('exercises.detail_last'),
      relativeDay(lastTime), formatDate(lastTime), true));

    return `
      <section class="ex-fiche__section">
        <h2 class="section-title">${escapeHtml(t('exercises.detail_records'))}</h2>
        <dl class="ex-records">${tiles.join('')}</dl>
      </section>`;
  }

  _chartHtml() {
    const { points } = this._stats;
    let body;

    if (points.length >= 2) {
      const svg = lineChart(points, {
        height:      160,
        formatValue: (v) => formatWeight(v),
        formatTick:  (v) => formatNumber(v),
        ariaLabel:   tn('exercises.detail_progress_aria', points.length, {
          first: formatWeight(points[0].y),
          last:  formatWeight(points[points.length - 1].y),
        }),
      });
      body = `<div class="ex-chart" data-chart="e1rm">${svg}</div>`;
    } else {
      body = `<p class="ex-fiche__hint ex-fiche__hint--box" data-chart="none">${escapeHtml(t('exercises.detail_progress_hint'))}</p>`;
    }

    return `
      <section class="ex-fiche__section">
        <h2 class="section-title">${escapeHtml(t('exercises.detail_progress'))}</h2>
        ${body}
      </section>`;
  }

  _historyHtml() {
    // Du plus récent au plus ancien
    const entries = [...this._stats.entries].reverse();
    const shown   = entries.slice(0, this._historyShown);
    const hidden  = entries.length - shown.length;

    return `
      <h2 class="section-title">
        ${escapeHtml(t('exercises.detail_history'))}
        <span class="ex-fiche__count">${escapeHtml(tn('exercises.usage_count', entries.length))}</span>
      </h2>
      <div class="ex-history">
        ${shown.map((entry) => this._sessionHtml(entry)).join('')}
      </div>
      ${hidden > 0 ? `
        <button type="button" class="btn btn--secondary btn--full ex-fiche__more" data-action="fiche-more">
          ${escapeHtml(tn('exercises.detail_more', Math.min(hidden, HISTORY_PAGE)))}
        </button>` : ''}`;
  }

  _sessionHtml({ session, sets, bestSet, notes }) {
    let number = 0; // les séries normales sont numérotées, les autres portent leur lettre
    const rows = sets.map((set) => {
      const abbr = SET_TYPE_ABBR[set.type];
      const typeLabel = abbr ? t(SET_TYPE_LABEL[set.type]) : '';
      const typeHtml = abbr
        ? `<span class="ex-set__type ex-set__type--${escapeHtml(set.type)}" title="${escapeHtml(typeLabel)}">
             <span aria-hidden="true">${abbr}</span><span class="sr-only">${escapeHtml(typeLabel)}</span>
           </span>`
        : `<span class="ex-set__type">${++number}</span>`;

      const isPR = set.isPR === true && set.completed;
      const mark = isPR
        ? `<span class="ex-set__pr"><i class="fa-solid fa-trophy" aria-hidden="true"></i> ${escapeHtml(t('exercises.detail_pr'))}</span>`
        : set.completed
          ? ''
          : `<span class="ex-set__skipped">${escapeHtml(t('exercises.detail_set_incomplete'))}</span>`;

      return `
        <li class="ex-set${isPR ? ' ex-set--pr' : ''}${set.completed ? '' : ' ex-set--incomplete'}">
          ${typeHtml}
          <span class="ex-set__value">${escapeHtml(setValueText(set))}</span>
          ${mark}
        </li>`;
    }).join('');

    return `
      <article class="ex-session" data-session-id="${escapeHtml(session.id)}">
        <header class="ex-session__head">
          <div class="ex-session__title">
            <p class="ex-session__date">${escapeHtml(formatDate(session.startTime, { weekday: 'short', month: 'short' }))}</p>
            ${session.name ? `<p class="ex-session__name">${escapeHtml(session.name)}</p>` : ''}
          </div>
          ${bestSet
            ? `<span class="ex-session__e1rm">${escapeHtml(t('exercises.detail_session_e1rm', { v: formatWeight(bestSet.estimated1RM) }))}</span>`
            : ''}
        </header>
        ${notes.map((note) => `<p class="ex-session__note">${escapeHtml(note)}</p>`).join('')}
        <ul class="ex-sets">${rows}</ul>
      </article>`;
  }

  // ── Écouteurs ────────────────────────────────────────────────────────────────

  _bindEvents() {
    // Rendu rejouable (refresh) : un seul jeu d'écouteurs à la fois.
    this._listeners?.abort();
    this._listeners = new AbortController();
    this.container.addEventListener('click', (e) => this._onClick(e), { signal: this._listeners.signal });
  }

  _onClick(e) {
    const target = e.target.closest('[data-action]');
    if (!target || !this.container.contains(target)) return;

    switch (target.dataset.action) {
      case 'fiche-back':
        this._goBack();
        break;
      case 'fiche-all':
        navigate('exercices');
        break;
      case 'fiche-edit':
        this._edit();
        break;
      case 'fiche-archive':
        this._setArchived(true);
        break;
      case 'fiche-restore':
        this._setArchived(false);
        break;
      case 'fiche-delete':
        this._delete();
        break;
      case 'fiche-more':
        this._showMore();
        break;
    }
  }

  // ── Actions ──────────────────────────────────────────────────────────────────

  /** Retour à la liste (voir l'en-tête du fichier). */
  _goBack() {
    if (this._fromList) {
      // Attendre que js/back.js ait retiré l'entrée d'une modale tout juste
      // fermée : deux history.back() rapprochés se marcheraient dessus.
      afterBackSettled(() => history.back());
    } else {
      navigate('exercices');
    }
  }

  _edit() {
    if (!this._exercise) return;
    this._form = openExerciseForm({
      exercise: this._exercise,
      // Pas de message : le nouveau nom s'affiche dans l'en-tête de la fiche
      onSaved: () => {
        if (!this._destroyed) this.refresh();
      },
    });
  }

  async _setArchived(archived) {
    // Pas de message : la pastille « Archivé » et le bouton changent sous les
    // yeux, et un message en haut de l'écran couvrirait le bouton « ← ».
    await setExerciseArchived(this._id, archived);
    if (!this._destroyed) await this.refresh();
  }

  async _delete() {
    if (!this._exercise) return;
    const deleted = await confirmAndDeleteExercise(this._exercise);
    if (deleted && !this._destroyed) this._goBack();
  }

  _showMore() {
    this._historyShown += HISTORY_PAGE;
    const section = document.getElementById('ex-fiche-history');
    if (section) section.innerHTML = this._historyHtml();
  }
}
