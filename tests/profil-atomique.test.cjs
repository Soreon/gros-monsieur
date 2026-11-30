/**
 * profil-atomique.test.cjs — dbUpdateProfile : deux écritures concurrentes du
 * profil ne s'écrasent pas, et l'événement profile-changed est émis.
 */
const assert = require('node:assert');

module.exports = {
  name: 'dbUpdateProfile fusionne des écritures concurrentes et émet profile-changed',
  async run(h) {
    await h.goto('profil');
    const out = await h.page.evaluate(async () => {
      const db = await import('./js/db.js');
      let events = 0;
      document.addEventListener('profile-changed', () => { events++; });
      await Promise.all([
        db.dbUpdateProfile((p) => { p.settings.soundEffects = false; }),
        db.dbUpdateProfile((p) => { p.settings.restTimer = { ...(p.settings.restTimer || {}), defaultSeconds: 120 }; }),
        db.dbUpdateProfile((p) => { p.name = 'Jean'; }),
      ]);
      const p = await db.dbGetProfile();
      return { events, sound: p.settings.soundEffects, rest: p.settings.restTimer.defaultSeconds, name: p.name, id: p.id };
    });
    assert.deepStrictEqual(out, { events: 3, sound: false, rest: 120, name: 'Jean', id: 'singleton' });
  },
};
