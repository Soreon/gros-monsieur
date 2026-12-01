/**
 * helpers.js — Fonctions utilitaires pures
 * Gros Monsieur PWA
 *
 * Seule dépendance : i18n (locale active pour le formatage dates/nombres).
 * Toutes les fonctions sont exportées nommément.
 */

import { getLocale } from '../i18n.js';

// ── Identifiants ─────────────────────────────────────────────

/**
 * Génère un UUID v4.
 * Utilise crypto.randomUUID() si disponible (navigateurs modernes),
 * sinon fallback manuel basé sur crypto.getRandomValues().
 * @returns {string}
 */
export function uid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback : construction manuelle d'un UUID v4
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 0x0f) | (c === 'y' ? 0x80 : 0);
    return (c === 'x' ? (crypto.getRandomValues(new Uint8Array(1))[0] & 0x0f) : r)
      .toString(16);
  });
}

// ── Formatage durée ──────────────────────────────────────────

/**
 * Formate une durée en secondes.
 * @param {number} seconds
 * @param {boolean} showSeconds - Affiche les secondes si true (défaut false)
 * @returns {string} ex: "1h 23m", "45m", "1h 23m 45s"
 */
export function formatDuration(seconds, showSeconds = false) {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;

  const parts = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (showSeconds && s > 0) parts.push(`${s}s`);
  if (parts.length === 0) {
    // Durée nulle : affiche "0m" ou "0s" selon le mode
    return showSeconds ? '0s' : '0m';
  }
  return parts.join(' ');
}

// ── Formatage dates ──────────────────────────────────────────

/**
 * Formate un timestamp en date longue localisée.
 * @param {number} timestamp - Millisecondes epoch
 * @param {Intl.DateTimeFormatOptions} options - Options Intl (optionnel)
 * @returns {string} ex: "mardi 17 février 2026"
 */
export function formatDate(timestamp, options = {}) {
  const defaults = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  return new Intl.DateTimeFormat(getLocale(), { ...defaults, ...options }).format(
    new Date(timestamp)
  );
}

/**
 * Formate un timestamp en date courte.
 * @param {number} timestamp
 * @returns {string} ex: "17/02/2026"
 */
export function formatDateShort(timestamp) {
  return new Intl.DateTimeFormat(getLocale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(timestamp));
}

/**
 * Retourne le label Mois + Année d'un timestamp (première lettre majuscule).
 * @param {number} timestamp
 * @returns {string} ex: "Février 2026"
 */
export function formatMonthYear(timestamp) {
  const raw = new Intl.DateTimeFormat(getLocale(), {
    month: 'long',
    year: 'numeric',
  }).format(new Date(timestamp));
  // Capitalise la première lettre (Intl renvoie parfois en minuscule selon l'env.)
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

// ── Regroupement ─────────────────────────────────────────────

/**
 * Regroupe un tableau d'objets selon une fonction de clé.
 * @template T
 * @param {T[]} array
 * @param {(item: T) => string} keyFn
 * @returns {Map<string, T[]>}
 *
 * @example
 * groupBy(sessions, s => formatMonthYear(s.startTime))
 * // → Map { 'Février 2026' => [...], 'Janvier 2026' => [...] }
 */
export function groupBy(array, keyFn) {
  const map = new Map();
  for (const item of array) {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

// ── Fitness / sport ──────────────────────────────────────────

/**
 * Calcule le 1RM estimé (formule Epley).
 * 1RM = weight × (1 + reps / 30)
 *
 * - Si reps <= 1 : retourne weight directement (1 rep = le poids lui-même).
 * - Si weight ou reps invalides : retourne 0.
 *
 * @param {number} weight - Poids soulevé (kg)
 * @param {number} reps   - Nombre de répétitions
 * @returns {number} 1RM arrondi à 0.5 kg près
 */
export function estimate1RM(weight, reps) {
  if (!weight || weight <= 0 || !reps || reps <= 0) return 0;
  if (reps === 1) return weight;
  const raw = weight * (1 + reps / 30);
  // Arrondi au 0.5 le plus proche
  return Math.round(raw * 2) / 2;
}

/**
 * Formate un poids en kilogrammes.
 * Séparateur décimal selon la locale active.
 * @param {number} kg
 * @returns {string} ex: "100 kg", "22,5 kg"
 */
export function formatWeight(kg) {
  return `${formatNumber(Number(kg) || 0)} kg`;
}

/**
 * Formate un nombre selon la locale active : séparateur décimal (22,5 en
 * français, 22.5 en anglais) et séparateur de milliers.
 * À utiliser pour toute valeur affichée, à la place de `String(valeur)` ou
 * d'un `toLocaleString('fr-FR')` en dur.
 * @param {number|string} n
 * @param {number} [maxDecimals=2] - Nombre maximal de décimales (zéros finaux omis)
 * @returns {string} ex: "22,5", "1 250" ; "" si `n` n'est pas un nombre fini
 */
export function formatNumber(n, maxDecimals = 2) {
  if (n === null || n === undefined || n === '') return '';
  const value = Number(n);
  if (!Number.isFinite(value)) return '';
  return value.toLocaleString(getLocale(), {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

// ── Dates calendaires ────────────────────────────────────────
//
// Un jour ne dure pas toujours 24 h : il en compte 23 ou 25 aux changements
// d'heure. Tout décalage en jours ou en semaines passe donc par le calendrier
// (setDate), jamais par une addition de millisecondes.

/**
 * Décale un timestamp d'un nombre de jours calendaires, à heure locale
 * constante (minuit reste minuit, même à travers un changement d'heure).
 * @param {number} timestamp
 * @param {number} days - Peut être négatif
 * @returns {number}
 */
export function addDays(timestamp, days) {
  const d = new Date(timestamp);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/**
 * Valeur d'un `<input type="date">` pour un timestamp, en heure LOCALE.
 * (`toISOString().slice(0, 10)` donne la date UTC : entre minuit et 1 h ou
 * 2 h du matin en France, c'est encore la veille.)
 * @param {number} [timestamp=Date.now()]
 * @returns {string} "AAAA-MM-JJ"
 */
export function toDateInputValue(timestamp = Date.now()) {
  const d = new Date(timestamp);
  const yyyy = String(d.getFullYear()).padStart(4, '0');
  const mm   = String(d.getMonth() + 1).padStart(2, '0');
  const dd   = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Timestamp (minuit, heure LOCALE) de la valeur d'un `<input type="date">`.
 * (`new Date('AAAA-MM-JJ')` donne minuit UTC, soit 1 h ou 2 h du matin en
 * France et la veille au soir à l'ouest de Greenwich.)
 * @param {string} str - "AAAA-MM-JJ"
 * @returns {number|null} null si la chaîne est vide ou n'est pas une date réelle
 */
export function fromDateInputValue(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str ?? '').trim());
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day);
  // Refuse les dates que le constructeur « corrige » (31 février → 3 mars).
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return d.getTime();
}

// ── Semaines ─────────────────────────────────────────────────

/**
 * Premier jour de la semaine choisi dans les réglages
 * (`profile.settings.firstDayOfWeek`) : 0 = dimanche, 1 = lundi (défaut).
 * @param {object} [profile]
 * @returns {0|1}
 */
export function firstDayOfWeek(profile) {
  return Number(profile?.settings?.firstDayOfWeek) === 0 ? 0 : 1;
}

/**
 * Retourne le début de semaine (00:00:00.000) d'un timestamp.
 * @param {number} timestamp
 * @param {0|1} [firstDay=1] - 1 = la semaine commence le lundi, 0 = le dimanche
 * @returns {number} Timestamp du premier jour de la semaine (ms)
 */
export function startOfWeek(timestamp, firstDay = 1) {
  const d = new Date(timestamp);
  // getDay() : 0 = dimanche, 1 = lundi, …, 6 = samedi
  const diff = -((d.getDay() - firstDay + 7) % 7);
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Retourne les `count` dernières semaines calendaires, de la plus ancienne à
 * la semaine en cours, sous forme d'intervalles [start, end[ : `start` est le
 * lundi 00:00 local, `end` le lundi suivant 00:00 local (exclu).
 *
 * Une séance appartient à la semaine si `start <= t && t < end`. Les bornes
 * suivent le calendrier : la semaine d'un changement d'heure dure 167 h ou
 * 169 h, et commence quand même un lundi à minuit.
 *
 * @param {number} [count=8]
 * @param {number} [now=Date.now()]
 * @param {0|1} [firstDay=1] - premier jour de la semaine (voir startOfWeek)
 * @returns {{start: number, end: number}[]}
 */
export function getLastWeeks(count = 8, now = Date.now(), firstDay = 1) {
  const currentWeekStart = startOfWeek(now, firstDay);
  const weeks = [];
  for (let i = count - 1; i >= 0; i--) {
    const start = addDays(currentWeekStart, -7 * i);
    weeks.push({ start, end: addDays(start, 7) });
  }
  return weeks;
}

/**
 * Retourne un tableau des débuts de semaine des 8 dernières semaines,
 * de la plus ancienne à la plus récente.
 * Pour compter des séances par semaine, préférer getLastWeeks(), qui donne
 * aussi la fin de chaque semaine.
 * @returns {number[]} 8 timestamps (lundi 00:00:00 local)
 */
export function getLast8Weeks() {
  return getLastWeeks(8).map((week) => week.start);
}

// ── Comparaison de dates ─────────────────────────────────────

/**
 * Retourne true si deux timestamps correspondent au même jour calendaire.
 * @param {number} ts1
 * @param {number} ts2
 * @returns {boolean}
 */
export function isSameDay(ts1, ts2) {
  const d1 = new Date(ts1);
  const d2 = new Date(ts2);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

// ── Chaînes de caractères ────────────────────────────────────

/**
 * Échappe les caractères HTML spéciaux d'une chaîne (& < > " ').
 * À utiliser avant toute interpolation dans du HTML généré.
 * @param {string} str
 * @returns {string}
 */
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Normalise une chaîne : minuscules, sans accents.
 * Utile pour les recherches insensibles aux accents.
 * @param {string} str
 * @returns {string}
 */
export function normalize(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Retourne la première lettre majuscule du nom (insensible aux accents),
 * ou "#" si le nom est vide. Sert au regroupement alphabétique des listes.
 * @param {string} name
 * @returns {string}
 */
export function groupLetter(name) {
  const first = name.trim().charAt(0).toUpperCase();
  // Si c'est un caractère accentué, normaliser
  return first.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase() || '#';
}

// ── Couleurs d'icônes ────────────────────────────────────────

/** Palette de couleurs pour les icônes initiales */
const ICON_COLORS = [
  '#7c5cbf', '#4caf7d', '#e55353', '#f0a030',
  '#3b9dd4', '#e0609a', '#5bae8f', '#d4873b',
];

/**
 * Retourne une couleur déterministe pour un exercice.
 * @param {string} id
 * @returns {string}
 */
export function colorForId(id) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return ICON_COLORS[hash % ICON_COLORS.length];
}

// ── Performance ───────────────────────────────────────────────

/**
 * Retarde l'exécution de fn de wait millisecondes.
 * Chaque nouvel appel réinitialise le délai.
 * @param {Function} fn
 * @param {number} wait - Délai en millisecondes
 * @returns {Function} Fonction debounced
 */
export function debounce(fn, wait) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn.apply(this, args);
    }, wait);
  };
}
