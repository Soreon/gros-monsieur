/**
 * i18n — Gros Monsieur
 * Système de traduction léger, sans dépendance.
 *
 * Usage :
 *   import { t, tn, getLocale } from './i18n.js';
 *   t('nav.profile')                        → "Profil"
 *   t('workout.last_used', { date: '…' })   → "Dernière : …"
 *   tn('workout.sets_count', 1)             → "1 série"
 *   tn('workout.sets_count', 3)             → "3 séries"
 *
 * Pluriels : une clé plurielle existe en plusieurs formes, suffixées par la
 * catégorie de Intl.PluralRules — `cle.one` et `cle.other` suffisent en
 * français et en anglais. Attention, les langues ne rangent pas les nombres
 * de la même façon : 0 est « one » en français (0 entraînement) et « other »
 * en anglais (0 workouts). C'est pour cela qu'on ne teste jamais `n > 1` à la
 * main.
 * (C'est la forme `.one` qui fait d'une clé une clé plurielle : `muscle.other`,
 * « Autre », reste une clé ordinaire.)
 */

const locales = {};
let currentLocale = 'fr';

/** Règles de pluriel par locale (construction coûteuse : une instance chacune). */
const pluralRules = {};

/**
 * Initialise le système i18n.
 * Charge la locale demandée (et 'fr' en fallback si différente).
 * @param {string} locale - Code langue ('fr', 'en', …)
 */
export async function initI18n(locale = 'fr') {
  if (!locales['fr']) {
    const mod = await import('./data/locales/fr.js');
    locales['fr'] = mod.default;
  }

  if (locale !== 'fr' && !locales[locale]) {
    try {
      const mod = await import(`./data/locales/${locale}.js`);
      locales[locale] = mod.default;
    } catch {
      console.warn(`[i18n] Locale "${locale}" introuvable, utilisation de "fr".`);
      locale = 'fr';
    }
  }

  currentLocale = locale;
  document.documentElement.setAttribute('lang', locale);
}

/**
 * Traduit une clé.
 * @param {string} key         - Clé de traduction (ex: 'nav.profile')
 * @param {Object} [vars={}]   - Variables à interpoler (ex: { n: 3 })
 * @returns {string}
 */
export function t(key, vars = {}) {
  return _interpolate(_lookup(key) ?? key, vars);
}

/**
 * Traduit une clé plurielle : choisit `cle.one`, `cle.other`… selon `n` et la
 * locale active, puis interpole `{n}` et les variables fournies.
 *
 * Repli : forme `cle.other`, puis clé simple `cle` (une clé pas encore
 * convertie continue donc de s'afficher).
 *
 * @param {string} key       - Clé sans suffixe (ex: 'workout.sets_count')
 * @param {number} n         - Quantité qui décide du pluriel
 * @param {Object} [vars={}] - Autres variables ; `n` peut y être redéfini
 *                             pour afficher une valeur formatée
 * @returns {string}
 */
export function tn(key, n, vars = {}) {
  const count = Number(n) || 0;
  const str =
    _lookup(`${key}.${_pluralCategory(count)}`) ??
    _lookup(`${key}.other`) ??
    _lookup(key) ??
    key;
  return _interpolate(str, { n: count, ...vars });
}

/** Cherche une clé dans la locale active, puis en français. */
function _lookup(key) {
  const dict = locales[currentLocale] ?? locales['fr'] ?? {};
  return dict[key] ?? locales['fr']?.[key];
}

/** Remplace les `{nom}` par les variables ; un nom inconnu reste tel quel. */
function _interpolate(str, vars) {
  return str.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
}

/** Catégorie de pluriel de `n` dans la locale active ('one', 'other'…). */
function _pluralCategory(n) {
  try {
    pluralRules[currentLocale] ??= new Intl.PluralRules(currentLocale);
    return pluralRules[currentLocale].select(n);
  } catch {
    return 'other';
  }
}

/** Retourne la locale active. */
export function getLocale() {
  return currentLocale;
}

/**
 * Change la locale active (charge son dictionnaire au besoin).
 * Ne redessine rien : les textes déjà affichés gardent l'ancienne langue
 * jusqu'au prochain rendu — les réglages rechargent la page après le choix.
 * @param {string} locale
 */
export async function setLocale(locale) {
  await initI18n(locale);
}

/** Liste des locales disponibles. */
export const AVAILABLE_LOCALES = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
];
