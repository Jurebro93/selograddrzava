const test = require('node:test');
const assert = require('node:assert/strict');
const AT = require('../js/atlas.js');
const W = require('../js/svijet.js');
const P = require('../js/pravila.js');
const R = require('../js/rjecnik.js');

const index = P.buildIndex(R.WORDS);
const groupOf = w => { const e = index.drzava.get(P.normalize(w)); return e ? e.group : P.normalize(w); };
const codes = AT.codeIndex(W, P.normalize);

test('svaka država iz rječnika ima mjesto na karti i obrnuto', () => {
  const mains = [...index.drzava.values()].filter(e => e.main).map(e => e.canonical);
  const missing = mains.filter(n => !codes[P.normalize(n)]);
  assert.deepEqual(missing, []);
  for (const c of W.COUNTRIES) {
    assert.ok(index.drzava.has(P.normalize(c.name)), `${c.name} nije u rječniku`);
    assert.ok(c.d || c.dot, `${c.name} nema oblik ni točku`);
    assert.ok(W.CONTINENTS[c.cont], c.name);
  }
  assert.equal(new Set(W.COUNTRIES.map(c => c.code)).size, W.COUNTRIES.length);
  // Male države su točke, velike oblici.
  const by = Object.fromEntries(W.COUNTRIES.map(c => [c.name, c]));
  assert.ok(by.Malta.dot && !by.Malta.d);
  assert.ok(by.Hrvatska.d);
  for (const v of Object.values(W.VIEWS)) assert.ok(v[2] > 0 && v[3] > 0 && v[2] <= W.W);
});

test('drugi nazivi boje istu državu, a brojanje ide po državi', () => {
  const done = AT.written(['BiH', 'Bosna', 'Bosna i Hercegovina', 'Engleska', 'Velika Britanija', 'SAD', 'Amerika', 'Nepostojija'], groupOf, codes);
  assert.equal(done['070'], 3);
  assert.equal(done['826'], 2);
  assert.equal(done['840'], 2);
  assert.equal(Object.keys(done).length, 3);
  const pr = AT.progress(W, done);
  assert.equal(pr.done, 3);
  assert.equal(pr.total, W.COUNTRIES.length);
  assert.deepEqual(pr.by.E, { done: 2, total: W.COUNTRIES.filter(c => c.cont === 'E').length });
  assert.equal(pr.by.S.done, 1);
});
