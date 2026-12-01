/**
 * run.cjs — Lance les tests navigateur (tests/*.test.cjs).
 *
 * Usage :
 *   npm test                 tous les tests
 *   npm test -- seance       seulement les fichiers dont le nom contient « seance »
 *
 * Un fichier de test exporte { name, run(h) } ou un tableau de tels objets.
 * `h` est l'objet renvoyé par openApp (page, goto, dbCall, shot, errors…).
 * Un test échoue s'il lève une exception ou si la page a produit une erreur
 * JS (sauf `allowErrors: true`).
 */
// Les tests fabriquent leurs dates avec le fuseau de ce processus
// (new Date(2026, 0, 5, 18)) alors que le navigateur est réglé sur Paris
// (harness.cjs) : même fuseau des deux côtés, quelle que soit la machine
// (le serveur d'intégration continue est en UTC, d'où des heures décalées d'1 h).
process.env.TZ = 'Europe/Paris';

const fs = require('fs');
const path = require('path');
const { startServer, launchBrowser, openApp } = require('./lib/harness.cjs');

(async () => {
  const filter = process.argv[2] || '';
  const files = fs
    .readdirSync(__dirname)
    .filter((f) => f.endsWith('.test.cjs') && f.includes(filter))
    .sort();

  if (files.length === 0) {
    console.error(`Aucun test ne correspond à « ${filter} ».`);
    process.exit(1);
  }

  const server = await startServer();
  const browser = await launchBrowser();
  let failed = 0;
  let total = 0;

  for (const file of files) {
    const exported = require(path.join(__dirname, file));
    const tests = Array.isArray(exported) ? exported : [exported];

    for (const test of tests) {
      total++;
      const label = `${file} › ${test.name}`;
      const h = await openApp(browser, server.url, test.options || {});
      const started = Date.now();
      try {
        await test.run(h);
        if (!test.allowErrors && h.errors.length > 0) {
          throw new Error('Erreurs JS dans la page :\n  ' + h.errors.join('\n  '));
        }
        console.log(`  ok    ${label} (${Date.now() - started} ms)`);
      } catch (err) {
        failed++;
        console.log(`  ÉCHEC ${label}`);
        console.log('        ' + String(err && err.stack ? err.stack : err).replace(/\n/g, '\n        '));
        try {
          const shot = await h.shot('echec-' + file.replace('.test.cjs', '') + '-' + total);
          console.log('        capture : ' + shot);
        } catch { /* page déjà fermée */ }
      } finally {
        await h.close().catch(() => {});
      }
    }
  }

  await browser.close();
  await server.close();
  console.log(`\n${total - failed}/${total} tests réussis`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('Échec du lanceur de tests :', err);
  process.exit(1);
});
