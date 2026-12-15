/**
 * super-series.test.cjs — Super-séries (parité Strong) : module pur
 * js/utils/supersets.js, création et retrait depuis le menu d'un exercice
 * pendant la séance, repos seulement après le dernier exercice de la
 * super-série, enregistrement dans l'historique et dans la routine, éditeur
 * de routine (maillon entre deux exercices).
 */
const assert = require('node:assert');

const BENCH = 'ex_bench_press_barbell';
const SQUAT = 'ex_squat_barbell';
const ROW   = 'ex_bent_over_row_barbell';

const settle = (page, ms = 250) => page.waitForTimeout(ms);

async function startSession(h, detail) {
  await h.page.evaluate((d) => {
    document.getElementById('app').dispatchEvent(new CustomEvent('start-session', { bubbles: true, detail: d }));
  }, detail);
  await h.page.waitForSelector('#session-overlay.visible [data-action="finish"]');
  await settle(h.page, 450);
}

const rows = (page, exIdx) => page.locator(`#session-sets-${exIdx} .session-set-row:not(.session-set-row--timer)`);
const checkSet = (page, exIdx, n) => rows(page, exIdx).nth(n).locator('[data-action="toggle-set"]').click();
const restShown = async (page) => (await page.locator('#session-overlay [data-action="rest-skip"]').count()) > 0;
const names = (page) => page.locator('#session-overlay .session-exercise__name').allInnerTexts();

/** Ouvre le menu d'un exercice et choisit l'entrée dont le libellé contient `label`. */
async function menu(page, exIdx, label) {
  await page.click(`#session-ex-${exIdx} [data-action="open-ex-menu"]`);
  await page.waitForSelector('#modal-overlay .dialog__choice');
  await page.click(`#modal-overlay .dialog__choice:has-text("${label}")`);
  await settle(page);
}

const routineOf = (ids) => ({
  name: 'Haut du corps',
  exercises: ids.map((exerciseId) => ({
    exerciseId, note: '', sets: [{ type: 'normal', weight: 50, reps: 5 }, { type: 'normal', weight: 50, reps: 5 }],
  })),
});

module.exports = [
  {
    name: 'module supersets : groupes contigus, normalisation, lier / délier, maillon, signature',
    async run(h) {
      await h.goto('entrainement');
      const out = await h.page.evaluate(async () => {
        const m = await import('./js/utils/supersets.js');
        const groups = m.supersetGroups([{ supersetId: 'x' }, { supersetId: 'x' }, {}, { supersetId: 'y' }])
          .map((g) => g && `${g.letter}${g.index}/${g.size}${g.first ? 'f' : ''}${g.last ? 'l' : ''}`);

        const norm = m.normalizeSupersets(
          [{ supersetId: 'x' }, { supersetId: 'x' }, {}, { supersetId: 'x' }, { supersetId: 'x' }, { supersetId: 'z' }],
          () => 'neuf');

        const list = [{ n: 'a' }, { n: 'b' }, { n: 'c' }, { n: 'd' }];
        const at = m.linkSuperset(list, 0, 2, 'S');          // a + c → a c b d
        const afterLink = list.map((b) => b.n).join('') + ' ' + m.supersetSignature(list);
        m.linkSuperset(list, 0, 3, 'T');                     // d rejoint : a c d b
        const three = list.map((b) => b.n).join('') + ' ' + m.supersetSignature(list);
        const next = [0, 1, 2, 3].map((i) => m.nextInSuperset(list, i));
        m.unlinkSuperset(list, 0);                           // a sort, placé après c d
        const unlinked = list.map((b) => b.n).join('') + ' ' + m.supersetSignature(list);

        const chain = [{}, {}, {}];
        m.toggleSupersetLink(chain, 0, 'L1');
        m.toggleSupersetLink(chain, 1, 'L2');                // fusion : les trois enchaînés
        const merged = m.supersetSignature(chain);
        m.toggleSupersetLink(chain, 0, 'L3');                // coupe entre 0 et 1
        const cut = m.supersetSignature(chain);
        return { groups, norm: norm.map((b) => b.supersetId ?? '-'), at, afterLink, three, next, unlinked, merged, cut };
      });
      assert.deepStrictEqual(out.groups, ['A0/2f', 'A1/2l', null, null]);
      assert.deepStrictEqual(out.norm, ['x', 'x', '-', 'neuf', 'neuf', '-']);
      assert.strictEqual(out.at, 1);
      assert.strictEqual(out.afterLink, 'acbd A|A||');
      assert.strictEqual(out.three, 'acdb A|A|A|');
      assert.deepStrictEqual(out.next, [1, 2, -1, -1], 'le repos part après le dernier');
      assert.strictEqual(out.unlinked, 'cdab A|A||');
      assert.strictEqual(out.merged, 'A|A|A');
      assert.strictEqual(out.cut, '|A|A');
    },
  },

  {
    name: 'séance : super-série par le menu, repos après le dernier exercice, enregistrée et reprise par la routine',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      const routineId = 'r-ss';
      await h.dbCall('dbPutRoutine', { id: routineId, ...routineOf([BENCH, SQUAT, ROW]), createdAt: 1, updatedAt: 1 });
      // Séries non cochées retirées sans question : la fin de séance n'a qu'une confirmation
      await page.evaluate(async () => (await import('./js/db.js'))
        .dbUpdateProfile((p) => { p.settings.manageIncompleteSets = 'delete'; }));
      // Repos réglé sur le banc et le rowing (sans durée, aucun repos ne se lance)
      for (const id of [BENCH, ROW]) {
        await h.dbCall('dbPutExercise', { ...(await h.dbCall('dbGet', 'exercises', id)), rest: { work: 90 } });
      }
      await startSession(h, { routineId });

      // Banc + rowing en super-série : le rowing vient se placer sous le banc
      await menu(page, 0, 'Super-série avec');
      await page.click('#modal-overlay .dialog__choice:has-text("Bent Over Row")');
      await settle(page);
      const order = await names(page);
      assert.match(order[1], /ROWING|ROW/i, `rowing placé sous le banc (${order.join(' / ')})`);
      assert.strictEqual(await page.locator('#session-overlay .session-exercise--superset').count(), 2);
      assert.deepStrictEqual(
        (await page.locator('#session-overlay .session-exercise__ss-tag').allInnerTexts()).map((s) => s.trim().toUpperCase()),
        ['SUPER-SÉRIE A', 'SUPER-SÉRIE A']);
      await h.shot('super-serie-seance');

      // Série du banc : pas de repos (on enchaîne) ; série du rowing : repos
      await checkSet(page, 0, 0);
      await settle(page);
      assert.strictEqual(await restShown(page), false, 'pas de repos entre les exercices de la super-série');
      await checkSet(page, 1, 0);
      await settle(page);
      assert.strictEqual(await restShown(page), true, 'repos après le dernier exercice');

      // Fin de séance : super-série enregistrée, routine mise à jour sur proposition
      await page.click('#session-overlay [data-action="finish"]');
      await page.waitForSelector('#modal-overlay .dialog');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForSelector('.session-summary');
      const [session] = await h.dbCall('dbGetAllSessions');
      // Le squat (rien de coché) est écarté ; banc et rowing restent liés
      const ssIds = session.exercises.map((b) => b.supersetId ?? null);
      assert.strictEqual(ssIds.length, 2);
      assert.ok(ssIds[0] && ssIds[0] === ssIds[1], JSON.stringify(ssIds));

      // La structure a changé (super-série) : mise à jour de la routine proposée
      await page.click('.session-summary [data-action="routine-apply"]');
      await settle(page, 500);
      const routine = await h.dbCall('dbGet', 'routines', routineId);
      const ids = routine.exercises.map((b) => b.supersetId ?? null);
      assert.ok(ids[0] && ids[0] === ids[1] && ids[2] === null, `routine mise à jour : ${JSON.stringify(ids)}`);
    },
  },

  {
    name: 'séance : retirer de la super-série, déplacement qui la sépare',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      const r = routineOf([BENCH, ROW, SQUAT]);
      r.exercises[0].supersetId = 'ss1';
      r.exercises[1].supersetId = 'ss1';
      await startSession(h, { routine: r });
      assert.strictEqual(await page.locator('#session-overlay .session-exercise--superset').count(), 2,
        'super-série de la routine reprise');

      await menu(page, 1, 'Retirer de la super-série');
      assert.strictEqual(await page.locator('#session-overlay .session-exercise--superset').count(), 0);

      // De nouveau liés, puis le squat monte entre les deux : plus de super-série
      await menu(page, 0, 'Super-série avec');
      await page.click('#modal-overlay .dialog__choice:has-text("Bent Over Row")');
      await settle(page);
      await menu(page, 2, 'Monter');
      assert.strictEqual(await page.locator('#session-overlay .session-exercise--superset').count(), 0);
      const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('gm-active-session')));
      assert.ok(draft.exercises.every((b) => !b.supersetId), 'brouillon sans super-série orpheline');
    },
  },

  {
    name: 'routine : maillon entre deux exercices dans l\'éditeur, fiche et historique',
    async run(h) {
      const { page } = h;
      await h.goto('profil');
      await h.dbCall('dbPutRoutine', { id: 'r-ed', ...routineOf([BENCH, ROW, SQUAT]), createdAt: 1, updatedAt: 1 });
      await h.goto('entrainement');
      await page.click('.routine-card[data-id="r-ed"] .routine-card__menu');
      await page.waitForSelector('#modal-overlay .dialog__choice');
      await page.click('#modal-overlay .dialog__choice:has-text("Modifier la routine")');
      await page.waitForSelector('#wk-exercise-list .editor-exercise-item');

      const link = (i) => page.locator(`#wk-exercise-list [data-action="toggle-superset"][data-idx="${i}"]`);
      assert.strictEqual(await page.locator('#wk-exercise-list [data-action="toggle-superset"]').count(), 2, 'pas de maillon après le dernier');
      await link(0).click();
      assert.strictEqual(await link(0).getAttribute('aria-pressed'), 'true');
      assert.strictEqual(await page.locator('#wk-exercise-list .editor-exercise-item--superset').count(), 2);
      await h.shot('super-serie-editeur');
      await page.click('[data-action="save-routine"]');
      await settle(page, 500);
      const routine = await h.dbCall('dbGet', 'routines', 'r-ed');
      const ids = routine.exercises.map((b) => b.supersetId ?? null);
      assert.ok(ids[0] && ids[0] === ids[1] && ids[2] === null, JSON.stringify(ids));

      // Historique : la séance garde la super-série, affichée dans le détail
      const start = new Date(2026, 0, 5, 18).getTime();
      await h.dbCall('dbPutSession', {
        id: 's-ss', routineId: null, name: 'SS', startTime: start, endTime: start + 3600_000, duration: 3600,
        totalVolume: 0, prCount: 0, createdAt: start,
        exercises: [BENCH, ROW].map((exerciseId) => ({
          exerciseId, exerciseName: exerciseId, note: '', bestSet: null, supersetId: 'k',
          sets: [{ type: 'normal', weight: 50, reps: 5, completed: true, isPR: false }],
        })),
      });
      await h.goto('historique');
      await page.click('.hist-card[data-session-id="s-ss"]');
      await page.waitForSelector('#hist-edit-btn');
      assert.strictEqual(await page.locator('.hist-exercise--superset').count(), 2);
      assert.match((await page.locator('.hist-exercise__ss-tag').first().innerText()).toUpperCase(), /SUPER-SÉRIE A/);
    },
  },
];
