const test = require('node:test');
const assert = require('node:assert/strict');
const RT = require('../js/realtime.js');

/** Lažni WebSocket: bilježi poslane poruke, a test sam šalje poruke poslužitelja. */
function fakeEnv() {
  const sockets = [];
  class FakeWS {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; sockets.push(this); }
    send(s) { this.sent.push(JSON.parse(s)); }
    close() { this.readyState = 3; if (this.onclose) this.onclose(); }
    open() { this.readyState = 1; this.onopen(); }
    recv(m) { this.onmessage({ data: JSON.stringify(m) }); }
  }
  const timers = [];
  const env = {
    WebSocket: FakeWS,
    setTimeout: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; },
    clearTimeout: t => { if (t) t.cleared = true; },
    setInterval: () => ({}), clearInterval: () => {}
  };
  const flush = () => { for (const t of timers.splice(0)) if (!t.cleared && t.ms < 5000) t.fn(); };
  return { env, sockets, flush };
}

test('prijava u kanal: join_ref jednak ref-u, javni ključ u adresi, a soba je spremna nakon odgovora', async () => {
  const { env, sockets } = fakeEnv();
  const ns = RT.create({ url: 'https://abc.supabase.co', key: 'sb_publishable_x' }, env);
  const p = ns.join('gds-AB12');
  const ws = sockets[0];
  assert.equal(ws.url, 'wss://abc.supabase.co/realtime/v1/websocket?apikey=sb_publishable_x&vsn=1.0.0');
  ws.open();
  const j = ws.sent[0];
  assert.equal(j.event, 'phx_join');
  assert.equal(j.topic, 'realtime:gds-AB12');
  assert.equal(j.join_ref, j.ref);
  assert.equal(j.payload.config.presence.enabled, true);
  ws.recv({ topic: j.topic, event: 'phx_reply', ref: j.ref, payload: { status: 'ok', response: {} } });
  const room = await p;
  assert.equal(room.connected, true);
  assert.equal(RT.create({ url: '', key: 'x' }, env), null);
});

test('promjena ide kao prisutnost i kao brza poruka; brza poruka ne može vratiti starije stanje', async () => {
  const { env, sockets, flush } = fakeEnv();
  const ns = RT.create({ url: 'https://abc.supabase.co', key: 'k' }, env);
  const p = ns.join('gds-X');
  const ws = sockets[0];
  ws.open();
  const topic = 'realtime:gds-X';
  ws.recv({ topic, event: 'phx_reply', ref: ws.sent[0].ref, payload: { status: 'ok' } });
  const room = await p;
  let calls = 0;
  room.onPeers(() => calls++);

  room.presence({ v: 1, n: 'Ana' });
  room.presence({ f: [1, [0]] });          // dvije promjene u kratkom razmaku → jedna poruka
  flush();
  const out = ws.sent.slice(1);
  assert.deepEqual(out.map(m => m.event), ['presence', 'broadcast']);
  assert.deepEqual(out[0].payload.payload, { v: 1, n: 'Ana', f: [1, [0]], _s: 1 });
  assert.equal(out[1].payload.payload.p._s, 1);
  assert.equal(out[0].join_ref, ws.sent[0].ref);
  room.presence({ f: null });
  flush();
  assert.deepEqual(ws.sent[ws.sent.length - 2].payload.payload, { v: 1, n: 'Ana', _s: 2 });

  // Ivo ulazi (prisutnost), pa šalje brzu poruku s novijim stanjem.
  ws.recv({ topic, event: 'presence_diff', payload: { joins: { ivo: { metas: [{ phx_ref: 'a', n: 'Ivo', _s: 1 }] } }, leaves: {} } });
  assert.deepEqual(room.peers().map(x => [x.peer, x.presence]), [['ivo', { n: 'Ivo' }]]);
  ws.recv({ topic, event: 'broadcast', payload: { type: 'broadcast', event: 'p', payload: { k: 'ivo', p: { n: 'Ivo', s: 3, _s: 2 } } } });
  assert.deepEqual(room.peers()[0].presence, { n: 'Ivo', s: 3 });
  // Stari paket prisutnosti stiže kasnije: ne smije pregaziti noviju poruku.
  ws.recv({ topic, event: 'presence_diff', payload: { joins: { ivo: { metas: [{ phx_ref: 'b', phx_ref_prev: 'a', n: 'Ivo', _s: 1 }] } }, leaves: { ivo: { metas: [{ phx_ref: 'a' }] } } } });
  assert.deepEqual(room.peers()[0].presence, { n: 'Ivo', s: 3 });
  // Brza poruka od nekoga tko nije u sobi ne stvara igrača.
  ws.recv({ topic, event: 'broadcast', payload: { type: 'broadcast', event: 'p', payload: { k: 'duh', p: { n: 'Duh', _s: 9 } } } });
  assert.equal(room.peers().length, 1);
  // Odlazak briše i brzo stanje.
  ws.recv({ topic, event: 'presence_diff', payload: { joins: {}, leaves: { ivo: { metas: [{ phx_ref: 'b' }] } } } });
  assert.deepEqual(room.peers(), []);
  assert.ok(calls >= 4);

  await room.leave();
  assert.equal(ws.sent[ws.sent.length - 1].event, 'phx_leave');
});

test('odbijena prijava javlja razlog', async () => {
  const { env, sockets } = fakeEnv();
  const p = RT.create({ url: 'https://abc.supabase.co', key: 'k' }, env).join('gds-Y');
  sockets[0].open();
  sockets[0].recv({ topic: 'realtime:gds-Y', event: 'phx_reply', ref: sockets[0].sent[0].ref, payload: { status: 'error', response: { reason: 'Too many channels' } } });
  await assert.rejects(p, e => e.code === 'limit_reached');
});
