const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/pravila.js');
const R = require('../js/rjecnik.js');
const B = require('../js/racunalo.js');
const Soba = require('../js/soba.js');

const index = P.buildIndex(R.WORDS);
const CATS = R.CATEGORIES.map(c => c.key);
const LETTERS = P.STANDARD_LETTERS.concat(P.HARD_LETTERS);

/** Lažni sat: vrijeme teče samo kad test kaže. */
function makeClock() {
  let t = 1_000_000, id = 0;
  const timers = new Map();
  return {
    now: () => t,
    setTimeout(fn, ms) { const k = ++id; timers.set(k, { at: t + ms, fn }); return k; },
    clearTimeout(k) { timers.delete(k); },
    advance(ms) {
      const end = t + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        t = due[1].at;
        due[1].fn();
      }
      t = end;
    }
  };
}

/** Lažna soba u memoriji: prisutnost putuje kao JSON, isporuka je asinkrona kao na mreži. */
function makeHub() {
  const members = new Map();
  let n = 0, queued = false;
  function snapshot(me) {
    return Object.freeze([...members.entries()].map(([peer, m]) => Object.freeze({
      peer, by: null, isMe: peer === me, sameTab: peer === me, kind: 'viewer', guest: false,
      presence: Object.freeze(JSON.parse(JSON.stringify(m.presence))), updatedAt: 0
    })));
  }
  function deliver() {
    queued = false;
    for (const [peer, m] of members) {
      const peers = snapshot(peer);
      m.handlers.forEach(h => h({ peers, joined: [], left: [], updated: [] }));
    }
  }
  const schedule = () => { if (!queued) { queued = true; setImmediate(deliver); } };
  return {
    members,
    join() {
      const peer = 'k' + (++n) + 'x';
      const m = { presence: {}, handlers: new Set() };
      members.set(peer, m);
      schedule();
      return {
        peer,
        presence(patch) {
          const next = Object.assign({}, m.presence);
          for (const k of Object.keys(patch)) { if (patch[k] === null) delete next[k]; else next[k] = patch[k]; }
          const size = Buffer.byteLength(JSON.stringify(next));
          if (size > 4096) return Promise.reject(Object.assign(new Error('too big ' + size), { code: 'invalid_argument' }));
          m.presence = JSON.parse(JSON.stringify(next));
          schedule();
          return Promise.resolve();
        },
        peers: () => (members.has(peer) ? snapshot(peer) : []),
        onPeers(fn) { m.handlers.add(fn); schedule(); return () => m.handlers.delete(fn); },
        connected: () => true,
        onConnection(fn) { setImmediate(() => fn(true)); return () => {}; },
        leave() { members.delete(peer); schedule(); return Promise.resolve(); }
      };
    }
  };
}

const flush = async (k = 6) => { for (let i = 0; i < k; i++) await new Promise(r => setImmediate(r)); };

function session(hub, clock, name, isHost, extra) {
  const room = hub.join();
  const s = Soba.createSession(Object.assign({
    room, name, isHost, code: 'abcd', P, index, judge: B.judge, cats: CATS, letters: LETTERS,
    pool: hard => P.STANDARD_LETTERS.concat(hard ? P.HARD_LETTERS : []),
    now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    settings: { cats: ['grad', 'drzava', 'rijeka'], nr: 2, sec: 60, hard: false }
  }, extra || {}));
  s.room = room;
  return s;
}

/** Riječ koja vrijedi za slovo (iz rječnika) ili namjerno izmišljena. */
const word = (cat, letter, k) => P.candidates(index, cat, letter)[k || 0] || '';

test('kod sobe: 4 znaka bez dvosmislenih slova', () => {
  const code = Soba.makeCode(() => 0.5);
  assert.equal(code.length, 4);
  assert.equal(Soba.normCode(' K7M2 '), 'k7m2');
  assert.equal(Soba.normCode('k7m'), '');
  assert.equal(Soba.normCode('k1m2'), '', 'jedinica nije u kodu');
  assert.match(Soba.roomName('k7m2'), /^[a-z0-9][a-z0-9_.-]{0,47}$/);
});

test('stanje igre od drugih se čisti', () => {
  const g = Soba.readGame({
    ph: 'play', cats: ['grad', 'hack', 'grad'], nr: 99, sec: 1, ro: [['k1', 'Ana\u0007'], [5, 'x'], ['k2', '']],
    r: 3, n: 1, L: 'S', t0: 5, w: [['Split', '<b>x</b>'.repeat(10)]], hist: [['Q', [1]]]
  }, { cats: CATS, letters: LETTERS });
  assert.deepEqual(g.cats, ['grad']);
  assert.equal(g.nr, 10);
  assert.equal(g.sec, 10);
  assert.deepEqual(g.ro, [['k1', 'Ana'], ['k2', '?']]);
  assert.equal(g.w[0][0], 'Split');
  assert.ok(g.w[1][0] === '');
  assert.equal(g.hist[0][0], '?');
  assert.equal(Soba.readGame({ ph: 'evil' }, { cats: CATS, letters: LETTERS }), null);
});

test('cijela online igra: tri mobitela, STOP, glasanje, bodovi, kraj', async () => {
  const hub = makeHub(), clock = makeClock();
  const ana = session(hub, clock, 'Ana', true);
  const ivo = session(hub, clock, 'Ivo', false);
  const mia = session(hub, clock, 'Mia', false);
  await flush();

  assert.deepEqual(ana.state.lobby.map(p => p.name), ['Ana', 'Ivo', 'Mia']);
  assert.equal(ivo.state.host.name, 'Ana');
  assert.equal(ivo.state.g.ph, 'lobby');
  assert.deepEqual(mia.state.g.cats, ['grad', 'drzava', 'rijeka']);

  ana.configure({ cats: ['grad', 'drzava', 'rijeka', 'zivotinja'], nr: 2, sec: 60, hard: false });
  await flush();
  assert.equal(ivo.state.g.cats.length, 4);

  assert.equal(ana.start(), true);
  await flush();
  let g = ivo.state.g;
  assert.equal(g.ph, 'play');
  assert.equal(g.n, 1);
  assert.deepEqual(g.ro.map(x => x[1]), ['Ana', 'Ivo', 'Mia']);
  assert.equal(ivo.state.myIdx, 1);
  assert.ok(ivo.state.deadline > clock.now());
  const L = g.L, r = g.r;

  // Kvačice uživo: drugi vide samo da je riječ pronađena.
  ivo.found(r, [0, 2]);
  await flush();
  assert.deepEqual(mia.state.roster[1].found, [0, 2]);
  assert.equal(JSON.stringify(mia.state.roster[1].presence).includes(word('grad', L)), false);

  // Mia vikne STOP: domaćin zaustavlja rundu, svi predaju odgovore.
  clock.advance(20000);
  mia.stop(r);
  await flush();
  assert.equal(ana.state.g.ph, 'stop');
  assert.equal(ivo.state.stopBy.i, 2);
  assert.equal(ivo.state.stopBy.ms, 20000);

  const same = word('grad', L, 0);
  ana.submit(r, [same, word('drzava', L, 0), '', word('zivotinja', L, 0)], 20000);
  ivo.submit(r, [same, word('drzava', L, 1), L + 'xqzwrr', ''], 20000);
  await flush();
  assert.equal(ana.state.g.ph, 'stop', 'čeka se još Mia');
  mia.submit(r, [word('grad', L, 2), '', '', L + 'abrazuvb'], 20000);
  await flush();

  g = mia.state.g;
  assert.equal(g.ph, 'review', 'izmišljene riječi čekaju glasanje');
  const res = mia.state.result;
  assert.equal(res.cells[1][2].points, 0, 'sporna riječ dok se ne odluči ne donosi bodove');
  assert.equal(res.cells[1][2].verdict, undefined);
  assert.equal(res.cells[0][0].points, 5, 'ista riječ: 5');
  const disputes = mia.state.tally.map(t => [t.pi, t.ci]);
  assert.ok(disputes.some(([pi, ci]) => pi === 1 && ci === 2), 'Ivina rijeka je sporna');

  // Svatko glasa o tuđim spornim riječima; o svojoj ne može.
  for (const s of [ana, ivo, mia]) {
    for (const t of s.state.tally) if (t.pi !== s.state.myIdx) s.vote(r, t.pi, t.ci, 0);
  }
  await flush();
  g = ivo.state.g;
  assert.equal(g.ph, 'score', 'kad svi glasaju, domaćin zaključuje');
  const fin = ivo.state.result;
  assert.equal(fin.pending.length, 0);
  assert.equal(fin.cells[0][0].points, 5, 'ista riječ: 5');
  assert.equal(fin.cells[1][0].points, 5);
  assert.equal(fin.cells[1][2].verdict, 'rejected');
  assert.equal(fin.cells[1][2].judge, 'glasanje');
  assert.equal(fin.cells[0][3].points, 15, 'jedina valjana životinja: 15');
  assert.deepEqual(ana.state.result.totals, fin.totals, 'svi uređaji računaju isto');

  // Druga runda istječe bez STOP-a; Mia je ispala iz sobe i ne predaje ništa.
  ana.next();
  await flush();
  g = ivo.state.g;
  assert.equal(g.n, 2);
  assert.notEqual(g.L, L, 'slovo se ne ponavlja');
  await mia.leave();
  await flush();
  clock.advance(60000 + Soba.GRACE_MS);
  await flush();
  assert.equal(ana.state.g.ph, 'stop');
  assert.equal(ana.state.stopBy, null, 'nitko nije viknuo STOP');
  ana.submit(ana.state.g.r, [word('grad', g.L), '', '', ''], 60000);
  ivo.submit(ivo.state.g.r, ['', '', '', ''], 60000);
  await flush();
  assert.equal(ana.state.g.ph, 'score');
  assert.equal(ana.state.result.cells[0][0].points, 15);

  ana.next();
  await flush();
  g = ivo.state.g;
  assert.equal(g.ph, 'end');
  assert.equal(g.hist.length, 2);
  assert.equal(g.tot[0], fin.totals[0] + 15);
  ana.leave(); ivo.leave();
});

test('domaćin ne čeka zauvijek: odgovori se skupljaju 4 s nakon STOP-a', async () => {
  const hub = makeHub(), clock = makeClock();
  const ana = session(hub, clock, 'Ana', true);
  const ivo = session(hub, clock, 'Ivo', false);
  await flush();
  ana.start();
  await flush();
  const r = ana.state.g.r;
  ana.stop(r);
  ana.submit(r, ['', '', ''], 1000);
  await flush();
  assert.equal(ivo.state.g.ph, 'stop');
  clock.advance(Soba.COLLECT_MS);
  await flush();
  assert.equal(ivo.state.g.ph, 'score');
  assert.deepEqual(ivo.state.g.w[1], ['', '', ''], 'tko nije predao, ima prazna polja');
  ana.leave(); ivo.leave();
});

test('odgovori igrača koji preda zadnji ulaze u bodovanje', async () => {
  const hub = makeHub(), clock = makeClock();
  const ana = session(hub, clock, 'Ana', true);
  const ivo = session(hub, clock, 'Ivo', false);
  const mia = session(hub, clock, 'Mia', false);
  await flush();
  ana.start();
  await flush();
  const { r, L } = ana.state.g;
  mia.stop(r);
  mia.submit(r, [word('grad', L), '', ''], 1500);
  ana.submit(r, ['', '', ''], 1600);
  await flush();
  // Domaćin je u fazi STOP vidio da Ivo još nije predao.
  assert.equal(ana.state.g.ph, 'stop');
  assert.equal(ana.state.roster[1].submitted, false);
  ivo.submit(r, [word('grad', L, 1), word('drzava', L), ''], 1700);
  await flush();
  const g = mia.state.g;
  assert.notEqual(g.ph, 'stop', 'domaćin skuplja čim svi predaju, bez čekanja 4 s');
  assert.deepEqual(g.w[1], [word('grad', L, 1), word('drzava', L), ''].map(Soba.cleanWord));
  assert.equal(g.ms[1], 1700);
  ana.leave(); ivo.leave(); mia.leave();
});

test('igrač koji ponovno učita stranicu vraća se na svoje mjesto', async () => {
  const hub = makeHub(), clock = makeClock();
  const ana = session(hub, clock, 'Ana', true);
  let ivo = session(hub, clock, 'Ivo', false);
  await flush();
  ana.start();
  await flush();
  const oldPeer = ivo.state.me;
  await ivo.leave();
  clock.advance(5000);
  ivo = session(hub, clock, 'ivo', false);
  await flush();
  assert.notEqual(ivo.state.me, oldPeer);
  assert.equal(ivo.state.myIdx, 1, 'prepoznat po imenu');
  assert.equal(ana.state.g.ro[1][0], ivo.state.me);
  const left = ivo.state.deadline - clock.now();
  assert.ok(left <= 55000 && left > 50000, 'procjena preostalog vremena: ' + left);
  ana.leave(); ivo.leave();
});

test('neriješeno glasanje prepušta se sucu računalu; isto ime dobiva broj', async () => {
  const hub = makeHub(), clock = makeClock();
  const ana = session(hub, clock, 'Ana', true);
  const ana2 = session(hub, clock, 'ANA', false);
  const ivo = session(hub, clock, 'Ivo', false);
  await flush();
  ana.start();
  await flush();
  const g = ana.state.g;
  assert.deepEqual(g.ro.map(x => x[1]), ['Ana', 'ANA 2', 'Ivo']);
  const r = g.r, odd = g.L + 'qwxzz';
  ana.stop(r);
  ana.submit(r, [odd, '', ''], 1000);
  ana2.submit(r, ['', '', ''], 1000);
  ivo.submit(r, ['', '', ''], 1000);
  await flush();
  assert.equal(ivo.state.g.ph, 'review');
  ana2.vote(r, 0, 0, 1);
  ivo.vote(r, 0, 0, 0);
  await flush();
  const res = ivo.state.result;
  assert.equal(ivo.state.g.ph, 'score');
  assert.equal(res.cells[0][0].judge, 'racunalo');
  assert.equal(res.cells[0][0].verdict, B.judge(odd));
  for (const s of [ana, ana2, ivo]) s.leave();
});

test('stanje igre stane u 4 KiB i s 8 igrača i svih 17 kategorija', async () => {
  const hub = makeHub(), clock = makeClock();
  const host = session(hub, clock, 'Domaćin_dugo', true, { settings: { cats: CATS, nr: 10, sec: 60 } });
  const others = [1, 2, 3, 4, 5, 6, 7].map(i => session(hub, clock, 'Igrač_broj_' + i, false));
  await flush();
  host.configure({ cats: CATS, nr: 10, sec: 60 });
  host.start();
  await flush();
  const r = host.state.g.r;
  const long = 'Sveti Vincent i Grenadini';
  for (const s of [host].concat(others)) s.submit(r, CATS.map(() => long), 1000);
  host.stop(r);
  let errors = 0;
  host.onChange((st, info) => { if (info && info.error) errors++; });
  await flush(10);
  clock.advance(Soba.COLLECT_MS);
  await flush(10);
  assert.equal(errors, 0);
  const g = others[0].state.g;
  assert.ok(['review', 'score'].includes(g.ph));
  assert.equal(g.ro.length, 8);
  assert.ok(Buffer.byteLength(JSON.stringify(hub.members.get(host.room.peer).presence)) <= 4096);
  for (const s of [host].concat(others)) s.leave();
});

test('domaćin ode: nakon čekanja sobu preuzima igrač koji je najranije ušao, igra se nastavlja', async () => {
  const hub = makeHub(), clock = makeClock();
  const ana = session(hub, clock, 'Ana', true, { uid: 'u-ana' });
  await flush(); clock.advance(10); await flush();
  const ivo = session(hub, clock, 'Ivo', false, { uid: 'u-ivo' });
  await flush(); clock.advance(10); await flush();
  const mia = session(hub, clock, 'Mia', false, { uid: 'u-mia' });
  await flush();
  ana.start();
  await flush();
  const r = ana.state.g.r, L = ana.state.g.L;
  ivo.submit(r, [word('grad', L, 0), '', ''], 1000);
  mia.submit(r, [word('grad', L, 1), '', ''], 1000);
  await flush();
  // Domaćin izlazi (npr. ode slati poziv pa mu preglednik ponovno učita stranicu).
  ana.leave();
  await flush();
  let became = false;
  ivo.onChange((st, info) => { if (info && info.becameHost) became = true; });
  clock.advance(Soba.TAKEOVER_MS - 2000); await flush();
  assert.equal(ivo.state.isHost, false, 'prerano preuzimanje');
  assert.equal(ivo.state.heir.name, 'Ivo');
  clock.advance(4000); await flush();
  assert.ok(became, 'Ivo nije postao domaćin');
  assert.equal(ivo.state.isHost, true);
  assert.equal(mia.state.host.name, 'Ivo');
  // Runda je bila u tijeku: završava i skupljaju se odgovori.
  clock.advance(Soba.COLLECT_MS + 10); await flush(10);
  assert.ok(['review', 'score'].includes(mia.state.g.ph));
  assert.equal(mia.state.g.r, r);

  // Ana se vraća kao domaćin, ali Ivo je već domaćin: Ana nastavlja kao gost.
  let lost = false;
  const ana2 = session(hub, clock, 'Ana', true, { uid: 'u-ana' });
  ana2.onChange((st, info) => { if (info && info.lostHost) lost = true; });
  await flush(10);
  assert.ok(lost);
  assert.equal(ana2.state.isHost, false);
  assert.equal(ana2.state.host.name, 'Ivo');
  for (const s of [ivo, mia, ana2]) s.leave();
});

test('domaćin se vrati prije preuzimanja: opet je domaćin; stara veza istog profila se ne broji', async () => {
  const hub = makeHub(), clock = makeClock();
  const ana = session(hub, clock, 'Ana', true, { uid: 'u-ana' });
  await flush(); clock.advance(10); await flush();
  const ivo = session(hub, clock, 'Ivo', false, { uid: 'u-ivo' });
  await flush();
  // Nova veza istog profila dok je stara još u sobi (mrtva veza još nije istekla).
  clock.advance(5000);
  const ana2 = session(hub, clock, 'Ana', true, { uid: 'u-ana' });
  await flush(10);
  assert.deepEqual(ivo.state.lobby.map(p => p.name), ['Ana', 'Ivo']);
  ana.leave();
  await flush(10);
  clock.advance(1000); await flush();
  assert.equal(ana2.state.isHost, true);
  assert.equal(ivo.state.host.name, 'Ana');
  clock.advance(Soba.TAKEOVER_MS + 1000); await flush();
  assert.equal(ivo.state.isHost, false, 'gost ne smije preuzeti sobu dok je domaćin tu');
  for (const s of [ivo, ana2]) s.leave();
});

test('pogrešan kod: gost bez domaćina ne postaje domaćin sam od sebe', async () => {
  const hub = makeHub(), clock = makeClock();
  const ivo = session(hub, clock, 'Ivo', false, { uid: 'u-ivo' });
  await flush();
  clock.advance(Soba.TAKEOVER_MS * 2); await flush();
  assert.equal(ivo.state.isHost, false);
  ivo.leave();
});
