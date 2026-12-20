/*
 * Korisnici i pohrana.
 * - Registracija samo korisničkim imenom + sigurnosni PIN (4 znamenke).
 * - PIN se nikad ne sprema kao takav: sprema se SHA-256(sol + PIN).
 * - Nakon 5 pogrešnih PIN-ova profil se zaključava na 60 sekundi.
 * - Sve se čuva u localStorage pod jednim ključem; ako pohrana nije
 *   dostupna, igra radi iz memorije (podaci nestaju zatvaranjem stranice).
 *
 * Kad je podešen poslužitelj (js/racun.js), PIN provjerava poslužitelj, a ovdje
 * ostaje kopija profila (cacheUser) i igara (importGames) da igra radi i bez mreže.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Korisnici = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'gds.v1';
  const MAX_ATTEMPTS = 5;
  const LOCK_MS = 60 * 1000;
  const MAX_GAMES = 300;

  // ---------- SHA-256 (sinkrono, bez ovisnosti; ulaz je ASCII) ----------
  const K = [];
  (function initK() {
    let n = 2, found = 0;
    const isPrime = x => { for (let i = 2; i * i <= x; i++) if (x % i === 0) return false; return true; };
    while (found < 64) {
      if (isPrime(n)) { K[found++] = (Math.pow(n, 1 / 3) * 4294967296) | 0; }
      n++;
    }
  })();

  function sha256(ascii) {
    const rotr = (v, a) => (v >>> a) | (v << (32 - a));
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const bytes = [];
    for (let i = 0; i < ascii.length; i++) bytes.push(ascii.charCodeAt(i) & 0xff);
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xff);
    const w = new Array(64);
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function randomInts(count, max) {
    const out = [];
    const c = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto : null;
    if (c) {
      const buf = new Uint32Array(count);
      c.getRandomValues(buf);
      buf.forEach(v => out.push(v % max));
    } else {
      for (let i = 0; i < count; i++) out.push(Math.floor(Math.random() * max));
    }
    return out;
  }

  function makeSalt() {
    return randomInts(16, 256).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // ---------- Pravila za ime i PIN ----------
  function userKey(name) {
    return String(name || '').trim().toLowerCase();
  }

  function validateUsername(name) {
    const n = String(name || '').trim();
    if (n.length < 3) return 'Korisničko ime mora imati barem 3 znaka.';
    if (n.length > 16) return 'Korisničko ime može imati najviše 16 znakova.';
    if (!/^\p{L}[\p{L}\d_.-]*$/u.test(n)) return 'Počni slovom; dopuštena su slova, brojke te _ . -';
    return '';
  }

  function isWeakPin(pin) {
    if (/^(\d)\1{3}$/.test(pin)) return true;
    return ['0123', '1234', '2345', '3456', '4567', '5678', '6789', '9876', '8765', '7654', '6543', '5432', '4321', '3210'].includes(pin);
  }

  function validatePin(pin) {
    const p = String(pin || '');
    if (!/^\d{4}$/.test(p)) return 'PIN mora imati točno 4 znamenke.';
    if (isWeakPin(p)) return 'Taj PIN je prelagan za pogoditi. Odaberi neki drugi.';
    return '';
  }

  function generatePin() {
    let pin;
    do { pin = randomInts(4, 10).join(''); } while (isWeakPin(pin));
    return pin;
  }

  function hashPin(salt, pin) {
    return sha256(salt + ':' + pin);
  }

  // ---------- Pohrana ----------
  function emptyData() {
    return { version: 1, users: {}, games: [], prefs: {} };
  }

  function createStore(backend, clock) {
    const now = clock || (() => Date.now());
    let persistent = !!backend;
    let data = emptyData();

    if (backend) {
      try {
        const raw = backend.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version === 1) data = Object.assign(emptyData(), parsed);
        }
      } catch (e) {
        persistent = false;
      }
    }

    function save() {
      if (!backend) return;
      try {
        backend.setItem(STORAGE_KEY, JSON.stringify(data));
        persistent = true;
      } catch (e) {
        persistent = false;
      }
    }

    function publicUser(u) {
      return { key: u.key, name: u.name, id: 'u:' + u.key, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt };
    }

    function getUser(name) {
      const u = data.users[userKey(name)];
      return u ? publicUser(u) : null;
    }

    function register(name, pin) {
      const clean = String(name || '').trim();
      const err = validateUsername(clean) || validatePin(pin);
      if (err) return { error: err };
      const key = userKey(clean);
      if (data.users[key]) return { error: 'To korisničko ime je zauzeto na ovom uređaju.' };
      const salt = makeSalt();
      const t = now();
      data.users[key] = {
        key, name: clean, salt, pinHash: hashPin(salt, pin),
        createdAt: t, lastLoginAt: t, failed: 0, lockedUntil: 0
      };
      save();
      return { user: publicUser(data.users[key]) };
    }

    /** Provjera PIN-a za povratnika. */
    function login(name, pin) {
      const u = data.users[userKey(name)];
      if (!u) return { error: 'Taj igrač ne postoji.', missing: true };
      const t = now();
      if (u.lockedUntil > t) {
        return { error: 'Previše pogrešnih pokušaja.', lockedFor: Math.ceil((u.lockedUntil - t) / 1000) };
      }
      if (hashPin(u.salt, String(pin || '')) !== u.pinHash) {
        u.failed += 1;
        let lockedFor = 0;
        if (u.failed >= MAX_ATTEMPTS) {
          u.failed = 0;
          u.lockedUntil = t + LOCK_MS;
          lockedFor = Math.ceil(LOCK_MS / 1000);
        }
        save();
        return {
          error: lockedFor ? 'Previše pogrešnih pokušaja.' : 'Pogrešan PIN.',
          attemptsLeft: lockedFor ? 0 : MAX_ATTEMPTS - u.failed,
          lockedFor
        };
      }
      u.failed = 0;
      u.lockedUntil = 0;
      u.lastLoginAt = t;
      save();
      return { user: publicUser(u) };
    }

    /**
     * Profil koji je potvrdio poslužitelj: spremi ga (ili osvježi) i ovdje,
     * da se igrač sljedeći put vidi na popisu i može ući i bez mreže.
     */
    function cacheUser(name, pin) {
      const clean = String(name || '').trim();
      const key = userKey(clean);
      if (!key) return null;
      const t = now();
      const salt = makeSalt();
      data.users[key] = Object.assign({ createdAt: t }, data.users[key] || {}, {
        key, name: clean, salt, pinHash: hashPin(salt, String(pin || '')),
        lastLoginAt: t, failed: 0, lockedUntil: 0
      });
      save();
      return publicUser(data.users[key]);
    }

    /** Igrači s ovog uređaja, zadnje prijavljeni prvi – nudimo ih pri povratku. */
    function recentUsers(limit) {
      return Object.values(data.users)
        .sort((a, b) => b.lastLoginAt - a.lastLoginAt)
        .slice(0, limit || 8)
        .map(publicUser);
    }

    function addGame(record) {
      data.games.push(record);
      if (data.games.length > MAX_GAMES) data.games.splice(0, data.games.length - MAX_GAMES);
      save();
    }

    /** Igre s poslužitelja: dodaje one kojih ovdje još nema. Vraća broj dodanih. */
    function importGames(list) {
      if (!Array.isArray(list)) return 0;
      const have = new Set(data.games.map(g => g.id));
      let added = 0;
      for (const g of list) {
        if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !g.id || have.has(g.id)) continue;
        if (!Array.isArray(g.players) || !Array.isArray(g.rounds) || !g.totals || typeof g.totals !== 'object') continue;
        data.games.push(g);
        have.add(g.id);
        added++;
      }
      if (added) {
        data.games.sort((a, b) => String(a.playedAt || '').localeCompare(String(b.playedAt || '')));
        if (data.games.length > MAX_GAMES) data.games.splice(0, data.games.length - MAX_GAMES);
        save();
      }
      return added;
    }

    function gamesFor(playerId) {
      return data.games.filter(g => g.players.some(p => p.id === playerId));
    }

    function getPref(name, fallback) {
      return name in data.prefs ? data.prefs[name] : fallback;
    }

    function setPref(name, value) {
      data.prefs[name] = value;
      save();
    }

    return {
      register, login, cacheUser, getUser, recentUsers, addGame, importGames, gamesFor, getPref, setPref,
      isPersistent: () => persistent
    };
  }

  return {
    STORAGE_KEY, MAX_ATTEMPTS, LOCK_MS,
    sha256, userKey, validateUsername, validatePin, isWeakPin, generatePin, hashPin, createStore
  };
});
