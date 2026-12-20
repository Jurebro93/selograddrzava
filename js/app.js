/*
 * Sučelje igre: prijava, izbornik, postavke (2–6 igrača), runde s kartom uživo,
 * usporedba, kraj igre, statistika i pravilnik.
 * Ovisi o: Pravila, Rjecnik, Korisnici, Statistika, Racunalo, Karta.
 */
{
  const P = window.Pravila, R = window.Rjecnik, K = window.Korisnici, ST = window.Statistika, B = window.Racunalo, M = window.Karta;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sel = s => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));
  const reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  const index = P.buildIndex(R.WORDS);
  const CAT = Object.fromEntries(R.CATEGORIES.map(c => [c.key, c]));
  const LABELS = Object.fromEntries(R.CATEGORIES.map(c => [c.key, c.label.replace(' (marka)', '')]));
  const DEFAULT_CATS = R.CATEGORIES.filter(c => c.default).map(c => c.key);
  const MAX_PLAYERS = 6;
  const COLORS = ['#2f6bff', '#ff6a3d', '#9b5de5', '#e83f8c', '#0f9fb5', '#8a5a2b'];
  const BOT_NAMES = ['Olovka', 'Gumica', 'Šiljilo', 'Spajalica', 'Bilježnica'];
  const ALPHABET = ['A', 'B', 'C', 'Č', 'Ć', 'D', 'Dž', 'Đ', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'Lj',
    'M', 'N', 'Nj', 'O', 'P', 'R', 'S', 'Š', 'T', 'U', 'V', 'Z', 'Ž'];
  const CROWN = '<svg class="crown" viewBox="0 0 60 40" aria-hidden="true"><path d="M4 36 8 8l14 14L30 4l8 18L52 8l4 28z" fill="#ffd23f" stroke="#1b2140" stroke-width="3.5" stroke-linejoin="round"/></svg>';

  let backend = null;
  try { backend = window.localStorage; backend.getItem('gds.probe'); } catch (e) { backend = null; }
  const store = K.createStore(backend);

  const saved = store.getPref('settings', {}) || {};
  const S = {
    // Igrači u igri: [{ id, key, name, bot, level }]; prvi je onaj tko je prijavljen (domaćin).
    players: [],
    slot: 0, // 0 = prijava domaćina, 'add' = dodavanje igrača u postavkama
    recent: [],
    pending: null,
    settings: {
      categories: (Array.isArray(saved.categories) ? saved.categories : DEFAULT_CATS).filter(k => CAT[k]),
      rounds: [3, 5, 7, 10].includes(saved.rounds) ? saved.rounds : 5,
      roundTime: [60, 90, 120, 180].includes(saved.roundTime) ? saved.roundTime : 90,
      hard: !!saved.hard,
      botLevel: B.LEVELS[saved.botLevel] ? saved.botLevel : 'srednje'
    },
    game: null,
    timer: null,
    spin: null,
    idle: null,
    map: null,
    reviewMap: null,
    fieldTimers: {},
    ai: null,
    statsFor: null,
    statsBack: 'menu',
    rulesBack: 's-login'
  };
  if (S.settings.categories.length < 3) S.settings.categories = DEFAULT_CATS.slice();

  // ---------- Pomoćne ----------
  const initial = name => P.firstLetter(name) || '?';
  const humans = () => S.players.filter(p => !p.bot);
  const bots = () => S.players.filter(p => p.bot);
  const byId = id => S.players.find(p => p.id === id);
  const colorOf = pid => COLORS[Math.max(0, S.players.findIndex(p => p.id === pid))];
  const mapPlayers = () => S.players.map((p, i) => ({ id: p.id, name: p.name, color: COLORS[i] }));
  const shortName = p => (p.bot ? p.name.replace(/ \([^)]*\)$/, '') : p.name);
  const num = n => (typeof n === 'number' ? n.toLocaleString('hr-HR') : n);
  const joinNames = list => (list.length < 2 ? (list[0] || '') : list.slice(0, -1).join(', ') + ' i ' + list[list.length - 1]);

  function show(id) {
    stopIdle();
    document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== id; });
    window.scrollTo(0, 0);
    renderWho();
  }

  // Igrači u zaglavlju (s više od 3 igrača na mobitelu samo kružići u bojama).
  function renderWho() {
    const who = $('who');
    who.classList.toggle('many', S.players.length > 3);
    who.innerHTML = S.players.map((p, i) =>
      `<span title="${esc(p.name)}"><i style="--pc:${COLORS[i]}"></i><em>${esc(p.name)}</em></span>`).join('');
  }

  let toastTimer = null;
  function toast(text, ms) {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms || 3500);
  }

  function ago(ts) {
    const d = Math.floor((Date.now() - ts) / 1000);
    if (d < 60) return 'upravo sada';
    if (d < 3600) return `prije ${Math.floor(d / 60)} min`;
    if (d < 86400) return `prije ${Math.floor(d / 3600)} h`;
    const days = Math.floor(d / 86400);
    return days === 1 ? 'jučer' : `prije ${days} dana`;
  }

  function fmtDate(iso) {
    const d = new Date(iso);
    return d.toLocaleDateString('hr-HR', { day: 'numeric', month: 'numeric' }) + ' ' +
      d.toLocaleTimeString('hr-HR', { hour: '2-digit', minute: '2-digit' });
  }

  // Hrvatska množina: 1 riječ, 2–4 riječi, 5+ riječi.
  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }

  function figures(items) {
    return `<div class="figures">${items.map(([v, l]) => `<div class="fig"><b>${esc(num(v))}</b><span>${esc(l)}</span></div>`).join('')}</div>`;
  }

  function seg(id, options, current, onPick) {
    const el = $(id);
    el.innerHTML = options.map(([v, label]) =>
      `<button type="button" data-v="${esc(v)}" aria-pressed="${String(v) === String(current)}">${esc(label)}</button>`).join('');
    el.onclick = e => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      el.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      onPick(b.dataset.v);
    };
  }

  function stopTimer() {
    clearInterval(S.timer);
    clearInterval(S.spin);
    Object.values(S.fieldTimers).forEach(clearTimeout);
    S.fieldTimers = {};
    S.timer = null;
    S.spin = null;
  }

  // Figurica u izborniku šeta po otoku.
  function startIdle(map, pid, cats) {
    stopIdle();
    if (reduceMotion || !cats.length) return;
    S.idle = setInterval(() => map.moveTo(pid, cats[Math.floor(Math.random() * cats.length)]), 2300);
  }
  function stopIdle() { clearInterval(S.idle); S.idle = null; }

  // Računala dobivaju imena i oznake: jedno je "Računalo", više njih su školski pribor.
  function newBot(level) { return { id: '', key: null, name: '', bot: true, level }; }
  function refreshBots() {
    const list = bots();
    list.forEach((b, i) => {
      const lvl = B.LEVELS[b.level].label.toLowerCase();
      b.name = `${list.length === 1 ? 'Računalo' : BOT_NAMES[i]} (${lvl})`;
      b.id = list.length === 1 ? 'bot:' + b.level : `bot:${b.level}:${i + 1}`;
    });
  }

  // ---------- Prijava: korisničko ime + PIN ----------
  function openLogin(slot) {
    S.slot = slot;
    S.pending = null;
    const adding = slot !== 0;
    $('login-slot').textContent = `Igrač ${adding ? S.players.length + 1 : 1}`;
    $('login-title').textContent = adding ? 'Tko se pridružuje?' : 'Tko igra?';
    const taken = new Set(adding ? humans().map(p => p.key) : []);
    S.recent = store.recentUsers().filter(u => !taken.has(u.key));
    const hasRecent = S.recent.length > 0;
    $('login-lead').textContent = hasRecent
      ? 'Svaki igrač ima svoju kućicu na otoku. Dodirni svoju i potvrdi da si to ti.'
      : 'Upiši korisničko ime i dobit ćeš svoju kućicu na otoku. Igra pamti sve tvoje rezultate.';
    $('recent-list').innerHTML = S.recent.map(u =>
      `<button type="button" class="chip" data-key="${esc(u.key)}"><span class="avatar">${esc(initial(u.name))}</span>` +
      `<span>${esc(u.name)}<br><small>${esc(ago(u.lastLoginAt))}</small></span></button>`).join('');
    $('login-recent').hidden = !hasRecent;
    $('pin-form').hidden = true;
    $('reg-form').hidden = hasRecent;
    $('reg-cancel').hidden = !hasRecent;
    $('login-back').hidden = !adding;
    $('reg-name').value = '';
    $('reg-pin').value = K.generatePin();
    $('reg-msg').textContent = '';
    $('storage-note').textContent = store.isPersistent()
      ? 'Prototip: profili i statistika spremaju se samo u ovom pregledniku, na ovom uređaju.'
      : 'Pohrana preglednika nije dostupna: profili i statistika vrijede samo dok je stranica otvorena.';
    M.create($('login-map'), { categories: S.settings.categories, labels: LABELS, homes: S.recent, onHome: chooseUser });
    show('s-login');
  }

  function chooseUser(key) {
    const u = S.recent.find(x => x.key === key);
    if (!u) return;
    S.pending = u;
    $('pin-title').textContent = `Bok, ${u.name}!`;
    $('pin-input').value = '';
    $('pin-msg').textContent = '';
    $('login-recent').hidden = true;
    $('reg-form').hidden = true;
    $('pin-form').hidden = false;
    $('pin-form').scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    $('pin-input').focus({ preventScroll: true });
  }

  $('recent-list').addEventListener('click', e => {
    const b = e.target.closest('[data-key]');
    if (b) chooseUser(b.dataset.key);
  });

  function submitPin() {
    if (!S.pending) return;
    const res = store.login(S.pending.name, $('pin-input').value);
    $('pin-input').value = '';
    if (res.user) return loggedIn(res.user, null);
    $('pin-msg').textContent = res.lockedFor
      ? `${res.error} Pokušaj ponovno za ${res.lockedFor} s.`
      : res.attemptsLeft != null ? `${res.error} Preostalo pokušaja: ${res.attemptsLeft}.` : res.error;
  }

  $('pin-input').addEventListener('input', e => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (e.target.value.length === 4) submitPin();
  });
  $('pin-form').addEventListener('submit', e => { e.preventDefault(); submitPin(); });
  $('pin-cancel').addEventListener('click', () => openLogin(S.slot));

  $('show-reg').addEventListener('click', () => {
    $('login-recent').hidden = true;
    $('reg-form').hidden = false;
    $('reg-name').focus();
  });
  $('reg-cancel').addEventListener('click', () => openLogin(S.slot));
  $('reg-newpin').addEventListener('click', () => { $('reg-pin').value = K.generatePin(); });
  $('reg-pin').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });
  $('reg-form').addEventListener('submit', e => {
    e.preventDefault();
    const pin = $('reg-pin').value;
    const res = store.register($('reg-name').value, pin);
    if (res.error) { $('reg-msg').textContent = res.error; return; }
    loggedIn(res.user, pin);
  });
  $('login-back').addEventListener('click', () => openSetup());
  $('login-rules').addEventListener('click', () => openRules());

  function loggedIn(user, newPin) {
    const p = { id: user.id, key: user.key, name: user.name, bot: false };
    if (newPin) toast(`Profil ${user.name} je spremljen. Tvoj PIN je ${newPin} – zapamti ga!`, 7000);
    else toast(`Dobro došli natrag, ${user.name}!`);
    if (S.slot === 0) { S.players = [p]; openMenu(); return; }
    // Novi igrač ulazi prije računala, da ljudi budu na početku popisa.
    const firstBot = S.players.findIndex(x => x.bot);
    if (firstBot < 0) S.players.push(p); else S.players.splice(firstBot, 0, p);
    openSetup();
  }

  // ---------- Izbornik ----------
  function openMenu() {
    stopTimer();
    S.game = null;
    const me = S.players[0];
    if (!me) return openLogin(0);
    S.players = [me];
    $('menu-hello').textContent = `Bok, ${me.name}!`;
    const st = ST.computeStats(me.id, store.gamesFor(me.id));
    $('menu-stats').innerHTML = st.games
      ? figures([[st.games, plural(st.games, 'odigrana igra', 'odigrane igre', 'odigranih igara')],
        [st.winRate + '%', 'pobjeda'], [st.avgRound, 'bodova po rundi'], [st.streak, 'pobjeda zaredom']])
      : '<p class="lead muted">Izvuci slovo, pronađi riječi i skači po otoku. Statistika se puni sama, u pozadini, dok igraš.</p>';
    show('s-menu');
    const map = M.create($('menu-map'), { categories: S.settings.categories, labels: LABELS, players: mapPlayers() });
    startIdle(map, me.id, S.settings.categories);
  }

  $('go-bot').addEventListener('click', () => { S.players = [S.players[0], newBot(S.settings.botLevel)]; openSetup(); });
  $('go-group').addEventListener('click', () => { S.players = [S.players[0]]; openSetup(); });
  $('go-stats').addEventListener('click', () => openStats('menu'));
  $('go-rules').addEventListener('click', () => openRules());
  $('logout').addEventListener('click', () => { S.players = []; openLogin(0); });

  // ---------- Postavke ----------
  function renderSetup() {
    refreshBots();
    renderWho();
    const n = S.players.length, h = humans().length, nb = n - h;
    $('setup-mode').textContent = h > 1
      ? `Igra u društvu · ${h} ${plural(h, 'igrač', 'igrača', 'igrača')} na ovom uređaju${nb ? ` i ${nb} ${plural(nb, 'računalo', 'računala', 'računala')}` : ''}`
      : nb ? `Igra protiv ${nb === 1 ? 'računala' : nb + ' računala'}` : 'Nova igra';
    $('setup-vs').textContent = n < 2 ? 'Tko još igra?' : n <= 3 ? joinNames(S.players.map(shortName)) : `${n} igrača`;

    $('pl-count').textContent = `(${n} od ${MAX_PLAYERS})`;
    $('pl-list').innerHTML = S.players.map((p, i) =>
      `<div class="pl" style="--pc:${COLORS[i]}"><span class="av">${esc(initial(p.name))}</span>` +
      `<span class="nm">${esc(shortName(p))}<small>${i === 0 ? 'prijavljen profil · ' : ''}${p.bot ? 'računalo' : 'igra na ovom uređaju'}</small></span>` +
      (p.bot ? `<span class="seg mini" role="group" aria-label="Razina: ${esc(shortName(p))}">${Object.entries(B.LEVELS).map(([k, v]) =>
        `<button type="button" data-i="${i}" data-lvl="${k}" aria-pressed="${p.level === k}">${esc(v.label)}</button>`).join('')}</span>` : '') +
      (i === 0 ? '' : `<button type="button" class="x" data-rm="${i}" aria-label="Ukloni: ${esc(shortName(p))}">×</button>`) +
      '</div>').join('');
    $('add-human').disabled = n >= MAX_PLAYERS;
    $('add-bot').disabled = n >= MAX_PLAYERS;
    $('pl-hint').textContent = n < 2
      ? 'Dodaj igrače koji igraju na ovom uređaju (pišu jedan za drugim) ili računala.'
      : n >= MAX_PLAYERS ? `Najviše ${MAX_PLAYERS} igrača.` : '';

    $('cat-list').innerHTML = R.CATEGORIES.map(c =>
      `<button type="button" class="chip" data-k="${c.key}" aria-pressed="${S.settings.categories.includes(c.key)}">${M.iconSvg(c.key)}${esc(c.label)}</button>`).join('');
    const nc = S.settings.categories.length;
    $('cat-count').textContent = `(${nc} ${plural(nc, 'odabrana', 'odabrane', 'odabranih')})`;
    $('setup-msg').textContent = n < 2 ? 'Za igru trebaju barem 2 igrača: dodaj igrača ili računalo.'
      : nc < 3 ? 'Odaberi barem 3 kategorije.' : '';
    $('start-game').disabled = n < 2 || nc < 3;
    M.create($('setup-map'), { categories: S.settings.categories, labels: LABELS, players: mapPlayers() });
  }

  $('pl-list').addEventListener('click', e => {
    const lvl = e.target.closest('[data-lvl]');
    if (lvl) {
      S.players[+lvl.dataset.i].level = lvl.dataset.lvl;
      S.settings.botLevel = lvl.dataset.lvl;
      return renderSetup();
    }
    const rm = e.target.closest('[data-rm]');
    if (rm) { S.players.splice(+rm.dataset.rm, 1); renderSetup(); }
  });
  $('add-human').addEventListener('click', () => { if (S.players.length < MAX_PLAYERS) openLogin('add'); });
  $('add-bot').addEventListener('click', () => {
    if (S.players.length >= MAX_PLAYERS) return;
    S.players.push(newBot(S.settings.botLevel));
    renderSetup();
  });
  $('cat-list').addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const k = b.dataset.k, list = S.settings.categories;
    S.settings.categories = list.includes(k)
      ? list.filter(x => x !== k)
      : R.CATEGORIES.map(c => c.key).filter(x => x === k || list.includes(x));
    renderSetup();
  });
  $('cat-default').addEventListener('click', () => { S.settings.categories = DEFAULT_CATS.slice(); renderSetup(); });
  $('cat-classic').addEventListener('click', () => { S.settings.categories = R.CATEGORIES.filter(c => c.classic).map(c => c.key); renderSetup(); });
  $('hard-letters').addEventListener('change', e => { S.settings.hard = e.target.checked; });

  function openSetup() {
    if (!S.players[0]) return openLogin(0);
    seg('round-count', [[3, '3'], [5, '5'], [7, '7'], [10, '10']], S.settings.rounds, v => { S.settings.rounds = +v; });
    seg('round-time', [[60, '60 s'], [90, '90 s'], [120, '2 min'], [180, '3 min']], S.settings.roundTime, v => { S.settings.roundTime = +v; });
    $('hard-letters').checked = S.settings.hard;
    show('s-setup');
    renderSetup();
  }

  $('setup-back').addEventListener('click', () => openMenu());
  $('setup-rules').addEventListener('click', () => openRules());
  $('start-game').addEventListener('click', () => startGame());

  // ---------- Igra ----------
  function startGame() {
    const st = S.settings;
    if (S.players.length < 2) return;
    store.setPref('settings', st);
    refreshBots();
    const players = S.players.map(p => (p.bot ? { id: p.id, name: p.name, bot: true, level: p.level } : { id: p.id, name: p.name, bot: false }));
    const firstBot = bots()[0];
    S.game = {
      pool: P.STANDARD_LETTERS.concat(st.hard ? P.HARD_LETTERS : []),
      used: [],
      idx: 0,
      cur: null,
      record: {
        id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        playedAt: null,
        mode: humans().length > 1 ? 'local' : 'bot',
        botLevel: firstBot ? firstBot.level : null,
        categories: st.categories.slice(),
        roundCount: st.rounds,
        roundTime: st.roundTime,
        players,
        rounds: [],
        totals: Object.fromEntries(players.map(p => [p.id, 0])),
        winner: null
      }
    };
    nextRound();
  }

  function nextRound() {
    const g = S.game, rec = g.record;
    if (g.idx >= rec.roundCount) return finishGame();
    const letter = P.drawLetter(g.pool, g.used);
    g.used.push(letter);
    const limitMs = rec.roundTime * 1000;
    // Ljudi pišu jedan za drugim; tko počinje, mijenja se svake runde.
    const people = S.players.map((p, i) => (p.bot ? -1 : i)).filter(i => i >= 0);
    const shift = g.idx % people.length;
    g.cur = {
      letter, limitMs, turn: 0,
      order: people.slice(shift).concat(people.slice(0, shift)),
      raw: {}, timeMs: {}, fillMs: {}, found: {}, events: [],
      stops: [], stopBy: null, firstStopMs: null, cells: null, totals: null,
      // Računala pišu zajedno s prvim igračem u rundi.
      plans: Object.fromEntries(bots().map(b => [b.id, B.planRound(b.level, letter, rec.categories, index, limitMs)]))
    };
    if (g.cur.order.length > 1) openHandoff(); else startTurn();
  }

  // Prvi STOP u rundi određuje vrijeme svima koji pišu nakon toga.
  function turnLimit(c) {
    return c.turn > 0 && c.firstStopMs != null ? Math.max(5000, Math.min(c.limitMs, c.firstStopMs)) : c.limitMs;
  }

  // Igrači koji su u ovoj rundi već predali odgovore (ljudi i računala).
  const donePlayers = c => S.players.filter(p => c.fillMs[p.id] !== undefined);

  function openHandoff() {
    const g = S.game, c = g.cur, rec = g.record;
    const p = S.players[c.order[c.turn]];
    const limit = Math.round(turnLimit(c) / 1000);
    const total = rec.categories.length;
    const nb = bots().length;
    $('handoff-round').textContent = `Runda ${g.idx + 1} od ${rec.roundCount} · potez ${c.turn + 1} od ${c.order.length}`;
    $('handoff-title').textContent = `Na redu: ${p.name}`;
    if (c.turn === 0) {
      $('handoff-text').textContent = 'Ostali neka ne gledaju u ekran. Slovo se otkriva kad dodirneš Kreni. ' +
        `Imaš ${limit} s – ako vikneš STOP ranije, svi nakon tebe imaju samo toliko vremena.` +
        (nb ? (nb === 1 ? ' Računalo piše zajedno s tobom.' : ' Računala pišu zajedno s tobom.') : '');
    } else {
      const summary = donePlayers(c).map(x => `${shortName(x)} ${Object.keys(c.fillMs[x.id]).length}/${total}`).join(', ');
      const stopper = byId(c.stopBy);
      $('handoff-text').textContent = `Odigrano: ${summary}. ` +
        (stopper ? `Prvi STOP: ${shortName(stopper)}, nakon ${limit} s – toliko vremena imaš i ti.` : `Nitko još nije viknuo STOP, pa imaš svih ${limit} s.`) +
        ' Slovo je isto. Dok pišeš, na karti se vrti snimka ostalih.';
    }
    show('s-handoff');
    const map = M.create($('handoff-map'), { categories: rec.categories, labels: LABELS, players: mapPlayers() });
    donePlayers(c).forEach(x => Object.entries(c.fillMs[x.id])
      .sort((a, b) => a[1] - b[1])
      .forEach(([k]) => map.found(x.id, k, true)));
    $('handoff-go').focus({ preventScroll: true });
  }
  $('handoff-go').addEventListener('click', () => startTurn());

  function startTurn() {
    const g = S.game, c = g.cur, rec = g.record;
    const me = S.players[c.order[c.turn]];
    const live = c.turn === 0;
    const nb = bots().length;
    c.active = c.order[c.turn];
    c.turnLimit = turnLimit(c);
    S.players.forEach(p => { c.found[p.id] = {}; });
    c.events = [];
    c.botStop = null;
    if (live) {
      // Računala "pronalaze" riječi uživo; najraniji potpuni plan viče STOP.
      for (const [pid, plan] of Object.entries(c.plans)) {
        const label = shortName(byId(pid));
        plan.schedule.forEach(x => c.events.push({ pid, cat: x.cat, atMs: x.atMs, label }));
        if (plan.complete && (!c.botStop || plan.finishMs < c.botStop.ms)) c.botStop = { pid, ms: plan.finishMs };
      }
    } else {
      // Snimka svih koji su već pisali: kvačice u istim sekundama.
      donePlayers(c).forEach(p => Object.entries(c.fillMs[p.id])
        .forEach(([cat, atMs]) => c.events.push({ pid: p.id, cat, atMs, label: shortName(p) })));
    }
    c.events.sort((a, b) => a.atMs - b.atMs);

    const many = S.players.length > 3;
    $('round-no').textContent = `Runda ${g.idx + 1} od ${rec.roundCount}` + (c.order.length > 1 ? ` · potez ${c.turn + 1} od ${c.order.length}` : '');
    $('round-player').textContent = `Piše: ${me.name}` +
      (live && nb ? (nb === 1 ? '. Računalo piše istovremeno.' : '. Računala pišu istovremeno.') : '');
    setFeed(live ? (nb ? (nb === 1 ? 'Računalo traži riječi…' : 'Računala traže riječi…') : 'Ostali čekaju na red.')
      : `Snimka: ${joinNames(donePlayers(c).map(shortName))}`, false);
    document.querySelector('#s-round .hud').classList.toggle('many', many);
    renderHud();
    const form = $('answer-form');
    form.classList.toggle('many', many);
    form.innerHTML = rec.categories.map((k, i) =>
      `<div class="ans" data-k="${k}"><label for="in-${k}">${M.iconSvg(k)}${esc(CAT[k].label)}</label>` +
      `<input id="in-${k}" data-k="${k}" maxlength="40" autocapitalize="words" autocorrect="off" spellcheck="false" ` +
      `enterkeyhint="${i === rec.categories.length - 1 ? 'done' : 'next'}" disabled>` +
      `<span class="marks">${S.players.map((p, pi) =>
        `<i class="mk" data-p="${esc(p.id)}" style="--pc:${COLORS[pi]}" title="${esc(p.name)}"></i>`).join('')}</span></div>`).join('');
    $('stop-btn').disabled = true;
    $('stop-hint').textContent = 'STOP smiješ viknuti tek kad popuniš sva polja.';
    setTimer(1, c.turnLimit);
    show('s-round');
    S.map = M.create($('round-map'), { categories: rec.categories, labels: LABELS, players: mapPlayers() });
    revealLetter(c.letter, beginClock);
  }

  function renderHud() {
    const c = S.game.cur, total = S.game.record.categories.length;
    const solo = humans().length === 1;
    $('hud-players').innerHTML = S.players.map((p, i) => {
      let sub;
      if (i === c.active) sub = solo ? 'ti' : 'piše';
      else if (p.bot) sub = c.turn === 0 ? 'računalo' : 'snimka';
      else sub = c.fillMs[p.id] ? 'snimka' : 'čeka na red';
      const n = Object.keys(c.found[p.id] || {}).length;
      return `<div class="pp${i === c.active ? ' me' : ''}" data-p="${esc(p.id)}" style="--pc:${COLORS[i]}" title="${esc(p.name)}">` +
        `<span class="av">${esc(initial(p.name))}</span>` +
        `<span class="nm">${esc(shortName(p))}<small>${sub}</small></span><b class="cnt">${n}/${total}</b></div>`;
    }).join('');
  }

  function setFeed(text, fresh) {
    const f = $('feed');
    f.textContent = text;
    f.classList.remove('new');
    if (fresh) { void f.offsetWidth; f.classList.add('new'); }
  }

  /** Igrač je pronašao (ili obrisao) riječ: kvačica, figurica, brojač. */
  function markFound(pid, cat, on, label) {
    const c = S.game.cur;
    if (S.map) {
      S.map.found(pid, cat, on);
      // Obrisana riječ: figurica se vraća na zadnje mjesto koje je i dalje pronađeno.
      const rest = Object.entries(c.found[pid]).sort((a, b) => b[1] - a[1]);
      if (!on && rest.length) S.map.moveTo(pid, rest[0][0]);
    }
    const mk = document.querySelector(`.ans[data-k="${cat}"] .mk[data-p="${sel(pid)}"]`);
    if (mk) mk.classList.toggle('on', on);
    const pp = document.querySelector(`.pp[data-p="${sel(pid)}"]`);
    if (pp) {
      pp.querySelector('.cnt').textContent = `${Object.keys(c.found[pid]).length}/${S.game.record.categories.length}`;
      pp.classList.remove('bump');
      void pp.offsetWidth;
      pp.classList.add('bump');
    }
    if (on && label) {
      setFeed(`${label}: ${CAT[cat].label} ✓`, true);
      if (S.map) S.map.bubble(cat, `${label} ✓`, colorOf(pid));
    }
  }

  function revealLetter(letter, done) {
    const el = $('letter'), card = el.parentElement;
    card.classList.remove('pop');
    if (reduceMotion) { el.textContent = letter; done(); return; }
    const pool = S.game.pool;
    let n = 0;
    card.classList.add('spin');
    S.spin = setInterval(() => {
      el.textContent = pool[Math.floor(Math.random() * pool.length)];
      if (++n < 14) return;
      clearInterval(S.spin);
      S.spin = null;
      el.textContent = letter;
      card.classList.remove('spin');
      void card.offsetWidth;
      card.classList.add('pop');
      done();
    }, 65);
  }

  function beginClock() {
    const c = S.game.cur;
    const inputs = $('answer-form').querySelectorAll('input');
    inputs.forEach(i => { i.disabled = false; i.placeholder = c.letter + '…'; });
    if (inputs[0]) inputs[0].focus({ preventScroll: true });
    c.t0 = performance.now();
    clearInterval(S.timer);
    S.timer = setInterval(tick, 100);
    tick();
  }

  function setTimer(frac, ms) {
    const bar = $('timer-bar');
    bar.style.width = (Math.max(0, frac) * 100).toFixed(1) + '%';
    bar.parentElement.classList.toggle('mid', frac < 0.5 && ms >= 10000);
    bar.parentElement.classList.toggle('warn', ms < 10000);
    bar.parentElement.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
    const s = Math.ceil(ms / 1000);
    $('timer-text').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function tick() {
    const c = S.game && S.game.cur;
    if (!c || !S.timer) return;
    const el = performance.now() - c.t0;
    const left = Math.max(0, c.turnLimit - el);
    setTimer(left / c.turnLimit, left);
    for (const ev of c.events) {
      if (ev.done || ev.atMs > el) continue;
      ev.done = true;
      c.found[ev.pid][ev.cat] = ev.atMs;
      markFound(ev.pid, ev.cat, true, ev.label);
    }
    if (c.botStop && el >= c.botStop.ms && c.botStop.ms <= c.turnLimit) return endTurn('bot');
    if (left <= 0) endTurn('time');
  }

  // Polje se računa kao "pronađeno" kad ima barem 2 slova i igrač zastane.
  function checkField(input, atMs) {
    const c = S.game && S.game.cur;
    if (!c || !S.timer) return;
    const pid = S.players[c.active].id, k = input.dataset.k;
    const has = P.normalize(input.value).length >= 2;
    const was = c.found[pid][k] != null;
    if (has && !was) { c.found[pid][k] = Math.round(atMs); markFound(pid, k, true, null); }
    else if (!has && was) { delete c.found[pid][k]; markFound(pid, k, false, null); }
  }

  function updateStop() {
    const inputs = [...$('answer-form').querySelectorAll('input')];
    const filled = inputs.filter(i => i.value.trim()).length;
    const all = filled === inputs.length;
    $('stop-btn').disabled = !all || !S.timer;
    $('stop-hint').textContent = all
      ? 'Sve je popunjeno – viči STOP!'
      : `Popunjeno ${filled} od ${inputs.length}. STOP smiješ viknuti tek kad popuniš sva polja.`;
  }

  $('answer-form').addEventListener('input', e => {
    const input = e.target;
    if (!input.dataset.k || !S.game || !S.game.cur) return;
    updateStop();
    const at = performance.now() - S.game.cur.t0;
    clearTimeout(S.fieldTimers[input.dataset.k]);
    S.fieldTimers[input.dataset.k] = setTimeout(() => checkField(input, at), 450);
  });
  $('answer-form').addEventListener('focusin', e => { if (S.map && e.target.dataset.k) S.map.focus(e.target.dataset.k); });
  $('answer-form').addEventListener('focusout', () => { if (S.map) S.map.focus(null); });
  $('answer-form').addEventListener('submit', e => e.preventDefault());
  $('answer-form').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const inputs = [...$('answer-form').querySelectorAll('input')];
    const i = inputs.indexOf(e.target);
    const next = inputs.slice(i + 1).concat(inputs.slice(0, i)).find(x => !x.value.trim());
    if (next) next.focus();
    else if (!$('stop-btn').disabled) $('stop-btn').focus();
  });
  $('stop-btn').addEventListener('click', () => { if (S.timer) endTurn('self'); });

  function endTurn(reason) {
    const g = S.game, c = g.cur;
    stopTimer();
    const elapsed = reason === 'bot' ? c.botStop.ms : Math.min(performance.now() - c.t0, c.turnLimit);
    const p = S.players[c.active];
    const answers = {}, fill = {};
    $('answer-form').querySelectorAll('input').forEach(i => {
      const k = i.dataset.k;
      answers[k] = i.value;
      i.disabled = true;
      if (i.value.trim()) fill[k] = c.found[p.id][k] != null ? c.found[p.id][k] : Math.round(elapsed);
    });
    $('stop-btn').disabled = true;
    c.raw[p.id] = answers;
    c.fillMs[p.id] = fill;
    c.timeMs[p.id] = Math.round(elapsed);
    if (reason === 'self') {
      c.stops.push(p.id);
      if (c.firstStopMs == null) { c.firstStopMs = elapsed; c.stopBy = p.id; }
    }

    // Računala predaju ono što su stigla napisati do kraja prvog poteza.
    if (c.turn === 0) {
      for (const [pid, plan] of Object.entries(c.plans)) {
        const ans = {}, bf = {};
        plan.schedule.forEach(x => { if (x.atMs <= elapsed) { ans[x.cat] = plan.answers[x.cat]; bf[x.cat] = x.atMs; } });
        c.raw[pid] = ans;
        c.fillMs[pid] = bf;
        c.timeMs[pid] = Math.round(Math.min(elapsed, plan.finishMs));
      }
      if (reason === 'bot') {
        c.stops.push(c.botStop.pid);
        c.firstStopMs = elapsed;
        c.stopBy = c.botStop.pid;
      }
    }

    const last = c.turn >= c.order.length - 1;
    const sign = reason === 'time' ? 'Vrijeme!' : 'STOP!';
    let text = reason === 'bot' ? `Viče: ${shortName(byId(c.botStop.pid))}. Sva polja su popunjena – olovke dolje!`
      : reason === 'self' ? 'Olovke dolje!' : 'Vrijeme je isteklo.';
    if (!last) { c.turn++; text += ' Predaj uređaj.'; }
    flash(sign, text, last ? openReview : openHandoff);
  }

  function flash(sign, text, next) {
    const o = $('overlay'), oct = o.querySelector('.octa');
    oct.textContent = sign;
    oct.style.fontSize = sign.length > 5 ? '30px' : '';
    $('overlay-text').textContent = text;
    o.hidden = false;
    setTimeout(() => { o.hidden = true; next(); }, reduceMotion ? 900 : 1500);
  }

  // ---------- Usporedba odgovora ----------
  const STATUS = { valid: 'u rječniku', empty: 'prazno', invalid: 'nevažeće', 'wrong-letter': 'krivo slovo' };
  const JUDGE = { ai: 'AI sudac', racunalo: 'sudac računalo', protivnik: 'odluka igrača' };

  function openReview() {
    const g = S.game, c = g.cur, rec = g.record;
    const solo = humans().length === 1;
    if (!c.cells) {
      c.cells = {};
      for (const p of S.players) {
        c.cells[p.id] = {};
        for (const k of rec.categories) {
          const cell = P.checkAnswer((c.raw[p.id] || {})[k], k, c.letter, index);
          // Kad igra samo jedan čovjek, nema tko glasati: odlučuje sudac (AI ako je dostupan, inače pravilo).
          if (cell.status === 'unknown' && solo) { cell.verdict = B.judge(cell.text); cell.judge = 'racunalo'; }
          c.cells[p.id][k] = cell;
        }
      }
    }
    const stopper = byId(c.stopBy);
    $('review-round').textContent = `Runda ${g.idx + 1} od ${rec.roundCount} · slovo ${c.letter}`;
    $('review-stop').textContent = stopper
      ? `STOP: ${stopper.name}, nakon ${Math.round(c.timeMs[stopper.id] / 1000)} s.`
      : 'Nitko nije viknuo STOP – isteklo je vrijeme.';
    $('review-next').textContent = g.idx + 1 >= rec.roundCount ? 'Završi igru' : 'Sljedeća runda';
    $('ai-msg').textContent = '';
    show('s-review');
    S.reviewMap = M.create($('review-map'), { categories: rec.categories, labels: LABELS, players: mapPlayers(), pawns: false });
    renderReview();
  }

  function renderReview(focus) {
    const g = S.game, c = g.cur, rec = g.record;
    const ids = S.players.map(p => p.id);
    const group = humans().length > 1;
    c.totals = P.scoreRound(c.cells, ids, rec.categories);
    let pending = 0, askable = 0;

    $('review-list').innerHTML = rec.categories.map(k => `<div class="rv"><h3>${M.iconSvg(k)}${esc(CAT[k].label)}</h3>${S.players.map((p, pi) => {
      const cell = c.cells[p.id][k];
      let tag, bad = false, extra = '';
      if (cell.status === 'unknown') {
        if (cell.judge !== 'ai') askable++;
        if (!cell.verdict) {
          pending++;
          tag = 'nije u rječniku · odlučuju ostali igrači';
        } else {
          tag = `${cell.verdict === 'accepted' ? 'prihvaćeno' : 'odbijeno'} · ${JUDGE[cell.judge] || ''}`;
          bad = cell.verdict === 'rejected';
        }
        if (cell.hint) extra += `<span class="rv-tag">U rječniku je pod: ${esc(CAT[cell.hint].label)}</span>`;
        if (cell.reason) extra += `<span class="rv-tag">AI: ${esc(cell.reason)}</span>`;
        if (group) {
          extra += `<span class="vote" data-p="${esc(p.id)}" data-k="${k}">` +
            `<button type="button" data-v="accepted" aria-pressed="${cell.verdict === 'accepted'}">Prihvati</button>` +
            `<button type="button" data-v="rejected" aria-pressed="${cell.verdict === 'rejected'}">Odbij</button></span>`;
        }
      } else {
        tag = STATUS[cell.status];
        bad = cell.status === 'invalid' || cell.status === 'wrong-letter';
        if (cell.status === 'valid' && cell.canonical && cell.canonical !== cell.text) tag += `: ${cell.canonical}`;
      }
      const pts = cell.points || 0;
      return `<div class="rv-row" style="--pc:${COLORS[pi]}"><span class="rv-who">${esc(p.name)}</span><span class="pts p${pts}" aria-label="${pts} bodova">${pts}</span>` +
        `<span class="rv-ans${cell.text ? '' : ' none'}">${esc(cell.text || '—')}</span>` +
        `<span class="rv-tag${bad ? ' bad' : ''}">${esc(tag)}</span>${extra}</div>`;
    }).join('')}</div>`).join('');

    $('review-total').innerHTML = S.players.map((p, i) =>
      `<div style="--pc:${COLORS[i]}"><span class="nm">${esc(p.name)}<br><span class="muted">ukupno ${rec.totals[p.id] + c.totals[p.id]}</span></span>` +
      `<b>+${c.totals[p.id]}</b></div>`).join('');
    $('review-total').classList.toggle('many', S.players.length > 3);
    $('review-pending').textContent = pending
      ? `Još ${pending} ${plural(pending, 'sporna riječ čeka', 'sporne riječi čekaju', 'spornih riječi čeka')} odluku ostalih igrača.`
      : '';
    $('review-next').disabled = pending > 0;
    $('review-ai').hidden = !(S.ai && askable > 0);

    const points = {};
    for (const p of S.players) {
      points[p.id] = {};
      for (const k of rec.categories) points[p.id][k] = c.cells[p.id][k].points || 0;
    }
    if (S.reviewMap) S.reviewMap.results(points);

    if (focus) {
      const b = document.querySelector(`.vote[data-p="${sel(focus.p)}"][data-k="${focus.k}"] button[data-v="${focus.v}"]`);
      if (b) b.focus();
    }
  }

  $('review-list').addEventListener('click', e => {
    const b = e.target.closest('.vote button');
    if (!b) return;
    const v = b.parentElement;
    const cell = S.game.cur.cells[v.dataset.p][v.dataset.k];
    cell.verdict = b.dataset.v;
    cell.judge = 'protivnik';
    renderReview({ p: v.dataset.p, k: v.dataset.k, v: b.dataset.v });
  });

  $('review-next').addEventListener('click', () => {
    const g = S.game, c = g.cur, rec = g.record;
    const cells = {};
    for (const id of Object.keys(c.cells)) {
      cells[id] = {};
      for (const k of rec.categories) {
        const x = c.cells[id][k];
        const out = { text: x.text, status: x.status, points: x.points || 0, group: x.group };
        if (x.canonical) out.canonical = x.canonical;
        if (x.verdict) { out.verdict = x.verdict; out.judge = x.judge; }
        cells[id][k] = out;
      }
    }
    rec.rounds.push({ letter: c.letter, stopBy: c.stopBy, stops: c.stops, timeMs: c.timeMs, fillMs: c.fillMs, cells, totals: c.totals });
    for (const id of Object.keys(c.totals)) rec.totals[id] += c.totals[id];
    g.idx++;
    nextRound();
  });

  // ---------- AI sudac (samo kad stranica radi unutar Claudea) ----------
  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('sample').then(s => {
      S.ai = s || null;
      if (S.ai && !$('s-review').hidden) renderReview();
    }).catch(() => {});
  }

  $('ai-btn').addEventListener('click', async () => {
    const c = S.game && S.game.cur, rec = S.game && S.game.record;
    if (!c || !S.ai) return;
    const items = [];
    for (const p of S.players) {
      for (const k of rec.categories) {
        const cell = c.cells[p.id][k];
        if (cell.status === 'unknown' && cell.judge !== 'ai') {
          items.push({ id: items.length + 1, p: p.id, k, kategorija: CAT[k].label, odgovor: cell.text });
        }
      }
    }
    if (!items.length) return;
    $('ai-btn').disabled = true;
    $('ai-msg').textContent = 'AI sudac razmišlja…';
    const prompt = [
      'Ti si sudac u društvenoj igri "Grad, Država, Selo" na hrvatskom jeziku.',
      `Slovo ove runde je "${c.letter}". U hrvatskoj abecedi Dž, Lj i Nj su zasebna slova, kao i Č, Ć, Đ, Š i Ž.`,
      'Ako je riječ ispravna, a igrač nije upisao kvačice ili ima sitnu tipfelersku grešku, prihvati je.',
      'Za svaki odgovor odluči je li stvaran primjer zadane kategorije i počinje li slovom runde.',
      '- Grad, Država, Selo, Rijeka, Planina: stvarni zemljopisni nazivi s bilo kojeg kraja svijeta; za Selo prihvati svako stvarno manje naselje.',
      '- Stvar: opipljiv predmet. Imena i prezimena: stvarna osobna imena i prezimena.',
      '- Odbij izmišljene riječi, pogrešnu kategoriju i krivo slovo.',
      'Odgovori igrača (JSON): ' + JSON.stringify(items.map(({ id, kategorija, odgovor }) => ({ id, kategorija, odgovor }))),
      'Vrati samo JSON: {"odluke":[{"id":1,"prihvaceno":true,"razlog":"najviše 8 riječi, na hrvatskom"}]}'
    ].join('\n');
    try {
      const out = await S.ai.json(prompt, { modelTier: 'default' });
      const list = out && Array.isArray(out.odluke) ? out.odluke : [];
      let n = 0;
      for (const d of list) {
        const it = items.find(x => x.id === Number(d.id));
        if (!it) continue;
        const cell = c.cells[it.p][it.k];
        cell.verdict = d.prihvaceno === true ? 'accepted' : 'rejected';
        cell.judge = 'ai';
        cell.reason = String(d.razlog || '').slice(0, 80);
        n++;
      }
      $('ai-msg').textContent = !n ? 'AI sudac nije vratio odluke – odlučite sami.'
        : humans().length > 1 ? 'Gotovo. Igrači i dalje mogu promijeniti odluku.' : 'Gotovo.';
    } catch (err) {
      if (err && err.code === 'not_granted') S.ai = null;
      $('ai-msg').textContent = err && err.code === 'rate_limited'
        ? 'AI sudac je trenutno zauzet – odlučite sami.'
        : 'AI sudac nije dostupan – odlučite glasanjem.';
    }
    $('ai-btn').disabled = false;
    if (S.game && S.game.cur === c) renderReview();
  });

  // ---------- Kraj igre ----------
  /** Poredak s dijeljenim mjestima: 1, 1, 3, … */
  function ranking(rec) {
    const list = rec.players.map((p, i) => ({ p, i, t: rec.totals[p.id] })).sort((a, b) => b.t - a.t || a.i - b.i);
    list.forEach((r, j) => { r.place = j && r.t === list[j - 1].t ? list[j - 1].place : j + 1; });
    return list;
  }

  function finishGame() {
    const rec = S.game.record;
    rec.playedAt = new Date().toISOString();
    const ranked = ranking(rec);
    const top = ranked.filter(r => r.place === 1);
    rec.winner = top.length === 1 ? top[0].p.id : null;
    store.addGame(rec);

    $('final-title').textContent = top.length === 1 ? `Pobjeda: ${top[0].p.name}!`
      : rec.players.length === 2 ? 'Neriješeno!' : `Prvo mjesto dijele: ${joinNames(top.map(r => r.p.name))}`;
    const max = Math.max(ranked[0].t, 1);
    const pods = ranked.slice(0, 3);
    const order = pods.length === 3 ? [pods[1], pods[0], pods[2]] : pods;
    $('podium').innerHTML = order.map(r =>
      `<div class="pod" style="--pc:${COLORS[r.i]}">${r.place === 1 ? CROWN : ''}` +
      `<div class="pawn-big"><b>${esc(initial(r.p.name))}</b></div>` +
      `<div class="block" style="height:60px" data-h="${70 + Math.round(150 * (r.t / max))}">` +
      `<i class="place">${r.place}.</i><b>${r.t}</b><span>${esc(r.p.name)}</span></div></div>`).join('');
    $('podium').classList.toggle('three', order.length === 3);
    const rest = ranked.slice(3);
    $('final-rank').hidden = !rest.length;
    $('final-rank').innerHTML = rest.map(r =>
      `<li style="--pc:${COLORS[r.i]}"><span class="place">${r.place}.</span><span class="av">${esc(initial(r.p.name))}</span>` +
      `<span class="nm">${esc(r.p.name)}</span><b>${r.t}</b></li>`).join('');
    $('final-rounds').innerHTML = rec.rounds.map(r =>
      `<div><b>${esc(r.letter)}</b>${rec.players.map(p => r.totals[p.id]).join(' : ')}</div>`).join('');
    $('final-saved').textContent = store.isPersistent()
      ? 'Igra je spremljena; statistika svakog prijavljenog igrača je ažurirana.'
      : 'Statistika vrijedi dok je stranica otvorena (pohrana preglednika nije dostupna).';
    S.game = null;
    show('s-final');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelectorAll('#podium .block').forEach(bl => { bl.style.height = bl.dataset.h + 'px'; });
    }));
  }

  $('rematch').addEventListener('click', () => startGame());
  $('final-menu').addEventListener('click', () => openMenu());
  $('final-stats').addEventListener('click', () => openStats('final'));

  // ---------- Statistika ----------
  function openStats(back) {
    S.statsBack = back;
    const people = humans();
    if (!people.length) return openLogin(0);
    if (!people.some(h => h.id === S.statsFor)) S.statsFor = people[0].id;
    $('stats-who').hidden = people.length < 2;
    seg('stats-who', people.map(h => [h.id, h.name]), S.statsFor, v => { S.statsFor = v; renderStats(); });
    renderStats();
    show('s-stats');
  }

  function sec(title, sub, body) {
    return `<section class="stat-sec"><h2>${esc(title)}</h2>${sub ? `<p class="muted">${esc(sub)}</p>` : ''}${body}</section>`;
  }

  function renderStats() {
    const p = byId(S.statsFor);
    const st = ST.computeStats(p.id, store.gamesFor(p.id));
    $('stats-title').textContent = `Statistika: ${p.name}`;
    if (!st.games) {
      $('stats-body').innerHTML = '<p class="lead muted">Još nema odigranih igara. Sve se bilježi samo od sebe: svako slovo, svaka riječ, svaki STOP i koliko brzo pronalaziš riječi.</p>';
      return;
    }
    const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '–');
    const label = k => (CAT[k] ? CAT[k].label : k);
    const cats = Object.values(st.categories).sort((x, y) => y.avg - x.avg);
    const letters = Object.values(st.letters).sort((x, y) => ALPHABET.indexOf(x.letter) - ALPHABET.indexOf(y.letter));
    const RES = { win: 'pobjeda', draw: 'neriješeno', loss: 'poraz' };

    $('stats-body').innerHTML =
      figures([
        [st.games, plural(st.games, 'igra', 'igre', 'igara')],
        [`${st.wins} · ${st.draws} · ${st.losses}`, 'pobjede · neriješeno · porazi'],
        [st.winRate + '%', 'postotak pobjeda'],
        [st.avgRound, 'prosjek bodova po rundi'],
        [st.bestGame.points, 'najbolja igra'],
        [`${st.bestRound.points} (${st.bestRound.letter})`, 'najbolja runda (slovo)'],
        [st.streak, `pobjeda zaredom · rekord ${st.bestStreak}`],
        [st.stops, 'puta viknut STOP'],
        [st.avgTimeSec != null ? num(st.avgTimeSec) + ' s' : '–', 'prosječno vrijeme pisanja'],
        [st.fastestCategory ? label(st.fastestCategory) : '–', 'najbrže pronalaziš'],
        [st.validRate + '%', 'točnih odgovora'],
        [st.distinctWords, 'različitih riječi']
      ].concat(st.bigGames ? [[st.bigGames, 'igara s 3 ili više igrača']] : [])) +
      sec('Kategorije', 'Prosjek bodova po kategoriji (najviše 15) i koliko ti u prosjeku treba da pronađeš riječ.',
        `<div class="bars">${cats.map((c, i) =>
          `<div class="bar-row${i === 0 ? ' best' : ''}"><span>${M.iconSvg(c.key)}${esc(label(c.key))}</span>` +
          `<div class="meter"><i style="width:${Math.round((c.avg / 15) * 100)}%"></i></div><b>${num(c.avg)}</b>` +
          `<small>popunjeno ${pct(c.filled, c.played)} · jedinstveno ${pct(c.unique + c.only, c.played)}` +
          `${c.avgFindSec != null ? ` · riječ za ${num(c.avgFindSec)} s` : ''}</small></div>`).join('')}</div>`) +
      sec('Slova', `Najbolje slovo: ${st.bestLetter}, najteže: ${st.worstLetter}. Broj ispod slova je prosjek bodova po rundi.`,
        `<div class="letters">${letters.map(l => `<span><b>${esc(l.letter)}</b>${num(l.avg)}</span>`).join('')}</div>`) +
      sec('Najčešće riječi', `Najduža točna riječ: ${st.longestWord || '–'}.`,
        `<ul class="list">${st.topWords.map(w =>
          `<li><span><span class="hand" style="font-size:24px">${esc(w.word)}</span> <span class="muted">${esc(label(w.category))}</span></span><b>${w.count}×</b></li>`).join('')}</ul>`) +
      sec('Sporne riječi', 'Riječi koje nisu bile u rječniku pa su o njima odlučivali sudac ili ostali igrači.',
        `<p>Prihvaćeno: <b>${st.disputesAccepted}</b> · odbijeno: <b>${st.disputesRejected}</b></p>`) +
      sec('Protivnici', 'Pobjede – neriješeno – porazi: u koliko igara je tko imao više bodova.',
        `<ul class="list">${st.opponents.map(o => `<li><span>${esc(o.name)}</span><b>${o.wins}–${o.draws}–${o.losses}</b></li>`).join('')}</ul>`) +
      sec('Zadnje igre', '',
        `<ul class="list">${st.recent.map(r =>
          `<li><span>${esc(fmtDate(r.playedAt))} · ${esc(r.opponent)}</span><span>` +
          (r.players > 2
            ? `<b>${r.my}</b> <span class="res ${r.result}">${r.place}. od ${r.players}</span>`
            : `<b>${r.my}:${r.theirs}</b> <span class="res ${r.result}">${RES[r.result]}</span>`) +
          '</span></li>').join('')}</ul>`);
  }

  $('stats-back').addEventListener('click', () => {
    if (S.statsBack === 'final') show('s-final'); else openMenu();
  });

  // ---------- Pravilnik ----------
  function openRules() {
    const cur = document.querySelector('.screen:not([hidden])');
    S.rulesBack = cur ? cur.id : 's-login';
    show('s-rules');
  }
  $('rules-back').addEventListener('click', () => {
    if (S.rulesBack === 's-menu') openMenu();
    else if (S.rulesBack === 's-setup') openSetup();
    else show(S.rulesBack);
  });

  // ---------- Prekid igre ----------
  function armQuit(btn) {
    const label = btn.textContent;
    let armed = null;
    btn.addEventListener('click', () => {
      if (armed) {
        clearTimeout(armed);
        armed = null;
        btn.textContent = label;
        stopTimer();
        openMenu();
        return;
      }
      btn.textContent = 'Sigurno? Dodirni ponovno – igra se neće spremiti';
      armed = setTimeout(() => { armed = null; btn.textContent = label; }, 3500);
    });
  }
  armQuit($('quit-round'));
  armQuit($('quit-review'));

  openLogin(0);
}
