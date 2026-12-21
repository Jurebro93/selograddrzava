/*
 * Slovo dana: isto slovo i iste kategorije za sve igrače tog dana, jedan pokušaj.
 * Slovo i kategorije računaju se iz datuma, pa ih svaki uređaj dobije isto bez poslužitelja.
 * Bodovanje: točna riječ 10, riječ koju je prihvatio sudac 5, a kad su sva polja točna,
 * bonus za brzinu (1 bod za svake 3 preostale sekunde).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Izazov = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SECONDS = 90;
  const CATS = 6;
  const FIXED = ['grad', 'drzava'];
  const DAY_MS = 24 * 60 * 60 * 1000;

  const pad = n => String(n).padStart(2, '0');

  /** Današnji dan na uređaju: "2026-12-21". */
  function dayKey(date) {
    const d = date || new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function parseDay(key) {
    const [y, m, d] = String(key).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }
  function fmtDay(ms) {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const prevDay = key => fmtDay(parseDay(key) - DAY_MS);

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Izazov za dan.
   * @param {string} day  "YYYY-MM-DD"
   * @param {string[]} categories  sve kategorije, redom kako se prikazuju
   * @param {string[]} letters  slova koja dolaze u obzir
   * @param {(cat: string, letter: string) => number} countFor  broj riječi u rječniku
   */
  function daily(day, categories, letters, countFor) {
    const r = rng(hash('gds-slovo-dana:' + day));
    for (let attempt = 0; attempt < 60; attempt++) {
      const letter = letters[Math.floor(r() * letters.length)];
      const ok = categories.filter(k => countFor(k, letter) >= 3);
      if (ok.length < CATS) continue;
      const fixed = FIXED.filter(k => ok.includes(k));
      const pool = ok.filter(k => !fixed.includes(k));
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      const chosen = new Set(fixed.concat(pool.slice(0, CATS - fixed.length)));
      return { day, letter, categories: categories.filter(k => chosen.has(k)), seconds: SECONDS };
    }
    return null;
  }

  /** Bodovi pokušaja. cells: { kategorija: rezultat provjere (status, verdict) }. */
  function score(cells, cats, msUsed, seconds) {
    const limit = (seconds || SECONDS) * 1000;
    const per = {};
    let base = 0;
    for (const k of cats) {
      const c = cells[k] || {};
      const p = c.status === 'valid' ? 10 : c.status === 'unknown' && c.verdict === 'accepted' ? 5 : 0;
      per[k] = p;
      base += p;
    }
    const allValid = cats.length > 0 && cats.every(k => per[k] === 10);
    const bonus = allValid ? Math.ceil(Math.max(0, limit - Math.min(msUsed, limit)) / 3000) : 0;
    return { per, base, bonus, total: base + bonus };
  }

  /** Dana zaredom do danas (ili do jučer, ako danas još nije odigrano). */
  function streak(days, today) {
    const set = new Set(days || []);
    let d = set.has(today) ? today : prevDay(today);
    let n = 0;
    while (set.has(d)) { n++; d = prevDay(d); }
    return n;
  }

  /** Najdulji niz dana zaredom. */
  function bestStreak(days) {
    const sorted = [...new Set(days || [])].sort();
    let best = 0, run = 0, prev = null;
    for (const d of sorted) {
      run = prev && prevDay(d) === prev ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
    }
    return best;
  }

  return { SECONDS, CATS, dayKey, prevDay, hash, rng, daily, score, streak, bestStreak };
});
