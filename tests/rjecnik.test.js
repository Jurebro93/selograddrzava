// Prošireni rječnik: riječi koje su igrači tražili moraju proći provjeru.
const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/pravila.js');
const R = require('../js/rjecnik.js');
const EXTRA = require('../js/rjecnik-prosireni.js');

const index = P.extendIndex(P.buildIndex(R.WORDS), EXTRA);

test('prošireni rječnik: Cavtat je grad, ciklama biljka, i bez kvačica', () => {
  assert.equal(P.checkAnswer('Cavtat', 'grad', 'C', index).status, 'valid');
  assert.equal(P.checkAnswer('ciklama', 'biljka', 'C', index).status, 'valid');
  assert.equal(P.checkAnswer('Skradin', 'grad', 'S', index).status, 'valid');
  assert.equal(P.checkAnswer('Velebit', 'planina', 'V', index).status, 'valid');
  assert.equal(P.checkAnswer('Pazincica', 'rijeka', 'P', index).status, 'valid');
  assert.equal(P.checkAnswer('Kopriva', 'biljka', 'K', index).status, 'valid');
});

test('prošireni rječnik: dodatne riječi nisu prijedlozi računalu', () => {
  const plain = P.buildIndex(R.WORDS);
  assert.deepEqual(P.candidates(index, 'grad', 'C'), P.candidates(plain, 'grad', 'C'));
  // glavni nazivi iz osnovnog rječnika ostaju glavni
  const zg = index.grad.get(P.normalize('Zagreb'));
  assert.ok(zg && zg.main);
});

test('prošireni rječnik: svaka kategorija postoji i nema praznih riječi', () => {
  for (const [cat, list] of Object.entries(EXTRA)) {
    assert.ok(index[cat], 'nepoznata kategorija ' + cat);
    assert.ok(list.every(w => typeof w === 'string' && w.trim().length >= 2), cat);
  }
  assert.ok(EXTRA.selo.length > 3000 && EXTRA.grad.length > 1000);
});
