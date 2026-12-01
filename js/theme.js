/**
 * theme.js — Thème (sombre / clair / automatique) et couleur d'accent
 * Gros Monsieur PWA
 *
 * Extrait de app.js pour que les pages (Paramètres) n'aient plus à importer
 * le point d'entrée de l'appli (dépendance circulaire).
 *
 * API :
 *   ACCENT_PRESETS             valeur enregistrée → nom d'accent CSS (data-accent)
 *   setTheme(theme)            'dark' | 'light' | 'auto' — applique et mémorise
 *   getThemePref()             préférence mémorisée ('dark' par défaut)
 *   applyAccent(pref)          'default' | 'system' | '#rrggbb' — applique et mémorise
 *   getAccentPref()            préférence d'accent active
 *   supportsSystemAccent()     true si le navigateur expose la couleur d'accent de l'OS
 *
 * Le thème est appliqué dès l'évaluation de ce module, depuis localStorage
 * ('gm-theme', 'gm-accent'). Le tout premier affichage est couvert par le
 * petit script en ligne de index.html (les modules sont chargés en différé) ;
 * ce module prend le relais et ajoute l'accent et la balise theme-color.
 * app.js resynchronise ensuite depuis le profil en base.
 */

// Préférence de couleur d'accent — lue AVANT le premier setTheme() : celui-ci
// ré-applique l'accent courant (et le réécrit dans localStorage).
let _accentPref = localStorage.getItem('gm-accent') || 'default';

/**
 * Applique un thème sur <html data-theme>.
 * @param {'dark'|'light'|'auto'} theme
 */
export function setTheme(theme) {
  const html = document.documentElement;
  if (theme === 'auto') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    html.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
  } else {
    html.setAttribute('data-theme', theme);
  }
  localStorage.setItem('gm-theme', theme);
  updateThemeColorMeta(theme);
  // Les variantes d'accent (hover/dim/on-accent) dépendent du thème effectif
  applyAccent(_accentPref);
}

/** Préférence de thème mémorisée ('dark' | 'light' | 'auto'). */
export function getThemePref() {
  return localStorage.getItem('gm-theme') || 'dark';
}

// ── Couleur d'accent ──────────────────────────────────────────
// Préférence : 'default' (cyan) | 'system' (mot-clé CSS AccentColor)
// | '#rrggbb'. Les préréglages enregistrés dans les profils gardent leur
// ancienne valeur hexadécimale ; ils sont traduits en attribut data-accent,
// dont css/variables.css donne les teintes (--accent pour les aplats,
// --accent-deep pour le texte en thème clair). Seuls 'system' et une
// couleur hors préréglages sont déclinés ici, à la volée.

/** Préférence enregistrée → nom de l'accent dans css/variables.css. */
export const ACCENT_PRESETS = {
  'default': 'cyan',
  '#7c5cbf': 'purple',
  '#3fae62': 'green',
  '#e8892e': 'orange',
  '#e05585': 'pink',
};

const ACCENT_VARS = ['--accent', '--accent-deep', '--on-accent'];

/** true si le navigateur expose la couleur d'accent de l'OS. */
export function supportsSystemAccent() {
  return typeof CSS !== 'undefined' && CSS.supports('color', 'AccentColor');
}

/** Résout le mot-clé AccentColor en "rgb(r, g, b)" via un élément sonde. */
function resolveSystemAccent() {
  if (!supportsSystemAccent()) return null;
  const probe = document.createElement('span');
  probe.style.color = 'AccentColor';
  probe.style.display = 'none';
  document.body ? document.body.appendChild(probe) : document.documentElement.appendChild(probe);
  const rgb = getComputedStyle(probe).color;
  probe.remove();
  const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? { r: +m[1], g: +m[2], b: +m[3] } : null;
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h, s, l };
}

function hslCss({ h, s, l }) {
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

/** Luminance relative WCAG (0 = noir, 1 = blanc). */
function relLuminance({ r, g, b }) {
  const f = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/**
 * Applique la préférence de couleur d'accent.
 * Préréglage → attribut data-accent seul (teintes du CSS). 'system' ou
 * couleur libre → data-accent="system" (repli du CSS) surchargé par la
 * couleur résolue, déclinée en --accent-deep et --on-accent.
 * @param {'default'|'system'|string} pref
 */
export function applyAccent(pref) {
  _accentPref = pref || 'default';
  localStorage.setItem('gm-accent', _accentPref);
  const html = document.documentElement;
  const root = html.style;
  ACCENT_VARS.forEach(v => root.removeProperty(v));

  const preset = ACCENT_PRESETS[_accentPref.toLowerCase?.() ?? _accentPref];
  if (preset) {
    html.setAttribute('data-accent', preset);
    return;
  }

  html.setAttribute('data-accent', 'system');
  const rgb = _accentPref === 'system' ? resolveSystemAccent() : hexToRgb(_accentPref);
  if (!rgb) return; // AccentColor indisponible ou valeur invalide → repli CSS

  const hsl = rgbToHsl(rgb);
  root.setProperty('--accent', `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`);
  // Version foncée pour le texte en thème clair (même teinte, ~35 % de clarté)
  root.setProperty('--accent-deep', hslCss({ ...hsl, l: Math.min(hsl.l, 0.35) }));
  // Texte posé sur l'aplat : encre foncée sur accent clair, blanc sinon
  root.setProperty('--on-accent', relLuminance(rgb) > 0.3
    ? 'oklch(0.17 0.02 60)'
    : '#ffffff');
}

/** Préférence d'accent active ('default' | 'system' | '#rrggbb'). */
export function getAccentPref() {
  return _accentPref;
}

function updateThemeColorMeta(theme) {
  const isDark = theme === 'dark' ||
    (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = isDark ? '#110e0b' : '#f6f3ed'; // --bg de css/variables.css

  document.head.appendChild(meta);
}

// ── Application immédiate ─────────────────────────────────────
// Dès l'évaluation du module (avant l'init asynchrone de l'appli).
setTheme(getThemePref());

// La couleur d'accent de l'OS peut changer pendant que l'app tourne :
// re-résolution au retour de focus quand la préférence est 'system'.
window.addEventListener('focus', () => {
  if (_accentPref === 'system') applyAccent('system');
});

// Écoute les changements système quand le thème est en mode "auto"
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (localStorage.getItem('gm-theme') === 'auto') setTheme('auto');
});
