const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../js/postignuca.js');

let n = 0;
function game(winner, rounds, extra) {
  n++;
  return Object.assign({
    id: 'g' + n, playedAt: `2026-12-${String(n).padStart(2, '0')}T10:00:00Z`,
    players: [{ id: 'ana' }, { id: 'bot' }], winner, rounds
  }, extra || {});
}
const cell = (text, points, status) => ({ text, canonical: text, status: status || 'valid', points });

test('otok raste s brojem različitih točnih riječi u kategoriji', () => {
  const words = ['Australija', 'Austrija', 'Albanija', 'Alžir', 'Angola'];
  const games = [game('ana', words.map(w => ({ letter: 'A', cells: { ana: { drzava: cell(w, 10) } } })))];
  // Ista riječ dvaput se broji jednom; nevažeće i odbijene ne broje se.
  games.push(game('bot', [{ letter: 'A', cells: { ana: {
    drzava: cell('Austrija', 5), grad: cell('Xyz', 0, 'unknown'), rijeka: Object.assign(cell('Amur', 10, 'unknown'), { verdict: 'accepted' })
  } } }]));
  const isl = A.island('ana', games);
  assert.equal(isl.counts.drzava, 5);
  assert.equal(isl.levels.drzava, 1);
  assert.equal(isl.levels.rijeka, 0);
  assert.equal(isl.counts.rijeka, 1);
  assert.equal(isl.counts.grad, undefined);
  assert.equal(isl.total, 1);
  assert.deepEqual([4, 5, 15, 40, 99].map(A.levelOf), [0, 1, 2, 3, 3]);
});

test('postignuća se računaju iz igara i brojača s uređaja', () => {
  const fast = { letter: 'B', stopBy: 'ana', timeMs: { ana: 25000 }, cells: { ana: {
    grad: cell('Beč', 15), drzava: cell('Belgija', 10), rijeka: cell('Bosna', 10), selo: cell('Bale', 10), planina: cell('Biokovo', 10)
  } } };
  const games = [game('ana', [fast]), game('ana', [{ letter: 'C', cells: { ana: { grad: cell('Cetinje', 10) } } }]),
    game('ana', [{ letter: 'D', cells: { ana: { grad: cell('Dubrovnik', 5) } } }], { players: [{ id: 'ana' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] })];
  const list = A.compute('ana', games, { quizOk: 50, practiceBest: 8, dailyStreak: 3 });
  const get = id => list.find(a => a.id === id);
  assert.equal(list.length, A.LIST.length);
  assert.ok(get('prva').done);
  assert.ok(get('pobjeda').done);
  assert.ok(get('niz3').done);
  assert.ok(get('munja').done);
  assert.ok(get('savrseno').done);
  assert.ok(get('drustvo').done);
  assert.ok(get('kviz').done);
  assert.ok(get('vjezba').done);
  assert.equal(get('dan7').have, 3);
  assert.equal(get('dan7').done, false);
  assert.equal(get('stop').have, 1);
  assert.equal(get('abeceda').have, 3);
  assert.equal(get('jedini').have, 1);
  // Napredak nikad ne prelazi cilj.
  assert.ok(list.every(a => a.have <= a.need));

  const unlocked = { prva: 1, pobjeda: 1 };
  const fresh = A.newlyDone(list, unlocked).map(a => a.id);
  assert.ok(!fresh.includes('prva') && fresh.includes('munja'));
  assert.deepEqual(A.compute('nitko', games).filter(a => a.done), []);
});
