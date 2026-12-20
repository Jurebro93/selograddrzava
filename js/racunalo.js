/*
 * Računalni protivnik.
 * Na početku runde unaprijed "smisli" odgovore iz rječnika i vrijeme
 * kad će završiti. STOP smije viknuti samo ako je popunio sva polja –
 * isto pravilo kao za ljude.
 */
(function (root, factory) {
  const api = factory(root.Pravila || (typeof require === 'function' ? require('./pravila.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Racunalo = api;
})(typeof self !== 'undefined' ? self : this, function (Pravila) {
  'use strict';

  const LEVELS = {
    lagano: { label: 'Lagano', fill: 0.55, top: 3, finish: [0.8, 1.05], rare: false },
    srednje: { label: 'Srednje', fill: 0.78, top: 8, finish: [0.55, 0.9], rare: false },
    tesko: { label: 'Teško', fill: 0.93, top: Infinity, finish: [0.38, 0.65], rare: true }
  };

  function pick(list, level, rng) {
    if (level.rare) {
      // Teško: radije manje poznate riječi (veća šansa za 10 bodova).
      const i = Math.floor(Math.pow(rng(), 0.6) * list.length);
      return list[Math.min(i, list.length - 1)];
    }
    const top = list.slice(0, Math.min(level.top, list.length));
    return top[Math.floor(rng() * top.length)];
  }

  /**
   * @returns {{answers:Object, schedule:Array<{cat:string, atMs:number}>, finishMs:number, complete:boolean}}
   */
  function planRound(levelKey, letter, categories, index, limitMs, rng) {
    const random = rng || Math.random;
    const level = LEVELS[levelKey] || LEVELS.srednje;
    const answers = {};
    for (const cat of categories) {
      const list = Pravila.candidates(index, cat, letter);
      if (!list.length) continue;
      const chance = level.fill * (list.length >= 4 ? 1 : 0.75);
      if (random() < chance) answers[cat] = pick(list, level, random);
    }
    const [lo, hi] = level.finish;
    const finishMs = Math.round(limitMs * (lo + random() * (hi - lo)));
    const filled = Object.keys(answers);
    const schedule = filled
      .map(cat => ({ cat, atMs: Math.round(finishMs * (0.15 + random() * 0.85)) }))
      .sort((a, b) => a.atMs - b.atMs);
    return { answers, schedule, finishMs, complete: filled.length === categories.length };
  }

  /** Sudac u igri protiv računala kad AI provjera nije dostupna. */
  function judge(text) {
    return Pravila.isPlausible(text) ? 'accepted' : 'rejected';
  }

  return { LEVELS, planRound, judge };
});
