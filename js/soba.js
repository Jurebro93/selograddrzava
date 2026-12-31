/*
 * Online soba: svaki igrač igra na svom mobitelu.
 *
 * Protokol se oslanja samo na "prisutnost" (presence) sobe uživo: svaki igrač
 * objavljuje svoje stanje, a domaćin uz to i stanje igre. Prisutnost smije
 * postaviti svatko tko je u sobi, pa mogu igrati i oni koji artefakt smiju
 * samo gledati, a novi ili ponovno spojeni igrač odmah dobiva cijelo stanje.
 *
 * Igrač objavljuje:  v, n (ime), t (vrijeme ulaska), h (domaćin),
 *                    f: [runda, [kategorije s riječju]]  – kvačice uživo, bez riječi
 *                    s: runda                          – viknuo/la STOP
 *                    a: [runda, [riječi], ms]          – predani odgovori
 *                    vt: [runda, [[igrač, kategorija, 1|0], …]] – glasovi
 * Domaćin dodaje g: stanje igre (faza, slovo, popis igrača, riječi, odluke, bodovi).
 *
 * Bodove svaki uređaj računa sam iz istih podataka (riječi + odluke + rječnik),
 * pa svi vide isti rezultat, a stanje ostaje malo.
 *
 * Modul ne dira DOM i radi s bilo kojim objektom sobe koji ima
 * presence/peers/onPeers/leave (u testovima je to lažna soba u memoriji).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Soba = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'; // bez i, l, o, 0, 1
  const CODE_LEN = 4;
  const MAX_PLAYERS = 8;
  const NAME_MAX = 16;
  const WORD_MAX = 24;
  const PRESENCE_LIMIT = 3800; // platforma dopušta 4 KiB
  const COLLECT_MS = 4000;     // koliko domaćin čeka odgovore nakon STOP-a
  const GRACE_MS = 1500;       // zadrška zbog kašnjenja mreže
  const HOST_GONE_MS = 8000;
  const TAKEOVER_MS = 25000;   // ako se domaćin ne vrati, domaćin postaje igrač koji je najranije ušao
  const REACTIONS = ['👏', '😂', '😮', '🔥', '🤔', '👍'];
  const PHASES = ['lobby', 'play', 'stop', 'review', 'score', 'end'];

  // Kontrolni i nevidljivi znakovi ne smiju u prisutnost.
  const BAD = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ue000-\uf8ff]/g;

  function cleanText(s, max) {
    return String(s == null ? '' : s).replace(BAD, '').replace(/\s+/g, ' ').trim().slice(0, max);
  }
  const cleanName = s => cleanText(s, NAME_MAX);
  const cleanWord = s => cleanText(s, WORD_MAX);
  const sameName = (a, b) => cleanName(a).toLocaleLowerCase('hr') === cleanName(b).toLocaleLowerCase('hr');

  function clampInt(v, lo, hi, dflt) {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
  }

  function bytes(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return unescape(encodeURIComponent(s)).length;
  }

  function makeCode(rnd) {
    const r = rnd || Math.random;
    let s = '';
    for (let i = 0; i < CODE_LEN; i++) s += CODE_CHARS[Math.floor(r() * CODE_CHARS.length)];
    return s;
  }

  /** Kod kako ga je igrač upisao → kod sobe ili '' ako nije ispravan. */
  function normCode(s) {
    const c = String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return c.length === CODE_LEN && [...c].every(ch => CODE_CHARS.includes(ch)) ? c : '';
  }
  const roomName = code => 'gds-' + code;

  const isPlayer = p => !!p && p.kind !== 'agent' && !!p.presence && p.presence.v === 1 &&
    typeof p.presence.n === 'string' && !!cleanName(p.presence.n);
  const byJoin = (a, b) => (Number(a.presence.t) || 0) - (Number(b.presence.t) || 0) || (a.peer < b.peer ? -1 : 1);

  /** Domaćin je igrač koji se prijavio kao domaćin i najranije ušao. */
  function hostOf(players) {
    const hosts = players.filter(p => p.presence.h === 1).sort(byJoin);
    return hosts[0] || null;
  }

  function wordsOf(list, n) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(cleanWord(Array.isArray(list) ? list[i] : ''));
    return out;
  }

  /** Stanje igre iz domaćinove prisutnosti, očišćeno (podaci drugih su nepouzdani). */
  function readGame(raw, ctx) {
    if (!raw || typeof raw !== 'object' || !PHASES.includes(raw.ph)) return null;
    const cats = Array.isArray(raw.cats) ? [...new Set(raw.cats.filter(k => ctx.cats.includes(k)))] : [];
    const g = {
      ph: raw.ph,
      id: cleanText(raw.id, 24),
      cats,
      nr: clampInt(raw.nr, 1, 10, 5),
      sec: clampInt(raw.sec, 10, 600, 90),
      hard: raw.hard ? 1 : 0
    };
    if (g.ph === 'lobby') return g;
    g.ro = (Array.isArray(raw.ro) ? raw.ro : []).slice(0, MAX_PLAYERS)
      .filter(e => Array.isArray(e) && typeof e[0] === 'string' && e[0])
      .map(e => [e[0].slice(0, 64), cleanName(e[1]) || '?']);
    g.r = clampInt(raw.r, 0, 1e6, 0);
    g.n = clampInt(raw.n, 0, 10, 0);
    g.L = ctx.letters.includes(raw.L) ? raw.L : '';
    g.t0 = Number.isFinite(raw.t0) ? raw.t0 : 0;
    g.st = Array.isArray(raw.st) ? [clampInt(raw.st[0], 0, MAX_PLAYERS - 1, 0), clampInt(raw.st[1], 0, 6e5, 0)] : 0;
    g.w = Array.isArray(raw.w) ? g.ro.map((_, i) => wordsOf(raw.w[i], cats.length)) : null;
    g.ms = Array.isArray(raw.ms) ? g.ro.map((_, i) => clampInt(raw.ms[i], 0, 6e5, 0)) : null;
    g.dec = (Array.isArray(raw.dec) ? raw.dec : [])
      .filter(d => Array.isArray(d))
      .map(d => [clampInt(d[0], 0, MAX_PLAYERS - 1, 0), clampInt(d[1], 0, 30, 0), d[2] ? 1 : 0, d[3] ? 1 : 0]);
    // Odluke domaćina: priznaje (1) ili ne priznaje (0) pojedini odgovor, mimo rječnika.
    g.ov = (Array.isArray(raw.ov) ? raw.ov : []).slice(0, 200)
      .filter(d => Array.isArray(d))
      .map(d => [clampInt(d[0], 0, MAX_PLAYERS - 1, 0), clampInt(d[1], 0, 30, 0), d[2] ? 1 : 0]);
    g.hist = (Array.isArray(raw.hist) ? raw.hist : []).slice(0, 10)
      .filter(h => Array.isArray(h))
      .map(h => [ctx.letters.includes(h[0]) ? h[0] : '?', g.ro.map((_, i) => clampInt(Array.isArray(h[1]) ? h[1][i] : 0, 0, 999, 0))]);
    g.tot = g.ro.map((_, i) => clampInt(Array.isArray(raw.tot) ? raw.tot[i] : 0, 0, 99999, 0));
    if (!g.ro.length || !g.cats.length || (g.ph !== 'end' && !g.L)) return null;
    return g;
  }

  /**
   * Provjera i bodovi runde iz stanja igre: isto na svakom uređaju.
   * @returns {{cells: Array<Array<object>>, totals: number[], pending: Array<[number, number]>}}
   */
  function score(g, P, index) {
    const ids = g.ro.map((_, i) => 'p' + i);
    const cells = {};
    const pending = [];
    g.ro.forEach((_, i) => {
      cells[ids[i]] = {};
      g.cats.forEach((k, ci) => {
        const cell = P.checkAnswer(((g.w && g.w[i]) || [])[ci] || '', k, g.L, index);
        const ov = (g.ov || []).find(x => x[0] === i && x[1] === ci);
        if (ov && cell.status !== 'empty' && cell.status !== 'wrong-letter') {
          cell.status = 'unknown';
          cell.verdict = ov[2] ? 'accepted' : 'rejected';
          cell.judge = 'domacin';
        } else if (cell.status === 'unknown') {
          const d = (g.dec || []).find(x => x[0] === i && x[1] === ci);
          if (d) { cell.verdict = d[2] ? 'accepted' : 'rejected'; cell.judge = d[3] ? 'glasanje' : 'racunalo'; }
          else pending.push([i, ci]);
        }
        cells[ids[i]][k] = cell;
      });
    });
    const t = P.scoreRound(cells, ids, g.cats);
    return {
      cells: ids.map(id => g.cats.map(k => cells[id][k])),
      totals: ids.map(id => t[id]),
      pending
    };
  }

  /** Većina glasova odlučuje; neriješeno (ili nitko nije glasao) prepušta se sucu računalu. */
  function decide(yes, no, text, judge) {
    if (yes > no) return [1, 1];
    if (no > yes) return [0, 1];
    return [judge(text) === 'accepted' ? 1 : 0, 0];
  }

  /**
   * @param {object} o
   *   room      soba (NamedRoom) s presence, peers, onPeers, leave, connected, onConnection
   *   name      korisničko ime
   *   isHost    tko je napravio sobu (ili se vraća kao domaćin)
   *   fresh     soba je upravo napravljena (zauzet kod → sučelje otvara novu sobu)
   *   uid       stalna oznaka profila: prepoznaje staru vezu istog igrača nakon povratka
   *   code      kod sobe
   *   P, index  pravila i rječnik (za bodove i odluke)
   *   judge     sudac računalo: text => 'accepted' | 'rejected'
   *   cats      dopušteni ključevi kategorija
   *   letters   sva dopuštena slova; pool(hard) → slova za izvlačenje
   *   collectMs koliko domaćin najdulje čeka odgovore nakon STOP-a (sporija mreža → dulje)
   *   now, setTimeout, clearTimeout, rnd  (zamjenjivo u testovima)
   */
  function createSession(o) {
    const now = o.now || Date.now;
    const setT = o.setTimeout || setTimeout;
    const clearT = o.clearTimeout || clearTimeout;
    const rnd = o.rnd || Math.random;
    const collectMs = o.collectMs || COLLECT_MS;
    const ctx = { cats: o.cats, letters: o.letters };
    const mine = { v: 1, n: cleanName(o.name), t: now() };
    if (typeof o.uid === 'string' && o.uid) mine.u = o.uid.slice(0, 40);
    if (o.isHost) mine.h = 1;

    let hostG = null;          // samo domaćin: stanje igre koje objavljuje
    let seq = 0;               // redni broj runde kroz sve igre u sobi (stari odgovori se ne miješaju)
    let selfPeer = null;
    let connected = true;
    let closed = false;
    let lastGame = '';
    let hostMissingSince = null;
    let sawGame = false;       // je li ovaj uređaj već vidio stanje igre (inače se upravo vratio usred runde)
    const roundStart = {};     // runda → lokalno vrijeme početka
    const timers = { deadline: null, collect: null, pulse: null };
    const listeners = [];
    const unsubs = [];
    let state = null;
    let lastG = null;          // zadnje stanje igre koje je objavio (sada odsutni) domaćin
    let note = null;           // obavijest za sučelje: { becameHost } ili { lostHost }

    function send(patch) {
      for (const k of Object.keys(patch)) {
        if (patch[k] === null) delete mine[k]; else mine[k] = patch[k];
      }
      Promise.resolve()
        .then(() => o.room.presence(patch))
        .catch(e => listeners.forEach(fn => fn(state, { error: e })));
    }

    /** Objavi stanje igre; ako je preveliko, skrati najduže riječi. */
    function publish() {
      let g = hostG;
      for (const max of [WORD_MAX, 18, 14, 10]) {
        const test = max === WORD_MAX ? g : Object.assign({}, g, { w: g.w && g.w.map(ws => ws.map(w => w.slice(0, max))) });
        if (bytes(JSON.stringify(Object.assign({}, mine, { g: test }))) <= PRESENCE_LIMIT) { g = test; break; }
        g = test;
      }
      if (g !== hostG && g.w) hostG = Object.assign({}, hostG, { w: g.w });
      send({ g: hostG });
    }

    function view() {
      const list = (o.room.peers() || []).slice();
      const me = list.find(p => p.sameTab);
      if (me) selfPeer = me.peer;
      return list.map(p => (p.sameTab ? Object.assign({}, p, { presence: mine }) : p));
    }

    function answerOf(pres, r, n) {
      const a = pres && pres.a;
      if (!Array.isArray(a) || a[0] !== r || !Array.isArray(a[1])) return null;
      return { w: wordsOf(a[1], n), ms: clampInt(a[2], 0, 6e5, 0) };
    }
    function votesOf(pres, r) {
      const vt = pres && pres.vt;
      if (!Array.isArray(vt) || vt[0] !== r || !Array.isArray(vt[1])) return [];
      return vt[1].filter(x => Array.isArray(x)).map(x => [clampInt(x[0], 0, MAX_PLAYERS - 1, 0), clampInt(x[1], 0, 30, 0), x[2] ? 1 : 0]);
    }

    function compute() {
      const peers = view();
      // Isti profil s dvije veze (stara još nije istekla nakon povratka u preglednik): vrijedi novija.
      // Prepoznaje se po oznaci profila (u), ne po imenu – dvije različite Ane ostaju dvije.
      const all = peers.filter(isPlayer);
      const uid = p => (typeof p.presence.u === 'string' ? p.presence.u : '');
      const players = all.filter(p => !uid(p) || p.sameTab || !all.some(q => q !== p && uid(q) === uid(p) &&
        (q.sameTab || (Number(q.presence.t) || 0) > (Number(p.presence.t) || 0))));
      const host = hostOf(players);
      const g = !host ? null : host.sameTab ? hostG : readGame(host.presence.g, ctx);
      if (g && host && !host.sameTab) lastG = g;

      if (host || o.isHost) hostMissingSince = null;
      else if (hostMissingSince == null) hostMissingSince = now();

      const lobby = players.slice().sort((a, b) => (b.presence.h === 1) - (a.presence.h === 1) || byJoin(a, b))
        .map(p => ({ peer: p.peer, name: cleanName(p.presence.n), host: host ? p.peer === host.peer : false, me: !!p.sameTab, guest: !!p.guest }));

      const st = {
        ready: !!selfPeer, connected, code: o.code, isHost: !!o.isHost, me: selfPeer,
        host: host ? { peer: host.peer, name: cleanName(host.presence.n) } : null,
        hostGone: hostMissingSince != null && now() - hostMissingSince > HOST_GONE_MS,
        heir: null, takeoverIn: null,
        lobby, g, roster: [], myIdx: -1, stopBy: null, deadline: null, tally: [], submitted: 0, result: null
      };
      if (!host && lastG && lobby.length) {
        // Tko preuzima sobu ako se domaćin ne vrati: igrač koji je najranije ušao.
        const heir = players.slice().sort(byJoin)[0];
        st.heir = heir ? { peer: heir.peer, name: cleanName(heir.presence.n), me: !!heir.sameTab } : null;
        st.takeoverIn = hostMissingSince == null ? null : Math.max(0, TAKEOVER_MS - (now() - hostMissingSince));
      }
      if (!g || !g.ro) { if (g) sawGame = true; return st; }

      st.roster = g.ro.map(([peer, name], i) => {
        const p = players.find(x => x.peer === peer);
        const pres = p ? p.presence : {};
        const f = Array.isArray(pres.f) && pres.f[0] === g.r && Array.isArray(pres.f[1])
          ? [...new Set(pres.f[1].map(x => clampInt(x, 0, 30, -1)).filter(x => x >= 0 && x < g.cats.length))] : [];
        const ans = answerOf(pres, g.r, g.cats.length);
        if (ans) st.submitted++;
        // Reakcija (emoji) vrijedi samo u ovoj rundi: [runda, broj emojija, redni broj].
        const re = Array.isArray(pres.re) && pres.re[0] === g.r && REACTIONS[pres.re[1]] ? { e: REACTIONS[pres.re[1]], k: clampInt(pres.re[2], 0, 1e6, 0) } : null;
        return { i, peer, name, online: !!p, me: peer === selfPeer, found: f, stop: pres.s === g.r, submitted: !!ans, answer: ans, react: re, presence: pres };
      });
      st.myIdx = st.roster.findIndex(r => r.me);

      if (g.ph === 'play' || g.ph === 'stop') {
        if (g.st) st.stopBy = { i: g.st[0], ms: g.st[1] };
        else {
          const s = st.roster.find(r => r.online && r.stop);
          if (s) st.stopBy = { i: s.i, ms: null };
        }
        if (roundStart[g.r] == null) {
          // Tko je gledao kako runda počinje, broji od trenutka kad ju je vidio (satovi uređaja se
          // mogu razlikovati). Tko se vratio usred runde, procjenjuje koliko je vremena prošlo.
          const late = now() - g.t0;
          roundStart[g.r] = !sawGame && late > 0 && late < g.sec * 1000 ? now() - late : now();
        }
        st.deadline = roundStart[g.r] + g.sec * 1000;
      }

      if ((g.ph === 'review' || g.ph === 'score') && g.w) {
        st.result = score(g, o.P, o.index);
        const myVotes = votesOf(mine, g.r);
        st.tally = st.result.pending.map(([pi, ci]) => {
          const yes = [], no = [];
          st.roster.forEach(r => {
            if (r.i === pi) return;
            const v = votesOf(r.presence, g.r).find(x => x[0] === pi && x[1] === ci);
            if (v) (v[2] ? yes : no).push(r.i);
          });
          const m = myVotes.find(x => x[0] === pi && x[1] === ci);
          const voters = st.roster.filter(r => r.online && r.i !== pi).length;
          return { pi, ci, yes, no, mine: m ? m[2] : null, voters, done: yes.length + no.length >= voters };
        });
      }
      sawGame = true;
      return st;
    }

    // ---------- Domaćin ----------
    function clearTimer(k) { if (timers[k]) { clearT(timers[k]); timers[k] = null; } }

    function startRound() {
      clearTimer('collect');
      const used = hostG.hist.map(h => h[0]);
      const L = o.P.drawLetter(o.pool(!!hostG.hard), used, rnd);
      seq++;
      hostG = Object.assign({}, hostG, { ph: 'play', r: seq, n: hostG.hist.length + 1, L, t0: now(), st: 0, w: null, ms: null, dec: [], ov: [] });
      publish();
      clearTimer('deadline');
      timers.deadline = setT(() => { timers.deadline = null; if (hostG && hostG.ph === 'play') { stopRound(0); update(); } }, hostG.sec * 1000 + GRACE_MS);
    }

    function stopRound(st) {
      clearTimer('deadline');
      hostG = Object.assign({}, hostG, { ph: 'stop', st });
      publish();
      clearTimer('collect');
      timers.collect = setT(() => { timers.collect = null; if (hostG && hostG.ph === 'stop') { collect(); update(); } }, collectMs);
    }

    /** @param {object} [fresh] stanje upravo izračunato iz sobe (inače se računa sada, nikad iz starog). */
    function collect(fresh) {
      clearTimer('collect');
      const s = fresh && fresh.g === hostG ? fresh : compute();
      const w = s.roster.map(r => (r.answer ? r.answer.w : wordsOf([], hostG.cats.length)));
      const ms = s.roster.map(r => (r.answer ? r.answer.ms : hostG.sec * 1000));
      hostG = Object.assign({}, hostG, { w, ms, dec: [], ov: [] });
      const res = score(hostG, o.P, o.index);
      hostG.ph = res.pending.length ? 'review' : 'score';
      publish();
    }

    function finalize(st) {
      const s = st || compute();
      if (!hostG || hostG.ph !== 'review' || !s.result) return;
      const dec = s.tally.map(t => {
        const text = hostG.w[t.pi][t.ci];
        return [t.pi, t.ci].concat(decide(t.yes.length, t.no.length, text, o.judge));
      });
      hostG = Object.assign({}, hostG, { ph: 'score', dec });
      publish();
    }

    /** Domaćin reagira na promjene u sobi. Vraća true ako je promijenio stanje. */
    function hostStep(s) {
      if (!hostG || !hostG.ro) return false;
      let changed = false;
      // Igrač koji je ponovno učitao stranicu dobiva novu oznaku: prepoznaj ga po imenu.
      const present = s.lobby;
      hostG.ro.forEach((e, i) => {
        if (present.some(p => p.peer === e[0])) return;
        const cand = present.find(p => !hostG.ro.some(x => x[0] === p.peer) && sameName(p.name, e[1]));
        if (cand) {
          const ro = hostG.ro.map(x => x.slice());
          ro[i][0] = cand.peer;
          hostG = Object.assign({}, hostG, { ro });
          changed = true;
        }
      });
      if (changed) { publish(); return true; }

      if (hostG.ph === 'play') {
        const who = s.roster.find(r => r.online && r.stop);
        if (who) { stopRound([who.i, Math.max(0, now() - hostG.t0)]); return true; }
      } else if (hostG.ph === 'stop') {
        if (s.roster.every(r => !r.online || r.submitted)) { collect(s); return true; }
      } else if (hostG.ph === 'review') {
        if (s.tally.every(t => t.done)) { finalize(s); return true; }
      }
      return false;
    }

    /** Ovaj uređaj postaje domaćin i nastavlja igru od zadnjeg stanja koje je vidio. */
    function claimHost() {
      o.isHost = true;
      mine.h = 1;
      if (lastG) {
        hostG = Object.assign({}, lastG);
        seq = Math.max(seq, lastG.r || 0);
      } else {
        hostG = { ph: 'lobby', id: '', cats: (o.settings && o.settings.cats) || [], nr: (o.settings && o.settings.nr) || 5, sec: (o.settings && o.settings.sec) || 90, hard: o.settings && o.settings.hard ? 1 : 0 };
      }
      send({ h: 1 });
      publish();
      // Runda je bila u tijeku: završava se sada i skupljaju se odgovori svih igrača.
      if (hostG.ph === 'play') stopRound(0);
      else if (hostG.ph === 'stop') { clearTimer('collect'); timers.collect = setT(() => { timers.collect = null; if (hostG && hostG.ph === 'stop') { collect(); update(); } }, collectMs); }
      note = { becameHost: true };
    }
    /** Drugi je igrač već domaćin (npr. preuzeo je sobu dok ovog nije bilo): ovaj uređaj igra dalje kao gost. */
    function demote() {
      o.isHost = false;
      delete mine.h;
      clearTimer('deadline');
      clearTimer('collect');
      hostG = null;
      send({ h: null });
      note = { lostHost: true };
    }

    function update() {
      if (closed) return;
      let s = compute();
      if (o.isHost && !o.fresh && s.host && s.me && s.host.peer !== s.me) { demote(); s = compute(); }
      else if (!o.isHost && s.connected && s.heir && s.heir.me && s.takeoverIn === 0) { claimHost(); s = compute(); }
      if (o.isHost && hostStep(s)) s = compute();
      // Nova igra u sobi: obriši svoje stare kvačice, odgovore i glasove.
      const gid = s.g && s.g.id ? s.g.id : '';
      if (gid && gid !== lastGame) {
        lastGame = gid;
        if (mine.f || mine.s != null || mine.a || mine.vt || mine.re) send({ f: null, s: null, a: null, vt: null, re: null });
      }
      state = s;
      const info = note;
      note = null;
      listeners.slice().forEach(fn => fn(s, info));
    }

    function pulse() {
      timers.pulse = setT(() => { if (!closed) { update(); pulse(); } }, 1000);
    }

    // ---------- Spajanje ----------
    send(Object.assign({}, mine));
    if (o.isHost) {
      hostG = { ph: 'lobby', id: '', cats: (o.settings && o.settings.cats) || [], nr: (o.settings && o.settings.nr) || 5, sec: (o.settings && o.settings.sec) || 90, hard: o.settings && o.settings.hard ? 1 : 0 };
      publish();
    }
    unsubs.push(o.room.onPeers(() => update(), e => listeners.forEach(fn => fn(state, { error: e }))));
    if (typeof o.room.onConnection === 'function') {
      unsubs.push(o.room.onConnection(c => { connected = !!c; update(); }));
    }
    pulse();

    const api = {
      get state() { return state || compute(); },
      onChange(fn) { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },

      // Domaćin
      configure(settings) {
        if (!o.isHost || !hostG || hostG.ph !== 'lobby') return;
        hostG = Object.assign({}, hostG, {
          cats: settings.cats.filter(k => ctx.cats.includes(k)),
          nr: clampInt(settings.nr, 1, 10, 5), sec: clampInt(settings.sec, 10, 600, 90), hard: settings.hard ? 1 : 0
        });
        publish();
        update();
      },
      start() {
        if (!o.isHost || !hostG || !['lobby', 'end'].includes(hostG.ph)) return false;
        const s = compute();
        const people = s.lobby.slice(0, MAX_PLAYERS);
        if (people.length < 2 || hostG.cats.length < 3) return false;
        // Isto ime dvaput: drugi dobiva broj.
        const names = [];
        const ro = people.map(p => {
          let name = p.name, k = 2;
          while (names.some(x => sameName(x, name))) name = cleanName(p.name.slice(0, NAME_MAX - 2) + ' ' + k++);
          names.push(name);
          return [p.peer, name];
        });
        hostG = {
          ph: 'lobby', id: makeCode(rnd) + makeCode(rnd), cats: hostG.cats, nr: hostG.nr, sec: hostG.sec, hard: hostG.hard,
          ro, r: seq, n: 0, L: '', t0: 0, st: 0, w: null, ms: null, dec: [], hist: [], tot: ro.map(() => 0)
        };
        startRound();
        update();
        return true;
      },
      finalize() { if (o.isHost) { finalize(); update(); } },
      /** Domaćin priznaje (v = 1) ili ne priznaje (v = 0) odgovor; null vraća odluku rječnika/glasanja. */
      override(pi, ci, v) {
        if (!o.isHost || !hostG || (hostG.ph !== 'review' && hostG.ph !== 'score')) return;
        const ov = (hostG.ov || []).filter(x => !(x[0] === pi && x[1] === ci));
        if (v === 0 || v === 1) ov.push([pi, ci, v]);
        hostG = Object.assign({}, hostG, { ov });
        publish();
        update();
      },
      next() {
        if (!o.isHost || !hostG || hostG.ph !== 'score') return;
        const res = score(hostG, o.P, o.index);
        const hist = hostG.hist.concat([[hostG.L, res.totals]]);
        const tot = hostG.tot.map((t, i) => t + res.totals[i]);
        hostG = Object.assign({}, hostG, { hist, tot });
        if (hist.length >= hostG.nr) {
          hostG = Object.assign({}, hostG, { ph: 'end' });
          publish();
        } else startRound();
        update();
      },
      toLobby() {
        if (!o.isHost || !hostG) return;
        clearTimer('deadline');
        clearTimer('collect');
        hostG = { ph: 'lobby', id: '', cats: hostG.cats, nr: hostG.nr, sec: hostG.sec, hard: hostG.hard };
        publish();
        update();
      },

      // Igrač
      found(r, list) { send({ f: [r, list.slice(0, 30)] }); update(); },
      stop(r) { send({ s: r }); update(); },
      react(r, emoji) {
        const i = REACTIONS.indexOf(emoji);
        if (i < 0) return;
        const k = (Array.isArray(mine.re) ? clampInt(mine.re[2], 0, 1e6, 0) : 0) + 1;
        send({ re: [r, i, k] });
        update();
      },
      submit(r, words, ms) { send({ a: [r, words.map(cleanWord), clampInt(ms, 0, 6e5, 0)] }); update(); },
      vote(r, pi, ci, v) {
        const list = votesOf(mine, r).filter(x => !(x[0] === pi && x[1] === ci));
        if (v === 0 || v === 1) list.push([pi, ci, v]);
        send({ vt: [r, list] });
        update();
      },

      leave() {
        if (closed) return Promise.resolve();
        closed = true;
        Object.keys(timers).forEach(clearTimer);
        unsubs.forEach(u => { try { u(); } catch (e) { /* već odjavljeno */ } });
        listeners.length = 0;
        return Promise.resolve().then(() => o.room.leave()).catch(() => {});
      }
    };
    return api;
  }

  return {
    CODE_CHARS, CODE_LEN, MAX_PLAYERS, NAME_MAX, WORD_MAX, COLLECT_MS, GRACE_MS, TAKEOVER_MS, HOST_GONE_MS,
    REACTIONS, makeCode, normCode, roomName, cleanName, cleanWord, readGame, score, decide, hostOf, createSession, bytes
  };
});
