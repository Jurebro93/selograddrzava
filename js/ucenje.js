/*
 * Učenje kroz igru: pitanja iz zanimljivosti, ponavljanje s razmakom i "Šapni mi".
 * Čiste funkcije (bez DOM-a), pa se mogu testirati.
 *
 * Ponavljanje s razmakom (Leitnerove kutije):
 * - riječ koju je igrač vidio nakon runde ili u bazi postaje pitanje nakon 12 sati;
 * - točan odgovor seli je u sljedeću kutiju (1, 3, 7, 16, pa 35 dana do idućeg pitanja);
 * - pogrešan je vraća na početak, a pitanje se vraća za 10 minuta.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Ucenje = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const FIRST_WAIT = 12 * HOUR;
  const WAIT = [10 * MIN, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];
  const KNOWN_BOX = 3;     // od ove kutije riječ se računa kao "znam"
  const HINT_MAX_POINTS = 5;

  const ASK = {
    grad: 'Koji grad?', drzava: 'Koja država?', selo: 'Koje mjesto?', rijeka: 'Koja rijeka?', planina: 'Koja planina?',
    zivotinja: 'Koja životinja?', biljka: 'Koja biljka?', stvar: 'Koja stvar?', musko: 'Koje muško ime?',
    zensko: 'Koje žensko ime?', prezime: 'Koje prezime?', hrana: 'Koja hrana?', zanimanje: 'Koje zanimanje?',
    sport: 'Koji sport?', boja: 'Koja boja?', tijelo: 'Koji dio tijela?', auto: 'Koja marka automobila?'
  };

  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  }

  function shuffle(list, rnd) {
    const a = list.slice();
    const r = rnd || Math.random;
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /** Korijeni riječi koje treba sakriti u tragu (i padeži: Kanada → "u Kanadi"). */
  function stems(word) {
    const parts = String(word).split(/[\s-]+/).filter(Boolean);
    return parts
      .filter(t => parts.length === 1 || t.length >= 4)
      .map(t => {
        const f = fold(t);
        return f.length > 4 ? f.replace(/[aeiou]$/, '') : f;
      });
  }

  /** Zanimljivost bez same riječi: "Glavni grad je ___." */
  function mask(text, word) {
    const st = stems(word);
    return String(text).replace(/[\p{L}\p{M}]+/gu, tok => (st.some(s => fold(tok).startsWith(s)) ? '___' : tok));
  }

  /**
   * Pitanje s četiri ponuđena odgovora.
   * @param {string} key  "kategorija|riječ"
   * @param {string} fact  zanimljivost o riječi
   * @param {string[]} words  sve riječi te kategorije (za krive odgovore)
   */
  function makeQuestion(key, fact, words, rnd) {
    const i = key.indexOf('|');
    const cat = key.slice(0, i), word = key.slice(i + 1);
    const first = fold(word)[0];
    const others = shuffle(words.filter(w => fold(w) !== fold(word)), rnd);
    const same = others.filter(w => fold(w)[0] === first).slice(0, 2);
    const pick = same.concat(others.filter(w => !same.includes(w))).slice(0, 3);
    return {
      key, cat, word,
      ask: ASK[cat] || 'Koja riječ?',
      clue: mask(fact, word),
      fact,
      options: shuffle([word].concat(pick), rnd)
    };
  }

  // ---------- Ponavljanje s razmakom ----------
  function entry(state, key, seenAt) {
    return state[key] || { b: 0, due: (seenAt || 0) + FIRST_WAIT };
  }

  /** Ključevi koji su na redu za pitanje, najstariji prvi. */
  function dueKeys(state, seen, hasFact, now) {
    const keys = new Set(Object.keys(seen || {}).concat(Object.keys(state || {})));
    return [...keys]
      .filter(k => hasFact(k))
      .map(k => ({ k, e: entry(state || {}, k, (seen || {})[k]) }))
      .filter(x => x.e.due <= now)
      .sort((a, b) => a.e.due - b.e.due)
      .map(x => x.k);
  }

  /** Zapiši odgovor; vraća novo stanje te riječi. */
  function answer(state, key, correct, now, seenAt) {
    const e = entry(state, key, seenAt == null ? now : seenAt);
    const b = correct ? Math.min(e.b + 1, WAIT.length - 1) : 0;
    state[key] = { b, due: now + WAIT[correct ? b : 0] };
    return state[key];
  }

  /** Koliko je riječi u "znam" kutijama i koliko ih je ukupno u ponavljanju. */
  function progress(state) {
    const all = Object.values(state || {});
    return { known: all.filter(e => e.b >= KNOWN_BOX).length, total: all.length };
  }

  /** Kad je sljedeće pitanje (ms), ili null ako nema ničega. */
  function nextDue(state, seen, hasFact) {
    const keys = new Set(Object.keys(seen || {}).concat(Object.keys(state || {})));
    let best = null;
    for (const k of keys) {
      if (!hasFact(k)) continue;
      const d = entry(state || {}, k, (seen || {})[k]).due;
      if (best == null || d < best) best = d;
    }
    return best;
  }

  // ---------- Šapni mi ----------
  /**
   * Trag za polje: početak riječi i zanimljivost bez same riječi.
   * Prednost imaju riječi sa zanimljivošću.
   */
  function hint(cat, letter, candidates, factFor, rnd) {
    if (!candidates.length) return null;
    const mixed = shuffle(candidates, rnd);
    const word = mixed.find(w => factFor(cat, w)) || mixed[0];
    const fact = factFor(cat, word);
    const prefix = word.slice(0, String(letter).length + 1);
    return { word, prefix, clue: fact ? mask(fact, word) : null };
  }

  /** Polje uz koje je igrač tražio trag donosi najviše 5 bodova. Vraća nove zbrojeve. */
  function capHinted(cells, ids, cats, max) {
    const cap = max == null ? HINT_MAX_POINTS : max;
    const totals = {};
    for (const id of ids) {
      totals[id] = 0;
      for (const k of cats) {
        const c = cells[id] && cells[id][k];
        if (!c) continue;
        if (c.hinted && (c.points || 0) > cap) c.points = cap;
        totals[id] += c.points || 0;
      }
    }
    return totals;
  }

  return {
    FIRST_WAIT, WAIT, KNOWN_BOX, HINT_MAX_POINTS, ASK,
    fold, shuffle, stems, mask, makeQuestion, dueKeys, answer, progress, nextDue, hint, capHinted
  };
});
