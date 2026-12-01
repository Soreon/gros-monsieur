/**
 * stage-www.mjs — Prépare le dossier www/ pour Capacitor.
 *
 * Copie uniquement les fichiers de l'app web (index.html, css/, js/, assets/,
 * manifest.json) vers www/, qui est le webDir embarqué dans l'APK.
 * sw.js n'est pas copié : dans la coquille Capacitor les fichiers sont déjà
 * locaux, le service worker est inutile (et app.js ne l'enregistre pas quand
 * window.Capacitor est présent).
 *
 * Font Awesome : seuls le CSS et les polices du sous-ensemble sont copiés
 * (ceux que charge index.html). Les polices et CSS complets restent dans le
 * dépôt comme entrées de tools/subset-fontawesome.mjs, mais pèsent ~740 Ko
 * pour rien dans l'APK.
 *
 * Usage : node tools/stage-www.mjs   (ou npm run stage)
 */
import { cpSync, rmSync, mkdirSync, copyFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const www  = join(root, 'www');

const FA_DIR = join('assets', 'fontawesome') + sep;
const SHOTS_DIR = join('assets', 'screenshots');

/**
 * Filtre de copie : dans assets/fontawesome/, ne garde que les fichiers du
 * sous-ensemble (fa-subset.min.css, *.subset.woff2). Les captures de la fiche
 * d'installation du site (assets/screenshots/) ne servent pas dans l'APK.
 * Tout le reste passe.
 */
function keep(src) {
  const rel = relative(root, src);
  if (rel === SHOTS_DIR || rel.startsWith(SHOTS_DIR + sep)) return false;
  if (!rel.startsWith(FA_DIR) || statSync(src).isDirectory()) return true;
  return basename(src).includes('subset');
}

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });

for (const dir of ['css', 'js', 'assets']) {
  cpSync(join(root, dir), join(www, dir), { recursive: true, filter: keep });
}
for (const file of ['index.html', 'manifest.json']) {
  copyFileSync(join(root, file), join(www, file));
}

// Garde-fou : tout ce que index.html et le CSS Font Awesome référencent doit
// se trouver dans www/. Si le filtre ci-dessus écartait un fichier chargé
// (renommage du sous-ensemble…), l'APK s'afficherait sans icônes : mieux vaut
// échouer ici.
const missing = [];
const html = readFileSync(join(www, 'index.html'), 'utf8');
for (const [, ref] of html.matchAll(/(?:href|src)="([^"#?]+)"/g)) {
  if (/^[a-z]+:|^\/\//i.test(ref)) continue; // lien externe
  if (!existsSync(join(www, ref))) missing.push(ref);
  if (ref.endsWith('.css') && ref.startsWith('assets/') && existsSync(join(www, ref))) {
    const css = readFileSync(join(www, ref), 'utf8');
    for (const [, url] of css.matchAll(/url\(\s*['"]?([^'")?#]+)/g)) {
      if (url.startsWith('data:')) continue;
      const target = join(dirname(ref), url);
      if (!existsSync(join(www, target))) missing.push(`${target} (référencé par ${ref})`);
    }
  }
}
if (missing.length > 0) {
  console.error('www/ incomplet, fichiers référencés mais absents :\n  ' + missing.join('\n  '));
  process.exit(1);
}

console.log('www/ prêt pour cap sync');
