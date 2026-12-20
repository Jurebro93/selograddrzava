/*
 * Statistika igrača.
 * Igra u pozadini sprema svaki završeni meč (sva slova, odgovore, bodove,
 * vrijeme i tko je viknuo STOP). Statistika se uvijek izračunava iz tih
 * zapisa, pa se nova mjerenja mogu dodati i za već odigrane igre.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Statistika = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function isValid(cell) {
    return !!cell && (cell.status === 'valid' || (cell.status === 'unknown' && cell.verdict === 'accepted'));
  }

  function emptyStats() {
    return {
      games: 0, wins: 0, draws: 0, losses: 0, winRate: 0,
      rounds: 0, points: 0, avgRound: 0, avgGame: 0,
      bestGame: null, bestRound: null,
      streak: 0, bestStreak: 0,
      stops: 0, avgTimeSec: null,
      answers: 0, filled: 0, valid: 0, fillRate: 0, validRate: 0,
      disputesAccepted: 0, disputesRejected: 0,
      categories: {}, letters: {}, bestCategory: null, worstCategory: null, fastestCategory: null, slowestCategory: null,
      bestLetter: null, worstLetter: null,
      topWords: [], distinctWords: 0, longestWord: '',
      opponents: [], recent: []
    };
  }

  /**
   * @param {string} playerId  npr. "u:ana"
   * @param {Array} games      zapisi igara iz pohrane
   */
  function computeStats(playerId, games) {
    const s = emptyStats();
    const mine = games
      .filter(g => g.players.some(p => p.id === playerId))
      .sort((a, b) => String(a.playedAt).localeCompare(String(b.playedAt)));
    if (!mine.length) return s;

    const words = new Map();
    const opponents = new Map();
    let timeTotal = 0, timeCount = 0;

    for (const g of mine) {
      const opp = g.players.find(p => p.id !== playerId) || { id: '?', name: '?' };
      const my = g.totals[playerId] || 0;
      const theirs = g.totals[opp.id] || 0;
      const result = g.winner == null ? 'draw' : (g.winner === playerId ? 'win' : 'loss');

      s.games++;
      if (result === 'win') { s.wins++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); }
      else { s.streak = 0; if (result === 'draw') s.draws++; else s.losses++; }

      if (!s.bestGame || my > s.bestGame.points) s.bestGame = { points: my, playedAt: g.playedAt, opponent: opp.name };

      const o = opponents.get(opp.id) || { id: opp.id, name: opp.name, games: 0, wins: 0, draws: 0, losses: 0 };
      o.name = opp.name;
      o.games++;
      o[result === 'win' ? 'wins' : result === 'draw' ? 'draws' : 'losses']++;
      opponents.set(opp.id, o);

      s.recent.push({ id: g.id, playedAt: g.playedAt, opponent: opp.name, my, theirs, result, rounds: g.rounds.length });

      for (const r of g.rounds) {
        const pts = (r.totals && r.totals[playerId]) || 0;
        s.rounds++;
        s.points += pts;
        if (!s.bestRound || pts > s.bestRound.points) s.bestRound = { points: pts, letter: r.letter };
        if ((r.stops || [r.stopBy]).includes(playerId)) s.stops++;
        if (r.timeMs && typeof r.timeMs[playerId] === 'number') { timeTotal += r.timeMs[playerId]; timeCount++; }

        const L = s.letters[r.letter] || { letter: r.letter, rounds: 0, points: 0, avg: 0 };
        L.rounds++;
        L.points += pts;
        s.letters[r.letter] = L;

        const cells = (r.cells && r.cells[playerId]) || {};
        for (const cat of g.categories) {
          const cell = cells[cat] || { text: '', status: 'empty', points: 0 };
          const c = s.categories[cat] || { key: cat, played: 0, filled: 0, valid: 0, only: 0, unique: 0, same: 0, points: 0, avg: 0, findMs: 0, finds: 0, avgFindSec: null };
          c.played++;
          s.answers++;
          // Koliko je trebalo da igrač pronađe riječ (od otkrivanja slova).
          const found = r.fillMs && r.fillMs[playerId] && r.fillMs[playerId][cat];
          if (typeof found === 'number' && cell.text) { c.findMs += found; c.finds++; }
          if (cell.text) { c.filled++; s.filled++; }
          const ok = isValid(cell);
          if (ok) {
            c.valid++;
            s.valid++;
            const word = cell.canonical || cell.text;
            const key = cat + '|' + (cell.group || word.toLowerCase());
            const w = words.get(key) || { word, category: cat, count: 0 };
            w.count++;
            words.set(key, w);
            if (word.length > s.longestWord.length) s.longestWord = word;
          }
          if (cell.points === 15) c.only++;
          else if (cell.points === 10) c.unique++;
          else if (cell.points === 5) c.same++;
          c.points += cell.points || 0;
          if (cell.status === 'unknown') {
            if (cell.verdict === 'accepted') s.disputesAccepted++;
            if (cell.verdict === 'rejected') s.disputesRejected++;
          }
          s.categories[cat] = c;
        }
      }
    }

    const round1 = x => Math.round(x * 10) / 10;
    s.winRate = Math.round((s.wins / s.games) * 100);
    s.avgRound = s.rounds ? round1(s.points / s.rounds) : 0;
    s.avgGame = round1(mine.reduce((sum, g) => sum + (g.totals[playerId] || 0), 0) / s.games);
    s.avgTimeSec = timeCount ? round1(timeTotal / timeCount / 1000) : null;
    s.fillRate = s.answers ? Math.round((s.filled / s.answers) * 100) : 0;
    s.validRate = s.answers ? Math.round((s.valid / s.answers) * 100) : 0;

    const cats = Object.values(s.categories);
    cats.forEach(c => {
      c.avg = round1(c.points / c.played);
      c.avgFindSec = c.finds ? round1(c.findMs / c.finds / 1000) : null;
    });
    const timed = cats.filter(c => c.avgFindSec != null).sort((a, b) => a.avgFindSec - b.avgFindSec);
    s.fastestCategory = timed.length ? timed[0].key : null;
    s.slowestCategory = timed.length ? timed[timed.length - 1].key : null;
    const rankedCats = cats.slice().sort((a, b) => b.avg - a.avg);
    if (rankedCats.length) {
      s.bestCategory = rankedCats[0].key;
      s.worstCategory = rankedCats[rankedCats.length - 1].key;
    }

    const letters = Object.values(s.letters);
    letters.forEach(l => { l.avg = round1(l.points / l.rounds); });
    const rankedLetters = letters.slice().sort((a, b) => b.avg - a.avg);
    if (rankedLetters.length) {
      s.bestLetter = rankedLetters[0].letter;
      s.worstLetter = rankedLetters[rankedLetters.length - 1].letter;
    }

    s.distinctWords = words.size;
    s.topWords = Array.from(words.values())
      .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, 'hr'))
      .slice(0, 6);
    s.opponents = Array.from(opponents.values()).sort((a, b) => b.games - a.games);
    s.recent = s.recent.reverse().slice(0, 8);
    return s;
  }

  return { computeStats };
});
