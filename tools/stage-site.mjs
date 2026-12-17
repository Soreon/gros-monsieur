/**
 * stage-site.mjs — Prépare le dossier dist/ publié sur Cloudflare Pages
 * (https://gros-monsieur.pages.dev, voir .github/workflows/tests.yml).
 *
 * Copie uniquement ce que l'appli charge : la liste de pré-cache de sw.js (donc
 * « npm run sw » doit être à jour, ce que la CI vérifie), sw.js lui-même et les
 * captures du manifeste, que Chrome affiche à l'installation, plus la page de
 * confidentialité (demandée par Google pour la connexion à Drive). Le dossier
 * functions/ est publié à part : wrangler le lit à la racine du dépôt. Le reste du dépôt
 * (tests, projet Android, outils) n'est pas mis en ligne.
 *
 * 404.html : sans ce fichier, Cloudflare Pages répond index.html avec un code
 * 200 à toute adresse inconnue. Un module manquant passerait alors inaperçu.
 *
 * Usage : node tools/stage-site.mjs   (ou npm run stage:site)
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const list = readFileSync(join(root, 'sw.js'), 'utf8').match(/const PRECACHE_ASSETS = \[([\s\S]*?)\];/);
if (!list) {
  console.error('sw.js : liste PRECACHE_ASSETS introuvable.');
  process.exit(1);
}
// « ./ » désigne la page : index.html
const files = [...list[1].matchAll(/'\.\/([^']*)'/g)].map((m) => m[1] || 'index.html');

const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const shots = (manifest.screenshots ?? []).map((s) => posix.normalize(s.src));

rmSync(dist, { recursive: true, force: true });
const all = new Set([...files, ...shots, 'sw.js', 'confidentialite.html']);
for (const rel of all) {
  mkdirSync(dirname(join(dist, rel)), { recursive: true });
  copyFileSync(join(root, rel), join(dist, rel)); // un fichier absent arrête le script
}

writeFileSync(join(dist, '404.html'), `<!doctype html>
<html lang="fr">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page introuvable · Gros Monsieur</title>
<body style="font-family:system-ui,sans-serif;background:#110e0b;color:#f5f1ea;margin:0;padding:48px 24px">
<h1>Page introuvable</h1>
<p><a href="/" style="color:inherit">Ouvrir Gros Monsieur</a></p>
</body>
</html>
`);

console.log(`dist/ prêt : ${all.size + 1} fichiers.`);
