const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/pravila.js');
const R = require('../js/rjecnik.js');
const C = require('../js/cinjenice.js');
const S = require('../js/statistika.js');

const index = P.buildIndex(R.WORDS);

test('svaka zanimljivost pripada riječi iz rječnika i kratka je', () => {
  let n = 0;
  for (const [cat, list] of Object.entries(C.FACTS)) {
    assert.ok(R.CATEGORIES.some(c => c.key === cat), `nepoznata kategorija ${cat}`);
    for (const [word, fact] of Object.entries(list)) {
      const hit = index[cat].get(P.normalize(word));
      assert.ok(hit && hit.canonical === word, `${cat}: "${word}" nije naziv iz rječnika`);
      assert.ok(fact.length > 10 && fact.length <= 200, `${cat}: "${word}" ima predugu ili prekratku zanimljivost`);
      n++;
    }
  }
  assert.equal(n, C.count());
  assert.ok(n >= 600);
});

test('prijedlozi nakon runde: bez napisanih riječi, prvo one sa zanimljivošću', () => {
  const all = P.candidates(index, 'grad', 'S');
  assert.ok(all.includes('Split') && all.includes('Sinj'));
  const res = C.suggest('grad', all, new Set(['Split']), 6, () => 0.3);
  assert.equal(res.total, all.length - 1);
  assert.equal(res.words.length, 6);
  assert.ok(!res.words.includes('Split'));
  const firstPlain = res.words.findIndex(w => !C.factFor('grad', w));
  if (firstPlain >= 0) assert.ok(res.words.slice(firstPlain).every(w => !C.factFor('grad', w)));
  assert.ok(C.factFor('grad', res.words[0]));
});

test('naučena riječ: viđena nakon runde, točno napisana poslije, a nije poznata od prije', () => {
  const cell = (canonical, status) => ({ text: canonical, canonical, status: status || 'valid', points: 10 });
  const older = {
    playedAt: '2026-01-01T10:00:00Z',
    players: [{ id: 'u:ana' }],
    rounds: [{ letter: 'S', at: 1000, cells: { 'u:ana': { grad: cell('Split') } } }]
  };
  const used = C.firstUses([older], 'u:ana');
  assert.deepEqual(used, { 'grad|Split': 1000 });

  const seen = { 'grad|Sinj': 2000, 'grad|Split': 2000, 'rijeka|Sava': 9000, 'drzava|Srbija': 2500 };
  const rec = {
    rounds: [
      { letter: 'S', at: 5000, cells: { 'u:ana': {
        grad: cell('Sinj'),           // viđeno prije runde → naučeno
        rijeka: cell('Sava'),         // viđeno tek nakon ove runde → ne
        drzava: { text: 'Srbija', canonical: 'Srbija', status: 'unknown', verdict: 'accepted' } // nije iz rječnika → ne
      } } },
      { letter: 'Z', at: 6000, cells: { 'u:ana': { grad: cell('Zagreb') } } }
    ]
  };
  assert.deepEqual(C.learnedIn(rec, 'u:ana', seen, used), ['grad|Sinj']);
  // Split je bio u odgovorima prije nego što ga je igra pokazala: nije naučen.
  rec.rounds[1].cells['u:ana'].grad = cell('Split');
  assert.deepEqual(C.learnedIn(rec, 'u:ana', seen, used), ['grad|Sinj']);
  assert.deepEqual(C.learnedIn(rec, 'u:ana', seen, {}), ['grad|Sinj', 'grad|Split']);
});

test('statistika broji naučene riječi bez ponavljanja, zadnje naučene prve', () => {
  const game = (id, at, learned) => ({
    id, playedAt: at, players: [{ id: 'u:ana', name: 'Ana' }, { id: 'bot:lako', name: 'Računalo', bot: true }],
    categories: ['grad'], rounds: [], totals: { 'u:ana': 10, 'bot:lako': 5 }, learned: { 'u:ana': learned }
  });
  const st = S.computeStats('u:ana', [
    game('g2', '2026-02-02T10:00:00Z', ['grad|Sinj', 'rijeka|Sava']),
    game('g1', '2026-02-01T10:00:00Z', ['grad|Sinj']),
    game('g3', '2026-02-03T10:00:00Z', [])
  ]);
  assert.equal(st.learned, 2);
  assert.deepEqual(st.learnedWords, [{ category: 'rijeka', word: 'Sava' }, { category: 'grad', word: 'Sinj' }]);
  assert.equal(S.computeStats('bot:lako', [game('g1', '2026-02-01T10:00:00Z', ['grad|Sinj'])]).learned, 0);
});
