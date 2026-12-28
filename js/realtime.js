/*
 * Online soba na javnoj stranici: "prisutnost" (presence) preko Supabase Realtime.
 * Mali klijent za Phoenix protokol (WebSocket), bez dodatnih biblioteka.
 * Poslužitelj promjene prisutnosti šalje u paketima (oko 1,5 s), pa se svaka promjena
 * šalje i kao "broadcast", koji stiže odmah. Redni broj (_s) pazi da starija prisutnost
 * ne pregazi noviju poruku.
 * Daje isto sučelje koje soba.js očekuje od sobe uživo:
 *   join(ime) → soba { presence(patch), peers(), onPeers(fn, onErr), onConnection(fn), leave(), connected }
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Realtime = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HEARTBEAT_MS = 25000;
  const JOIN_TIMEOUT_MS = 10000;
  const TRACK_GAP_MS = 150;      // više promjena u kratkom razmaku šalje se kao jedna (ograničenje poruka u sekundi)
  const RETRY_MS = [1000, 2000, 4000, 8000, 15000];
  const WAKE_CHECK_MS = 4000;    // koliko se čeka odgovor poslužitelja nakon povratka u igru

  function randomKey() {
    const a = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let s = '';
    const buf = new Uint8Array(14);
    (typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(buf) : buf.forEach((_, i) => { buf[i] = Math.floor(Math.random() * 256); }));
    for (const b of buf) s += a[b % a.length];
    return s;
  }

  function err(code, message) {
    const e = new Error(message || code);
    e.code = code;
    return e;
  }

  /** Stanje prisutnosti: { ključ: [meta, …] } uz Phoenixove poruke presence_state i presence_diff. */
  function applyState(state) {
    const out = {};
    for (const [key, v] of Object.entries(state || {})) out[key] = (v && v.metas ? v.metas : []).slice();
    return out;
  }
  function applyDiff(cur, diff) {
    const out = Object.assign({}, cur);
    for (const [key, v] of Object.entries((diff && diff.leaves) || {})) {
      const gone = new Set((v.metas || []).map(m => m.phx_ref));
      const left = (out[key] || []).filter(m => !gone.has(m.phx_ref));
      if (left.length) out[key] = left; else delete out[key];
    }
    for (const [key, v] of Object.entries((diff && diff.joins) || {})) {
      const replaced = new Set((v.metas || []).map(m => m.phx_ref_prev).filter(Boolean));
      out[key] = (out[key] || []).filter(m => !replaced.has(m.phx_ref)).concat(v.metas || []);
    }
    return out;
  }
  function stripMeta(m) {
    const p = Object.assign({}, m);
    delete p.phx_ref;
    delete p.phx_ref_prev;
    delete p._s;
    return p;
  }
  /** Novije od dvaju stanja istog igrača: prisutnost s poslužitelja ili brza poruka. */
  function newer(meta, fast) {
    if (!fast) return meta;
    return (Number(fast._s) || 0) > (Number(meta && meta._s) || 0) ? fast : meta;
  }

  /**
   * @param {{url: string, key: string}} cfg  adresa Supabase projekta i javni ključ
   * @param {object} [env]  { WebSocket, setTimeout, clearTimeout, setInterval, clearInterval } (za testove)
   */
  function create(cfg, env) {
    const e = env || {};
    const WS = e.WebSocket || (typeof WebSocket !== 'undefined' ? WebSocket : null);
    if (!cfg || !cfg.url || !cfg.key || !WS) return null;
    const setT = e.setTimeout || setTimeout, clearT = e.clearTimeout || clearTimeout;
    const setI = e.setInterval || setInterval, clearI = e.clearInterval || clearInterval;
    const wsUrl = String(cfg.url).replace(/\/+$/, '').replace(/^http/, 'ws') +
      '/realtime/v1/websocket?apikey=' + encodeURIComponent(cfg.key) + '&vsn=1.0.0';

    function join(name) {
      const topic = 'realtime:' + name;
      const myKey = randomKey();
      const mine = {};
      let ws = null, ref = 0, joinRef = null, joined = false, left = false;
      let metas = {};
      let fast = {};             // ključ → zadnje stanje iz brze poruke
      let seq = 0;
      let heartbeat = null, trackTimer = null, retry = 0, retryTimer = null;
      let connected = false;
      let lastMsg = 0, wakeCheck = null;
      const peerFns = [], connFns = [];
      let firstJoin = null;

      const notifyPeers = () => peerFns.forEach(([fn]) => { try { fn(); } catch (x) { /* slušač ne smije srušiti sobu */ } });
      const notifyError = x => peerFns.forEach(([, onErr]) => { if (onErr) try { onErr(x); } catch (y) { /* isto */ } });
      function setConnected(v) {
        if (connected === v) return;
        connected = v;
        connFns.forEach(fn => { try { fn(v); } catch (x) { /* isto */ } });
      }

      function send(event, payload, t) {
        if (!ws || ws.readyState !== 1) return null;
        const r = String(++ref);
        // Prijava u kanal nosi vlastiti ref kao join_ref; poruke s drugim join_ref poslužitelj odbacuje.
        const jr = t === 'phoenix' ? null : event === 'phx_join' ? r : joinRef;
        ws.send(JSON.stringify({ topic: t || topic, event, payload, ref: r, join_ref: jr }));
        return r;
      }

      function track() {
        trackTimer = null;
        if (!joined) return;
        const payload = Object.assign({}, mine, { _s: ++seq });
        send('presence', { type: 'presence', event: 'track', payload });
        send('broadcast', { type: 'broadcast', event: 'p', payload: { k: myKey, p: payload } });
      }
      function scheduleTrack() {
        if (!trackTimer) trackTimer = setT(track, TRACK_GAP_MS);
      }

      function connect() {
        metas = {};
        fast = {};
        joined = false;
        let sock;
        try { sock = new WS(wsUrl); } catch (x) { onClose(); return; }
        ws = sock;
        sock.onopen = () => {
          if (ws !== sock) return;
          joinRef = send('phx_join', {
            config: { broadcast: { ack: false, self: false }, presence: { key: myKey, enabled: true }, postgres_changes: [], private: false }
          });
          clearI(heartbeat);
          lastMsg = Date.now();
          heartbeat = setI(() => {
            // Mobitel je mogao "zaspati": ako poslužitelj dugo šuti, veza je mrtva i treba je obnoviti.
            if (Date.now() - lastMsg > HEARTBEAT_MS * 2.2) { reconnectNow(); return; }
            send('heartbeat', {}, 'phoenix');
          }, HEARTBEAT_MS);
        };
        sock.onmessage = ev => {
          if (ws !== sock) return;
          lastMsg = Date.now();
          let m;
          try { m = JSON.parse(ev.data); } catch (x) { return; }
          if (!m || (m.topic !== topic && m.topic !== 'phoenix')) return;
          if (m.event === 'phx_reply' && m.ref === joinRef) {
            const ok = m.payload && m.payload.status === 'ok';
            if (!ok) {
              const reason = (m.payload && m.payload.response && (m.payload.response.reason || m.payload.response.message)) || 'join';
              if (firstJoin) { firstJoin.reject(err(/limit|too many/i.test(reason) ? 'limit_reached' : 'join_failed', reason)); firstJoin = null; }
              else notifyError(err('join_failed', reason));
              return;
            }
            joined = true;
            retry = 0;
            setConnected(true);
            if (Object.keys(mine).length) track();
            if (firstJoin) { firstJoin.resolve(); firstJoin = null; }
          } else if (m.event === 'presence_state') {
            metas = applyState(m.payload);
            notifyPeers();
          } else if (m.event === 'presence_diff') {
            metas = applyDiff(metas, m.payload);
            for (const k of Object.keys(fast)) if (!metas[k]) delete fast[k];   // igrač je otišao
            notifyPeers();
          } else if (m.event === 'broadcast' && m.payload && m.payload.event === 'p') {
            const b = m.payload.payload;
            if (!b || typeof b.k !== 'string' || !b.p || typeof b.p !== 'object' || b.k === myKey) return;
            const prev = fast[b.k];
            if (prev && (Number(prev._s) || 0) >= (Number(b.p._s) || 0)) return;
            fast[b.k] = b.p;
            if (metas[b.k]) notifyPeers();
          } else if (m.event === 'phx_error' || m.event === 'phx_close') {
            if (m.topic === topic && !left) { try { sock.close(); } catch (x) { /* već zatvoreno */ } }
          } else if (m.event === 'system' && m.payload && m.payload.status === 'error') {
            notifyError(err('system', m.payload.message));
          }
        };
        sock.onclose = () => { if (ws === sock) onClose(); };
        sock.onerror = () => { /* slijedi onclose */ };
      }

      // Odmah nova veza (npr. kad se igrač vrati u preglednik), bez čekanja na sljedeći pokušaj.
      function reconnectNow() {
        if (left) return;
        clearT(retryTimer); retryTimer = null;
        clearT(wakeCheck); wakeCheck = null;
        retry = 0;
        const old = ws;
        ws = null;
        clearI(heartbeat); heartbeat = null;
        joined = false;
        setConnected(false);
        try { if (old) { old.onclose = null; old.close(); } } catch (x) { /* već zatvoreno */ }
        connect();
      }

      // Povratak u igru (otključan ekran, povratak iz druge aplikacije, ponovno mreža):
      // provjeri živi li veza; ako poslužitelj ne odgovori za par sekundi, spoji se iznova.
      function wake() {
        if (left || firstJoin) return;
        if (!ws || ws.readyState > 1) { reconnectNow(); return; }
        if (ws.readyState !== 1) return;
        const before = lastMsg;
        send('heartbeat', {}, 'phoenix');
        clearT(wakeCheck);
        wakeCheck = setT(() => { wakeCheck = null; if (lastMsg === before) reconnectNow(); }, WAKE_CHECK_MS);
      }
      const doc = e.document || (typeof document !== 'undefined' ? document : null);
      const win = e.window || (typeof window !== 'undefined' ? window : null);
      const onVisible = () => { if (!doc || doc.visibilityState !== 'hidden') wake(); };
      if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', onVisible);
      if (win && win.addEventListener) { win.addEventListener('online', wake); win.addEventListener('pageshow', wake); }

      function onClose() {
        clearI(heartbeat);
        heartbeat = null;
        joined = false;
        if (left) return;
        setConnected(false);
        if (firstJoin && retry >= 2) { firstJoin.reject(err('connect_failed', 'Nema veze')); firstJoin = null; left = true; return; }
        const wait = RETRY_MS[Math.min(retry, RETRY_MS.length - 1)];
        retry++;
        retryTimer = setT(() => { retryTimer = null; if (!left) connect(); }, wait);
      }

      const room = {
        get connected() { return connected; },
        presence(patch) {
          for (const k of Object.keys(patch || {})) {
            if (patch[k] === null || patch[k] === undefined) delete mine[k]; else mine[k] = patch[k];
          }
          scheduleTrack();
          return Promise.resolve();
        },
        peers() {
          return Object.entries(metas).filter(([, list]) => list.length).map(([key, list]) => ({
            peer: key,
            presence: stripMeta(newer(list[list.length - 1], fast[key])),
            sameTab: key === myKey,
            kind: 'user',
            guest: false
          }));
        },
        onPeers(fn, onErr) {
          const entry = [fn, onErr];
          peerFns.push(entry);
          return () => { const i = peerFns.indexOf(entry); if (i >= 0) peerFns.splice(i, 1); };
        },
        onConnection(fn) {
          connFns.push(fn);
          return () => { const i = connFns.indexOf(fn); if (i >= 0) connFns.splice(i, 1); };
        },
        leave() {
          if (left) return Promise.resolve();
          left = true;
          clearT(trackTimer); clearT(retryTimer); clearI(heartbeat); clearT(wakeCheck);
          if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', onVisible);
          if (win && win.removeEventListener) { win.removeEventListener('online', wake); win.removeEventListener('pageshow', wake); }
          if (ws && ws.readyState === 1) {
            try { send('phx_leave', {}); } catch (x) { /* svejedno zatvaramo */ }
          }
          try { if (ws) ws.close(); } catch (x) { /* već zatvoreno */ }
          ws = null;
          metas = {};
          fast = {};
          return Promise.resolve();
        }
      };

      return new Promise((resolve, reject) => {
        const t = setT(() => {
          if (!firstJoin) return;
          firstJoin = null;
          room.leave();
          reject(err('timeout', 'Spajanje traje predugo'));
        }, JOIN_TIMEOUT_MS);
        firstJoin = {
          resolve: () => { clearT(t); resolve(room); },
          reject: x => { clearT(t); room.leave(); reject(x); }
        };
        connect();
      });
    }

    return { join };
  }

  return { create, applyState, applyDiff, newer, stripMeta, HEARTBEAT_MS, TRACK_GAP_MS };
});
