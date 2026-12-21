/*
 * Zvukovi i vibracija, bez datoteka: tonovi se slažu u Web Audio.
 * - Zvuk se pokreće tek nakon prvog dodira ili tipke (pravilo preglednika).
 * - Jedan prekidač gasi i zvuk i vibraciju.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Zvuk = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Kratki opisi zvukova: [frekvencija Hz, početak s, trajanje s, glasnoća, valni oblik]
  const SOUNDS = {
    found: [[660, 0, 0.09, 0.22, 'triangle'], [990, 0.07, 0.14, 0.2, 'triangle']],
    other: [[520, 0, 0.07, 0.08, 'sine']],
    tick: [[1200, 0, 0.04, 0.08, 'square']],
    stop: [[440, 0, 0.16, 0.25, 'sawtooth'], [330, 0.16, 0.28, 0.25, 'sawtooth']],
    reveal: [[300, 0, 0.03, 0.06, 'square']],
    letter: [[523, 0, 0.1, 0.18, 'triangle'], [784, 0.08, 0.18, 0.18, 'triangle']],
    point: [[880, 0, 0.06, 0.1, 'sine']],
    win: [[523, 0, 0.14, 0.2, 'triangle'], [659, 0.12, 0.14, 0.2, 'triangle'], [784, 0.24, 0.14, 0.2, 'triangle'], [1047, 0.36, 0.32, 0.22, 'triangle']],
    done: [[392, 0, 0.12, 0.16, 'triangle'], [523, 0.1, 0.22, 0.16, 'triangle']],
    wrong: [[220, 0, 0.18, 0.14, 'square']],
    achieve: [[784, 0, 0.1, 0.18, 'triangle'], [988, 0.09, 0.1, 0.18, 'triangle'], [1319, 0.18, 0.3, 0.2, 'triangle']]
  };
  const BUZZ = { found: 12, stop: [90, 50, 90], win: [40, 40, 40, 40, 120], wrong: 60, achieve: [30, 30, 60] };

  function create(win, enabled) {
    const w = win || (typeof window !== 'undefined' ? window : {});
    let on = enabled !== false;
    let ctx = null;

    function audio() {
      if (ctx) return ctx;
      const AC = w.AudioContext || w.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { ctx = null; }
      return ctx;
    }

    // Preglednik dopušta zvuk tek nakon radnje korisnika.
    function unlock() {
      const a = audio();
      if (a && a.state === 'suspended' && a.resume) a.resume().catch(() => {});
    }
    if (w.addEventListener) {
      ['pointerdown', 'keydown'].forEach(ev => w.addEventListener(ev, unlock, { passive: true }));
    }

    function play(name) {
      if (!on) return false;
      const notes = SOUNDS[name];
      const a = audio();
      if (notes && a && a.state !== 'suspended') {
        const t0 = a.currentTime + 0.01;
        for (const [f, at, dur, vol, type] of notes) {
          const o = a.createOscillator(), g = a.createGain();
          o.type = type;
          o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t0 + at);
          g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
          o.connect(g).connect(a.destination);
          o.start(t0 + at);
          o.stop(t0 + at + dur + 0.02);
        }
      }
      const pattern = BUZZ[name];
      if (pattern && w.navigator && typeof w.navigator.vibrate === 'function') {
        try { w.navigator.vibrate(pattern); } catch (e) { /* neki preglednici ne dopuštaju */ }
      }
      return true;
    }

    return {
      play,
      unlock,
      isOn: () => on,
      setOn(v) { on = !!v; if (on) unlock(); }
    };
  }

  return { SOUNDS, BUZZ, create };
});
