const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../js/izazov.js');
const P = require('../js/pravila.js');
const R = require('../js/rjecnik.js');

const index = P.buildIndex(R.WORDS);
const cats = R.CATEGORIES.map(c => c.key);
const count = (k, l) => P.candidates(index, k, l).length;

test('slovo dana je isto na svakom uređaju i mijenja se iz dana u dan', () => {
  const a = I.daily('2026-12-21', cats, P.STANDARD_LETTERS, count);
  const b = I.daily('2026-12-21', cats, P.STANDARD_LETTERS, count);
  assert.deepEqual(a, b);
  assert.equal(a.categories.length, I.CATS);
  assert.equal(a.seconds, 90);
  assert.ok(P.STANDARD_LETTERS.includes(a.letter));
  // Grad i Država su uvijek tu kad za to slovo ima riječi; redoslijed prati popis kategorija.
  assert.deepEqual(a.categories, cats.filter(k => a.categories.includes(k)));
  const letters = new Set();
  for (let d = 1; d <= 28; d++) {
    const x = I.daily(`2027-02-${String(d).padStart(2, '0')}`, cats, P.STANDARD_LETTERS, count);
    letters.add(x.letter);
    for (const k of x.categories) assert.ok(count(k, x.letter) >= 3, `${x.day} ${k} ${x.letter}`);
    if (count('grad', x.letter) >= 3) assert.ok(x.categories.includes('grad'));
  }
  assert.ok(letters.size >= 8, `premalo različitih slova: ${[...letters]}`);
});

test('bodovanje slova dana: 10 za točno, 5 za prihvaćeno, bonus samo kad je sve točno', () => {
  const ks = ['grad', 'drzava', 'rijeka'];
  const all = { grad: { status: 'valid' }, drzava: { status: 'valid' }, rijeka: { status: 'valid' } };
  assert.deepEqual(I.score(all, ks, 30000, 90), { per: { grad: 10, drzava: 10, rijeka: 10 }, base: 30, bonus: 20, total: 50 });
  assert.equal(I.score(all, ks, 90000, 90).bonus, 0);
  assert.equal(I.score(all, ks, 120000, 90).bonus, 0);
  const mixed = { grad: { status: 'valid' }, drzava: { status: 'unknown', verdict: 'accepted' }, rijeka: { status: 'unknown', verdict: 'rejected' } };
  assert.deepEqual(I.score(mixed, ks, 10000, 90), { per: { grad: 10, drzava: 5, rijeka: 0 }, base: 15, bonus: 0, total: 15 });
  assert.equal(I.score({}, ks, 0, 90).total, 0);
});

test('niz dana: računa se do danas ili do jučer, a najdulji niz preko prijelaza mjeseca', () => {
  const days = ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-03', '2026-12-04'];
  assert.equal(I.streak(days, '2026-12-04'), 2);
  assert.equal(I.streak(days, '2026-12-05'), 2);
  assert.equal(I.streak(days, '2026-12-06'), 0);
  assert.equal(I.bestStreak(days), 3);
  assert.equal(I.bestStreak([]), 0);
  assert.equal(I.prevDay('2027-01-01'), '2026-12-31');
  assert.equal(I.prevDay('2028-03-01'), '2028-02-29');
  assert.equal(I.dayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
