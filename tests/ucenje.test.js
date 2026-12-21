const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../js/ucenje.js');
const P = require('../js/pravila.js');
const R = require('../js/rjecnik.js');
const C = require('../js/cinjenice.js');

const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

test('trag skriva samu riječ i njezine padeže', () => {
  assert.equal(U.mask('Kanada ima najdulju obalu. U Kanadi se govori i francuski.', 'Kanada'),
    '___ ima najdulju obalu. U ___ se govori i francuski.');
  assert.equal(U.mask('Na Rijeci Neretvi ...', 'Neretva'), 'Na Rijeci ___ ...');
  // Višedijelni nazivi: kratke riječi ("de") ostaju, duge se skrivaju.
  assert.equal(U.mask('Grad Rio de Janeiro', 'Rio de Janeiro'), 'Grad Rio de ___');
});

test('pitanje ima 4 različita odgovora, među njima točan, a trag ne otkriva riječ', () => {
  const index = P.buildIndex(R.WORDS);
  const words = [...index.drzava.values()].filter(e => e.main).map(e => e.canonical);
  const fact = C.factFor('drzava', 'Kanada');
  assert.ok(fact);
  const q = U.makeQuestion('drzava|Kanada', fact, words, seeded(7));
  assert.equal(q.word, 'Kanada');
  assert.equal(q.options.length, 4);
  assert.equal(new Set(q.options).size, 4);
  assert.ok(q.options.includes('Kanada'));
  assert.ok(!/kanad/i.test(q.clue), q.clue);
  assert.equal(q.ask, 'Koja država?');
});

test('ponavljanje s razmakom: prvo nakon 12 sati, točno produljuje, krivo vraća za 10 minuta', () => {
  const H = 3600e3, D = 24 * H;
  const seen = { 'grad|Zagreb': 0, 'grad|Bez': 0 };
  const hasFact = k => k !== 'grad|Bez';
  const state = {};
  assert.deepEqual(U.dueKeys(state, seen, hasFact, 11 * H), []);
  assert.deepEqual(U.dueKeys(state, seen, hasFact, 12 * H), ['grad|Zagreb']);
  assert.equal(U.nextDue(state, seen, hasFact), 12 * H);

  let now = 12 * H;
  U.answer(state, 'grad|Zagreb', true, now, 0);
  assert.deepEqual(state['grad|Zagreb'], { b: 1, due: now + D });
  now += D; U.answer(state, 'grad|Zagreb', true, now);
  assert.equal(state['grad|Zagreb'].due, now + 3 * D);
  now += 3 * D; U.answer(state, 'grad|Zagreb', true, now);
  assert.deepEqual(U.progress(state), { known: 1, total: 1 });
  U.answer(state, 'grad|Zagreb', false, now);
  assert.deepEqual(state['grad|Zagreb'], { b: 0, due: now + 10 * 60e3 });
  assert.deepEqual(U.progress(state), { known: 0, total: 1 });
  // Najviša kutija ostaje 35 dana.
  for (let i = 0; i < 10; i++) U.answer(state, 'grad|Zagreb', true, now);
  assert.equal(state['grad|Zagreb'].due, now + 35 * D);
});

test('Šapni mi daje početak riječi (i za dvoslovna slova) i trag bez riječi', () => {
  const factFor = (k, w) => (w === 'Džakarta' ? 'Glavni grad Indonezije; Džakarta tone.' : null);
  const h = U.hint('grad', 'Dž', ['Džakarta', 'Džuba'], factFor, seeded(3));
  assert.equal(h.word, 'Džakarta');
  assert.equal(h.prefix, 'Dža');
  assert.equal(h.clue, 'Glavni grad Indonezije; ___ tone.');
  assert.equal(U.hint('grad', 'X', [], factFor), null);
  const plain = U.hint('grad', 'B', ['Beč'], () => null);
  assert.deepEqual(plain, { word: 'Beč', prefix: 'Be', clue: null });
});

test('polje uz šapat donosi najviše 5 bodova', () => {
  const cells = {
    a: { grad: { points: 15, hinted: true }, drzava: { points: 10 } },
    b: { grad: { points: 5, hinted: true }, drzava: { points: 0 } }
  };
  assert.deepEqual(U.capHinted(cells, ['a', 'b'], ['grad', 'drzava']), { a: 15, b: 5 });
  assert.equal(cells.a.grad.points, 5);
});
