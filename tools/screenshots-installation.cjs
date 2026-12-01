/**
 * screenshots-installation.cjs — Régénère les captures « téléphone » de la fiche
 * d'installation (assets/screenshots/*.png, déclarées dans manifest.json).
 *
 * Données fictives (un profil « Alex », 18 séances inventées) dans un navigateur
 * sans interface, thème sombre, 390×844 à l'échelle 2 = 780×1688. Aucune donnée
 * réelle. À relancer quand l'interface change nettement ; les tailles doivent
 * rester celles du manifeste (le test partage-vues les vérifie).
 *
 * Usage : NO_PROXY="localhost,127.0.0.1" node tools/screenshots-installation.cjs
 */
const path = require('path');
const ROOT = path.join(__dirname, '..');
const { startServer, launchBrowser, openApp } = require(path.join(ROOT, 'tests/lib/harness.cjs'));
const OUT = path.join(ROOT, 'assets', 'screenshots');
require('fs').mkdirSync(OUT, { recursive: true });

const DAY = 24 * 3600 * 1000;
const ID = {
  bench: 'ex_bench_press_barbell', ohp: 'ex_seated_overhead_press_dumbbell', tri: 'ex_triceps_extension_cable',
  pull: 'ex_pullup_wide', lat: 'ex_lat_pulldown_machine', curl: 'ex_bicep_curl_dumbbell',
  squat: 'ex_squat_barbell', rdl: 'ex_romanian_deadlift_barbell', leg: 'ex_leg_press_machine',
};
// Séances types : [exercice, charge de départ, répétitions, série, pas de progression par semaine]
const DAYS = {
  Push:   [[ID.bench, 70, 8, 4, 2.5], [ID.ohp, 20, 10, 3, 1], [ID.tri, 25, 12, 3, 1.25]],
  Pull:   [[ID.pull, 0, 8, 4, 0], [ID.lat, 55, 10, 3, 2.5], [ID.curl, 12, 10, 3, 1]],
  Jambes: [[ID.squat, 90, 6, 4, 5], [ID.rdl, 80, 8, 3, 2.5], [ID.leg, 160, 12, 3, 5]],
};
const ORDER = ['Push', 'Pull', 'Jambes'];

(async () => {
  const server = await startServer();
  const browser = await launchBrowser();
  const h = await openApp(browser, server.url, {});
  const { page } = h;
  await h.goto('profil');

  const names = Object.fromEntries((await h.dbCall('dbGetAllExercises')).map((e) => [e.id, e.name]));
  const now = Date.now();
  const noon = (daysAgo) => { const d = new Date(now - daysAgo * DAY); d.setHours(18, 15, 0, 0); return d.getTime(); };

  // 18 séances sur 6 semaines, trois par semaine, charges en progression
  const sessions = [];
  for (let i = 0; i < 18; i++) {
    const kind = ORDER[i % 3];
    const week = Math.floor(i / 3);
    const daysAgo = 41 - (week * 7 + (i % 3) * 2);
    if (daysAgo < 0) continue;
    const exercises = DAYS[kind].map(([exerciseId, w0, reps, nSets, step]) => {
      const weight = w0 + step * week;
      const sets = Array.from({ length: nSets }, () => ({ type: 'normal', weight, reps, completed: true, isPR: false }));
      return { exerciseId, exerciseName: names[exerciseId], note: '', sets, bestSet: { weight, reps, estimated1RM: weight * (1 + reps / 30) } };
    });
    const start = noon(daysAgo);
    sessions.push({
      id: `demo-${i}`, routineId: `demo-${kind}`, name: kind, startTime: start, endTime: start + 3300_000,
      duration: 3300, exercises, totalVolume: 0, prCount: 0, createdAt: start,
    });
  }
  for (const s of sessions) await h.dbCall('dbPutSession', s);

  const routines = ORDER.map((kind, k) => ({
    id: `demo-${kind}`, name: kind, note: '',
    exercises: DAYS[kind].map(([exerciseId, w0, reps, nSets, step]) => ({
      exerciseId, note: '',
      sets: Array.from({ length: nSets }, () => ({ type: 'normal', weight: w0 + step * 5, reps })),
    })),
    createdAt: now - (30 - k) * DAY, updatedAt: now - (30 - k) * DAY, lastUsedAt: sessions.filter((s) => s.name === kind).pop()?.startTime ?? null,
  }));
  for (const r of routines) await h.dbCall('dbPutRoutine', r);

  for (let w = 0; w < 7; w++) {
    await h.dbCall('dbPutMeasurement', { id: `demo-m${w}`, type: 'weight', value: Math.round((84.2 - w * 0.35) * 10) / 10, unit: 'kg', date: noon(42 - w * 7) });
  }
  await page.evaluate(async (widgets) => {
    const db = await import('./js/db.js');
    const stats = await import('./js/utils/stats.js');
    await db.dbUpdateProfile((p) => { p.dashboardWidgets = widgets; p.name = 'Alex'; p.avatarInitials = 'A'; });
    await stats.recomputeDerived();
  }, [
    { id: 'weekly_workouts', config: {} },
    { id: 'exercise_progress', config: { exerciseId: ID.bench } },
    { id: 'measure', config: { measureType: 'weight' } },
  ]);

  await page.evaluate(() => localStorage.setItem('gm-last-export', String(Date.now())));
  const shot = async (name, route, ready, after) => {
    await page.goto(server.url + '#' + route);
    await page.reload();
    await page.waitForSelector('#page-container .page');
    if (ready) await page.waitForSelector(ready);
    if (after) await after();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    console.log('capture', name);
  };
  await shot('entrainement', 'entrainement', '.routine-card, [data-routine-id]');
  await shot('historique', 'historique');
  await shot('profil', 'profil', '.dashboard');
  await shot('exercice', 'exercices/' + ID.bench, null, async () => { await page.getByRole('tab', { name: 'Graphiques' }).click(); await page.waitForTimeout(500); });

  // Séance en cours : démarrage depuis la routine « Push », deux séries cochées
  await page.goto(server.url + '#entrainement');
  await page.reload();
  await page.waitForSelector('#page-container .page');
  await page.evaluate(() => document.getElementById('app').dispatchEvent(new CustomEvent('start-session', { detail: { routineId: 'demo-Push' } })));
  await page.waitForSelector('[data-action="toggle-set"]');
  for (let i = 0; i < 2; i++) { await page.locator('[data-action="toggle-set"]').nth(i).click(); await page.waitForTimeout(250); }
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, 'seance.png') });
  console.log('capture seance');

  console.log('erreurs :', JSON.stringify(h.errors));
  await h.close();
  await browser.close();
  await server.close();
})().catch((e) => { console.error('ERR', e); process.exit(1); });
