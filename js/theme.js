/**
 * theme.js — Thème (sombre / clair / automatique) et couleur d'accent
 * Gros Monsieur PWA
 *
 * Extrait de app.js pour que les pages (Paramètres) n'aient plus à importer
 * le point d'entrée de l'appli (dépendance circulaire).
 *
 * API :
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
// Préférence : 'default' (cyan du CSS) | 'system' (mot-clé CSS AccentColor)
// | '#rrggbb' (préréglage). Les variantes --accent-hover / --accent-dim /
// --on-accent sont dérivées de la couleur de base pour le thème effectif.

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
 * 'default' retire les surcharges (retour aux valeurs du CSS) ; sinon la
 * couleur de base est résolue puis déclinée pour le thème effectif.
 * @param {'default'|'system'|string} pref
 */
export function applyAccent(pref) {
  _accentPref = pref || 'default';
  localStorage.setItem('gm-accent', _accentPref);
  const root = document.documentElement.style;

  let rgb = null;
  if (_accentPref === 'system') rgb = resolveSystemAccent();
  else if (_accentPref !== 'default') rgb = hexToRgb(_accentPref);

  if (!rgb) {
    // 'default', préréglage invalide ou AccentColor indisponible → CSS de base
    ['--accent', '--accent-hover', '--accent-dim', '--on-accent'].forEach(v => root.removeProperty(v));
    return;
  }

  const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
  const hsl = rgbToHsl(rgb);

  root.setProperty('--accent', `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`);
  root.setProperty('--accent-hover', hslCss({ ...hsl, l: Math.min(1, Math.max(0, hsl.l + (isDark ? 0.10 : -0.10))) }));
  root.setProperty('--accent-dim', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${isDark ? 0.15 : 0.12})`);
  // Texte posé sur l'accent : blanc sur accent sombre, version très foncée
  // du même accent sinon (même logique que le --on-accent du CSS).
  root.setProperty('--on-accent', relLuminance(rgb) > 0.4
    ? hslCss({ ...hsl, l: 0.12 })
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
  meta.content = isDark ? '#1c1f26' : '#f2f3f7';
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
