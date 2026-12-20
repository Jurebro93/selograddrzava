const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const P = require('../js/pravila.js');
const R = require('../js/rjecnik.js');
const K = require('../js/korisnici.js');
const S = require('../js/statistika.js');
const B = require('../js/racunalo.js');
const M = require('../js/karta.js');

const index = P.buildIndex(R.WORDS);

test('normalizacija zanemaruje velika slova, kvačice i razmake', () => {
  assert.equal(P.normalize('  Čakovec '), 'cakovec');
  assert.equal(P.normalize('Đakovo'), 'djakovo');
  assert.equal(P.normalize('Slavonski  Brod'), 'slavonskibrod');
});

test('Dž, Lj i Nj su jedno slovo', () => {
  assert.equal(P.firstLetter('Njemačka'), 'Nj');
  assert.equal(P.firstLetter('ljubljana'), 'Lj');
  assert.equal(P.firstLetter('Džibuti'), 'Dž');
  assert.equal(P.firstLetter('Nizozemska'), 'N');
});

test('provjera odgovora prema rječniku', () => {
  assert.equal(P.checkAnswer('zagreb', 'grad', 'Z', index).status, 'valid');
  assert.equal(P.checkAnswer('Cakovec', 'grad', 'Č', index).status, 'valid');
  assert.equal(P.checkAnswer('Cakovec', 'grad', 'C', index).status, 'wrong-letter');
  assert.equal(P.checkAnswer('Njemačka', 'drzava', 'N', index).status, 'wrong-letter');
  assert.equal(P.checkAnswer('', 'grad', 'Z', index).status, 'empty');
  assert.equal(P.checkAnswer('Z', 'grad', 'Z', index).status, 'invalid');
  const unknown = P.checkAnswer('Zastražišće', 'selo', 'Z', index);
  assert.equal(unknown.status, 'unknown');
  const hinted = P.checkAnswer('Zagreb', 'selo', 'Z', index);
  assert.equal(hinted.status, 'unknown');
  assert.equal(hinted.hint, 'grad');
});

test('zamjenski nazivi su ista riječ', () => {
  const a = P.checkAnswer('SAD', 'drzava', 'S', index);
  const b = P.checkAnswer('Sjedinjene Američke Države', 'drzava', 'S', index);
  assert.equal(a.group, b.group);
});

test('bodovanje: 0 / 5 / 10 / 15', () => {
  assert.deepEqual(
    P.scoreCategory([{ playerId: 'a', valid: true, group: 'x' }, { playerId: 'b', valid: true, group: 'x' }]),
    { a: 5, b: 5 });
  assert.deepEqual(
    P.scoreCategory([{ playerId: 'a', valid: true, group: 'x' }, { playerId: 'b', valid: true, group: 'y' }]),
    { a: 10, b: 10 });
  assert.deepEqual(
    P.scoreCategory([{ playerId: 'a', valid: true, group: 'x' }, { playerId: 'b', valid: false, group: '' }]),
    { a: 15, b: 0 });
  assert.deepEqual(
    P.scoreCategory([{ playerId: 'a', valid: false, group: '' }, { playerId: 'b', valid: false, group: '' }]),
    { a: 0, b: 0 });
  // Više igrača: dvoje isto, treći jedinstven.
  assert.deepEqual(
    P.scoreCategory([
      { playerId: 'a', valid: true, group: 'x' },
      { playerId: 'b', valid: true, group: 'x' },
      { playerId: 'c', valid: true, group: 'z' }]),
    { a: 5, b: 5, c: 10 });
});

test('sporna riječ boduje se tek kad je prihvaćena', () => {
  const cells = {
    a: { selo: { ...P.checkAnswer('Zastražišće', 'selo', 'Z', index) } },
    b: { selo: { ...P.checkAnswer('', 'selo', 'Z', index) } }
  };
  assert.deepEqual(P.scoreRound(cells, ['a', 'b'], ['selo']), { a: 0, b: 0 });
  cells.a.selo.verdict = 'accepted';
  assert.deepEqual(P.scoreRound(cells, ['a', 'b'], ['selo']), { a: 15, b: 0 });
  assert.equal(cells.a.selo.points, 15);
});

test('slova se ne ponavljaju dok se ne potroše', () => {
  const used = [];
  for (let i = 0; i < P.STANDARD_LETTERS.length; i++) used.push(P.drawLetter(P.STANDARD_LETTERS, used));
  assert.equal(new Set(used).size, P.STANDARD_LETTERS.length);
});

test('besmislice ne prolaze', () => {
  assert.equal(P.isPlausible('Krk'), true);
  assert.equal(P.isPlausible('Zastražišće'), true);
  assert.equal(P.isPlausible('kkkk'), false);
  assert.equal(P.isPlausible('xq'), false);
  assert.equal(P.isPlausible('123'), false);
});

test('svaka kategorija ima riječi za većinu standardnih slova', () => {
  for (const cat of R.CATEGORIES) {
    const covered = P.STANDARD_LETTERS.filter(l => P.candidates(index, cat.key, l).length > 0);
    const min = cat.classic ? 22 : 12;
    assert.ok(covered.length >= min, `${cat.label}: ${covered.length} slova`);
  }
});

test('SHA-256 odgovara Node implementaciji', () => {
  for (const s of ['', 'abc', 'sol:1234', 'x'.repeat(100)]) {
    assert.equal(K.sha256(s), crypto.createHash('sha256').update(s).digest('hex'));
  }
});

function memoryBackend() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('registracija, povratak s PIN-om i zaključavanje', () => {
  let t = 1_000_000;
  const backend = memoryBackend();
  const store = K.createStore(backend, () => t);
  assert.ok(store.register('ab', '4821').error);
  assert.ok(store.register('Ana', '1234').error, 'prelagan PIN');
  const reg = store.register('Ana', '4821');
  assert.equal(reg.user.id, 'u:ana');
  assert.ok(store.register('ana', '5930').error, 'ime zauzeto bez obzira na velika slova');
  assert.ok(!backend.getItem(K.STORAGE_KEY).includes('4821'), 'PIN se ne sprema kao tekst');

  // Ponovno učitavanje: ime se nudi, PIN potvrđuje.
  const again = K.createStore(backend, () => t);
  assert.equal(again.recentUsers()[0].name, 'Ana');
  assert.equal(again.login('Ana', '4821').user.name, 'Ana');

  for (let i = 0; i < K.MAX_ATTEMPTS - 1; i++) assert.equal(again.login('Ana', '0000').lockedFor, 0);
  const locked = again.login('Ana', '0000');
  assert.ok(locked.lockedFor > 0);
  assert.ok(again.login('Ana', '4821').error, 'zaključano i s točnim PIN-om');
  t += K.LOCK_MS + 1;
  assert.equal(again.login('Ana', '4821').user.name, 'Ana');
});

test('statistika iz zapisa igara', () => {
  const cell = (text, status, points, extra) => ({ text, status, points, group: text.toLowerCase(), ...extra });
  const game = (id, playedAt, aTotal, bTotal, winner) => ({
    id, playedAt, mode: 'local', categories: ['grad', 'selo'],
    players: [{ id: 'u:ana', name: 'Ana' }, { id: 'u:ivo', name: 'Ivo' }],
    rounds: [{
      letter: 'Z', stopBy: 'u:ana', timeMs: { 'u:ana': 30000, 'u:ivo': 30000 },
      cells: {
        'u:ana': { grad: cell('Zagreb', 'valid', 5), selo: cell('Zdenci', 'valid', aTotal - 5) },
        'u:ivo': { grad: cell('Zagreb', 'valid', 5), selo: cell('Zzz', 'unknown', bTotal - 5, { verdict: 'rejected' }) }
      },
      fillMs: { 'u:ana': { grad: 4000, selo: 20000 }, 'u:ivo': { grad: 6000 } },
      totals: { 'u:ana': aTotal, 'u:ivo': bTotal }
    }],
    totals: { 'u:ana': aTotal, 'u:ivo': bTotal },
    winner
  });
  const games = [
    game('g1', '2026-12-01T10:00:00Z', 20, 5, 'u:ana'),
    game('g2', '2026-12-02T10:00:00Z', 20, 5, 'u:ana'),
    game('g3', '2026-12-03T10:00:00Z', 10, 10, null)
  ];
  const s = S.computeStats('u:ana', games);
  assert.equal(s.games, 3);
  assert.equal(s.wins, 2);
  assert.equal(s.draws, 1);
  assert.equal(s.winRate, 67);
  assert.equal(s.bestStreak, 2);
  assert.equal(s.streak, 0);
  assert.equal(s.stops, 3);
  assert.equal(s.avgTimeSec, 30);
  assert.equal(s.topWords[0].word, 'Zagreb');
  assert.equal(s.opponents[0].wins, 2);
  assert.equal(s.recent[0].id, 'g3');
  assert.equal(s.categories.grad.avgFindSec, 4);
  assert.equal(s.categories.selo.avgFindSec, 20);
  assert.equal(s.fastestCategory, 'grad');
  assert.equal(s.slowestCategory, 'selo');

  const ivo = S.computeStats('u:ivo', games);
  assert.equal(ivo.losses, 2);
  assert.equal(ivo.disputesRejected, 3);
  assert.equal(S.computeStats('u:nitko', games).games, 0);
});

test('računalo viče STOP samo kad popuni sve', () => {
  let seed = 7;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 50; i++) {
    const plan = B.planRound('tesko', 'S', ['grad', 'drzava', 'rijeka'], index, 90000, rng);
    assert.equal(plan.complete, Object.keys(plan.answers).length === 3);
    for (const [cat, word] of Object.entries(plan.answers)) {
      assert.equal(P.checkAnswer(word, cat, 'S', index).status, 'valid', word);
    }
  }
});

test('karta: svaka kategorija ima mjesto i ikonu, mjesta se ne preklapaju', () => {
  for (const c of R.CATEGORIES) {
    const p = M.PLACES[c.key];
    assert.ok(p, 'nema mjesta: ' + c.key);
    assert.ok(M.ICONS[c.key], 'nema ikone: ' + c.key);
    assert.ok(p.x > 60 && p.x < M.W - 60 && p.y > 60 && p.y < M.H - 60, 'mjesto izvan karte: ' + c.key);
  }
  const keys = Object.keys(M.PLACES);
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = M.PLACES[keys[i]], b = M.PLACES[keys[j]];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 120, `${keys[i]} i ${keys[j]} su preblizu`);
    }
  }
});

test('karta: kućice igrača ne prekrivaju jedna drugu ni zadana mjesta', () => {
  const cats = R.CATEGORIES.filter(c => c.default).map(c => c.key);
  const spots = M.homeSpots(cats, 6);
  assert.equal(spots.length, 6);
  for (let i = 0; i < spots.length; i++) {
    for (const k of cats) {
      const p = M.PLACES[k];
      assert.ok(Math.abs(spots[i].x - p.x) >= 100 || spots[i].y - p.y >= 120 || p.y - spots[i].y >= 40, `kućica ${i} prekriva ${k}`);
    }
    for (let j = i + 1; j < spots.length; j++) {
      assert.ok(Math.abs(spots[i].x - spots[j].x) >= 116 || Math.abs(spots[i].y - spots[j].y) >= 80, `kućice ${i} i ${j}`);
    }
  }
});

test('primjer iz pravilnika: slovo S, tri igrača', () => {
  const ask = (text, cat, verdict) => {
    const c = P.checkAnswer(text, cat, 'S', index);
    if (verdict) c.verdict = verdict;
    return c;
  };
  const cells = {
    ana: { grad: ask('Split', 'grad'), drzava: ask('Srbija', 'drzava'), rijeka: ask('Sava', 'rijeka'), zivotinja: ask('Srna', 'zivotinja') },
    ivo: { grad: ask('split', 'grad'), drzava: ask('Slovenija', 'drzava'), rijeka: ask('Sumpor', 'rijeka', 'rejected'), zivotinja: ask('', 'zivotinja') },
    mia: { grad: ask('Sisak', 'grad'), drzava: ask('Švedska', 'drzava'), rijeka: ask('', 'rijeka'), zivotinja: ask('Slon', 'zivotinja') }
  };
  assert.equal(cells.mia.drzava.status, 'wrong-letter');
  assert.equal(cells.ivo.rijeka.status, 'unknown');
  const totals = P.scoreRound(cells, ['ana', 'ivo', 'mia'], ['grad', 'drzava', 'rijeka', 'zivotinja']);
  assert.deepEqual(totals, { ana: 40, ivo: 15, mia: 20 });
  assert.equal(cells.ana.rijeka.points, 15);
  assert.equal(cells.mia.grad.points, 10);
});

test('statistika igre s više igrača: mjesto i omjer protiv svakoga', () => {
  const players = [{ id: 'u:ana', name: 'Ana' }, { id: 'u:ivo', name: 'Ivo' }, { id: 'bot:tesko:1', name: 'Olovka (teško)' }, { id: 'u:mia', name: 'Mia' }];
  const g = (id, at, t) => ({
    id, playedAt: at, mode: 'local', categories: ['grad'], players,
    rounds: [{ letter: 'S', stops: [], timeMs: {}, cells: {}, totals: t }], totals: t,
    winner: null
  });
  const games = [
    g('g1', '2026-12-01T10:00:00Z', { 'u:ana': 50, 'u:ivo': 70, 'bot:tesko:1': 40, 'u:mia': 50 }),
    g('g2', '2026-12-02T10:00:00Z', { 'u:ana': 80, 'u:ivo': 80, 'bot:tesko:1': 30, 'u:mia': 10 }),
    g('g3', '2026-12-03T10:00:00Z', { 'u:ana': 90, 'u:ivo': 20, 'bot:tesko:1': 30, 'u:mia': 10 })
  ];
  const s = S.computeStats('u:ana', games);
  assert.equal(s.wins, 1);
  assert.equal(s.draws, 1);
  assert.equal(s.losses, 1);
  assert.equal(s.bigGames, 3);
  assert.equal(s.recent[0].place, 1);
  assert.equal(s.recent[2].place, 2);
  assert.equal(s.recent[2].players, 4);
  const vs = Object.fromEntries(s.opponents.map(o => [o.id, `${o.wins}-${o.draws}-${o.losses}`]));
  assert.deepEqual(vs, { 'u:ivo': '1-1-1', 'bot:tesko:1': '3-0-0', 'u:mia': '2-1-0' });
  assert.equal(S.computeStats('u:mia', games).recent[0].place, 4);
});
