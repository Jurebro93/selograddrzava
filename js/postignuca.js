/*
 * Postignuća i otok koji raste. Sve se računa iz zapisa igara (i nekoliko
 * brojača s uređaja: kviz, vježba, slovo dana), pa se može računati i unatrag.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Postignuca = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Razine mjesta na otoku: broj različitih točnih riječi u kategoriji.
  const LEVELS = [5, 15, 40];

  /** Različite točne riječi igrača po kategoriji: { kategorija: Set(riječi) }. */
  function distinctWords(playerId, games) {
    const out = {};
    for (const g of games || []) {
      for (const r of g.rounds || []) {
        const mine = r.cells && r.cells[playerId];
        if (!mine) continue;
        for (const [cat, cell] of Object.entries(mine)) {
          const ok = cell && (cell.status === 'valid' || (cell.status === 'unknown' && cell.verdict === 'accepted'));
          if (!ok) continue;
          const w = cell.canonical || cell.text;
          if (!w) continue;
          (out[cat] = out[cat] || new Set()).add(w);
        }
      }
    }
    return out;
  }

  function levelOf(n) {
    let l = 0;
    for (const t of LEVELS) if (n >= t) l++;
    return l;
  }

  /** Razina svakog mjesta na otoku (0–3) i ukupna razina otoka. */
  function island(playerId, games) {
    const words = distinctWords(playerId, games);
    const levels = {}, counts = {};
    let total = 0;
    for (const [cat, set] of Object.entries(words)) {
      counts[cat] = set.size;
      levels[cat] = levelOf(set.size);
      total += levels[cat];
    }
    return { levels, counts, total };
  }

  /** Brojači koji se lako računaju iz igara. */
  function tally(playerId, games) {
    const t = { games: 0, wins: 0, bestStreak: 0, stops: 0, only: 0, bigGame: 0, letters: new Set(), fastFull: 0, perfect: 0, learned: new Set() };
    let streak = 0;
    const sorted = (games || []).slice().sort((a, b) => String(a.playedAt).localeCompare(String(b.playedAt)));
    for (const g of sorted) {
      if (!g.players || !g.players.some(p => p.id === playerId)) continue;
      t.games++;
      if (g.players.length >= 4) t.bigGame++;
      if (g.winner === playerId) { t.wins++; streak++; t.bestStreak = Math.max(t.bestStreak, streak); } else streak = 0;
      for (const k of (g.learned && g.learned[playerId]) || []) t.learned.add(k);
      for (const r of g.rounds || []) {
        const mine = r.cells && r.cells[playerId];
        if (!mine) continue;
        t.letters.add(r.letter);
        if (r.stopBy === playerId) t.stops++;
        const cells = Object.values(mine);
        t.only += cells.filter(c => c.points === 15).length;
        const allValid = cells.length >= 3 && cells.every(c => c.status === 'valid' || c.verdict === 'accepted');
        if (allValid && r.timeMs && r.timeMs[playerId] != null && r.timeMs[playerId] <= 30000) t.fastFull++;
        if (allValid && cells.length >= 5 && cells.every(c => (c.points || 0) >= 10)) t.perfect++;
      }
    }
    return t;
  }

  const LIST = [
    { id: 'prva', icon: '🎲', title: 'Prva igra', desc: 'Odigraj prvu igru do kraja.', need: 1, have: (t) => t.games },
    { id: 'pobjeda', icon: '🏆', title: 'Prva pobjeda', desc: 'Pobijedi u jednoj igri.', need: 1, have: (t) => t.wins },
    { id: 'niz3', icon: '🔥', title: 'Tri zaredom', desc: 'Pobijedi u tri igre zaredom.', need: 3, have: (t) => t.bestStreak },
    { id: 'igara10', icon: '📒', title: 'Stalni igrač', desc: 'Odigraj 10 igara.', need: 10, have: (t) => t.games },
    { id: 'igara50', icon: '📚', title: 'Veteran', desc: 'Odigraj 50 igara.', need: 50, have: (t) => t.games },
    { id: 'munja', icon: '⚡', title: 'Munja', desc: 'Sva polja točno za najviše 30 sekundi.', need: 1, have: (t) => t.fastFull },
    { id: 'savrseno', icon: '💎', title: 'Savršena runda', desc: 'Runda s barem 5 kategorija u kojoj svako polje donosi 10 ili 15 bodova.', need: 1, have: (t) => t.perfect },
    { id: 'jedini', icon: '🐺', title: 'Usamljeni vuk', desc: 'Skupi 25 puta po 15 bodova: točna riječ u kategoriji u kojoj nitko drugi nema točnu riječ.', need: 25, have: (t) => t.only },
    { id: 'stop', icon: '🛑', title: 'Glasni STOP', desc: 'Prvi vikni STOP u 20 rundi.', need: 20, have: (t) => t.stops },
    { id: 'abeceda', icon: '🔤', title: 'Abeceda', desc: 'Igraj runde s 20 različitih slova.', need: 20, have: (t) => t.letters.size },
    { id: 'drustvo', icon: '🎉', title: 'Društvo za stolom', desc: 'Odigraj igru s barem 4 igrača.', need: 1, have: (t) => t.bigGame },
    { id: 'kartograf', icon: '🗺️', title: 'Kartograf', desc: 'Točno napiši 50 različitih država.', need: 50, have: (t, w) => (w.drzava ? w.drzava.size : 0) },
    { id: 'putnik', icon: '🏙️', title: 'Putnik', desc: 'Točno napiši 50 različitih gradova.', need: 50, have: (t, w) => (w.grad ? w.grad.size : 0) },
    { id: 'zoolog', icon: '🦊', title: 'Zoolog', desc: 'Točno napiši 40 različitih životinja.', need: 40, have: (t, w) => (w.zivotinja ? w.zivotinja.size : 0) },
    { id: 'otok', icon: '🏝️', title: 'Otok raste', desc: 'Skupi 10 zvjezdica na otoku.', need: 10, have: (t, w, x) => x.island },
    { id: 'ucenik', icon: '🎓', title: 'Učenik', desc: 'Nauči kroz igru 10 riječi.', need: 10, have: (t) => t.learned.size },
    { id: 'kviz', icon: '❓', title: 'Znalac', desc: 'Točno odgovori na 50 pitanja u kvizu.', need: 50, have: (t, w, x) => x.quizOk },
    { id: 'vjezba', icon: '🎯', title: 'U metu', desc: 'Vježba bez greške: 8 od 8.', need: 8, have: (t, w, x) => x.practiceBest },
    { id: 'dan7', icon: '📅', title: 'Tjedan slova', desc: 'Igraj slovo dana 7 dana zaredom.', need: 7, have: (t, w, x) => x.dailyStreak }
  ];

  /**
   * Sva postignuća s napretkom.
   * extra: { quizOk, practiceBest, dailyStreak }
   */
  function compute(playerId, games, extra) {
    const t = tally(playerId, games);
    const w = distinctWords(playerId, games);
    const x = Object.assign({ quizOk: 0, practiceBest: 0, dailyStreak: 0 }, extra || {});
    x.island = island(playerId, games).total;
    return LIST.map(a => {
      const have = Math.min(a.need, a.have(t, w, x) || 0);
      return { id: a.id, icon: a.icon, title: a.title, desc: a.desc, need: a.need, have, done: have >= a.need };
    });
  }

  /** Postignuća koja su sada ispunjena, a nisu bila zapisana. */
  function newlyDone(list, unlocked) {
    return list.filter(a => a.done && !(unlocked && unlocked[a.id]));
  }

  return { LEVELS, LIST, distinctWords, levelOf, island, tally, compute, newlyDone };
});
