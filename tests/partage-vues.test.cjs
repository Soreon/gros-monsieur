/**
 * partage-vues.test.cjs — Intégration à Android (manifeste, « Partager vers
 * Gros Monsieur ») et animation d'entrée des sous-vues.
 *
 * Couvre : texte reçu par la cible de partage (adresse nettoyée, import de
 * routine prérempli, rien si l'adresse ne porte pas de partage), manifeste
 * conforme à ce qu'attend Chrome (cible de partage, raccourcis, captures de la
 * fiche d'installation), glissement des sous-vues (et son absence avec
 * « réduire les animations »).
 */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

const ROUTINE_TEXT = [
  'Push du lundi',
  '> Échauffement long',
  '',
  '1. Bench Press (Barre)',
  '   - 60 kg × 8',
  '   - repos 90 s',
  '',
  '(Routine partagée depuis Gros Monsieur)',
].join('\n');

/** Dimensions d'un PNG, lues dans son en-tête (octets 16 à 23). */
function pngSize(file) {
  const head = fs.readFileSync(file).subarray(0, 24);
  assert.strictEqual(head.toString('latin1', 1, 4), 'PNG', `${file} n'est pas un PNG`);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

/** Ouvre l'appli comme le fait Android pour un partage : adresse avec requête. */
async function openShared(h, query) {
  await h.page.goto(h.url + query);
  await h.page.waitForSelector('#page-container .page');
}

module.exports = [
  {
    name: 'partage vers l\'appli : le texte reçu ouvre l\'import de routine, l\'adresse est nettoyée',
    async run(h) {
      const { page } = h;

      // Texte de routine reçu : l'import s'ouvre avec le texte dans le champ
      await openShared(h, '?title=Routine&text=' + encodeURIComponent(ROUTINE_TEXT));
      await page.waitForSelector('#modal-overlay textarea#wk-prompt-input');
      assert.strictEqual(await page.inputValue('#wk-prompt-input'), ROUTINE_TEXT);
      assert.strictEqual(
        await page.locator('#modal-overlay .dialog__title').innerText(), 'Importer une routine'
      );
      const url = await page.evaluate(() => ({ search: location.search, hash: location.hash }));
      assert.deepStrictEqual(url, { search: '', hash: '#entrainement' }, 'requête retirée, onglet Entraînement');
      assert.strictEqual(await page.locator('.bottom-nav__item.active').getAttribute('data-route'), 'entrainement');

      // L'utilisateur valide : la routine est créée
      await page.click('#modal-overlay [data-prompt="confirm"]');
      await page.waitForSelector('#toast-container .toast--success');
      assert.match(await page.locator('#toast-container .toast--success').first().innerText(), /Push du lundi/);
      const routines = await h.dbCall('dbGetAllRoutines');
      assert.deepStrictEqual(routines.map((r) => r.name), ['Push du lundi']);
      assert.strictEqual(routines[0].note, 'Échauffement long');

      // Rechargement : la requête n'existe plus, rien ne se rouvre
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await page.waitForTimeout(300);
      assert.strictEqual(await page.locator('#modal-overlay textarea#wk-prompt-input').count(), 0);
    },
  },

  {
    name: 'partage vers l\'appli : titre et lien seuls, partage vide, adresse sans partage',
    async run(h) {
      const { page } = h;

      // Pas de texte mais un titre et un lien : les deux sont repris, l'un sous l'autre
      await openShared(h, '?title=' + encodeURIComponent('Push express') + '&url=' + encodeURIComponent('https://exemple.org/x'));
      await page.waitForSelector('#modal-overlay textarea#wk-prompt-input');
      assert.strictEqual(await page.inputValue('#wk-prompt-input'), 'Push express\nhttps://exemple.org/x');
      await page.click('#modal-overlay [data-prompt="cancel"]');
      assert.strictEqual(await page.locator('#modal-overlay textarea#wk-prompt-input').count(), 0);

      // Partage vide : rien à importer, mais l'adresse est nettoyée
      await openShared(h, '?text=%20%20');
      await page.waitForTimeout(300);
      assert.strictEqual(await page.locator('#modal-overlay textarea#wk-prompt-input').count(), 0);
      assert.strictEqual(await page.evaluate(() => location.search), '');

      // Un texte démesuré est tronqué (le champ ne reçoit pas des mégaoctets)
      await openShared(h, '?text=' + 'a'.repeat(9000));
      await page.waitForSelector('#modal-overlay textarea#wk-prompt-input');
      assert.strictEqual((await page.inputValue('#wk-prompt-input')).length, 8000);
      await page.click('#modal-overlay [data-prompt="cancel"]');

      // Adresse sans partage (autre paramètre) : lancement ordinaire, adresse intacte
      await openShared(h, '?foo=1');
      await page.waitForTimeout(300);
      assert.strictEqual(await page.locator('#modal-overlay textarea#wk-prompt-input').count(), 0);
      assert.strictEqual(await page.evaluate(() => location.search), '?foo=1');
      assert.strictEqual(await page.evaluate(() => location.hash), '#profil', 'onglet par défaut');
      assert.deepStrictEqual(h.errors, []);
    },
  },

  {
    name: 'manifeste : cible de partage, raccourcis et captures conformes à ce qu\'attend Chrome',
    async run(h) {
      const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

      // Cible de partage : GET, trois paramètres, dans la portée de l'appli
      assert.deepStrictEqual(manifest.share_target, {
        action: './', method: 'GET', params: { title: 'title', text: 'text', url: 'url' },
      });
      assert.ok(new URL(manifest.share_target.action, 'https://x.test/app/').pathname.startsWith('/app/'));

      // Raccourcis : Android en affiche quatre, tous mènent à un onglet qui existe
      const routes = ['profil', 'historique', 'entrainement', 'exercices', 'mesurer'];
      assert.strictEqual(manifest.shortcuts.length, 4);
      for (const s of manifest.shortcuts) {
        assert.ok(s.name && s.short_name, 'nom et nom court');
        assert.ok(s.short_name.length <= 12, `« ${s.short_name} » : nom court lisible sous l'icône`);
        assert.match(s.url, /^\.\/#/);
        assert.ok(routes.includes(s.url.slice(3)), `${s.url} : onglet inconnu`);
        for (const icon of s.icons) {
          assert.ok(fs.existsSync(path.join(ROOT, icon.src)), `${icon.src} absent`);
        }
      }
      assert.strictEqual(new Set(manifest.shortcuts.map((s) => s.url)).size, 4, 'raccourcis distincts');

      // Captures de l'installation enrichie : 1 à 5 (limite d'Android), même
      // proportion, 320 à 3840 px, côté long ≤ 2,3 × côté court, PNG ou JPEG
      const shots = manifest.screenshots;
      assert.ok(shots.length >= 3 && shots.length <= 5, `${shots.length} captures`);
      assert.ok(manifest.description && manifest.description.length <= 300, 'description affichée dans la fiche');
      const ratios = new Set();
      for (const s of shots) {
        assert.strictEqual(s.form_factor, 'narrow');
        assert.strictEqual(s.type, 'image/png');
        assert.ok(s.label, 'texte alternatif');
        const { width, height } = pngSize(path.join(ROOT, s.src));
        assert.strictEqual(s.sizes, `${width}x${height}`, `${s.src} : « sizes » ne dit pas la vraie taille`);
        assert.ok(Math.min(width, height) >= 320 && Math.max(width, height) <= 3840, `${s.src} : taille hors limites`);
        assert.ok(Math.max(width, height) / Math.min(width, height) <= 2.3, `${s.src} : trop allongée`);
        ratios.add((width / height).toFixed(4));
      }
      assert.strictEqual(ratios.size, 1, 'toutes les captures ont la même proportion');
    },
  },

  {
    name: 'sous-vues : glissement d\'entrée (avance par la droite, retour par la gauche)',
    options: { reducedMotion: 'no-preference' },
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      // Journal des animations lancées par le code (les glissements d'onglet sont en CSS)
      await page.evaluate(() => {
        window.__slides = [];
        const original = Element.prototype.animate;
        Element.prototype.animate = function (keyframes, options) {
          window.__slides.push({ from: keyframes[0].transform, duration: options.duration, cls: this.className });
          return original.call(this, keyframes, options);
        };
      });

      await page.click('[data-action="open-settings"]');
      await page.waitForSelector('.settings-page');
      let slides = await page.evaluate(() => window.__slides);
      assert.strictEqual(slides.length, 1, 'une animation à l\'ouverture');
      assert.deepStrictEqual(
        { from: slides[0].from, duration: slides[0].duration },
        { from: 'translateX(28px)', duration: 200 },
        'on avance : la vue arrive par la droite'
      );
      assert.match(slides[0].cls, /\bpage\b/);

      await page.click('[data-action="settings-back"]');
      await page.waitForSelector('.dashboard');
      slides = await page.evaluate(() => window.__slides);
      assert.strictEqual(slides.length, 2);
      assert.strictEqual(slides[1].from, 'translateX(-28px)', 'on revient : la vue arrive par la gauche');

      // Le glissement se termine : rien de figé, la page reste utilisable
      await page.waitForFunction(() => document.querySelector('.page').getAnimations().length === 0);
      await page.click('[data-action="open-settings"]');
      await page.waitForSelector('.settings-page');
      assert.deepStrictEqual(h.errors, []);
    },
  },

  {
    name: 'sous-vues : aucune animation quand le système demande de les réduire',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await page.evaluate(() => {
        window.__slides = 0;
        const original = Element.prototype.animate;
        Element.prototype.animate = function (...args) { window.__slides++; return original.apply(this, args); };
      });
      await page.click('[data-action="open-settings"]');
      await page.waitForSelector('.settings-page');
      await page.click('[data-action="settings-back"]');
      await page.waitForSelector('.dashboard');
      assert.strictEqual(await page.evaluate(() => window.__slides), 0);
      assert.deepStrictEqual(h.errors, []);
    },
  },
];
