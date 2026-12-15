/**
 * seance-strong.test.cjs — Écran de séance au niveau de Strong (vague 3) :
 * saisie selon la catégorie de l'exercice (set-fields.js, stats.js), types de
 * série, préremplissage depuis la dernière fois, repos automatique par
 * exercice, en-tête de séance, routine proposée à la fin, petits restes.
 */
const assert = require('node:assert');

const DRAFT_KEY  = 'gm-active-session';
const TIMERS_KEY = 'gm-active-timers';

const BENCH  = 'ex_bench_press_barbell';        // barre
const SQUAT  = 'ex_squat_barbell';              // barre
const PULLUP = 'ex_pullup_wide';                // poids du corps
const PLANK  = 'ex_side_plank_left_duration';   // durée
const RUN    = 'ex_treadmill_cardio';           // cardio
const ASSIST = 'ex_test_assisted';              // assisté (créé par le test)
const REPS   = 'ex_test_reps_only';             // répétitions seules (créé par le test)

const settle = (page, ms = 150) => page.waitForTimeout(ms);

async function shot(h, name) {
  await h.page.waitForTimeout(450);
  return h.shot(name);
}

const todo = (weight = 0, reps = 0, type = 'normal') => ({ type, weight, reps });

async function startSession(h, routine = null) {
  await h.page.evaluate((r) => {
    const detail = r === null ? {} : (typeof r === 'string' ? { routineId: r } : { routine: r });
    document.getElementById('app').dispatchEvent(new CustomEvent('start-session', { bubbles: true, detail }));
  }, routine);
  await h.page.waitForSelector('#session-overlay.visible [data-action="finish"]');
  await settle(h.page, 450);
}

const updateSettings = (page, patch) => page.evaluate(async (p) => {
  const db = await import('./js/db.js');
  await db.dbUpdateProfile((profile) => {
    for (const [key, value] of Object.entries(p)) profile.settings[key] = value;
  });
}, patch);

const recompute = (page) => page.evaluate(async () => {
  const { recomputeDerived } = await import('./js/utils/stats.js');
  return recomputeDerived();
});

const getSessions = (h) => h.dbCall('dbGetAllSessions');
const getRoutines = (h) => h.dbCall('dbGetAllRoutines');
const getExercise = (h, id) => h.dbCall('dbGet', 'exercises', id);
const getDraft  = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), DRAFT_KEY);
const getTimers = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), TIMERS_KEY);

const rows = (page, exIdx = 0) =>
  page.locator(`#session-sets-${exIdx} .session-set-row:not(.session-set-row--timer)`);
const field = (page, exIdx, n, name) => rows(page, exIdx).nth(n).locator(`input[data-field="${name}"]`);
const checkSet = (page, exIdx, n) =>
  rows(page, exIdx).nth(n).locator('[data-action="toggle-set"]').click();
const labels = async (page, exIdx = 0) =>
  (await page.locator(`#session-sets-${exIdx} .session-set-row__type`).allInnerTexts()).map(s => s.trim());
const headers = async (page, exIdx = 0) =>
  (await page.locator(`#session-sets-${exIdx} .session-sets__col-field`).allInnerTexts()).map(s => s.trim());
const prevTexts = async (page, exIdx = 0) =>
  (await page.locator(`#session-sets-${exIdx} .session-set-row__prev`).allInnerTexts()).map(s => s.trim());

async function tapFinish(page) {
  await page.click('#session-overlay [data-action="finish"]');
  await page.waitForSelector('#modal-overlay .dialog');
}

/** Termine (dialogue = simple confirmation) et attend le résumé, laissé ouvert. */
async function finishToSummary(page) {
  await tapFinish(page);
  await page.click('#modal-overlay [data-dialog="confirm"]');
  await page.waitForSelector('.session-summary');
}

/** « Ignorer » le repos en cours, s'il y en a un. */
async function skipRest(page) {
  const btn = page.locator('#session-overlay [data-action="rest-skip"]');
  if (await btn.count()) await btn.click();
}

async function closeSummary(page) {
  await page.click('[data-action="close-summary"]');
  await settle(page, 500);
}

async function openExerciseMenu(page, exIdx) {
  await page.click(`#session-ex-${exIdx} [data-action="open-ex-menu"]`);
  await page.waitForSelector('#modal-overlay .dialog--choices');
  return page.locator('#modal-overlay .dialog__choice-label').allInnerTexts();
}

const pickChoice = async (page, label) => {
  await page.locator('#modal-overlay .dialog__choice', { hasText: label }).click();
  await settle(page);
};

async function addExercise(page, id) {
  await page.click('#session-overlay [data-action="add-exercise"]');
  await page.waitForSelector(`#modal-overlay .exercise-item[data-id="${id}"]`);
  await page.click(`#modal-overlay .exercise-item[data-id="${id}"]`);
  await settle(page, 300);
}

const customExercise = (id, name, category) => ({
  id, name, category, muscleGroup: 'back', isCustom: true, isArchived: false, usageCount: 0, createdAt: 1,
});

async function addCustomExercises(h) {
  await h.dbCall('dbPutExercise', customExercise(ASSIST, 'Tractions assistées', 'assisted_bw'));
  await h.dbCall('dbPutExercise', customExercise(REPS, 'Pompes claquées', 'reps_only'));
}

/** Séance d'historique écrite « à l'ancienne » (avant la vague 3). */
function pastSession(id, exerciseId, sets, daysAgo = 1, extra = {}) {
  const startTime = Date.now() - daysAgo * 24 * 3600_000;
  return {
    id, routineId: null, name: 'Avant', startTime, endTime: startTime + 3600_000, duration: 3600,
    exercises: [{ exerciseId, exerciseName: 'Avant', note: '', sets, bestSet: null }],
    totalVolume: 0, prCount: 0, createdAt: startTime, ...extra,
  };
}

const done = (weight, reps, type = 'normal', extra = {}) =>
  ({ type, weight, reps, completed: true, isPR: false, ...extra });

module.exports = [
  // ── 1. set-fields.js : module pur ───────────────────────────────────────────

  {
    name: 'set-fields : colonnes par catégorie, formatage d\'une série, durées mm:ss, série renseignée',
    async run(h) {
      await h.goto('entrainement');
      const r = await h.page.evaluate(async () => {
        const f = await import('./js/utils/set-fields.js');
        const cols = (c) => f.setColumns(c).map(col => `${col.field}/${col.label}/${col.kind}`);
        return {
          modes: ['barbell', 'dumbbell', 'machine', 'bodyweight', 'assisted_bw', 'reps_only', 'duration', 'cardio', undefined, 'inconnue']
            .map(c => f.fieldMode(c)),
          cols: {
            barbell: cols('barbell'), bodyweight: cols('bodyweight'), assisted: cols('assisted_bw'),
            reps: cols('reps_only'), duration: cols('duration'), cardio: cols('cardio'),
          },
          aria: [f.setColumns('cardio')[0].aria(2), f.setColumns('bodyweight')[0].aria('W'), f.setColumns('duration')[0].aria(1)],
          steps: f.setColumns('cardio').map(c => [c.step, c.inputmode]),
          fmt: [
            f.formatSet({ weight: 60, reps: 8 }, 'barbell'),
            f.formatSet({ weight: 22.5, reps: 8 }, 'dumbbell'),
            f.formatSet({ weight: 10, reps: 8 }, 'bodyweight'),
            f.formatSet({ weight: 0, reps: 15 }, 'bodyweight'),
            f.formatSet({ reps: 1 }, 'reps_only'),
            f.formatSet({ weight: 20, reps: 8 }, 'assisted_bw'),
            f.formatSet({ duration: 90 }, 'duration'),
            f.formatSet({ distance: 5, duration: 1500 }, 'cardio'),
            f.formatSet({ distance: 5.2 }, 'cardio'),
            f.formatSet({ duration: 1500 }, 'cardio'),
            f.formatSet({ weight: 0, reps: 0, duration: 45 }, 'bodyweight'), // gainage importé de Strong
            f.formatSet({ weight: 0, reps: 0 }, 'barbell'),
            f.formatSet(null, 'barbell'),
          ],
          compact: [
            f.formatSet({ weight: 62.5, reps: 8 }, 'barbell', { compact: true }),
            f.formatSet({ weight: 10, reps: 8 }, 'bodyweight', { compact: true }),
            f.formatSet({ distance: 5, duration: 1500 }, 'cardio', { compact: true }),
          ],
          parse: ['1:30', '90', '1:02:03', ' 2 : 05 ', '0:90', 'abc', '', '1:2:3:4'].map(s => f.parseDuration(s)),
          digits: ['253', '5', '90', '13000', '', '1:30', '0005'].map(s => f.durationFromDigits(s)),
          typing: ['2', '25', '253', '13000', '', '0', '0:05'].map(s => f.typingClock(s)),
          clock: [5, 90, 3723, 0].map(s => f.formatClock(s)),
          filled: [
            f.isSetFilled({ weight: 60 }, 'barbell'), f.isSetFilled({ weight: 60, reps: 8 }, 'barbell'),
            f.isSetFilled({ reps: 8 }, 'bodyweight'), f.isSetFilled({ weight: 10 }, 'bodyweight'),
            f.isSetFilled({ reps: 8 }, 'assisted_bw'), f.isSetFilled({ reps: 3 }, 'reps_only'),
            f.isSetFilled({ duration: 30 }, 'duration'), f.isSetFilled({ reps: 30 }, 'duration'),
            f.isSetFilled({ distance: 1 }, 'cardio'), f.isSetFilled({ duration: 60 }, 'cardio'), f.isSetFilled({}, 'cardio'),
          ],
          values: [f.parseFieldValue('weight', '62,5'), f.parseFieldValue('reps', '8.4'), f.parseFieldValue('weight', '-3'),
            f.parseFieldValue('duration', '1:30'), f.formatFieldValue('duration', 90), f.formatFieldValue('weight', 62.5), f.formatFieldValue('reps', 0)],
          numbered: ['normal', 'warmup', 'drop', 'failure', 'timer'].map(type => f.isNumberedSet({ type })),
          abbr: ['normal', 'warmup', 'drop', 'failure'].map(type => f.setTypeAbbr(type)),
        };
      });

      assert.deepStrictEqual(r.modes,
        ['weight', 'weight', 'weight', 'bodyweight', 'assisted', 'reps', 'duration', 'cardio', 'weight', 'weight']);
      assert.deepStrictEqual(r.cols, {
        barbell:    ['weight/KG/decimal', 'reps/RÉPS/integer'],
        bodyweight: ['weight/+KG/decimal', 'reps/RÉPS/integer'],
        assisted:   ['weight/−KG/decimal', 'reps/RÉPS/integer'],
        reps:       ['reps/RÉPS/integer'],
        duration:   ['duration/DURÉE/duration'],
        cardio:     ['distance/KM/decimal', 'duration/DURÉE/duration'],
      });
      assert.deepStrictEqual(r.aria, [
        'Distance de la série 2, en km', 'Lest de la série W, en kg (facultatif)', 'Durée de la série 1, en minutes et secondes',
      ]);
      assert.deepStrictEqual(r.steps, [[0.1, 'decimal'], [1, 'numeric']]);
      assert.deepStrictEqual(r.fmt, [
        '60 kg × 8', '22,5 kg × 8', '+10 kg × 8', '15 réps', '1 rép', '−20 kg × 8', '1:30',
        '5 km en 25:00', '5,2 km', '25:00', '0:45', '', '',
      ]);
      assert.deepStrictEqual(r.compact, ['62,5kg×8', '+10kg×8', '5km · 25:00']);
      assert.deepStrictEqual(r.parse, [90, 90, 3723, 125, 90, null, null, null]);
      assert.deepStrictEqual(r.digits, [173, 5, 90, 5400, 0, 90, 5]);
      assert.deepStrictEqual(r.typing, ['0:02', '0:25', '2:53', '1:30:00', '', '', '0:05']);
      assert.deepStrictEqual(r.clock, ['0:05', '1:30', '1:02:03', '0:00']);
      assert.deepStrictEqual(r.filled, [false, true, true, false, true, true, true, false, true, true, false]);
      assert.deepStrictEqual(r.values, [62.5, 8, 0, 90, '1:30', '62.5', '']);
      assert.deepStrictEqual(r.numbered, [true, false, false, false, false]);
      assert.deepStrictEqual(r.abbr, ['', 'W', 'D', 'F']);
    },
  },

  // ── 2. stats.js : règle par catégorie ───────────────────────────────────────

  {
    name: 'stats : score, volume et meilleure série par catégorie ; échauffements écartés, D et F comptés',
    async run(h) {
      await h.goto('entrainement');
      const r = await h.page.evaluate(async () => {
        const s = await import('./js/utils/stats.js');
        const set = (o) => ({ type: 'normal', completed: true, ...o });
        return {
          weight: [
            s.setScore(set({ weight: 100, reps: 5 }), 'barbell'),
            s.setScore(set({ weight: 100, reps: 5 })),                       // sans catégorie : charge
            s.setScore(set({ weight: 100, reps: 5, type: 'warmup' }), 'barbell'),
            s.setScore(set({ weight: 100, reps: 5, type: 'drop' }), 'barbell'),
            s.setScore(set({ weight: 100, reps: 5, type: 'failure' }), 'barbell'),
            s.setScore(set({ weight: 100, reps: 5, completed: false }), 'barbell'),
            s.setScore(set({ weight: 0, reps: 12 }), 'barbell'),
            s.setEstimated1RM(set({ weight: 100, reps: 5 })),
            s.setEstimated1RM(set({ weight: 100, reps: 5, type: 'warmup' })),
          ],
          bodyweight: [
            s.setScore(set({ weight: 0, reps: 15 }), 'bodyweight'),
            s.setScore(set({ weight: 10, reps: 8 }), 'bodyweight'),
            s.setScore(set({ weight: 10, reps: 10 }), 'bodyweight'),
            s.setScore(set({ weight: 10, reps: 0 }), 'bodyweight'),
          ],
          assisted: [
            s.setScore(set({ weight: 20, reps: 8 }), 'assisted_bw'),
            s.setScore(set({ weight: 10, reps: 8 }), 'assisted_bw'),
            s.setScore(set({ weight: 10, reps: 9 }), 'assisted_bw'),
            s.setScore(set({ weight: 0, reps: 8 }), 'assisted_bw'),
          ],
          others: [
            s.setScore(set({ reps: 12 }), 'reps_only'),
            s.setScore(set({ duration: 90 }), 'duration'),
            s.setScore(set({ duration: 0, reps: 10 }), 'duration'),
            s.setScore(set({ distance: 5, duration: 1500 }), 'cardio'),
            s.setScore(set({ duration: 3600 }), 'cardio'),
            s.setScore(set({ distance: 0.1 }), 'cardio'),
          ],
          volume: [
            s.setVolume(set({ weight: 60, reps: 10 }), 'barbell'),
            s.setVolume(set({ weight: 60, reps: 10, type: 'warmup' }), 'barbell'),
            s.setVolume(set({ weight: 60, reps: 10, type: 'drop' }), 'barbell'),
            s.setVolume(set({ weight: 10, reps: 8 }), 'bodyweight'),
            s.setVolume(set({ weight: 0, reps: 8 }), 'bodyweight'),
            s.setVolume(set({ weight: 20, reps: 8 }), 'assisted_bw'),
            s.setVolume(set({ distance: 5 }), 'cardio'),
          ],
          best: [
            s.computeBestSet([set({ weight: 100, reps: 5, type: 'warmup' }), set({ weight: 80, reps: 5 })], 'barbell'),
            s.computeBestSet([set({ duration: 60 }), set({ duration: 90 }), set({ duration: 90 })], 'duration'),
            s.computeBestSet([set({ weight: 0, reps: 15 }), set({ weight: 10, reps: 8 })], 'bodyweight'),
            s.computeBestSet([set({ distance: 3, duration: 900 }), set({ distance: 5, duration: 1500 })], 'cardio'),
            s.computeBestSet([set({ weight: 20, reps: 8 }), set({ weight: 10, reps: 8 })], 'assisted_bw'),
            s.computeBestSet([set({ duration: 60, type: 'warmup' })], 'duration'),
          ],
          ref: s.BODYWEIGHT_REF_KG,
        };
      });

      // Charge : 1RM estimé (Epley, arrondi au demi-kilo) ; seul l'échauffement est écarté
      assert.deepStrictEqual(r.weight, [116.5, 116.5, 0, 116.5, 116.5, 0, 0, 116.5, 0]);
      // Poids du corps : 15 réps (112,5) battent +10 kg × 8 (107,5), mais pas +10 kg × 10 (113,5)
      assert.strictEqual(r.ref, 75);
      assert.deepStrictEqual(r.bodyweight, [112.5, 107.5, 113.5, 0]);
      // Assisté : moins d'assistance = mieux ; à assistance égale, plus de répétitions = mieux
      assert.ok(r.assisted[1] > r.assisted[0] && r.assisted[2] > r.assisted[1] && r.assisted[3] > r.assisted[2], JSON.stringify(r.assisted));
      // Répétitions, durée, cardio (une distance bat toujours une durée seule)
      assert.deepStrictEqual(r.others.slice(0, 4), [12, 90, 0, 5]);
      assert.ok(r.others[4] > 0 && r.others[4] < r.others[5]);
      assert.deepStrictEqual(r.volume, [600, 0, 600, 80, 0, 0, 0]);
      assert.deepStrictEqual(r.best, [
        { weight: 80, reps: 5, estimated1RM: 93.5 },                                   // forme d'origine
        { weight: 0, reps: 0, estimated1RM: 0, score: 90, duration: 90 },               // première en cas d'égalité
        { weight: 0, reps: 15, estimated1RM: 0, score: 112.5 },
        { weight: 0, reps: 0, estimated1RM: 0, score: 5, duration: 1500, distance: 5 },
        { weight: 10, reps: 8, estimated1RM: 12.5, score: r.assisted[1] },
        null,
      ]);
    },
  },

  {
    name: 'stats : recomputeDerived laisse intactes les séances anciennes à charge, et corrige ce que la règle change',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      const e1rm = (w, n) => (n === 1 ? w : Math.round(w * (1 + n / 30) * 2) / 2);

      // Séances anciennes « justes » selon l'ancienne règle : normales, dégressive, échec, minuteur
      const old1 = pastSession('old1', BENCH, [
        { ...done(60, 8), isPR: true }, { type: 'timer', duration: 90, completed: true, weight: 0, reps: 0, isPR: false },
        done(60, 8, 'drop'), { ...done(62.5, 8, 'failure'), isPR: true }, { type: 'normal', weight: 70, reps: 5, completed: false, isPR: false },
      ], 10, { totalVolume: 60 * 8 * 2 + 62.5 * 8, prCount: 2 });
      old1.exercises[0].bestSet = { weight: 62.5, reps: 8, estimated1RM: e1rm(62.5, 8) };
      const old2 = pastSession('old2', BENCH, [done(60, 8), { ...done(65, 8), isPR: true }], 5, { totalVolume: 60 * 8 + 65 * 8, prCount: 1 });
      old2.exercises[0].bestSet = { weight: 65, reps: 8, estimated1RM: e1rm(65, 8) };
      const old3 = pastSession('old3', SQUAT, [{ ...done(100, 5), isPR: true }], 3, { totalVolume: 500, prCount: 1 });
      old3.exercises[0].bestSet = { weight: 100, reps: 5, estimated1RM: e1rm(100, 5) };
      for (const s of [old1, old2, old3]) await h.dbCall('dbPutSession', s);

      const first = await recompute(page);
      assert.strictEqual(first.sessions, 3);
      assert.strictEqual(first.sessionsUpdated, 0, 'séances à charge sans échauffement : rien ne change');
      assert.strictEqual(first.prCount, 4);
      assert.deepStrictEqual((await getSessions(h)).find(s => s.id === 'old1'), old1);

      // Ce que la règle change : un échauffement lourd ne compte plus (ni record, ni volume)
      const warm = pastSession('warm', SQUAT, [
        { ...done(120, 5, 'warmup'), isPR: true }, done(90, 5),
      ], 2, { totalVolume: 120 * 5 + 90 * 5, prCount: 1 });
      warm.exercises[0].bestSet = { weight: 120, reps: 5, estimated1RM: e1rm(120, 5) };
      // … et les autres catégories sont enfin notées : poids du corps sans lest, durée (import Strong), cardio
      const pull  = pastSession('pull', PULLUP, [done(0, 10), done(0, 12), done(0, 12)], 4);
      const plank = pastSession('plank', PLANK, [done(0, 0, 'normal', { duration: 60 }), done(0, 0, 'normal', { duration: 75 })], 4);
      const run   = pastSession('run', RUN, [done(0, 0, 'normal', { distance: 5, duration: 1500 })], 4);
      for (const s of [warm, pull, plank, run]) await h.dbCall('dbPutSession', s);

      const second = await recompute(page);
      assert.strictEqual(second.sessionsUpdated, 4);
      const byId = Object.fromEntries((await getSessions(h)).map(s => [s.id, s]));
      assert.deepStrictEqual(byId.old1, old1, 'les séances à charge restent intactes');
      assert.deepStrictEqual(byId.old3, old3);

      assert.deepStrictEqual(byId.warm.exercises[0].sets.map(s => s.isPR), [false, false], '90 × 5 ne bat pas les 100 × 5 d\'avant');
      assert.strictEqual(byId.warm.totalVolume, 450);
      assert.strictEqual(byId.warm.prCount, 0);
      assert.deepStrictEqual(byId.warm.exercises[0].bestSet, { weight: 90, reps: 5, estimated1RM: e1rm(90, 5) });

      assert.deepStrictEqual(byId.pull.exercises[0].sets.map(s => s.isPR), [true, true, false]);
      assert.strictEqual(byId.pull.totalVolume, 0, 'sans lest : pas de volume');
      assert.strictEqual(byId.pull.exercises[0].bestSet.reps, 12);
      assert.deepStrictEqual(byId.plank.exercises[0].sets.map(s => s.isPR), [true, true]);
      assert.strictEqual(byId.plank.exercises[0].bestSet.duration, 75);
      assert.strictEqual(byId.run.exercises[0].bestSet.distance, 5);
      assert.strictEqual(byId.run.prCount, 1);

      assert.strictEqual((await recompute(page)).sessionsUpdated, 0, 'un second passage n\'écrit rien');
    },
  },

  // ── 3. Une séance par catégorie, jusqu'à l'historique ───────────────────────

  {
    name: 'catégories : chaque catégorie se saisit, se reprend, s\'enregistre et se retrouve en « précédent »',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await addCustomExercises(h);

      const CASES = [
        { id: BENCH,  cols: ['KG', 'RÉPS'],   fill: { weight: '60', reps: '8' },  set: { weight: 60, reps: 8 },  volume: 480, best: '60 kg × 8',   prev: '60kg×8' },
        { id: PULLUP, cols: ['+KG', 'RÉPS'],  fill: { weight: '10', reps: '8' },  set: { weight: 10, reps: 8 },  volume: 80,  best: '+10 kg × 8',  prev: '+10kg×8' },
        { id: ASSIST, cols: ['−KG', 'RÉPS'],  fill: { weight: '20', reps: '6' },  set: { weight: 20, reps: 6 },  volume: 0,   best: '−20 kg × 6',  prev: '−20kg×6' },
        { id: REPS,   cols: ['RÉPS'],         fill: { reps: '25' },               set: { weight: 0, reps: 25 },  volume: 0,   best: '25 réps',     prev: '25 réps' },
        { id: PLANK,  cols: ['DURÉE'],        type: { duration: '130' },          set: { weight: 0, reps: 0, duration: 90 }, volume: 0, best: '1:30', prev: '1:30' },
        { id: RUN,    cols: ['KM', 'DURÉE'],  fill: { distance: '5.2' }, type: { duration: '2500' },
          set: { weight: 0, reps: 0, distance: 5.2, duration: 1500 }, volume: 0, best: '5,2 km en 25:00', prev: '5,2km · 25:00' },
      ];

      for (const c of CASES) {
        const routine = { name: `Cat ${c.id}`, exercises: [{ exerciseId: c.id, sets: [todo()] }] };

        // ── Première séance : saisie selon la catégorie ──
        await startSession(h, routine);
        assert.deepStrictEqual(await headers(page), c.cols, `colonnes de ${c.id}`);
        assert.strictEqual(await rows(page).nth(0).locator('input[data-field]').count(), c.cols.length);
        for (const [name, value] of Object.entries(c.fill || {})) await field(page, 0, 0, name).fill(value);
        // Durée : les chiffres tapés se rangent par la droite (1, 3, 0 → 1:30)
        for (const [name, digits] of Object.entries(c.type || {})) {
          await field(page, 0, 0, name).pressSequentially(digits);
          assert.match(await field(page, 0, 0, name).inputValue(), /^\d+:\d\d$/);
        }
        await checkSet(page, 0, 0);
        let draft = await getDraft(page);
        assert.deepStrictEqual(
          { ...draft.exercises[0].sets[0] },
          { type: 'normal', ...c.set, completed: true, isPR: true },
          `brouillon de ${c.id}`
        );
        assert.strictEqual(await rows(page).nth(0).locator('.session-set-row__pr').count(), 1, 'premier passage : record');

        // ── Reprise du brouillon après rechargement : mêmes colonnes, mêmes valeurs ──
        if (c.id === PLANK || c.id === RUN) {
          await page.reload();
          await page.waitForSelector('#session-bar:not(.hidden)');
          await page.click('#session-bar');
          await page.waitForSelector('#session-overlay.visible');
          await settle(page, 450);
          assert.deepStrictEqual(await headers(page), c.cols);
          assert.strictEqual(await field(page, 0, 0, 'duration').inputValue(), c.id === PLANK ? '1:30' : '25:00');
          await skipRest(page);
        }

        await finishToSummary(page);
        assert.strictEqual(
          (await page.locator('.session-summary__ex-best').innerText()).trim(),
          `Meilleure série : ${c.best}`, `résumé de ${c.id}`
        );
        await closeSummary(page);

        let sessions = (await getSessions(h)).filter(s => s.name === routine.name);
        assert.strictEqual(sessions.length, 1);
        const block = sessions[0].exercises[0];
        assert.deepStrictEqual(block.sets[0], { type: 'normal', ...c.set, completed: true, isPR: true });
        assert.strictEqual(sessions[0].totalVolume, c.volume, `volume de ${c.id}`);
        assert.strictEqual(sessions[0].prCount, 1);
        assert.ok(block.bestSet, 'meilleure série enregistrée');
        assert.strictEqual(block.category, (await getExercise(h, c.id)).category, 'catégorie recopiée dans la séance');
        assert.strictEqual((await getExercise(h, c.id)).usageCount, 1);

        // ── Seconde séance : « précédent » et valeurs fantômes dans la forme de la catégorie ──
        await startSession(h, routine);
        assert.deepStrictEqual(await prevTexts(page), [c.prev], `précédent de ${c.id}`);
        for (const name of Object.keys(c.set).filter(k => c.set[k] > 0)) {
          assert.strictEqual(await field(page, 0, 0, name).inputValue(), '');
          assert.notStrictEqual(await field(page, 0, 0, name).getAttribute('placeholder'), '—', `valeur fantôme de ${name}`);
        }
        await checkSet(page, 0, 0); // sans rien saisir : valide les valeurs de la dernière fois
        draft = await getDraft(page);
        assert.deepStrictEqual(draft.exercises[0].sets[0], { type: 'normal', ...c.set, completed: true, isPR: false },
          'mêmes valeurs : pas un record');
        await finishToSummary(page);
        await closeSummary(page);
        sessions = (await getSessions(h)).filter(s => s.name === routine.name);
        assert.strictEqual(sessions.length, 2);
      }

      // Ce qui est écrit est exactement ce que calcule stats.js
      const report = await recompute(page);
      assert.strictEqual(report.sessions, 12);
      assert.strictEqual(report.sessionsUpdated, 0);
      assert.strictEqual(report.exercisesUpdated, 0);
      assert.strictEqual(report.prCount, 6);

      // Historique : les douze séances y sont
      await h.goto('historique');
      await page.waitForSelector('.hist-card');
      assert.strictEqual(await page.locator('.hist-card').count(), 12);
    },
  },

  // ── 4. Types de série ───────────────────────────────────────────────────────

  {
    name: 'types de série : W, D et F ne consomment pas de numéro ; l\'échauffement sort du volume et des records',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await updateSettings(page, { restTimer: { defaultSeconds: 90, autoStart: false } });
      await startSession(h, {
        name: 'Types',
        exercises: [{ exerciseId: BENCH, sets: [todo(100, 5, 'warmup'), todo(60, 8), todo(50, 8, 'drop'), todo(60, 8), todo(60, 5, 'failure'), todo(60, 8)] }],
      });
      assert.deepStrictEqual(await labels(page), ['W', '1', 'D', '2', 'F', '3']);
      assert.strictEqual(
        await rows(page).nth(0).locator('.session-set-row__type').getAttribute('aria-label'), 'Série W : type et actions');
      assert.strictEqual(await field(page, 0, 3, 'weight').getAttribute('aria-label'), 'Poids de la série 2, en kg');

      // Le menu d'une série non numérotée propose le numéro qu'elle prendrait
      await rows(page).nth(2).locator('.session-set-row__type').click();
      assert.strictEqual(
        (await page.locator('.set-type-menu [data-type="normal"] .session-type-popup__abbr').innerText()).trim(), '2');
      await page.click('.set-type-menu [data-type="normal"]');
      assert.deepStrictEqual(await labels(page), ['W', '1', '2', '3', 'F', '4']);
      await rows(page).nth(2).locator('.session-set-row__type').click();
      await page.click('.set-type-menu [data-type="drop"]');
      assert.deepStrictEqual(await labels(page), ['W', '1', 'D', '2', 'F', '3']);

      // Échauffement le plus lourd : coché, il n'est pas un record
      await checkSet(page, 0, 0);
      assert.strictEqual(await rows(page).nth(0).locator('.session-set-row__pr').count(), 0);
      await checkSet(page, 0, 1);
      assert.strictEqual(await rows(page).nth(1).locator('.session-set-row__pr').count(), 1);
      await checkSet(page, 0, 2);
      await checkSet(page, 0, 4);

      // Une série cochée qui devient échauffement perd son record, et le rend à la suivante
      await rows(page).nth(1).locator('.session-set-row__type').click();
      await page.click('.set-type-menu [data-type="warmup"]');
      assert.strictEqual(await rows(page).nth(1).locator('.session-set-row__pr').count(), 0);
      assert.strictEqual(await rows(page).nth(2).locator('.session-set-row__pr').count(), 1, 'la dégressive compte');
      await rows(page).nth(1).locator('.session-set-row__type').click();
      await page.click('.set-type-menu [data-type="normal"]');

      await updateSettings(page, { manageIncompleteSets: 'delete' });
      await finishToSummary(page);
      const [session] = await getSessions(h);
      assert.deepStrictEqual(session.exercises[0].sets.map(s => s.type), ['warmup', 'normal', 'drop', 'failure']);
      assert.strictEqual(session.totalVolume, 60 * 8 + 50 * 8 + 60 * 5, 'volume sans l\'échauffement, avec D et F');
      assert.deepStrictEqual(session.exercises[0].sets.map(s => s.isPR), [false, true, false, false]);
      assert.deepStrictEqual(session.exercises[0].bestSet, { weight: 60, reps: 8, estimated1RM: 76 });
      assert.strictEqual((await recompute(page)).sessionsUpdated, 0);
    },
  },

  // ── 5. Préremplissage depuis la dernière fois ───────────────────────────────

  {
    name: 'préremplissage : séries recréées à l\'ajout, valeurs en gris, coche qui valide, « précédent » recopié, poids propagé',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await updateSettings(page, { restTimer: { defaultSeconds: 90, autoStart: false } });
      await h.dbCall('dbPutSession', pastSession('p1', BENCH, [
        done(40, 10, 'warmup'), { type: 'timer', duration: 60, completed: true, weight: 0, reps: 0, isPR: false },
        done(60, 8), done(62.5, 6), { type: 'normal', weight: 70, reps: 3, completed: false, isPR: false },
      ]));

      // Séance libre : nom selon l'heure
      await startSession(h, null);
      const expectedName = await page.evaluate(async () => (await import('./js/pages/session.js')).autoSessionName(Date.now()));
      assert.match(expectedName, /^Séance (du|de) /);
      assert.strictEqual((await page.locator('.session__name').innerText()).trim(), expectedName);

      // Ajout d'un exercice : les séries cochées de la dernière fois sont recréées (nombre et types), vides
      await addExercise(page, BENCH);
      await page.waitForFunction(() => document.querySelectorAll('#session-sets-0 .session-set-row').length === 3);
      assert.deepStrictEqual(await labels(page), ['W', '1', '2']);
      assert.deepStrictEqual(await prevTexts(page), ['40kg×10', '60kg×8', '62,5kg×6']);
      const placeholders = async (n) => [
        await field(page, 0, n, 'weight').getAttribute('placeholder'), await field(page, 0, n, 'reps').getAttribute('placeholder'),
      ];
      const values = async (n) => [await field(page, 0, n, 'weight').inputValue(), await field(page, 0, n, 'reps').inputValue()];
      for (const n of [0, 1, 2]) assert.deepStrictEqual(await values(n), ['', '']);
      assert.deepStrictEqual(await placeholders(0), ['40', '10']);
      assert.deepStrictEqual(await placeholders(1), ['60', '8']);
      assert.deepStrictEqual(await placeholders(2), ['62,5', '6']);
      assert.deepStrictEqual((await getDraft(page)).exercises[0].sets.map(s => [s.type, s.weight, s.reps]),
        [['warmup', 0, 0], ['normal', 0, 0], ['normal', 0, 0]]);
      await shot(h, 'strong-fantomes');

      // Cocher sans rien saisir valide les valeurs en gris
      await checkSet(page, 0, 0);
      assert.deepStrictEqual(await values(0), ['40', '10']);
      assert.deepStrictEqual((await getDraft(page)).exercises[0].sets[0], { type: 'warmup', weight: 40, reps: 10, completed: true, isPR: false });

      // Un poids saisi se propose aux séries suivantes encore vides (pas à l'échauffement, ni l'inverse)
      assert.deepStrictEqual(await placeholders(1), ['60', '8'], 'le poids de l\'échauffement ne se propage pas aux séries de travail');
      await field(page, 0, 1, 'weight').fill('65');
      assert.deepStrictEqual(await placeholders(2), ['65', '6']);
      await field(page, 0, 1, 'weight').fill('');
      assert.deepStrictEqual(await placeholders(2), ['62,5', '6'], 'poids effacé : retour à la dernière fois');
      await field(page, 0, 1, 'weight').fill('65');

      // La coche complète ce qui manque (répétitions de la dernière fois) sans toucher à ce qui est saisi
      await checkSet(page, 0, 1);
      assert.deepStrictEqual(await values(1), ['65', '8']);

      // Toucher « précédent » recopie les valeurs dans la ligne
      await rows(page).nth(2).locator('[data-action="copy-prev"]').click();
      assert.deepStrictEqual(await values(2), ['62,5', '6']);
      assert.deepStrictEqual((await getDraft(page)).exercises[0].sets[2], { type: 'normal', weight: 62.5, reps: 6, completed: false, isPR: false });

      // Série ajoutée au-delà de la dernière fois : elle propose les valeurs de la série d'au-dessus
      await page.click('#session-ex-0 [data-action="add-set"]');
      assert.deepStrictEqual(await values(3), ['', '']);
      assert.deepStrictEqual(await placeholders(3), ['62,5', '6']);
      assert.deepStrictEqual(await prevTexts(page), ['40kg×10', '60kg×8', '62,5kg×6', '—']);
      await checkSet(page, 0, 3);
      assert.deepStrictEqual(await values(3), ['62,5', '6']);

      // Brouillon repris : les valeurs en gris reviennent
      await page.reload();
      await page.waitForSelector('#session-bar:not(.hidden)');
      await page.click('#session-bar');
      await page.waitForSelector('#session-overlay.visible');
      await rows(page).nth(2).locator('[data-action="show-type-picker"]').waitFor();
      assert.deepStrictEqual(await values(2), ['62,5', '6']);
      assert.deepStrictEqual(await prevTexts(page), ['40kg×10', '60kg×8', '62,5kg×6', '—']);

      // Exercice sans historique : une série vide, sans valeur proposée
      await addExercise(page, SQUAT);
      assert.strictEqual(await rows(page, 1).count(), 1);
      assert.deepStrictEqual(
        [await field(page, 1, 0, 'weight').getAttribute('placeholder'), await field(page, 1, 0, 'reps').getAttribute('placeholder')],
        ['—', '—']
      );
    },
  },

  {
    name: 'préremplissage : une routine sans valeurs garde ses séries et propose celles de la dernière fois ; ses cibles restent de vraies valeurs',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await updateSettings(page, { restTimer: { defaultSeconds: 90, autoStart: false }, previousSets: 'all' });
      await h.dbCall('dbPutSession', pastSession('p1', BENCH, [done(60, 8), done(62.5, 6), done(65, 4)]));
      await h.dbCall('dbPutRoutine', {
        id: 'r-vide', name: 'Routine sans valeurs', createdAt: 1, lastUsedAt: null,
        exercises: [
          { exerciseId: BENCH, sets: [todo(), todo()] },           // deux séries, sans valeurs
          { exerciseId: SQUAT, sets: [todo(80, 5), todo(0, 5)] },  // cibles : de vraies valeurs
        ],
      });
      await startSession(h, 'r-vide');
      assert.strictEqual(await rows(page, 0).count(), 2, 'la routine fixe le nombre de séries');
      assert.strictEqual(await field(page, 0, 0, 'weight').inputValue(), '');
      assert.strictEqual(await field(page, 0, 0, 'weight').getAttribute('placeholder'), '60');
      assert.strictEqual(await field(page, 0, 1, 'weight').getAttribute('placeholder'), '62,5');
      assert.strictEqual(await field(page, 1, 0, 'weight').inputValue(), '80');
      assert.strictEqual(await field(page, 1, 0, 'reps').inputValue(), '5');
      // Cible partielle : le poids de la série d'au-dessus est proposé
      assert.strictEqual(await field(page, 1, 1, 'weight').inputValue(), '');
      assert.strictEqual(await field(page, 1, 1, 'weight').getAttribute('placeholder'), '80');
      assert.strictEqual(await field(page, 1, 1, 'reps').inputValue(), '5');

      // Verrouillage des séries cochées : « précédent » n'est plus un bouton
      await checkSet(page, 0, 0);
      assert.strictEqual(await rows(page, 0).nth(0).locator('[data-action="copy-prev"]').count(), 1);
      await updateSettings(page, { lockCompletedSets: true });
      assert.strictEqual(await rows(page, 0).nth(0).locator('[data-action="copy-prev"]').count(), 0);
      assert.strictEqual(await rows(page, 0).nth(1).locator('[data-action="copy-prev"]').count(), 1);
    },
  },

  // ── 6. Repos automatique par exercice ───────────────────────────────────────

  {
    name: 'repos : part à la coche avec la durée du type de série, pause / reprise, − / +, notifications natives cohérentes',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      // Horloge simulée et greffons natifs espionnés (coquille Android)
      await page.clock.install();
      await page.evaluate(() => {
        window.__native = [];
        const rec = (name) => (arg) => { window.__native.push([name, arg]); return Promise.resolve({}); };
        window.Capacitor = { Plugins: {
          LocalNotifications: { schedule: rec('schedule'), cancel: rec('cancel'), requestPermissions: rec('perm') },
          TimerNotification: { show: rec('show'), hide: rec('hide'), addListener: (evt, cb) => { window.__nativeCb = cb; } },
        } };
      });
      const native = (name) => page.evaluate((n) => window.__native.filter(c => c[0] === n).map(c => c[1]), name);
      const resetNative = () => page.evaluate(() => { window.__native = []; });

      // Durées de repos de l'exercice : travail 1:40, échauffement 0:30, dégressive aucune
      const bench = await getExercise(h, BENCH);
      await h.dbCall('dbPutExercise', { ...bench, rest: { work: 100, warmup: 30, drop: 0 } });

      await startSession(h, {
        name: 'Repos',
        exercises: [
          { exerciseId: BENCH, sets: [todo(40, 10, 'warmup'), todo(60, 8), todo(50, 8, 'drop'), todo(60, 6, 'failure'), todo(60, 8)] },
          { exerciseId: SQUAT, sets: [todo(60, 5, 'warmup'), todo(80, 5), todo(80, 5)] },
        ],
      });
      const barAfter = () => page.evaluate(() => {
        const bar = document.getElementById('session-rest-timer');
        if (!bar) return null;
        return { ex: bar.closest('.session-sets').id, after: bar.previousElementSibling?.querySelector('.session-set-row')?.dataset.si ?? null };
      });
      const restTime = async () => (await page.locator('#session-rest-time').innerText()).trim();

      // Le bouton « Ajouter une série » annonce le repos des séries de travail,
      // s'il y en a un : sans durée réglée, rien (pas de repos implicite)
      assert.match(await page.locator('#session-ex-0 .session-add-set').innerText(), /\(1:40\)/);
      assert.doesNotMatch(await page.locator('#session-ex-1 .session-add-set').innerText(), /\(/);

      // Échauffement → 0:30, sous la série cochée
      await checkSet(page, 0, 0);
      assert.strictEqual((await getTimers(page)).rest.total, 30);
      assert.deepStrictEqual(await barAfter(), { ex: 'session-sets-0', after: '0' });
      let shown = await native('show');
      assert.strictEqual(shown.length, 1);
      assert.strictEqual(shown[0].kind, 'rest');
      assert.strictEqual(shown[0].totalSeconds, 30);
      assert.strictEqual((await native('schedule')).length, 1);

      // Série de travail → 1:40 ; le repos précédent est remplacé
      await resetNative();
      await checkSet(page, 0, 1);
      let timers = await getTimers(page);
      assert.strictEqual(timers.rest.total, 100);
      assert.strictEqual(timers.rest.anchorSi, 1);
      assert.deepStrictEqual(await barAfter(), { ex: 'session-sets-0', after: '1' });
      assert.strictEqual(await restTime(), '1:40');
      assert.strictEqual((await native('schedule')).at(-1).notifications[0].id, 1001);
      assert.strictEqual((await native('show')).at(-1).totalSeconds, 100);

      // Le temps passe
      await page.clock.fastForward(10_000);
      assert.strictEqual(await restTime(), '1:30');

      // Pause : plus d'échéance, notification programmée et décompte du système annulés
      await resetNative();
      await page.click('[data-action="rest-pause"]');
      timers = await getTimers(page);
      assert.strictEqual(timers.rest.paused, true);
      assert.strictEqual(timers.rest.remaining, 90);
      assert.strictEqual(timers.rest.endsAt, undefined);
      assert.strictEqual((await native('cancel')).length, 1);
      assert.strictEqual((await native('hide')).length, 1);
      assert.strictEqual((await native('schedule')).length, 0);
      assert.strictEqual((await page.locator('[data-action="rest-pause"]').innerText()).trim().toLowerCase(), 'reprendre');
      assert.strictEqual(await page.locator('[data-action="rest-pause"]').getAttribute('aria-pressed'), 'true');
      await page.clock.fastForward(60_000);
      assert.strictEqual(await restTime(), '1:30', 'en pause, le temps ne s\'écoule pas');

      // − / + en pause : seul le temps restant bouge
      await page.click('[data-action="rest-adjust"][data-delta="-15"]');
      assert.strictEqual(await restTime(), '1:15');
      assert.strictEqual((await getTimers(page)).rest.remaining, 75);
      assert.strictEqual((await native('schedule')).length, 0, 'rien n\'est programmé pendant la pause');

      // Brouillon repris en pause : toujours en pause, au même temps (voir plus bas pour la reprise à chaud)
      // Reprise : nouvelle échéance = maintenant + restant, notification reprogrammée
      const before = await page.evaluate(() => Date.now());
      await page.click('[data-action="rest-pause"]');
      timers = await getTimers(page);
      assert.strictEqual(timers.rest.paused, undefined);
      assert.ok(Math.abs(timers.rest.endsAt - (before + 75_000)) < 1500, 'échéance = maintenant + 1:15');
      assert.strictEqual((await native('schedule')).length, 1);
      const at = new Date((await native('schedule'))[0].notifications[0].schedule.at).getTime();
      assert.ok(Math.abs(at - timers.rest.endsAt) < 5, 'la notification suit l\'échéance');
      assert.strictEqual((await native('show')).at(-1).endsAt, timers.rest.endsAt);
      assert.strictEqual((await page.locator('[data-action="rest-pause"]').innerText()).trim().toLowerCase(), 'pause');

      // + 15 s en marche : l'échéance et la notification suivent
      await page.click('[data-action="rest-adjust"][data-delta="15"]');
      assert.strictEqual(await restTime(), '1:30');
      assert.strictEqual((await native('schedule')).length, 2);
      // Bouton « + 1:00 » de la notification système
      await page.evaluate(() => window.__nativeCb({ kind: 'rest', action: 'add', seconds: 60 }));
      assert.strictEqual(await restTime(), '2:30');

      // Fin du repos : barre verte, puis elle disparaît
      await page.clock.fastForward(151_000);
      await page.waitForSelector('#session-rest-timer.session-rest-bar--done');
      await page.clock.fastForward(3_000);
      await page.waitForFunction(() => !document.getElementById('session-rest-timer'));
      assert.strictEqual(await getTimers(page), null);

      // Dégressive (aucun repos réglé) : pas de barre ; échec : repos de travail
      await checkSet(page, 0, 2);
      assert.strictEqual(await barAfter(), null);
      await checkSet(page, 0, 3);
      assert.strictEqual((await getTimers(page)).rest.total, 100);
      assert.deepStrictEqual(await barAfter(), { ex: 'session-sets-0', after: '3' });

      // « Ignorer » : tout est annulé
      await resetNative();
      await page.click('[data-action="rest-skip"]');
      assert.strictEqual(await barAfter(), null);
      assert.strictEqual((await native('cancel')).length, 1);
      assert.strictEqual(await getTimers(page), null);

      // Exercice sans réglage ni ligne de minuteur : aucun repos, ni après
      // l'échauffement ni après une série de travail (la durée par défaut du
      // profil n'est que la valeur proposée quand on ajoute un repos)
      await checkSet(page, 1, 0);
      assert.strictEqual(await barAfter(), null);
      await checkSet(page, 1, 1);
      assert.strictEqual(await barAfter(), null);
      assert.strictEqual(await getTimers(page), null);

      // Une série sans repos cochée pendant un repos : il s'arrête (la série d'après est faite)
      await checkSet(page, 0, 4);
      assert.strictEqual((await getTimers(page)).rest.total, 100);
      await rows(page, 1).nth(2).locator('.session-set-row__type').click();
      await page.click('.set-type-menu [data-type="drop"]');
      await checkSet(page, 1, 2);
      assert.strictEqual(await barAfter(), null);
      assert.strictEqual(await getTimers(page), null);

      // Démarrage automatique coupé : rien ne part, le bouton n'annonce plus de durée
      await updateSettings(page, { restTimer: { defaultSeconds: 90, autoStart: false } });
      await page.click('#session-ex-0 [data-action="add-set"]');
      assert.doesNotMatch(await page.locator('#session-ex-0 .session-add-set').innerText(), /\(/);
      await checkSet(page, 0, 5);
      assert.strictEqual(await barAfter(), null);
      assert.strictEqual(await getTimers(page), null);
    },
  },

  {
    name: 'repos : durées réglées depuis le menu de l\'exercice, lignes de minuteur toujours prioritaires, pause conservée à la reprise',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, {
        name: 'Réglage repos',
        exercises: [
          { exerciseId: BENCH, sets: [todo(60, 8), todo(60, 8, 'warmup'), todo(60, 8)] },
          { exerciseId: SQUAT, sets: [todo(80, 5), { type: 'timer', duration: 45, weight: 0, reps: 0 }, todo(80, 5)] },
        ],
      });

      // Menu de l'exercice → « Minuteurs de repos »
      const menu = await openExerciseMenu(page, 0);
      assert.ok(menu.includes('Minuteurs de repos'));
      await pickChoice(page, 'Minuteurs de repos');
      await page.waitForSelector('#modal-overlay .session-edit');
      const input = (kind) => page.locator(`#modal-overlay [data-rest-kind="${kind}"]`);
      assert.strictEqual(await input('work').inputValue(), '');
      assert.strictEqual(await input('work').getAttribute('placeholder'), 'Aucun', 'pas de repos implicite');
      assert.strictEqual(await input('warmup').getAttribute('placeholder'), 'Aucun');
      assert.strictEqual(await input('drop').getAttribute('placeholder'), 'Aucun');
      await shot(h, 'strong-repos-reglage');

      await input('work').pressSequentially('200');   // 2:00
      assert.strictEqual(await input('work').inputValue(), '2:00');
      await input('warmup').pressSequentially('45');
      assert.strictEqual(await input('warmup').inputValue(), '0:45');
      await input('drop').pressSequentially('0');
      assert.strictEqual(await input('drop').inputValue(), '0');
      // Trop long : refusé, la fenêtre reste
      await input('work').fill('99:00');
      await page.click('#modal-overlay [data-action="rest-settings-save"]');
      assert.strictEqual(await page.locator('#rest-settings-error').isVisible(), true);
      await input('work').fill('2:00');
      await page.click('#modal-overlay [data-action="rest-settings-save"]');
      await page.waitForFunction(async (id) => {
        const db = await import('./js/db.js');
        return !!(await db.dbGet('exercises', id)).rest;
      }, BENCH);
      const saved = await getExercise(h, BENCH);
      assert.deepStrictEqual(saved.rest, { work: 120, warmup: 45, drop: 0 });
      assert.strictEqual(saved.name, 'Bench Press (Barre)', "le reste de l'exercice est intact");
      assert.strictEqual(saved.category, 'barbell');
      await settle(page, 300);
      assert.match(await page.locator('#session-ex-0 .session-add-set').innerText(), /\(2:00\)/);

      // Appliqué tout de suite
      await checkSet(page, 0, 0);
      assert.strictEqual((await getTimers(page)).rest.total, 120);
      await checkSet(page, 0, 1);
      assert.strictEqual((await getTimers(page)).rest.total, 45);

      // Rouvert : les valeurs enregistrées (0 = aucun : champ vide) ; vidé : champ retiré de l'exercice
      await openExerciseMenu(page, 0);
      await pickChoice(page, 'Minuteurs de repos');
      assert.strictEqual(await input('work').inputValue(), '2:00');
      assert.strictEqual(await input('drop').inputValue(), '');
      for (const kind of ['work', 'warmup', 'drop']) await input(kind).fill('');
      await page.click('#modal-overlay [data-action="rest-settings-save"]');
      await page.waitForFunction(async (id) => {
        const db = await import('./js/db.js');
        return !(await db.dbGet('exercises', id)).rest;
      }, BENCH);

      // Ligne de minuteur posée dans la routine : c'est elle qui fixe la durée et devient la barre
      await checkSet(page, 1, 0);
      let timers = await getTimers(page);
      assert.strictEqual(timers.rest.total, 45);
      assert.strictEqual(timers.rest.si, 1);
      assert.strictEqual(await page.locator('#session-sets-1 .session-set-row--timer').count(), 0, 'la ligne est devenue la barre');

      // En pause, puis appli rechargée : le repos est repris en pause, au même temps
      await page.click('[data-action="rest-pause"]');
      const remaining = (await getTimers(page)).rest.remaining;
      await page.reload();
      await page.waitForSelector('#session-bar:not(.hidden)');
      assert.match(await page.locator('#session-bar-countdown').innerText(), /0:4\d/);
      await page.click('#session-bar');
      await page.waitForSelector('#session-overlay.visible #session-rest-timer');
      assert.strictEqual((await page.locator('[data-action="rest-pause"]').innerText()).trim().toLowerCase(), 'reprendre');
      timers = await getTimers(page);
      assert.strictEqual(timers.rest.paused, true);
      assert.strictEqual(timers.rest.remaining, remaining);
      await page.click('[data-action="rest-pause"]');
      assert.ok((await getTimers(page)).rest.endsAt > Date.now());
    },
  },

  // ── 7. En-tête de séance ────────────────────────────────────────────────────

  {
    name: 'en-tête : nom automatique selon l\'heure, renommer, corriger le début, note de séance',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      const names = await page.evaluate(async () => {
        const { autoSessionName } = await import('./js/pages/session.js');
        return [3, 5, 11, 12, 13, 14, 17, 18, 21, 22, 23].map(hour => autoSessionName(new Date(2026, 0, 5, hour, 30).getTime()));
      });
      assert.deepStrictEqual(names, [
        'Séance de nuit', 'Séance du matin', 'Séance du matin', 'Séance du midi', 'Séance du midi',
        'Séance de l\'après-midi', 'Séance de l\'après-midi', 'Séance du soir', 'Séance du soir', 'Séance de nuit', 'Séance de nuit',
      ]);

      await startSession(h, null);
      const autoName = (await page.locator('.session__name').innerText()).trim();
      assert.match(autoName, /^Séance (du|de) /);
      assert.strictEqual(await page.locator('.session__note').count(), 0);
      await addExercise(page, BENCH);
      await field(page, 0, 0, 'weight').fill('60');
      await field(page, 0, 0, 'reps').fill('8');

      // Fenêtre « Modifier la séance »
      const titleBtn = page.locator('#session-overlay [data-action="edit-session"]');
      assert.match(await titleBtn.getAttribute('aria-label'), /^Modifier la séance /);
      await titleBtn.click();
      await page.waitForSelector('#modal-overlay .session-edit');
      assert.strictEqual(await page.locator('#session-edit-name').inputValue(), autoName);
      await shot(h, 'strong-modifier-seance');

      // Début dans le futur : refusé
      const local = (ms) => page.evaluate((t) => {
        const d = new Date(t); const p = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
      }, ms);
      await page.fill('#session-edit-start', await local(Date.now() + 3600_000));
      await page.click('#modal-overlay [data-action="session-edit-save"]');
      assert.strictEqual(await page.locator('#session-edit-error').isVisible(), true);
      assert.match(await page.locator('#session-edit-error').innerText(), /futur/);

      // Nom, début corrigé (il y a 45 minutes), note
      const wanted = Date.now() - 45 * 60_000;
      await page.fill('#session-edit-name', 'Jambes <lourdes>');
      await page.fill('#session-edit-start', await local(wanted));
      await page.fill('#session-edit-note', 'Genou droit sensible');
      await page.click('#modal-overlay [data-action="session-edit-save"]');
      await page.waitForFunction(() => document.getElementById('modal-overlay').classList.contains('hidden'));

      assert.strictEqual((await page.locator('.session__name').innerText()).trim(), 'Jambes <lourdes>');
      assert.strictEqual((await page.locator('.session__note').innerText()).trim(), 'Genou droit sensible');
      assert.match((await page.locator('#session-timer').innerText()).trim(), /^4[5-6]:\d\d$/, 'le chrono repart du début corrigé');
      const draft = await getDraft(page);
      assert.strictEqual(draft.name, 'Jambes <lourdes>');
      assert.strictEqual(draft.note, 'Genou droit sensible');
      assert.ok(Math.abs(draft.startTime - wanted) < 61_000);
      assert.strictEqual(await field(page, 0, 0, 'weight').inputValue(), '60', 'la saisie en cours n\'est pas perdue');

      // Annuler la fenêtre ne change rien ; la barre réduite porte le nouveau nom
      await titleBtn.click();
      await page.fill('#session-edit-name', 'Autre');
      await page.click('#modal-overlay [data-action="session-edit-cancel"]');
      assert.strictEqual((await getDraft(page)).name, 'Jambes <lourdes>');
      await page.click('#session-overlay [data-action="minimize"]');
      await settle(page, 450);
      assert.strictEqual((await page.locator('.session-bar__name').innerText()).trim(), 'Jambes <lourdes>');
      await page.click('#session-bar');
      await page.waitForSelector('#session-overlay.visible');
      await settle(page, 450);

      // Enregistrement : nom, note, début et durée suivent
      await checkSet(page, 0, 0);
      await finishToSummary(page);
      const [session] = await getSessions(h);
      assert.strictEqual(session.name, 'Jambes <lourdes>');
      assert.strictEqual(session.note, 'Genou droit sensible');
      assert.strictEqual(session.startTime, draft.startTime);
      assert.ok(session.duration >= 45 * 60 && session.duration < 47 * 60);
      assert.strictEqual(session.startStructure, undefined, 'champ de travail non enregistré');
    },
  },

  {
    name: 'en-tête : un nom automatique suit le début corrigé ; une séance de routine garde le nom de la routine',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await startSession(h, null);
      const expected = await page.evaluate(async () => {
        const { autoSessionName } = await import('./js/pages/session.js');
        // Un début à 3 h du matin, aujourd'hui ou hier : toujours passé
        const d = new Date(); d.setHours(3, 0, 0, 0);
        if (d.getTime() > Date.now()) d.setDate(d.getDate() - 1);
        const p = (n) => String(n).padStart(2, '0');
        return {
          name: autoSessionName(d.getTime()),
          input: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T03:00`,
        };
      });
      await page.click('#session-overlay [data-action="edit-session"]');
      await page.fill('#session-edit-start', expected.input);
      await page.click('#modal-overlay [data-action="session-edit-save"]');
      await settle(page);
      assert.strictEqual(expected.name, 'Séance de nuit');
      assert.strictEqual((await getDraft(page)).name, 'Séance de nuit');

      // Nom effacé : l'ancien est gardé
      await page.click('#session-overlay [data-action="edit-session"]');
      await page.fill('#session-edit-name', 'Perso');
      await page.click('#modal-overlay [data-action="session-edit-save"]');
      await page.click('#session-overlay [data-action="edit-session"]');
      await page.fill('#session-edit-name', '   ');
      await page.click('#modal-overlay [data-action="session-edit-save"]');
      await settle(page);
      assert.strictEqual((await getDraft(page)).name, 'Perso');
    },
  },

  // ── 8. Fin de séance et routine ─────────────────────────────────────────────

  {
    name: 'routine : structure modifiée → mise à jour proposée dans le résumé ; inchangée → rien de plus',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await updateSettings(page, { restTimer: { defaultSeconds: 90, autoStart: false } });
      await h.dbCall('dbPutRoutine', {
        id: 'r-maj', name: 'Routine <maj>', createdAt: 1, updatedAt: 1, lastUsedAt: null,
        exercises: [
          { exerciseId: BENCH, note: 'Coudes serrés', sets: [todo(60, 8), { type: 'timer', duration: 75, weight: 0, reps: 0 }, todo(60, 8)] },
          { exerciseId: SQUAT, sets: [todo(80, 5)] },
        ],
      });

      // Séance sans changement de structure (valeurs modifiées seulement) : aucune proposition
      await startSession(h, 'r-maj');
      await field(page, 0, 0, 'weight').fill('62.5');
      for (const [e, n] of [[0, 0], [0, 1], [1, 0]]) await checkSet(page, e, n);
      await skipRest(page);
      await finishToSummary(page);
      assert.strictEqual(await page.locator('.session-summary__routine').count(), 0);
      await closeSummary(page);
      let routine = await h.dbCall('dbGet', 'routines', 'r-maj');
      assert.strictEqual(routine.updatedAt, 1, 'routine non réécrite (hors date de dernière utilisation)');
      assert.strictEqual(routine.exercises[0].sets[0].weight, 60);

      // Une série ajoutée, une série sautée puis retirée à la fin, un exercice ajouté, ordre changé
      await updateSettings(page, { manageIncompleteSets: 'delete' });
      await startSession(h, 'r-maj');
      await page.click('#session-ex-0 [data-action="add-set"]');
      await addExercise(page, PULLUP);
      await openExerciseMenu(page, 2);
      await pickChoice(page, 'Monter');                      // Bench, Pull-up, Squat
      await checkSet(page, 0, 0);
      await checkSet(page, 0, 2);                             // la série 2 du Bench est sautée
      await field(page, 1, 0, 'reps').fill('10');
      await checkSet(page, 1, 0);
      await checkSet(page, 2, 0);
      await skipRest(page);
      await finishToSummary(page);
      const box = page.locator('.session-summary__routine');
      assert.strictEqual(await box.count(), 1);
      assert.match(await box.locator('.session-summary__routine-text').innerText(), /ne suit plus la routine « Routine <maj> »/);
      assert.strictEqual((await box.locator('[data-action="routine-apply"]').innerText()).trim(), 'Mettre à jour la routine');
      await shot(h, 'strong-resume-routine');

      // Rien n'est écrit tant qu'on n'a pas appuyé
      routine = await h.dbCall('dbGet', 'routines', 'r-maj');
      assert.strictEqual(routine.exercises.length, 2);
      await box.locator('[data-action="routine-apply"]').click();
      await page.waitForSelector('.session-summary__routine-text--done');
      assert.strictEqual((await page.locator('.session-summary__routine-text--done').innerText()).trim(), 'Routine mise à jour');
      assert.strictEqual(await page.locator('[data-action="routine-apply"]').count(), 0);

      routine = await h.dbCall('dbGet', 'routines', 'r-maj');
      assert.deepStrictEqual(routine.exercises.map(e => e.exerciseId), [BENCH, PULLUP, SQUAT]);
      // Série sautée aujourd'hui : elle reste dans la routine. Cibles et minuteur d'origine conservés ; la série ajoutée n'a pas de cible.
      assert.deepStrictEqual(routine.exercises[0].sets, [
        { type: 'normal', weight: 60, reps: 8 }, { type: 'timer', weight: 0, reps: 0, duration: 75 },
        { type: 'normal', weight: 60, reps: 8 }, { type: 'normal', weight: 0, reps: 0 },
      ]);
      assert.strictEqual(routine.exercises[0].note, 'Coudes serrés');
      assert.deepStrictEqual(routine.exercises[1].sets, [{ type: 'normal', weight: 0, reps: 0 }]);
      assert.deepStrictEqual(routine.exercises[2].sets, [{ type: 'normal', weight: 80, reps: 5 }]);
      assert.strictEqual(routine.name, 'Routine <maj>');
      assert.ok(routine.updatedAt > 1);
      const last = (await getSessions(h)).sort((a, b) => b.createdAt - a.createdAt)[0];
      assert.strictEqual(routine.lastUsedAt, last.endTime);
      assert.strictEqual(last.exercises[0].sets.filter(s => s.type !== 'timer').length, 2, 'la séance, elle, n\'a que les séries cochées');
      await closeSummary(page);

      // La routine suit désormais la séance : la refaire à l'identique ne propose plus rien
      await updateSettings(page, { manageIncompleteSets: 'keep' });
      await startSession(h, 'r-maj');
      assert.strictEqual(await rows(page, 0).count(), 3);
      await checkSet(page, 0, 0);
      await skipRest(page);
      await finishToSummary(page);
      assert.strictEqual(await page.locator('.session-summary__routine').count(), 0);
    },
  },

  {
    name: 'routine : une séance libre peut être enregistrée comme routine depuis le résumé',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await updateSettings(page, { restTimer: { defaultSeconds: 90, autoStart: false } });
      await startSession(h, null);
      await addExercise(page, BENCH);
      await page.click('#session-ex-0 [data-action="add-set"]');
      await field(page, 0, 0, 'weight').fill('60');
      await field(page, 0, 0, 'reps').fill('8');
      await checkSet(page, 0, 0);
      await rows(page, 0).nth(1).locator('.session-set-row__type').click();
      await page.click('.set-type-menu [data-type="drop"]');
      await checkSet(page, 0, 1); // dégressive : valeurs de la série d'au-dessus
      await addExercise(page, PLANK);
      await field(page, 1, 0, 'duration').pressSequentially('100');
      await checkSet(page, 1, 0);
      const name = (await getDraft(page)).name;

      await finishToSummary(page);
      const box = page.locator('.session-summary__routine');
      assert.strictEqual((await box.locator('[data-action="routine-apply"]').innerText()).trim(), 'Enregistrer comme routine');
      assert.strictEqual((await getRoutines(h)).length, 0);
      await box.locator('[data-action="routine-apply"]').click();
      await page.waitForSelector('.session-summary__routine-text--done');
      assert.strictEqual((await page.locator('.session-summary__routine-text--done').innerText()).trim(), 'Routine enregistrée');

      const routines = await getRoutines(h);
      assert.strictEqual(routines.length, 1);
      assert.strictEqual(routines[0].name, name);
      assert.deepStrictEqual(routines[0].exercises, [
        { exerciseId: BENCH, sets: [{ type: 'normal', weight: 0, reps: 0 }, { type: 'drop', weight: 0, reps: 0 }], note: '' },
        { exerciseId: PLANK, sets: [{ type: 'normal', weight: 0, reps: 0 }], note: '' },
      ]);
      const [session] = await getSessions(h);
      assert.strictEqual(session.routineId, routines[0].id, 'la séance devient la première exécution de la routine');
      assert.strictEqual(routines[0].lastUsedAt, session.endTime);
      await closeSummary(page);

      // La routine apparaît dans l'onglet, et sa prochaine séance retrouve les valeurs en « précédent »
      await page.waitForSelector('.routine-card');
      assert.strictEqual(await page.locator('.routine-card').count(), 1);
      await startSession(h, routines[0].id);
      assert.deepStrictEqual(await labels(page, 0), ['1', 'D']);
      assert.deepStrictEqual(await prevTexts(page, 0), ['60kg×8', '60kg×8']);
      assert.deepStrictEqual(await prevTexts(page, 1), ['1:00']);
      assert.strictEqual(await field(page, 1, 0, 'duration').getAttribute('placeholder'), '1:00');
    },
  },

  // ── 9. Petits restes ────────────────────────────────────────────────────────

  {
    name: 'restes : retirer un exercice aux séries cochées demande confirmation ; annuler la séance passe par un vrai dialogue',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await updateSettings(page, { restTimer: { defaultSeconds: 90, autoStart: false } });
      await startSession(h, {
        name: 'Restes',
        exercises: [
          { exerciseId: BENCH, sets: [todo(60, 8), todo(60, 8), todo(60, 8)] },
          { exerciseId: SQUAT, sets: [todo(80, 5)] },
        ],
      });

      // Aucun série cochée : retrait direct
      await openExerciseMenu(page, 1);
      await pickChoice(page, 'Retirer l\'exercice');
      assert.strictEqual(await page.locator('#session-overlay .session-exercise').count(), 1);

      // Des séries cochées : confirmation, et l'on peut renoncer
      await checkSet(page, 0, 0);
      await checkSet(page, 0, 1);
      await openExerciseMenu(page, 0);
      await pickChoice(page, 'Retirer l\'exercice');
      await page.waitForSelector('#modal-overlay .dialog');
      assert.strictEqual(await page.locator('#modal-overlay .dialog__title').innerText(), 'Retirer Bench Press (Barre) ?');
      assert.strictEqual(await page.locator('#modal-overlay .dialog__message').innerText(), '2 séries cochées seront perdues.');
      await page.click('#modal-overlay [data-dialog="cancel"]');
      await settle(page);
      assert.strictEqual((await getDraft(page)).exercises.length, 1);
      await openExerciseMenu(page, 0);
      await pickChoice(page, 'Retirer l\'exercice');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await settle(page);
      assert.strictEqual((await getDraft(page)).exercises.length, 0);

      // Annuler la séance : dialogue accessible (rôle, vrais boutons), fermé par « retour »
      await page.click('#session-overlay [data-action="cancel-session"]');
      await page.waitForSelector('#modal-overlay .dialog');
      const dialog = page.locator('#modal-overlay .dialog');
      assert.strictEqual(await dialog.getAttribute('role'), 'alertdialog');
      assert.strictEqual(await dialog.locator('.dialog__title').innerText(), 'Annuler la séance ?');
      assert.strictEqual(await dialog.locator('button').count(), 2);
      assert.strictEqual(await page.locator('#modal-overlay .action-sheet__item').count(), 0, 'plus de div cliquables');
      await page.goBack();
      await settle(page);
      assert.ok(await getDraft(page), 'retour : la séance continue');
      await page.click('#session-overlay [data-action="cancel-session"]');
      await page.click('#modal-overlay [data-dialog="confirm"]');
      await page.waitForFunction((k) => localStorage.getItem(k) === null, DRAFT_KEY);
      assert.strictEqual(h.dialogs.length, 0);
    },
  },

  // ── 10. Captures et cibles tactiles : séance mêlant les catégories ──────────

  {
    name: 'écran : séance mêlant les catégories à 390 px, sombre et clair, sans débordement, cibles de 44 px',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await addCustomExercises(h);
      await h.dbCall('dbPutSession', pastSession('p-bench', BENCH, [done(40, 10, 'warmup'), done(102.5, 12), done(102.5, 10)]));
      await h.dbCall('dbPutSession', pastSession('p-pull', PULLUP, [done(0, 15), done(10, 10)]));
      await h.dbCall('dbPutSession', pastSession('p-assist', ASSIST, [done(22.5, 8)]));
      await h.dbCall('dbPutSession', pastSession('p-plank', PLANK, [done(0, 0, 'normal', { duration: 75 })]));
      await h.dbCall('dbPutSession', pastSession('p-run', RUN, [done(0, 0, 'normal', { distance: 12.5, duration: 4500 })]));
      await updateSettings(page, { previousSets: 'all' });
      // Repos réglé sur le banc : sans durée, aucun repos ne se lance
      await h.dbCall('dbPutExercise', { ...(await getExercise(h, BENCH)), rest: { work: 90 } });

      await startSession(h, {
        name: 'Séance mixte',
        exercises: [
          { exerciseId: BENCH,  sets: [todo(0, 0, 'warmup'), todo(), todo()] },
          { exerciseId: PULLUP, sets: [todo(), todo()] },
          { exerciseId: ASSIST, sets: [todo()] },
          { exerciseId: REPS,   sets: [todo()] },
          { exerciseId: PLANK,  sets: [todo()] },
          { exerciseId: RUN,    sets: [todo()] },
        ],
      });
      assert.deepStrictEqual(await prevTexts(page, 1), ['15 réps', '+10kg×10']);
      assert.deepStrictEqual(await prevTexts(page, 4), ['1:15']);
      assert.deepStrictEqual(await prevTexts(page, 5), ['12,5km · 1:15:00']);
      assert.strictEqual(await field(page, 5, 0, 'duration').getAttribute('placeholder'), '1:15:00');

      await page.click('#session-overlay [data-action="edit-session"]');
      await page.fill('#session-edit-note', 'Séance test des catégories');
      await page.click('#modal-overlay [data-action="session-edit-save"]');
      await settle(page);

      await checkSet(page, 0, 0);
      await field(page, 0, 1, 'weight').fill('105');
      await checkSet(page, 0, 1);                       // record + repos automatique sous la série
      await page.waitForSelector('#session-rest-timer');
      await field(page, 1, 0, 'reps').fill('16');

      const selectors = [
        '.session__name-btn', '.session-set-row__prev--btn', '.session-set-row__input', '.session-set-row__type',
        '.session-set-row__check', '.session-rest-bar__btn', '.session-add-set',
      ];
      const sizes = await page.evaluate((list) => {
        const out = [];
        for (const sel of list) {
          const els = [...document.querySelectorAll(`#session-overlay ${sel}`)];
          if (els.length === 0) out.push({ sel, missing: true });
          for (const el of els) {
            const r = el.getBoundingClientRect();
            out.push({ sel, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 });
          }
        }
        return out;
      }, selectors);
      for (const s of sizes) {
        assert.ok(!s.missing, `${s.sel} absent de l'écran`);
        assert.ok(s.h >= 44, `${s.sel} : ${s.h} px de haut`);
        assert.ok(s.w >= 44, `${s.sel} : ${s.w} px de large`);
      }
      assert.strictEqual(await page.locator('.session-rest-bar__btn').count(), 4, '− / pause / + / ignorer');

      const overflow = await page.evaluate(() => {
        const overlay = document.getElementById('session-overlay');
        const wide = [...overlay.querySelectorAll('.session-set-row, .session-sets__header, .session-exercise__header, .session-rest-bar, .session__title-row')]
          .filter(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > 390.5).length;
        // « Précédent » : le texte tient dans sa cellule
        const clipped = [...overlay.querySelectorAll('.session-set-row__prev')]
          .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent.trim());
        return { scrollWidth: overlay.scrollWidth, wide, clipped };
      });
      assert.ok(overflow.scrollWidth <= 390, `défilement horizontal (${overflow.scrollWidth} px)`);
      assert.strictEqual(overflow.wide, 0, 'ligne plus large que l\'écran');
      assert.deepStrictEqual(overflow.clipped, [], '« précédent » rogné');

      await shot(h, 'strong-mixte-sombre-haut');
      await page.locator('#session-ex-3').scrollIntoViewIfNeeded();
      await page.evaluate(() => { document.getElementById('session-overlay').scrollTop += 260; });
      await shot(h, 'strong-mixte-sombre-bas');
      await page.evaluate(async () => (await import('./js/theme.js')).setTheme('light'));
      await shot(h, 'strong-mixte-clair-bas');
      await page.evaluate(() => { document.getElementById('session-overlay').scrollTop = 0; });
      await shot(h, 'strong-mixte-clair-haut');
    },
  },

  // ── 11. Traductions ─────────────────────────────────────────────────────────

  {
    name: 'textes : colonnes, repos, titre et routine suivent la langue',
    async run(h) {
      const { page } = h;
      await h.goto('entrainement');
      await page.evaluate(() => localStorage.setItem('gm-locale', 'en'));
      await page.reload();
      await page.waitForSelector('#page-container .page');
      await h.dbCall('dbPutSession', pastSession('p-pull', PULLUP, [done(0, 15)]));
      await h.dbCall('dbPutSession', pastSession('p-run', RUN, [done(0, 0, 'normal', { distance: 2.5, duration: 900 })]));
      // Repos réglé sur les tractions : sans durée, aucun repos ne se lance
      await h.dbCall('dbPutExercise', { ...(await getExercise(h, PULLUP)), rest: { work: 90 } });

      await startSession(h, null);
      assert.match((await page.locator('.session__name').innerText()).trim(), /^(Morning|Midday|Afternoon|Evening|Night) workout$/);
      await addExercise(page, PULLUP);
      await addExercise(page, RUN);
      assert.deepStrictEqual(await headers(page, 0), ['+KG', 'REPS']);
      assert.deepStrictEqual(await headers(page, 1), ['KM', 'TIME']);
      assert.deepStrictEqual(await prevTexts(page, 0), ['15 reps']);
      assert.deepStrictEqual(await prevTexts(page, 1), ['2.5km · 15:00']);
      assert.strictEqual(await field(page, 1, 0, 'distance').getAttribute('aria-label'), 'Distance for set 1, in km');

      await checkSet(page, 0, 0);
      await page.waitForSelector('#session-rest-timer');
      assert.deepStrictEqual(
        (await page.locator('.session-rest-bar__btn').allInnerTexts()).map(s => s.trim().toLowerCase()),
        ['− 15 s', 'pause', '+ 15 s', 'skip']
      );
      await page.click('[data-action="rest-skip"]');

      const menu = await openExerciseMenu(page, 0);
      assert.ok(menu.includes('Rest timers'));
      await pickChoice(page, 'Rest timers');
      assert.match(await page.locator('#modal-overlay .session-edit').innerText(), /Working set[\s\S]*Warm-up[\s\S]*Drop set/);
      assert.strictEqual(await page.locator('#modal-overlay [data-rest-kind="warmup"]').getAttribute('placeholder'), 'None');
      await page.click('#modal-overlay [data-action="rest-settings-cancel"]');

      await checkSet(page, 1, 0);
      await skipRest(page);
      await finishToSummary(page);
      const summary = await page.locator('.session-summary').innerText();
      assert.match(summary, /Best set : 15 reps/);
      assert.match(summary, /Best set : 2\.5 km in 15:00/);
      assert.match(summary, /Save as routine/);
      assert.doesNotMatch(summary, /routine enregistr|meilleure/i);
    },
  },
];
