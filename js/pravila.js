/*
 * Pravila igre Grad – Država – Selo.
 * Čiste funkcije bez DOM-a: slova, normalizacija, provjera riječi i bodovanje.
 * Radi u pregledniku (window.Pravila) i u Nodeu (require) zbog testova.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Pravila = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Hrvatska abeceda bez slova koja se u igri gotovo ne pojavljuju.
  const STANDARD_LETTERS = ['A', 'B', 'C', 'Č', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L',
    'M', 'N', 'O', 'P', 'R', 'S', 'Š', 'T', 'U', 'V', 'Z', 'Ž'];
  // "Teška" slova – uključuju se po želji.
  const HARD_LETTERS = ['Ć', 'Dž', 'Đ', 'Lj', 'Nj'];
  const DIGRAPHS = { 'dž': 'Dž', 'lj': 'Lj', 'nj': 'Nj' };

  const POINTS = { NONE: 0, SAME: 5, UNIQUE: 10, ONLY: 15 };

  /** Uredan prikaz: bez viška razmaka. */
  function clean(text) {
    return String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  }

  /** Ključ za usporedbu: mala slova, bez dijakritika, razmaka i interpunkcije. */
  function normalize(text) {
    return clean(text)
      .toLowerCase()
      .replace(/đ/g, 'dj')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  /** Prvo slovo prema hrvatskoj abecedi (Dž, Lj i Nj su jedno slovo). */
  function firstLetter(word) {
    const w = clean(word);
    if (!w) return '';
    const lower = w.toLowerCase();
    const two = lower.slice(0, 2);
    if (DIGRAPHS[two]) return DIGRAPHS[two];
    return lower.charAt(0).toUpperCase();
  }

  function letterMatches(word, letter) {
    return firstLetter(word) === letter;
  }

  /** Slovo se poklapa kad se zanemare kvačice (npr. "Cokolada" za Č). */
  function looseLetterMatch(word, letter) {
    return normalize(word).startsWith(normalize(letter));
  }

  /**
   * Gradi indeks rječnika: { kategorija: Map(ključ -> { canonical, group }) }.
   * Unos "Sjedinjene Američke Države|SAD|Amerika" znači: glavni naziv + zamjene.
   * Sve zamjene pripadaju istoj grupi, pa se "SAD" i puni naziv računaju kao ista riječ.
   */
  function buildIndex(words) {
    const index = {};
    for (const cat of Object.keys(words)) {
      const map = new Map();
      const list = Array.isArray(words[cat]) ? words[cat] : String(words[cat]).split(',');
      for (const raw of list) {
        const forms = raw.split('|').map(clean).filter(Boolean);
        if (!forms.length) continue;
        const group = normalize(forms[0]);
        forms.forEach((form, i) => {
          const key = normalize(form);
          if (!map.has(key)) map.set(key, { canonical: form, group, main: i === 0 });
        });
      }
      index[cat] = map;
    }
    return index;
  }

  /**
   * Dodaje prošireni rječnik: te riječi vrijede kao točne, ali nisu glavni nazivi
   * (ne nude se kao prijedlozi ni računalu, ne broje se u bazi odgovora).
   */
  function extendIndex(index, extra) {
    for (const cat of Object.keys(extra || {})) {
      const map = index[cat];
      if (!map) continue;
      for (const raw of extra[cat]) {
        const form = clean(raw);
        const key = normalize(form);
        if (key.length >= 2 && !map.has(key)) map.set(key, { canonical: form, group: key, main: false });
      }
    }
    return index;
  }

  /** Glavni nazivi u kategoriji koji počinju zadanim slovom, redom iz rječnika. */
  function candidates(index, category, letter) {
    const map = index[category];
    if (!map) return [];
    const out = [];
    for (const entry of map.values()) {
      if (entry.main && firstLetter(entry.canonical) === letter) out.push(entry.canonical);
    }
    return out;
  }

  /** Grubi filtar protiv besmislica ("kkkk", "xq"). Samoglasnik ili slogotvorno r. */
  function isPlausible(text) {
    const t = clean(text);
    const n = normalize(t);
    if (n.length < 2 || t.length > 40) return false;
    if (!/^[\p{L}][\p{L} .'\-]*$/u.test(t)) return false;
    if (!/[aeiour]/.test(n)) return false;
    if (/(.)\1\1/.test(n)) return false;
    return true;
  }

  /**
   * Provjera jednog odgovora.
   * status: 'empty' | 'invalid' | 'wrong-letter' | 'valid' | 'unknown'
   * 'unknown' = nije u rječniku – o njoj odlučuje AI sudac ili protivnik.
   */
  function checkAnswer(text, category, letter, index) {
    const value = clean(text);
    const key = normalize(value);
    if (!value) return { text: '', key: '', group: '', status: 'empty' };
    if (key.length < 2) return { text: value, key, group: key, status: 'invalid' };

    const entry = index[category] && index[category].get(key);
    if (entry) {
      const ok = firstLetter(entry.canonical) === letter;
      return {
        text: value, key, group: entry.group, canonical: entry.canonical,
        status: ok ? 'valid' : 'wrong-letter'
      };
    }

    if (!letterMatches(value, letter) && !looseLetterMatch(value, letter)) {
      return { text: value, key, group: key, status: 'wrong-letter' };
    }

    // Pomoć pri glasanju: je li riječ poznata u nekoj drugoj kategoriji?
    let hint = '';
    for (const other of Object.keys(index)) {
      if (other !== category && index[other].has(key)) { hint = other; break; }
    }
    return { text: value, key, group: key, status: 'unknown', hint };
  }

  /** Vrijedi li ćelija nakon presude (rječnik ili prihvaćena sporna riječ). */
  function isValidCell(cell) {
    if (!cell) return false;
    if (cell.status === 'valid') return true;
    return cell.status === 'unknown' && cell.verdict === 'accepted';
  }

  /**
   * Bodovanje jedne kategorije.
   * answers: [{ playerId, valid, group }]
   *  0  – prazno ili nevažeće
   *  5  – ista riječ kao barem jedan drugi igrač
   *  10 – jedinstvena riječ
   *  15 – jedini si u kategoriji upisao (važeću) riječ
   */
  function scoreCategory(answers) {
    const valid = answers.filter(a => a.valid);
    const out = {};
    for (const a of answers) {
      if (!a.valid) out[a.playerId] = POINTS.NONE;
      else if (valid.length === 1) out[a.playerId] = POINTS.ONLY;
      else if (valid.some(b => b !== a && b.group === a.group)) out[a.playerId] = POINTS.SAME;
      else out[a.playerId] = POINTS.UNIQUE;
    }
    return out;
  }

  /**
   * Boduje cijelu rundu i upisuje bodove u ćelije.
   * cells: { playerId: { kategorija: ćelija } }
   * Vraća { playerId: zbroj }.
   */
  function scoreRound(cells, playerIds, categories) {
    const totals = {};
    playerIds.forEach(id => { totals[id] = 0; });
    for (const cat of categories) {
      const answers = playerIds.map(id => {
        const cell = cells[id] && cells[id][cat];
        return { playerId: id, valid: isValidCell(cell), group: cell ? cell.group : '' };
      });
      const pts = scoreCategory(answers);
      for (const id of playerIds) {
        if (cells[id] && cells[id][cat]) cells[id][cat].points = pts[id];
        totals[id] += pts[id];
      }
    }
    return totals;
  }

  /** Izvlači slovo koje još nije bilo u ovoj igri. */
  function drawLetter(pool, used, rng) {
    const random = rng || Math.random;
    let free = pool.filter(l => !used.includes(l));
    if (!free.length) free = pool.slice();
    return free[Math.floor(random() * free.length)];
  }

  return {
    STANDARD_LETTERS, HARD_LETTERS, POINTS,
    clean, normalize, firstLetter, letterMatches, looseLetterMatch,
    buildIndex, extendIndex, candidates, isPlausible, checkAnswer, isValidCell,
    scoreCategory, scoreRound, drawLetter
  };
});
