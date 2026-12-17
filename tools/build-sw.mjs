/**
 * build-sw.mjs — Régénère dans sw.js la liste des fichiers à pré-cacher et la
 * version du cache.
 *
 * POURQUOI : l'appli est servie telle quelle, sans build. La
 * liste et le numéro de version étaient tenus à la main : un oubli donnait un
 * fichier absent hors ligne, ou une appli à moitié périmée. Ici la liste vient
 * de l'arborescence et la version d'une empreinte du contenu : elle ne change
 * que si un fichier pré-caché change (ou si la liste change).
 *
 * FICHIERS PRÉ-CACHÉS :
 *   - index.html, manifest.json, tout css/ et tout js/ ;
 *   - les autres fichiers locaux réellement référencés : href/src d'index.html,
 *     icônes de manifest.json, url(...) des feuilles de style retenues (donc
 *     les polices du sous-ensemble Font Awesome, pas les polices complètes),
 *     et chemins « assets/… » écrits en dur dans le JS.
 *   Un fichier référencé mais absent arrête le script : le pré-cache est
 *   atomique, un 404 empêcherait le service worker de s'installer.
 *
 * USAGE (depuis la racine du projet) :
 *   node tools/build-sw.mjs           réécrit le bloc généré de sw.js   (npm run sw)
 *   node tools/build-sw.mjs --check   n'écrit rien ; code de sortie 1 si sw.js
 *                                     n'est pas à jour                  (npm run sw:check)
 *
 * Aucune dépendance npm.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SW_FILE = join(ROOT, 'sw.js');

const BEGIN = '// @generated-begin precache';
const END = '// @generated-end precache';
const BLOCK_RE = /\/\/ @generated-begin precache[^\n]*\n[\s\S]*?\/\/ @generated-end precache/;

/** Extensions hachées après normalisation des fins de ligne (voir fileDigest). */
const TEXT_EXT = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg', '.txt']);

// ── Collecte ────────────────────────────────────────────────────

/** Chemins (relatifs à la racine, avec des « / ») de tous les fichiers d'un dossier. */
function walk(dir) {
  const out = [];
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const rel = posix.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const isFile = (rel) => existsSync(join(ROOT, rel)) && statSync(join(ROOT, rel)).isFile();

/**
 * Résout une référence trouvée dans `from` en chemin relatif à la racine.
 * Renvoie null pour ce qui n'est pas un fichier local de l'appli (URL
 * absolue, data:, ancre, sortie du dépôt).
 */
function resolveRef(from, ref) {
  ref = ref.trim().replace(/^['"]|['"]$/g, '');
  if (!ref || ref.startsWith('#') || ref.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(ref)) return null;
  const clean = ref.split(/[?#]/)[0];
  if (!clean) return null;
  const rel = clean.startsWith('/')
    ? posix.normalize(clean.slice(1))
    : posix.normalize(posix.join(posix.dirname(from), clean));
  if (rel === '.' || rel.startsWith('..') || rel.endsWith('/')) return null;
  return rel;
}

function collect() {
  const files = new Set(['index.html', 'manifest.json', ...walk('css'), ...walk('js')]);
  const missing = [];

  /** Ajoute un fichier référencé ; une feuille de style ajoutée est analysée à son tour. */
  const addRef = (from, ref, { required = true } = {}) => {
    const rel = resolveRef(from, ref);
    if (!rel || files.has(rel)) return;
    if (!isFile(rel)) {
      if (required) missing.push(`${rel} (référencé par ${from})`);
      return;
    }
    files.add(rel);
    if (rel.endsWith('.css')) scanCss(rel);
  };

  const scanCss = (rel) => {
    for (const m of read(rel).matchAll(/url\(\s*([^)]+?)\s*\)/g)) addRef(rel, m[1]);
  };

  // index.html : feuilles de style, scripts, icônes
  for (const m of read('index.html').matchAll(/\b(?:href|src)\s*=\s*["']([^"']+)["']/g)) {
    addRef('index.html', m[1]);
  }

  // manifest.json : icônes de l'appli et des raccourcis
  const manifest = JSON.parse(read('manifest.json'));
  const images = [
    ...(manifest.icons ?? []),
    ...(manifest.shortcuts ?? []).flatMap((s) => s.icons ?? []),
  ];
  for (const img of images) if (img.src) addRef('manifest.json', img.src);

  // Captures du manifeste : Chrome les télécharge à l'installation (en ligne) et
  // elles ne servent jamais hors ligne, donc pas de pré-cache (plusieurs PNG de
  // ~100 Ko pour rien). Un fichier annoncé mais absent reste une erreur.
  for (const shot of manifest.screenshots ?? []) {
    const rel = resolveRef('manifest.json', shot.src ?? '');
    if (rel && !isFile(rel)) missing.push(`${rel} (référencé par manifest.json)`);
  }

  // Feuilles de style de l'appli (celles ajoutées par référence sont déjà analysées)
  for (const rel of [...files]) if (rel.startsWith('css/') && rel.endsWith('.css')) scanCss(rel);

  // JS : chemins « assets/… » écrits en dur (icône d'une notification, par
  // exemple), relatifs à la page. Non bloquant si le fichier n'existe pas :
  // une chaîne peut n'être qu'un morceau de chemin.
  for (const rel of [...files]) {
    if (!rel.startsWith('js/') || !rel.endsWith('.js')) continue;
    for (const m of read(rel).matchAll(/['"`](?:\.\/)?(assets\/[\w./-]+\.\w+)['"`]/g)) {
      addRef('index.html', m[1], { required: false });
    }
  }

  if (missing.length) {
    console.error('Fichiers référencés mais introuvables :\n  ' + missing.join('\n  '));
    process.exit(2);
  }

  // Tri par points de code (pas localeCompare) : même ordre sur tous les postes.
  return [...files].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

// ── Empreinte ───────────────────────────────────────────────────

/**
 * Empreinte d'un fichier. Les fichiers texte sont hachés avec des fins de
 * ligne LF : un dépôt extrait en CRLF (core.autocrlf) donne la même version
 * que le fichier réellement servi par GitHub Pages.
 */
function fileDigest(rel) {
  let buf = readFileSync(join(ROOT, rel));
  if (TEXT_EXT.has(posix.extname(rel))) buf = Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
  return createHash('sha256').update(buf).digest('hex');
}

function versionOf(files) {
  const h = createHash('sha256');
  for (const rel of files) h.update(`${rel}\0${fileDigest(rel)}\n`);
  return 'gm-' + h.digest('hex').slice(0, 12);
}

// ── Écriture ────────────────────────────────────────────────────

function buildBlock(files, version) {
  return [
    `${BEGIN} — bloc écrit par tools/build-sw.mjs (« npm run sw ») : ne pas modifier à la main`,
    `const CACHE_VERSION = '${version}';`,
    'const PRECACHE_ASSETS = [',
    // La page se demande par la racine : voir SCOPE_URL dans sw.js
    ...files.map((rel) => `  './${rel === 'index.html' ? '' : rel}',`),
    '];',
    END,
  ].join('\n');
}

const check = process.argv.includes('--check');

const current = readFileSync(SW_FILE, 'utf8');
if (!BLOCK_RE.test(current)) {
  console.error(`sw.js : marqueurs « ${BEGIN} » / « ${END} » introuvables.`);
  process.exit(2);
}

const files = collect();
const version = versionOf(files);
// Le bloc est produit en LF puis ramené aux fins de ligne du fichier existant.
const eol = current.includes('\r\n') ? '\r\n' : '\n';
const next = current.replace(BLOCK_RE, () => buildBlock(files, version).replace(/\n/g, eol));

if (next === current) {
  console.log(`sw.js à jour : ${version}, ${files.length} fichiers pré-cachés.`);
} else if (check) {
  const old = current.match(/const CACHE_VERSION = '([^']*)'/)?.[1] ?? '?';
  console.error(
    `sw.js n'est PAS à jour (version inscrite ${old}, attendue ${version}).\n` +
    'Lancer « npm run sw » puis committer sw.js.'
  );
  process.exit(1);
} else {
  writeFileSync(SW_FILE, next);
  console.log(`sw.js régénéré : ${version}, ${files.length} fichiers pré-cachés.`);
}
