const test = require('node:test');
const assert = require('node:assert/strict');
const Racun = require('../js/racun.js');
const K = require('../js/korisnici.js');

function memoryBackend() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

/** Lažni fetch: bilježi pozive i vraća zadani odgovor. */
function fakeFetch(reply) {
  const calls = [];
  const f = async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) });
    const r = typeof reply === 'function' ? reply(url, JSON.parse(opts.body)) : reply;
    if (r instanceof Error) throw r;
    return { ok: r.status ? r.status < 400 : true, json: async () => (r.raw !== undefined ? r.raw : r.body) };
  };
  f.calls = calls;
  return f;
}

test('bez adrese ili ključa poslužitelj se ne koristi', () => {
  assert.equal(Racun.create(null, fakeFetch({})), null);
  assert.equal(Racun.create({ url: '', key: 'k' }, fakeFetch({})), null);
  assert.equal(Racun.create({ url: 'https://x.supabase.co', key: '' }, fakeFetch({})), null);
});

test('poziva javne funkcije baze s javnim ključem', async () => {
  const f = fakeFetch({ body: { kljuc: 'ana', ime: 'Ana', token: 'a'.repeat(48) } });
  const api = Racun.create({ url: 'https://x.supabase.co/', key: 'sb_publishable_test' }, f);
  const r = await api.login('Ana', '2580');
  assert.equal(r.token, 'a'.repeat(48));
  assert.equal(f.calls[0].url, 'https://x.supabase.co/rest/v1/rpc/gds_prijava');
  assert.equal(f.calls[0].opts.method, 'POST');
  assert.equal(f.calls[0].opts.headers.apikey, 'sb_publishable_test');
  assert.equal(f.calls[0].opts.headers.Authorization, undefined);
  assert.deepEqual(f.calls[0].body, { p_ime: 'Ana', p_pin: '2580' });

  await api.register('Ivo', '1357');
  await api.saveGame('t', { id: 'g1' });
  await api.games('t');
  await api.logout('t');
  assert.deepEqual(f.calls.slice(1).map(c => c.url.split('/').pop()),
    ['gds_registracija', 'gds_spremi_igru', 'gds_igre', 'gds_odjava']);
  assert.deepEqual(f.calls[2].body, { p_token: 't', p_igra: { id: 'g1' } });
});

test('greške poslužitelja prolaze, a bez veze rezultat je offline', async () => {
  const wrong = Racun.create({ url: 'https://x', key: 'k' }, fakeFetch({ body: { greska: 'Pogrešan PIN.', preostalo: 4 } }));
  assert.deepEqual(await wrong.login('Ana', '1111'), { greska: 'Pogrešan PIN.', preostalo: 4 });

  const down = Racun.create({ url: 'https://x', key: 'k' }, fakeFetch(new TypeError('Failed to fetch')));
  assert.equal((await down.login('Ana', '2580')).offline, true);

  const paused = Racun.create({ url: 'https://x', key: 'k' }, fakeFetch({ status: 540, raw: null }));
  assert.equal((await paused.games('t')).offline, true);

  const notJson = Racun.create({ url: 'https://x', key: 'k' }, fakeFetch({ raw: [] }));
  assert.equal((await notJson.games('t')).offline, true);
});

test('poslužitelj koji ne odgovori prekida se nakon zadanog vremena', async () => {
  const hang = (url, opts) => new Promise((resolve, reject) => {
    opts.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const api = Racun.create({ url: 'https://x', key: 'k', timeout: 30 }, hang);
  const t0 = Date.now();
  const r = await api.login('Ana', '2580');
  assert.equal(r.offline, true);
  assert.ok(Date.now() - t0 < 1000);
});

test('vrijeme čekanja: sekunde pa minute', () => {
  assert.equal(Racun.waitText(60), '60 s');
  assert.equal(Racun.waitText(120), '2 min');
  assert.equal(Racun.waitText(3600), '60 min');
});

test('profil s poslužitelja sprema se u preglednik i radi bez mreže', () => {
  let t = 1000;
  const backend = memoryBackend();
  const store = K.createStore(backend, () => t);
  const u = store.cacheUser('Ana', '2580');
  assert.equal(u.id, 'u:ana');
  assert.ok(!backend.getItem(K.STORAGE_KEY).includes('2580'), 'PIN se ne sprema kao takav');
  assert.equal(store.recentUsers()[0].name, 'Ana');
  assert.ok(store.login('ana', '2580').user);
  assert.equal(store.login('Ana', '1111').error, 'Pogrešan PIN.');
  assert.equal(store.login('Nitko', '2580').missing, true);

  // Ponovno spremanje zadržava datum nastanka i poništava pogrešne pokušaje.
  t = 5000;
  const again = store.cacheUser('Ana', '2580');
  assert.equal(again.createdAt, 1000);
  assert.equal(again.lastLoginAt, 5000);
  assert.equal(store.login('Ana', '1111').attemptsLeft, K.MAX_ATTEMPTS - 1);
});

test('igre s poslužitelja dodaju se jednom i poredane po vremenu', () => {
  const store = K.createStore(memoryBackend(), () => 1);
  const game = (id, at) => ({ id, playedAt: at, players: [{ id: 'u:ana', name: 'Ana' }], rounds: [], totals: { 'u:ana': 10 } });
  store.addGame(game('g2', '2026-12-02T10:00:00.000Z'));
  const added = store.importGames([
    game('g1', '2026-12-01T10:00:00.000Z'),
    game('g2', '2026-12-02T10:00:00.000Z'),
    game('g3', '2026-12-03T10:00:00.000Z'),
    { id: 'los', players: 'x' },
    null
  ]);
  assert.equal(added, 2);
  assert.deepEqual(store.gamesFor('u:ana').map(g => g.id), ['g1', 'g2', 'g3']);
  assert.equal(store.importGames([game('g3', '2026-12-03T10:00:00.000Z')]), 0);
  assert.equal(store.importGames('nije popis'), 0);
});
