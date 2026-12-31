/*
 * Sučelje igre: prijava (s poslužiteljem na bilo kojem uređaju), izbornik, postavke (2–8 igrača), runde s kartom uživo, usporedba, učenje (baza odgovora),
 * online soba (svatko na svom mobitelu), kraj igre, statistika i pravilnik.
 * Ovisi o: Pravila, Rjecnik, Korisnici, Racun (+ GDS_CONFIG), Statistika, Racunalo, Karta, Soba, Cinjenice.
 */
{
  const P = window.Pravila, R = window.Rjecnik, K = window.Korisnici, ST = window.Statistika, B = window.Racunalo, M = window.Karta;
  const SB = window.Soba, C = window.Cinjenice;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sel = s => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));
  const reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  const index = P.buildIndex(R.WORDS);
  if (R.EXTRA) P.extendIndex(index, R.EXTRA);   // tisuće mjesta, rijeka, planina… za provjeru odgovora
  const CAT = Object.fromEntries(R.CATEGORIES.map(c => [c.key, c]));
  const LABELS = Object.fromEntries(R.CATEGORIES.map(c => [c.key, c.label.replace(' (marka)', '')]));
  const DEFAULT_CATS = R.CATEGORIES.filter(c => c.default).map(c => c.key);
  const MAX_PLAYERS = 8;
  const TIME_OPTIONS = [[30, 'Munja 30 s'], [60, '60 s'], [90, '90 s'], [120, '2 min'], [180, '3 min']];
  const COLORS = ['#2f6bff', '#ff6a3d', '#9b5de5', '#e83f8c', '#0f9fb5', '#8a5a2b', '#5f9e1f', '#d39a00'];
  const BOT_NAMES = ['Olovka', 'Gumica', 'Šiljilo', 'Spajalica', 'Bilježnica', 'Ravnalo', 'Bojica'];
  const ALPHABET = ['A', 'B', 'C', 'Č', 'Ć', 'D', 'Dž', 'Đ', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'Lj',
    'M', 'N', 'Nj', 'O', 'P', 'R', 'S', 'Š', 'T', 'U', 'V', 'Z', 'Ž'];
  const ALL_LETTERS = P.STANDARD_LETTERS.concat(P.HARD_LETTERS);
  const CROWN = '<svg class="crown" viewBox="0 0 60 40" aria-hidden="true"><path d="M4 36 8 8l14 14L30 4l8 18L52 8l4 28z" fill="#ffd23f" stroke="#1b2140" stroke-width="3.5" stroke-linejoin="round"/></svg>';

  let backend = null;
  try { backend = window.localStorage; backend.getItem('gds.probe'); } catch (e) { backend = null; }
  const store = K.createStore(backend);

  const saved = store.getPref('settings', {}) || {};

  // Zvuk i vibracija (jedan prekidač) te veća slova; izbor se pamti na uređaju.
  const Z = window.Zvuk ? window.Zvuk.create(window, store.getPref('sound', true) !== false) : null;
  const sfx = name => { if (Z) Z.play(name); };
  function applyTools() {
    const on = Z ? Z.isOn() : false;
    $('tool-sound').setAttribute('aria-pressed', String(on));
    $('tool-sound').hidden = !Z;
    $('tool-sound').title = on ? 'Zvuk i vibracija: uključeno' : 'Zvuk i vibracija: isključeno';
    const large = store.getPref('textLarge', false) === true;
    document.documentElement.dataset.text = large ? 'large' : '';
    $('tool-text').setAttribute('aria-pressed', String(large));
  }
  $('tool-sound').addEventListener('click', () => {
    Z.setOn(!Z.isOn());
    store.setPref('sound', Z.isOn());
    applyTools();
    sfx('found');
  });
  $('tool-text').addEventListener('click', () => {
    store.setPref('textLarge', store.getPref('textLarge', false) !== true);
    applyTools();
  });
  applyTools();

  // Instalacija na početni zaslon i igra bez mreže (ne unutar Claudea).
  if ('serviceWorker' in navigator && !window.claude && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installEvt = e;
    $('tool-install').hidden = false;
  });
  $('tool-install').addEventListener('click', () => {
    if (!installEvt) return;
    installEvt.prompt();
    Promise.resolve(installEvt.userChoice).catch(() => null).then(() => { installEvt = null; $('tool-install').hidden = true; });
  });
  window.addEventListener('appinstalled', () => { $('tool-install').hidden = true; });
  const S = {
    // Igrači u igri: [{ id, key, name, bot, level }]; prvi je onaj tko je prijavljen (domaćin).
    players: [],
    slot: 0, // 0 = prijava domaćina, 'add' = dodavanje igrača u postavkama
    recent: [],
    pending: null,
    settings: {
      categories: (Array.isArray(saved.categories) ? saved.categories : DEFAULT_CATS).filter(k => CAT[k]),
      rounds: [3, 5, 7, 10].includes(saved.rounds) ? saved.rounds : 5,
      roundTime: [30, 60, 90, 120, 180].includes(saved.roundTime) ? saved.roundTime : 90,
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
    rulesBack: 's-login',
    me: null,            // prijavljeni profil na ovom uređaju
    net: null,           // online soba u kojoj je igrač
    roomNs: undefined,   // sobe uživo: undefined = još se provjerava, null = nisu dostupne
    learnKey: null,
    aiFacts: {},
    bazaLetter: 'S',
    bazaCat: 'all',
    bazaBack: 's-menu'
  };
  S.aiFacts = Object.assign({}, store.getPref('aiFacts', {}) || {});
  if (S.settings.categories.length < 3) S.settings.categories = DEFAULT_CATS.slice();

  // ---------- Pomoćne ----------
  const initial = name => P.firstLetter(name) || '?';
  // Ljudi na ovom uređaju (igrači iz online sobe igraju na svojim mobitelima).
  const humans = () => S.players.filter(p => !p.bot && !p.net);
  const bots = () => S.players.filter(p => p.bot);
  const byId = id => S.players.find(p => p.id === id);
  const colorOf = pid => COLORS[Math.max(0, S.players.findIndex(p => p.id === pid))];
  const mapPlayers = () => S.players.map((p, i) => ({ id: p.id, name: p.name, color: COLORS[i] }));
  const shortName = p => (p.bot ? p.name.replace(/ \([^)]*\)$/, '') : p.name);
  const num = n => (typeof n === 'number' ? n.toLocaleString('hr-HR') : n);
  const joinNames = list => (list.length < 2 ? (list[0] || '') : list.slice(0, -1).join(', ') + ' i ' + list[list.length - 1]);

  function show(id) {
    stopIdle();
    if (id !== 's-round') { $('coach').hidden = true; document.querySelectorAll('.coach-hl').forEach(e => e.classList.remove('coach-hl')); }
    document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== id; });
    window.scrollTo(0, 0);
    renderWho();
    keepAwake();
    if (typeof syncInviteButtons === 'function') syncInviteButtons();
  }

  // Ekran ne smije zaspati dok traje runda ili dok je igrač u online sobi:
  // zaključan mobitel prekida vezu i domaćin ispada iz sobe.
  let wakeLock = null;
  function keepAwake() {
    const want = !!S.net || !$('s-round').hidden || !$('s-review').hidden || !$('s-handoff').hidden;
    if (!('wakeLock' in navigator)) return;
    if (want && !wakeLock && document.visibilityState === 'visible') {
      navigator.wakeLock.request('screen').then(l => {
        wakeLock = l;
        l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; });
      }).catch(() => {});
    } else if (!want && wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

  // Poziv u sobu: ?soba=KOD u poveznici; nakon prijave igrač ulazi ravno u tu sobu.
  let pendingRoom = '';
  try { pendingRoom = window.Soba ? window.Soba.normCode(new URLSearchParams(location.search).get('soba') || '') : ''; } catch (e) { pendingRoom = ''; }
  if (pendingRoom) setTimeout(() => toast(`Poziv u sobu ${pendingRoom.toUpperCase()}: prijavi se i ulaziš ravno u igru.`, 7000), 600);
  function inviteUrl(code) {
    return location.origin + location.pathname.replace(/index\.html$/, '') + '?soba=' + code.toUpperCase();
  }

  // Igrači u zaglavlju (s više od 3 igrača na mobitelu samo kružići u bojama).
  function renderWho() {
    const who = $('who');
    who.classList.toggle('many', S.players.length > 3);
    who.innerHTML = S.players.map((p, i) =>
      `<span title="${esc(p.name)}"><i style="--pc:${COLORS[i]}"></i><em>${esc(p.name)}</em></span>`).join('');
  }

  let toastTimer = null;
  $('toast').addEventListener('click', () => { $('toast').hidden = true; });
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
    clearInterval(S.prTimer);
    S.prTimer = null;
    clearInterval(S.dlTimer);
    S.dlTimer = null;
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
  // S poslužiteljem (js/racun.js) PIN provjerava poslužitelj, pa se igrač prijavljuje na bilo kojem uređaju,
  // a preglednik čuva kopiju profila i igara za igru bez mreže. Unutar Claudea stranica ne smije zvati
  // druge adrese, pa tamo vrijede samo profili iz ovog preglednika.
  const RC = window.Racun;
  const remote = !window.claude && RC ? RC.create(window.GDS_CONFIG) : null;
  const tokens = {};   // id igrača → token sesije na poslužitelju (samo u memoriji)
  let busy = false;

  function storageNote() {
    if (remote) {
      return store.isPersistent()
        ? 'Profil i statistika spremaju se na poslužitelju: prijavi se svojim imenom i PIN‑om na bilo kojem uređaju. Ovaj preglednik pamti popis igrača da ne moraš upisivati ime.'
        : 'Profil i statistika spremaju se na poslužitelju. Ovaj preglednik ne pamti popis igrača, pa se prijavi imenom i PIN‑om.';
    }
    if (!store.isPersistent()) return 'Pohrana preglednika nije dostupna: profili i statistika vrijede samo dok je stranica otvorena.';
    return window.claude
      ? 'Unutar Claudea profili i statistika spremaju se samo u ovom pregledniku, na ovom uređaju.'
      : 'Profili i statistika spremaju se samo u ovom pregledniku, na ovom uređaju.';
  }

  function say(id, text, ok) {
    $(id).textContent = text || '';
    $(id).classList.toggle('ok', !!ok);
  }

  function setBusy(formId, on) {
    busy = on;
    const f = $(formId);
    f.setAttribute('aria-busy', on ? 'true' : 'false');
    f.querySelectorAll('button, input').forEach(el => { el.disabled = on; });
  }

  function openLogin(slot, tab) {
    S.slot = slot;
    S.pending = null;
    const adding = slot !== 0;
    $('login-slot').textContent = adding ? `Prijava igrača ${S.players.length + 1}` : '';
    $('login-title').textContent = adding ? 'Tko se pridružuje?' : 'Tko igra?';
    const taken = new Set(adding ? humans().map(p => p.key) : []);
    S.recent = store.recentUsers().filter(u => !taken.has(u.key));
    const hasRecent = S.recent.length > 0;
    $('login-lead').textContent = hasRecent
      ? 'Svaki igrač ima svoju kućicu na otoku. Dodirni svoju i potvrdi da si to ti.'
      : 'Novi igrač dobiva svoju kućicu na otoku, a igra pamti sve rezultate. Imaš li već profil, prijavi se imenom i PIN‑om.';
    $('recent-list').innerHTML = S.recent.map(u =>
      `<button type="button" class="chip" data-key="${esc(u.key)}"><span class="avatar" style="background:${M.homeColor ? M.homeColor(u.key) : ''};color:#fff">${esc(initial(u.name))}</span>` +
      `<span>${esc(u.name)}<br><small>${esc(ago(u.lastLoginAt))}</small></span></button>`).join('');
    $('login-back').hidden = !adding;
    $('reg-name').value = '';
    $('reg-pin').value = K.generatePin();
    $('pin-name').value = '';
    say('reg-msg', '');
    $('storage-note').textContent = storageNote();
    $('reg-help').textContent = remote
      ? 'Igra ti je predložila PIN: zapamti ga ili upiši svoj. Ime i PIN vrijede na svakom uređaju: na novom odaberi „Već imam profil”.'
      : 'Igra ti je predložila PIN: zapamti ga ili upiši svoj. Kad se vratiš, igra će ti ponuditi tvoje ime, a PIN potvrđuje da si to ti.';
    M.create($('login-map'), { categories: S.settings.categories, labels: LABELS, homes: S.recent, onHome: chooseUser });
    show('s-login');
    if (hasRecent && !tab) showRecent(); else showAuth(tab || 'reg', false);
  }

  function showRecent() {
    S.pending = null;
    $('login-recent').hidden = false;
    $('auth-tabs').hidden = true;
    $('pin-form').hidden = true;
    $('reg-form').hidden = true;
  }

  /** Prijava upisanim imenom ('login') ili novi profil ('reg'). */
  function showAuth(tab, focus) {
    S.pending = null;
    const hasRecent = S.recent.length > 0;
    $('login-recent').hidden = true;
    $('auth-tabs').hidden = false;
    $('tab-login').setAttribute('aria-pressed', String(tab === 'login'));
    $('tab-reg').setAttribute('aria-pressed', String(tab !== 'login'));
    $('pin-form').hidden = tab !== 'login';
    $('reg-form').hidden = tab === 'login';
    $('reg-cancel').hidden = !hasRecent;
    if (tab === 'login') {
      $('pin-title').textContent = 'Prijava';
      $('pin-lead').hidden = false;
      $('pin-lead').textContent = remote
        ? 'Upiši svoje korisničko ime i PIN. Profil i statistika stižu s poslužitelja, na bilo kojem uređaju.'
        : 'Upiši korisničko ime i PIN profila s ovog uređaja.';
      $('pin-name-wrap').hidden = false;
      $('pin-input').value = '';
      say('pin-msg', '');
      $('pin-cancel').textContent = 'Natrag na popis';
      $('pin-cancel').hidden = !hasRecent;
      if (focus) $('pin-name').focus();
    } else if (focus) {
      $('reg-name').focus();
    }
  }

  function chooseUser(key) {
    const u = S.recent.find(x => x.key === key);
    if (!u) return;
    S.pending = u;
    $('pin-title').textContent = `Bok, ${u.name}!`;
    $('pin-lead').hidden = true;
    $('pin-name-wrap').hidden = true;
    $('pin-cancel').textContent = 'Nisam ja';
    $('pin-cancel').hidden = false;
    $('pin-input').value = '';
    say('pin-msg', '');
    $('login-recent').hidden = true;
    $('auth-tabs').hidden = true;
    $('reg-form').hidden = true;
    $('pin-form').hidden = false;
    $('pin-form').scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    $('pin-input').focus({ preventScroll: true });
  }

  $('recent-list').addEventListener('click', e => {
    const b = e.target.closest('[data-key]');
    if (b) chooseUser(b.dataset.key);
  });

  const waitText = s => (RC ? RC.waitText(s) : `${s} s`);

  function localLogin(name, pin) {
    const r = store.login(name, pin);
    if (r.user) return { user: r.user };
    return {
      missing: !!r.missing,
      error: r.lockedFor ? `${r.error} Pokušaj ponovno za ${waitText(r.lockedFor)}.`
        : r.attemptsLeft != null ? `${r.error} Preostalo pokušaja: ${r.attemptsLeft}.` : r.error
    };
  }

  function serverError(r) {
    if (r.zakljucano) return `Previše pogrešnih pokušaja. Pokušaj ponovno za ${waitText(r.zakljucano)}.`;
    if (r.preostalo != null) return `${r.greska} Preostalo pokušaja: ${r.preostalo}.`;
    return r.greska || 'Prijava nije uspjela.';
  }

  /** Poslužitelj je potvrdio profil: kopija u preglednik, token u memoriju. */
  function serverUser(r, pin) {
    const user = store.cacheUser(r.ime, pin);
    tokens[user.id] = r.token;
    return { user };
  }

  /** Prijava imenom i PIN‑om: poslužitelj odlučuje, a bez njega profil iz ovog preglednika. */
  async function signIn(name, pin) {
    const key = K.userKey(name);
    if (!remote || store.getPref('localOnly.' + key, false)) return localLogin(name, pin);
    const r = await remote.login(name, pin);
    if (r.token) return serverUser(r, pin);
    if (r.offline) {
      const l = localLogin(name, pin);
      if (l.user) l.note = 'Poslužitelj se ne javlja: igraš s profilom iz ovog preglednika, a igre se zasad spremaju ovdje.';
      else if (l.missing) l.error = 'Poslužitelj se ne javlja, a na ovom uređaju nema tog profila. Pokušaj malo kasnije.';
      return l;
    }
    if (r.nema) {
      // Profil postoji samo u ovom pregledniku (napravljen prije poslužitelja ili bez mreže): prenesi ga.
      if (!store.getUser(name)) return { error: 'Nema profila s tim imenom. Provjeri ime ili otvori Novi igrač.' };
      const l = localLogin(name, pin);
      if (!l.user) return l;
      const reg = await remote.register(l.user.name, pin);
      if (reg.token) {
        const res = serverUser(reg, pin);
        res.note = 'Profil je sada spremljen i na poslužitelju: prijavi se njime na bilo kojem uređaju.';
        return res;
      }
      l.note = reg.offline ? 'Poslužitelj se ne javlja: igraš s profilom iz ovog preglednika.'
        : `Profil ostaje samo u ovom pregledniku. ${reg.greska || ''}`.trim();
      return l;
    }
    // Pogrešan PIN ili zaključan profil na poslužitelju. Ako PIN odgovara profilu iz ovog
    // preglednika, to ime na poslužitelju pripada nekom drugom (ili je profil privremeno zaključan).
    if (store.getUser(name)) {
      const l = localLogin(name, pin);
      if (l.user) {
        if (r.zakljucano) {
          l.note = 'Profil je na poslužitelju privremeno zaključan: igre se zasad spremaju samo u ovom pregledniku.';
        } else {
          store.setPref('localOnly.' + key, true);
          l.note = `Ime ${l.user.name} na poslužitelju koristi drugi igrač, pa tvoj profil ostaje samo u ovom pregledniku.`;
        }
        return l;
      }
    }
    return { error: serverError(r) };
  }

  async function submitPin() {
    if (busy) return;
    const name = S.pending ? S.pending.name : $('pin-name').value.trim();
    const pin = $('pin-input').value;
    if (!name) { say('pin-msg', 'Upiši svoje korisničko ime.'); $('pin-name').focus(); return; }
    if (!/^\d{4}$/.test(pin)) { say('pin-msg', 'PIN ima točno 4 znamenke.'); $('pin-input').focus(); return; }
    if (S.slot !== 0 && humans().some(p => p.key === K.userKey(name))) { say('pin-msg', 'Taj igrač već igra.'); return; }
    setBusy('pin-form', true);
    say('pin-msg', remote ? 'Provjeravam…' : '', true);
    let res;
    try { res = await signIn(name, pin); } catch (e) { res = { error: 'Prijava nije uspjela. Pokušaj ponovno.' }; }
    setBusy('pin-form', false);
    $('pin-input').value = '';
    if (res.user) return loggedIn(res.user, null, res.note);
    say('pin-msg', res.error);
    $('pin-input').focus({ preventScroll: true });
  }

  $('pin-input').addEventListener('input', e => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (e.target.value.length === 4 && (S.pending || $('pin-name').value.trim())) submitPin();
  });
  $('pin-form').addEventListener('submit', e => { e.preventDefault(); submitPin(); });
  $('pin-cancel').addEventListener('click', () => openLogin(S.slot));

  $('show-login').addEventListener('click', () => showAuth('login', true));
  $('show-reg').addEventListener('click', () => showAuth('reg', true));
  $('tab-login').addEventListener('click', () => {
    if (!$('pin-name').value) $('pin-name').value = $('reg-name').value.trim();
    showAuth('login', true);
  });
  $('tab-reg').addEventListener('click', () => showAuth('reg', true));
  $('reg-cancel').addEventListener('click', () => openLogin(S.slot));
  $('reg-newpin').addEventListener('click', () => { $('reg-pin').value = K.generatePin(); });
  $('reg-pin').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });
  $('reg-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const name = $('reg-name').value.trim();
    const pin = $('reg-pin').value;
    const err = K.validateUsername(name) || K.validatePin(pin);
    if (err) { say('reg-msg', err); return; }
    if (store.getUser(name)) {
      say('reg-msg', 'To ime već postoji na ovom uređaju. Ako je tvoje, prijavi se svojim PIN‑om.');
      $('pin-name').value = name;
      return;
    }
    if (!remote) {
      const res = store.register(name, pin);
      if (res.error) { say('reg-msg', res.error); return; }
      return loggedIn(res.user, pin);
    }
    setBusy('reg-form', true);
    say('reg-msg', 'Spremam profil…', true);
    const r = await remote.register(name, pin);
    setBusy('reg-form', false);
    if (r.token) return loggedIn(serverUser(r, pin).user, pin);
    if (r.offline) {
      const res = store.register(name, pin);
      if (res.error) { say('reg-msg', res.error); return; }
      return loggedIn(res.user, pin, 'Poslužitelj se ne javlja, pa je profil zasad spremljen samo u ovom pregledniku. Na poslužitelj se prenosi pri sljedećoj prijavi.');
    }
    if (r.zauzeto) $('pin-name').value = name;
    say('reg-msg', r.greska || 'Registracija nije uspjela.');
  });
  $('login-back').addEventListener('click', () => openSetup());
  $('login-rules').addEventListener('click', () => openRules());

  function loggedIn(user, newPin, note) {
    const p = { id: user.id, key: user.key, name: user.name, bot: false };
    const hello = newPin ? `Profil ${user.name} je spremljen. Tvoj PIN je ${newPin} – zapamti ga!` : `Dobro došli natrag, ${user.name}!`;
    toast(note ? `${hello} ${note}` : hello, newPin || note ? 8000 : 3500);
    if (S.slot === 0) {
      S.me = p; S.players = [p]; openMenu();
      const saved = savedRoom();
      if (pendingRoom) {
        const code = pendingRoom;
        pendingRoom = '';
        try { history.replaceState(null, '', location.pathname); } catch (e) { /* bez povijesti */ }
        openOnline();
        $('on-code').value = code.toUpperCase();
        enterRoom(code, !!(saved && saved.host && SB.normCode(saved.code) === code));
      } else if (saved) {
        // Povratak u sobu iz koje je preglednik izbacio igrača (domaćin ostaje domaćin).
        const code = SB.normCode(saved.code);
        openOnline();
        $('on-code').value = code.toUpperCase();
        toast(`Povratak u sobu ${code.toUpperCase()}${saved.host ? ' kao domaćin' : ''}…`, 4000);
        enterRoom(code, !!saved.host);
      }
    }
    else {
      // Novi igrač ulazi prije računala, da ljudi budu na početku popisa.
      const firstBot = S.players.findIndex(x => x.bot);
      if (firstBot < 0) S.players.push(p); else S.players.splice(firstBot, 0, p);
      openSetup();
    }
    // Prvi put na ovom uređaju: postignuća iz starijih igara zapišu se bez obavijesti.
    if (!store.getPref('ach.' + p.id, null)) checkAchievements(p, { silent: true });
    if (tokens[p.id]) syncGames(p);
  }

  // ---------- Usklađivanje igara s poslužiteljem ----------
  /** Nakon prijave: igre s poslužitelja dođu u preglednik, a igre odigrane samo ovdje odu na poslužitelj. */
  async function syncGames(p) {
    const token = tokens[p.id];
    if (!remote || !token) return;
    const r = await remote.games(token);
    if (r.odjava) { delete tokens[p.id]; return; }
    if (!Array.isArray(r.igre)) return;
    const added = store.importGames(r.igre);
    if (added) {
      checkAchievements(p, { silent: true });
      toast(`Statistika za ${p.name} je učitana s poslužitelja (${added} ${plural(added, 'igra', 'igre', 'igara')}).`);
      if (!$('s-menu').hidden && S.me && S.me.id === p.id) { renderMenuStats(); renderTiles(); }
      if (!$('s-stats').hidden && S.statsFor === p.id) renderStats();
    }
    const onServer = new Set(r.igre.map(g => g && g.id));
    const missing = store.gamesFor(p.id).filter(g => g.playedAt && !onServer.has(g.id));
    for (const g of missing) {
      if (tokens[p.id] !== token) return;
      const s = await remote.saveGame(token, g);
      if (s.odjava) { delete tokens[p.id]; return; }
      if (s.offline) return;
    }
  }

  /** Završena igra ide na poslužitelj za svakog prijavljenog igrača; što ne uspije, šalje se pri sljedećoj prijavi. */
  function uploadGame(rec) {
    if (!remote) return;
    for (const p of humans()) {
      const token = tokens[p.id];
      if (!token) continue;
      remote.saveGame(token, rec).then(r => { if (r.odjava && tokens[p.id] === token) delete tokens[p.id]; });
    }
  }

  function logoutAll() {
    for (const id of Object.keys(tokens)) {
      if (remote) remote.logout(tokens[id]);
      delete tokens[id];
    }
  }

  // ---------- Izbornik ----------
  function openMenu() {
    stopTimer();
    if (S.net) leaveOnline();
    S.game = null;
    const me = S.me;
    if (!me) return openLogin(0);
    S.players = [me];
    $('menu-hello').textContent = `Bok, ${me.name}!`;
    renderMenuStats();
    renderTiles();
    show('s-menu');
    const map = M.create($('menu-map'), { categories: S.settings.categories, labels: LABELS, players: mapPlayers(), levels: islandOf(me.id).levels });
    startIdle(map, me.id, S.settings.categories);
  }

  function renderMenuStats() {
    const me = S.me;
    const st = ST.computeStats(me.id, store.gamesFor(me.id));
    $('menu-stats').innerHTML = st.games
      ? figures([[st.games, plural(st.games, 'odigrana igra', 'odigrane igre', 'odigranih igara')],
        [st.winRate + '%', 'pobjeda'], [st.avgRound, 'bodova po rundi'], [st.streak, 'pobjeda zaredom']])
      : '<p class="lead muted">Izvuci slovo, pronađi riječi i skači po otoku. Statistika se puni sama, u pozadini, dok igraš.</p>';
  }

  $('go-bot').addEventListener('click', () => { S.players = [S.players[0], newBot(S.settings.botLevel)]; openSetup(); });
  $('go-group').addEventListener('click', () => { S.players = [S.players[0]]; openSetup(); });
  $('go-online').addEventListener('click', () => openOnline());
  $('go-baza').addEventListener('click', () => openBaza());
  $('go-stats').addEventListener('click', () => openStats('menu'));
  $('go-rules').addEventListener('click', () => openRules());
  $('logout').addEventListener('click', () => { logoutAll(); S.players = []; S.me = null; openLogin(0); });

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
    seg('round-time', TIME_OPTIONS, S.settings.roundTime, v => { S.settings.roundTime = +v; });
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
      stops: [], stopBy: null, firstStopMs: null, cells: null, totals: null, at: Date.now(),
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

    renderRoundScreen(
      `Runda ${g.idx + 1} od ${rec.roundCount}` + (c.order.length > 1 ? ` · potez ${c.turn + 1} od ${c.order.length}` : ''),
      `Piše: ${me.name}` + (live && nb ? (nb === 1 ? '. Računalo piše istovremeno.' : '. Računala pišu istovremeno.') : ''),
      live ? (nb ? (nb === 1 ? 'Računalo traži riječi…' : 'Računala traže riječi…') : 'Ostali čekaju na red.')
        : `Snimka: ${joinNames(donePlayers(c).map(shortName))}`);
    revealLetter(c.letter, () => maybeCoach(me, c.letter, beginClock));
  }

  /** Ekran runde: zaglavlje, polja s kvačicama svih igrača, karta. */
  function renderRoundScreen(roundNo, writer, feed) {
    const c = S.game.cur, rec = S.game.record;
    const many = S.players.length > 3;
    $('round-no').textContent = roundNo;
    $('round-player').textContent = writer;
    setFeed(feed, false);
    document.querySelector('#s-round .hud').classList.toggle('many', many);
    renderHud();
    const form = $('answer-form');
    form.classList.toggle('many', many);
    form.classList.toggle('crowd', S.players.length > 6);
    $('hud-strip').classList.toggle('crowd', S.players.length > 6);
    document.querySelector('#s-round .hud').classList.toggle('crowd', S.players.length > 6);
    form.innerHTML = rec.categories.map((k, i) =>
      `<div class="ans" data-k="${k}"><label for="in-${k}">${M.iconSvg(k)}${esc(CAT[k].label)}<span class="ans-clock" aria-hidden="true"></span></label>` +
      `<input id="in-${k}" data-k="${k}" maxlength="40" autocapitalize="words" autocorrect="off" spellcheck="false" ` +
      `enterkeyhint="${i === rec.categories.length - 1 ? 'done' : 'next'}" disabled>` +
      `<span class="marks">${S.players.map((p, pi) =>
        `<i class="mk" data-p="${esc(p.id)}" style="--pc:${COLORS[pi]}" title="${esc(p.name)}">${esc(initial(p.name))}</i>`).join('')}</span>` +
      `<small class="ans-note" id="note-${k}" aria-live="polite"></small></div>`).join('');
    // Na mobitelu, kad karta ode s ekrana, kvačice svih igrača ostaju u traci na vrhu.
    $('hud-strip').innerHTML = rec.categories.map(k =>
      `<span class="st" data-k="${k}" title="${esc(CAT[k].label)}">${M.iconSvg(k)}<span class="sd${S.players.length > 3 ? ' two' : ''}">` +
      S.players.map((p, pi) => `<i data-p="${esc(p.id)}" style="--pc:${COLORS[pi]}"></i>`).join('') + '</span></span>').join('');
    $('stop-btn').disabled = true;
    $('stop-hint').textContent = `Popunjeno 0 od ${rec.categories.length}. STOP kad popuniš sva polja.`;
    c.turnLimit = c.turnLimit || c.limitMs;
    setTimer(1, c.turnLimit);
    $('quit-round').textContent = c.online ? 'Izađi iz sobe' : 'Prekini igru';
    lastField = null;
    updateHintBtn();
    $('toast').hidden = true;   // obavijest ne smije prekriti polja
    show('s-round');
    S.map = M.create($('round-map'), { categories: rec.categories, labels: LABELS, players: mapPlayers() });
  }

  function renderHud() {
    const c = S.game.cur, total = S.game.record.categories.length;
    const solo = humans().length === 1;
    $('hud-players').innerHTML = S.players.map((p, i) => {
      let sub;
      if (c.online) sub = netSub(i);
      else if (i === c.active) sub = solo ? 'ti' : 'piše';
      else if (p.bot) sub = c.turn === 0 ? 'računalo' : 'snimka';
      else sub = c.fillMs[p.id] ? 'snimka' : 'čeka na red';
      const n = Object.keys(c.found[p.id] || {}).length;
      return `<div class="pp${i === c.active ? ' me' : ''}" data-p="${esc(p.id)}" style="--pc:${COLORS[i]}" title="${esc(p.name)}">` +
        `<span class="av">${esc(initial(p.name))}</span>` +
        `<span class="nm">${esc(shortName(p))}<small>${esc(sub)}</small></span><b class="cnt">${n}/${total}</b></div>`;
    }).join('');
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => {
      for (const e of es) document.querySelector('#s-round .hud').classList.toggle('map-off', !e.isIntersecting);
    }, { rootMargin: '-150px 0px 0px 0px', threshold: 0.2 }).observe($('round-map'));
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
    const dot = document.querySelector(`#hud-strip .st[data-k="${cat}"] i[data-p="${sel(pid)}"]`);
    if (dot) dot.classList.toggle('on', on);
    if (S.players[c.active] && S.players[c.active].id === pid) {
      const chip = document.querySelector(`#hud-strip .st[data-k="${cat}"]`);
      if (chip) chip.classList.toggle('mine', on);
    }
    const pp = document.querySelector(`.pp[data-p="${sel(pid)}"]`);
    if (pp) {
      pp.querySelector('.cnt').textContent = `${Object.keys(c.found[pid]).length}/${S.game.record.categories.length}`;
      pp.classList.remove('bump');
      void pp.offsetWidth;
      pp.classList.add('bump');
    }
    if (on) sfx(label ? 'other' : 'found');
    if (on && label) {
      setFeed(`${label}: ${CAT[cat].label} ✓`, true);
      if (S.map) S.map.bubble(cat, `${label} ✓`, colorOf(pid));
    }
  }

  function revealLetter(letter, done) {
    const el = $('letter'), card = el.parentElement;
    card.classList.remove('pop');
    if (reduceMotion) { el.textContent = letter; sfx('letter'); done(); return; }
    const pool = S.game.pool;
    let n = 0;
    const steps = 15;
    card.classList.add('spin');
    // Slova se vrte sve sporije (kao bubanj koji staje), pa se zaustave na izvučenom.
    const tick = () => {
      el.textContent = pool[Math.floor(Math.random() * pool.length)];
      if (n % 2 === 0) sfx('reveal');
      if (++n < steps) { S.spin = setTimeout(tick, 40 + 190 * Math.pow(n / steps, 2.2)); return; }
      S.spin = null;
      el.textContent = letter;
      card.classList.remove('spin');
      void card.offsetWidth;
      card.classList.add('pop');
      sfx('letter');
      done();
    };
    S.spin = setTimeout(tick, 40);
  }

  // ---------- Vođena prva igra: kratki savjeti prije prve runde, sat kreće tek poslije ----------
  function maybeCoach(p, letter, done) {
    const g = S.game;
    if (!p || p.bot || p.net || g.idx !== 0 || store.getPref('coach.' + p.id, false) || store.gamesFor(p.id).length) return done();
    const steps = [
      ['letter-card', `Ovo je slovo runde: ${letter}. Svaka riječ mora počinjati njime.`],
      ['answer-form', 'Upiši po jednu riječ u svaku kategoriju. Kad je riječ u rječniku, uz polje se upali kvačica – ostali je vide, ali ne i samu riječ.'],
      ['hint-btn', 'Zapneš li, gumb „Šapni mi” daje trag za jedno polje. To polje onda vrijedi najviše 5 bodova.'],
      ['stop-btn', 'Kad popuniš sva polja, vikni STOP! Bodovi: 15 kad nitko drugi u toj kategoriji nema točnu riječ, 10 za riječ koju nitko drugi nema, 5 kad je netko napisao isto.']
    ];
    let i = 0;
    const box = $('coach');
    const target = id => (id === 'letter-card' ? $('letter').parentElement : $(id));
    const clear = () => document.querySelectorAll('.coach-hl').forEach(e => e.classList.remove('coach-hl'));
    function step() {
      clear();
      const [id, text] = steps[i];
      const el = target(id);
      if (el && !el.hidden) { el.classList.add('coach-hl'); el.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' }); }
      $('coach-step').textContent = `Prva igra · ${i + 1} od ${steps.length}`;
      $('coach-text').textContent = text;
      $('coach-next').textContent = i < steps.length - 1 ? 'Dalje' : 'Kreni!';
      box.hidden = false;
      $('coach-next').focus({ preventScroll: true });
    }
    function finish() {
      clear();
      box.hidden = true;
      $('coach-next').onclick = $('coach-skip').onclick = null;
      store.setPref('coach.' + p.id, true);
      window.scrollTo(0, 0);
      if (S.game === g) done();
    }
    $('coach-next').onclick = () => { if (++i < steps.length) step(); else finish(); };
    $('coach-skip').onclick = finish;
    step();
  }

  function beginClock() {
    const c = S.game.cur;
    const inputs = $('answer-form').querySelectorAll('input');
    inputs.forEach(i => { i.disabled = false; i.placeholder = c.letter + '…'; });
    if (inputs[0]) inputs[0].focus({ preventScroll: true });
    c.t0 = performance.now();
    // U online sobi runda traje do zajedničkog roka (animacija slova troši isto vrijeme svima).
    if (c.online) c.turnLimit = Math.max(1000, c.deadline - Date.now());
    clearInterval(S.timer);
    S.timer = setInterval(tick, 100);
    updateHintBtn();
    tick();
  }

  function setTimer(frac, ms) {
    const bar = $('timer-bar');
    bar.style.width = (Math.max(0, frac) * 100).toFixed(1) + '%';
    bar.parentElement.classList.toggle('mid', frac < 0.5 && ms >= 10000);
    bar.parentElement.classList.toggle('warn', ms < 10000);
    bar.parentElement.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
    const s = Math.ceil(ms / 1000);
    const txt = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $('timer-text').textContent = txt;
    // Isto vrijeme uz polje u kojem se piše i u traci sa STOP, da se vidi i kad je tipkovnica otvorena.
    const sc = $('stop-clock');
    if (sc) { sc.textContent = txt; sc.classList.toggle('warn', ms < 10000); }
    document.querySelectorAll('#answer-form .ans-clock').forEach(el => { el.textContent = txt; el.classList.toggle('warn', ms < 10000); });
  }

  function tick() {
    const c = S.game && S.game.cur;
    if (!c || !S.timer) return;
    const el = performance.now() - c.t0;
    const left = Math.max(0, c.turnLimit - el);
    setTimer(left / c.turnLimit, left);
    const sec = Math.ceil(left / 1000);
    if (left > 0 && sec <= 10 && sec !== c.lastTick) { c.lastTick = sec; sfx('tick'); }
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
  /**
   * Provjera na internetu: traži riječ na Wikidati (baza iza Wikipedije), na hrvatskom.
   * Vraća { ok, hits: [{ label, desc, url }] } ili { error } kad mreže nema.
   */
  const webCache = {};
  function webCheck(word) {
    const key = P.normalize(word);
    if (webCache[key]) return webCache[key];
    const url = 'https://www.wikidata.org/w/api.php?action=wbsearchentities&language=hr&uselang=hr&type=item&limit=8&format=json&origin=*&search=' + encodeURIComponent(word.trim());
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = setTimeout(() => ctl && ctl.abort(), 6000);
    webCache[key] = fetch(url, ctl ? { signal: ctl.signal } : {}).then(r => r.json()).then(d => {
      const hits = (d.search || []).filter(x => P.normalize((x.match && x.match.text) || x.label || '') === key || P.normalize(x.label || '') === key)
        .slice(0, 3).map(x => ({ label: x.label, desc: x.description || '', url: x.concepturi || '' }));
      return { ok: hits.length > 0, hits };
    }).catch(() => { delete webCache[key]; return { error: true }; }).finally(() => clearTimeout(t));
    return webCache[key];
  }
  const googleLink = word => `<a class="web-link" href="https://www.google.com/search?hl=hr&q=${encodeURIComponent(word)}" target="_blank" rel="noopener">Traži na Googleu</a>`;
  function webText(res) {
    if (res.error) return 'Provjera na internetu sada ne radi (nema mreže ili je pristup blokiran).';
    if (!res.ok) return 'Na internetu nema točnog pogotka za tu riječ.';
    return 'Na internetu postoji: ' + res.hits.map(h => h.label + (h.desc ? ` – ${h.desc}` : '')).join('; ');
  }

  /** Provjera riječi odmah nakon upisa: igrač vidi presudu dok još ima vremena promijeniti riječ. */
  function liveVerdict(input) {
    const c = S.game && S.game.cur, note = $('note-' + input.dataset.k);
    if (!c || !note) return '';
    const text = input.value.trim(), k = input.dataset.k;
    if (P.normalize(text).length < 2) { note.textContent = ''; note.dataset.s = ''; return ''; }
    const cell = P.checkAnswer(text, k, c.letter, index);
    let s = 'ok', msg;
    if (cell.status === 'valid') msg = cell.canonical && cell.canonical !== text ? `U rječniku: ${cell.canonical}` : 'U rječniku';
    else if (cell.status === 'wrong-letter') { s = 'bad'; msg = `Ne počinje slovom ${c.letter}`; }
    else if (cell.status === 'invalid') { s = 'bad'; msg = 'Ovo nije valjana riječ'; }
    else {
      const elsewhere = cell.hint && CAT[cell.hint] ? ` U rječniku je pod „${CAT[cell.hint].label}”.` : '';
      if (c.online || humans().length > 1) { s = 'maybe'; msg = `Nije u rječniku – odlučit će ostali igrači ili domaćin.${elsewhere}`; }
      else if (B.judge(text) === 'accepted') { s = 'maybe'; msg = `Nije u rječniku, ali sudac računalo je prihvaća. Možeš je priznati i u usporedbi.${elsewhere}`; }
      else { s = 'bad'; msg = `Nije u rječniku i sudac računalo je ne bi priznao.${elsewhere}`; }
    }
    note.innerHTML = esc(msg) + (cell.status === 'unknown'
      ? ` <button type="button" class="web-check" data-k="${k}">Provjeri na internetu</button><span class="web-res"></span>` : '');
    note.dataset.s = s;
    // Riječ koju je internet već potvrdio u ovoj rundi vrijedi (u igri protiv računala).
    const w = c.web && c.web[P.normalize(text)];
    if (w) {
      const out = note.querySelector('.web-res');
      out.innerHTML = ' ' + esc(webText(w)) + (w.ok ? '' : ' ' + googleLink(text));
      note.querySelector('.web-check').remove();
      if (w.ok && !(c.online || humans().length > 1)) {
        note.textContent = `Nije u rječniku, ali postoji na internetu – računa se kao točna (${w.hits.map(h => h.label + (h.desc ? ` – ${h.desc}` : '')).join('; ')}).`;
        note.dataset.s = 'ok';
        return 'ok';
      }
    }
    return s;
  }

  function checkField(input, atMs) {
    const c = S.game && S.game.cur;
    if (!c || !S.timer) return;
    const verdict = liveVerdict(input);
    const pid = S.players[c.active].id, k = input.dataset.k;
    // Kvačica (i za ostale igrače) samo za riječ koja prolazi provjeru; kriva riječ dobiva crveni znak.
    const has = verdict === 'ok' || verdict === 'maybe';
    const mk = input.parentElement.querySelector(`.mk[data-p="${sel(pid)}"]`);
    if (mk) mk.classList.toggle('bad', verdict === 'bad');
    const was = c.found[pid][k] != null;
    if (has && !was) { c.found[pid][k] = Math.round(atMs); markFound(pid, k, true, null); }
    else if (!has && was) { delete c.found[pid][k]; markFound(pid, k, false, null); }
    else return;
    // Online: ostali vide samo koja su polja popunjena, ne i riječi.
    if (c.online && S.net) {
      const cats = S.game.record.categories;
      S.net.session.found(c.r, Object.keys(c.found[pid]).map(x => cats.indexOf(x)).filter(x => x >= 0));
    }
  }

  function updateStop() {
    const inputs = [...$('answer-form').querySelectorAll('input')];
    const filled = inputs.filter(i => i.value.trim()).length;
    const all = filled === inputs.length;
    $('stop-btn').disabled = !all || !S.timer;
    $('stop-hint').textContent = all
      ? 'Sve je popunjeno – viči STOP!'
      : `Popunjeno ${filled} od ${inputs.length}. STOP kad popuniš sva polja.`;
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
  $('answer-form').addEventListener('click', async e => {
    const b = e.target.closest('.web-check');
    if (!b || !S.game || !S.game.cur) return;
    const c = S.game.cur, input = $('in-' + b.dataset.k);
    const word = input.value.trim();
    b.disabled = true;
    b.textContent = 'Tražim…';
    const res = await webCheck(word);
    if (!S.game || S.game.cur !== c) return;
    c.web = c.web || {};
    c.web[P.normalize(word)] = res;
    if (input.value.trim() === word) checkField(input, performance.now() - c.t0);
    input.focus();
  });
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
    if (g.online) return endOnlineRound(reason === 'time' ? 'time' : 'self');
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
    $('hint-btn').disabled = true;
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
    sfx('stop');
    const o = $('overlay'), label = o.querySelector('.stop-sign text');
    if (label) {
      label.textContent = sign;
      label.setAttribute('font-size', sign.length > 5 ? '22' : '31');
    }
    // Ponovno pokreni animaciju znaka i natpisa.
    o.querySelectorAll('.stop-sign, #overlay-text').forEach(el => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; });
    $('overlay-text').textContent = text;
    o.hidden = false;
    setTimeout(() => { o.hidden = true; next(); }, reduceMotion ? 900 : 1500);
  }

  // ---------- Usporedba odgovora ----------
  const STATUS = { valid: 'u rječniku', empty: 'prazno', invalid: 'nevažeće', 'wrong-letter': 'krivo slovo' };
  const JUDGE = { ai: 'AI sudac', racunalo: 'sudac računalo', protivnik: 'odluka igrača', glasanje: 'glasanje igrača', domacin: 'odluka domaćina', internet: 'provjera na internetu' };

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
          if (cell.status === 'unknown' && solo) {
            const w = c.web && c.web[P.normalize(cell.text)];
            if (w && w.ok) { cell.verdict = 'accepted'; cell.judge = 'internet'; } else { cell.verdict = B.judge(cell.text); cell.judge = 'racunalo'; }
          }
          if (c.hints && c.hints[p.id] === k) cell.hinted = true;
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
    $('quit-review').textContent = 'Prekini igru';
    $('react-bar').hidden = true;
    show('s-review');
    S.reviewMap = M.create($('review-map'), { categories: rec.categories, labels: LABELS, players: mapPlayers(), pawns: false });
    renderReview();
    renderLearn(c.letter, rec.categories, c.cells, rec.id + ':' + g.idx);
  }

  function renderReview(focus) {
    const g = S.game, c = g.cur, rec = g.record;
    const ids = S.players.map(p => p.id);
    const online = !!c.online;
    const group = humans().length > 1;
    const st = online && S.net ? S.net.st : null;
    c.totals = P.scoreRound(c.cells, ids, rec.categories);
    // Polje uz šapat donosi najviše 5 bodova (šapat postoji samo u igri na jednom uređaju).
    if (!online && c.hints) c.totals = U.capHinted(c.cells, ids, rec.categories);
    let pending = 0, askable = 0;
    // Prvi prikaz runde: odgovori se otkrivaju kategoriju po kategoriju, kao kad se čita naglas.
    const reveal = !c.revealed && !reduceMotion;
    c.revealed = true;

    $('review-list').innerHTML = rec.categories.map((k, ci) => `<div class="rv" style="--i:${ci}"><h3>${M.iconSvg(k)}${esc(CAT[k].label)}</h3>${S.players.map((p, pi) => {
      const cell = c.cells[p.id][k];
      let tag, bad = false, extra = '';
      if (cell.status === 'unknown' && online) {
        const t = st && st.tally.find(x => x.pi === pi && x.ci === ci);
        if (!cell.verdict) {
          pending++;
          tag = t ? `nije u rječniku · za ${t.yes.length}, protiv ${t.no.length}` : 'nije u rječniku';
          if (st && pi === st.myIdx) extra += '<span class="rv-tag">Tvoja riječ – glasaju ostali.</span>';
          else if (t) {
            extra += `<span class="vote" data-p="${esc(p.id)}" data-k="${k}">` +
              `<button type="button" data-v="accepted" aria-pressed="${t.mine === 1}">Prihvati</button>` +
              `<button type="button" data-v="rejected" aria-pressed="${t.mine === 0}">Odbij</button></span>`;
          }
        } else {
          tag = `${cell.verdict === 'accepted' ? 'prihvaćeno' : 'odbijeno'} · ${JUDGE[cell.judge] || ''}`;
          bad = cell.verdict === 'rejected';
        }
        if (cell.hint) extra += `<span class="rv-tag">U rječniku je pod: ${esc(CAT[cell.hint].label)}</span>`;
      } else if (cell.status === 'unknown') {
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
        // Riječ koju je igra ovom igraču prije pokazala (nakon runde ili u bazi), a nije je znao od prije.
        if (cell.status === 'valid' && cell.canonical && !p.bot && !p.net && learnedNow(p.id, k + '|' + cell.canonical, c.at)) {
          extra += '<span class="rv-tag learned">naučeno kroz igru</span>';
        }
      }
      if (cell.hinted) extra += '<span class="rv-tag hinted">šapnuto: najviše 5 bodova</span>';
      // Domaćin (na jednom uređaju: igrač) smije priznati rijedak točan odgovor koji rječnik ne zna.
      const canHost = online ? !!(S.net && S.net.isHost) : !(group && cell.status === 'unknown' && cell.judge !== 'domacin');
      if (canHost && cell.text && cell.status !== 'empty' && cell.status !== 'wrong-letter') {
        if (cell.judge === 'domacin') {
          extra += `<button type="button" class="host-ok on" data-p="${esc(p.id)}" data-k="${k}" data-v="undo">Poništi priznavanje</button>`;
        } else if (cell.status !== 'valid' && cell.verdict !== 'accepted') {
          extra += `<button type="button" class="host-ok" data-p="${esc(p.id)}" data-k="${k}" data-v="ok"><svg class="bi" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>Priznaj odgovor</button>`;
        }
      }
      if (cell.text && cell.status !== 'empty' && cell.status !== 'wrong-letter' && cell.status !== 'valid' && cell.verdict !== 'accepted') {
        extra += `<button type="button" class="web-check rv" data-text="${esc(cell.text)}">Provjeri na internetu</button><span class="rv-tag web-res"></span>`;
      }
      const pts = cell.points || 0;
      return `<div class="rv-row${cell.text ? '' : ' empty'}" style="--pc:${COLORS[pi]}"><span class="rv-who">${esc(p.name)}</span><span class="pts p${pts}" aria-label="${pts} bodova">${pts}</span>` +
        `<span class="rv-ans${cell.text ? '' : ' none'}">${esc(cell.text || '—')}</span>` +
        `<span class="rv-tag${bad ? ' bad' : ''}">${esc(tag)}</span>${extra}</div>`;
    }).join('')}</div>`).join('');

    const list = $('review-list');
    list.classList.toggle('reveal', reveal);
    if (reveal) {
      (S.revealT || []).forEach(clearTimeout);
      S.revealT = rec.categories.map((k, ci) => setTimeout(() => { if (!$('s-review').hidden) sfx('point'); }, 200 + ci * 220));
    }

    $('review-total').innerHTML = S.players.map((p, i) =>
      `<div style="--pc:${COLORS[i]}"><span class="nm">${esc(p.name)}<br><span class="muted">ukupno ${rec.totals[p.id] + c.totals[p.id]}</span></span>` +
      `<b>+${c.totals[p.id]}</b></div>`).join('');
    $('review-total').classList.toggle('many', S.players.length > 3);
    if (online) {
      const g = st && st.g, host = st && st.isHost, last = g && g.n >= g.nr;
      const hostName = st && st.host ? st.host.name : 'domaćin';
      if (g && g.ph === 'review') {
        $('review-pending').textContent = `Još ${pending} ${plural(pending, 'sporna riječ čeka', 'sporne riječi čekaju', 'spornih riječi čeka')} glasanje.` +
          (host ? ' Glasanje možeš i zaključiti: neriješeno odlučuje sudac računalo.' : ` Kad svi glasaju (ili ${hostName} zaključi glasanje), vide se konačni bodovi.`);
        $('review-next').textContent = host ? 'Zaključi glasanje' : 'Glasanje u tijeku';
      } else {
        $('review-pending').textContent = host ? '' : `Sljedeću rundu pokreće ${hostName}.`;
        $('review-next').textContent = host ? (last ? 'Završi igru' : 'Sljedeća runda') : 'Čeka se domaćin';
      }
      $('review-next').disabled = !host;
      $('review-ai').hidden = true;
    } else {
      $('review-pending').textContent = pending
        ? `Još ${pending} ${plural(pending, 'sporna riječ čeka', 'sporne riječi čekaju', 'spornih riječi čeka')} odluku ostalih igrača.`
        : '';
      $('review-next').disabled = pending > 0;
      $('review-ai').hidden = !(S.ai && askable > 0);
    }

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

  $('review-list').addEventListener('click', async e => {
    const wb = e.target.closest('.web-check');
    if (wb) {
      wb.disabled = true;
      wb.textContent = 'Tražim…';
      const res = await webCheck(wb.dataset.text);
      const out = wb.nextElementSibling;
      wb.remove();
      if (out) {
        out.innerHTML = esc(webText(res)) + (res.ok ? '' : ' ' + googleLink(wb.dataset.text));
        out.classList.toggle('ok', !!res.ok); out.classList.toggle('bad', !res.ok);
      }
      return;
    }
    const h = e.target.closest('.host-ok');
    if (h && S.game && S.game.cur) {
      const undo = h.dataset.v === 'undo';
      if (S.game.online && S.net) {
        const pi = S.players.findIndex(p => p.id === h.dataset.p);
        const ci = S.game.record.categories.indexOf(h.dataset.k);
        S.net.session.override(pi, ci, undo ? null : 1);
        return;
      }
      const cell = S.game.cur.cells[h.dataset.p][h.dataset.k];
      if (undo) {
        cell.status = cell.prev ? cell.prev.status : cell.status;
        if (cell.prev && cell.prev.verdict) { cell.verdict = cell.prev.verdict; cell.judge = cell.prev.judge; } else { delete cell.verdict; delete cell.judge; }
        delete cell.prev;
      } else {
        cell.prev = { status: cell.status, verdict: cell.verdict, judge: cell.judge };
        cell.status = 'unknown';
        cell.verdict = 'accepted';
        cell.judge = 'domacin';
      }
      renderReview();
      return;
    }
    const b = e.target.closest('.vote button');
    if (!b) return;
    const v = b.parentElement;
    if (S.game.online && S.net) {
      const pi = S.players.findIndex(p => p.id === v.dataset.p);
      const ci = S.game.record.categories.indexOf(v.dataset.k);
      const val = b.dataset.v === 'accepted' ? 1 : 0;
      S.net.voteFocus = { p: v.dataset.p, k: v.dataset.k, v: b.dataset.v };
      S.net.session.vote(S.game.cur.r, pi, ci, b.getAttribute('aria-pressed') === 'true' ? null : val);
      return;
    }
    const cell = S.game.cur.cells[v.dataset.p][v.dataset.k];
    cell.verdict = b.dataset.v;
    cell.judge = 'protivnik';
    renderReview({ p: v.dataset.p, k: v.dataset.k, v: b.dataset.v });
  });

  /** Sažetak ćelija za spremanje u statistiku. */
  function compactCells(cellsById, cats) {
    const cells = {};
    for (const id of Object.keys(cellsById)) {
      cells[id] = {};
      for (const k of cats) {
        const x = cellsById[id][k];
        const out = { text: x.text, status: x.status, points: x.points || 0, group: x.group };
        if (x.canonical) out.canonical = x.canonical;
        if (x.verdict) { out.verdict = x.verdict; out.judge = x.judge; }
        if (x.hinted) out.hinted = true;
        cells[id][k] = out;
      }
    }
    return cells;
  }

  $('review-next').addEventListener('click', () => {
    if (S.game && S.game.online) {
      const st = S.net && S.net.session.state;
      if (!st || !st.isHost || !st.g) return;
      if (st.g.ph === 'review') S.net.session.finalize(); else if (st.g.ph === 'score') S.net.session.next();
      return;
    }
    const g = S.game, c = g.cur, rec = g.record;
    const cells = compactCells(c.cells, rec.categories);
    rec.rounds.push({ letter: c.letter, stopBy: c.stopBy, stops: c.stops, timeMs: c.timeMs, fillMs: c.fillMs, cells, totals: c.totals, at: c.at });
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
    sfx(top.some(r => !r.p.bot && !r.p.net) ? 'win' : 'done');
    // Naučene riječi: točno napisane nakon što ih je igra prije pokazala tom igraču.
    rec.learned = {};
    const learnedNames = [];
    for (const p of humans()) {
      const list = C.learnedIn(rec, p.id, seenOf(p.id), usedBefore(p.id));
      if (!list.length) continue;
      rec.learned[p.id] = list;
      list.forEach(key => learnedNames.push(`${key.split('|')[1]}${humans().length > 1 ? ` (${p.name})` : ''}`));
    }
    const islandBefore = Object.fromEntries(humans().map(p => [p.id, islandOf(p.id)]));
    store.addGame(rec);
    uploadGame(rec);
    const suggested = sendSuggestions(rec);
    const grown = [];
    for (const p of humans()) {
      const g = islandGrowth(islandBefore[p.id], islandOf(p.id));
      if (g.length) grown.push(`${humans().length > 1 ? p.name + ': ' : ''}${g.join(', ')}`);
    }
    const achLines = checkAchievements(humans(), { toast: false });
    $('final-ach').hidden = !achLines.length && !grown.length;
    $('final-ach').innerHTML = (achLines.length ? `<b>${achLines.length === 1 ? 'Novo postignuće' : 'Nova postignuća'}</b>` +
      `<span class="ach-chips">${achLines.map(l => `<span class="ach-chip">${achIcon(l.id)}${esc(l.text)}</span>`).join('')}</span>` : '') +
      (grown.length ? `<p class="ach-grow"><b>Otok raste:</b> ${esc(grown.join(' · '))}</p>` : '');
    $('final-learned').hidden = !learnedNames.length;
    $('final-learned').textContent = learnedNames.length ? `Naučeno kroz igru: ${learnedNames.join(', ')}` : '';

    $('final-title').textContent = top.length === 1 ? `Pobjeda: ${top[0].p.name}!`
      : rec.players.length === 2 ? 'Neriješeno!' : `Prvo mjesto dijele: ${joinNames(top.map(r => r.p.name))}`;
    const pods = ranked.slice(0, 3);
    const order = pods.length === 3 ? [pods[1], pods[0], pods[2]] : pods;
    $('podium').innerHTML = order.map(r =>
      `<div class="pod" style="--pc:${COLORS[r.i]}">${r.place === 1 ? CROWN : ''}` +
      `<div class="pawn-big"><b>${esc(initial(r.p.name))}</b></div>` +
      `<div class="block" style="height:56px" data-h="${{ 1: 186, 2: 136, 3: 104 }[r.place] || 104}">` +
      `<i class="place">${r.place}.</i><b>${r.t}</b></div><span class="pod-name">${esc(r.p.name)}</span></div>`).join('');
    $('podium').classList.toggle('three', order.length === 3);
    const rest = ranked.slice(3);
    $('final-rank').hidden = !rest.length;
    $('final-rank').innerHTML = rest.map(r =>
      `<li style="--pc:${COLORS[r.i]}"><span class="place">${r.place}.</span><span class="av">${esc(initial(r.p.name))}</span>` +
      `<span class="nm">${esc(r.p.name)}</span><b>${r.t}</b></li>`).join('');
    $('final-rounds').innerHTML = rec.rounds.map(r =>
      `<div><b>${esc(r.letter)}</b>${rec.players.map(p => r.totals[p.id]).join(' : ')}</div>`).join('');
    const everywhere = humans().every(p => tokens[p.id]);
    $('final-saved').textContent = everywhere
      ? (S.net ? 'Igra je spremljena u tvoju statistiku, koju vidiš na svakom uređaju.' : 'Igra je spremljena; statistika svakog prijavljenog igrača je ažurirana na svakom uređaju.')
      : store.isPersistent()
        ? (S.net ? 'Igra je spremljena u tvoju statistiku na ovom uređaju.' : 'Igra je spremljena; statistika svakog prijavljenog igrača je ažurirana.')
        : 'Statistika vrijedi dok je stranica otvorena (pohrana preglednika nije dostupna).';
    if (suggested) $('final-saved').textContent += ` ${suggested} ${plural(suggested, 'prihvaćena riječ koje nema', 'prihvaćene riječi kojih nema', 'prihvaćenih riječi kojih nema')} u rječniku ${plural(suggested, 'poslana je', 'poslane su', 'poslano je')} kao prijedlog za rječnik.`;
    $('rematch').textContent = S.net ? 'Natrag u sobu' : 'Revanš';
    S.game = null;
    show('s-final');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelectorAll('#podium .block').forEach(bl => { bl.style.height = bl.dataset.h + 'px'; });
    }));
  }

  $('rematch').addEventListener('click', () => {
    if (!S.net) return startGame();
    S.net.atFinal = false;
    if (S.net.isHost) S.net.session.toLobby();
    onNet(S.net.session.state, null);
  });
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

    const group = (title, head, rows) => `<section class="sg"><h3>${title}</h3><p class="sg-head">${head}</p>` +
      `<dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>`;
    $('stats-body').innerHTML =
      `<div class="sgs">` +
      group('Igre', `<b>${st.games}</b> ${plural(st.games, 'odigrana igra', 'odigrane igre', 'odigranih igara')}`, [
        ['Pobjede', `${st.wins} <small>${st.winRate}%</small>`],
        ['Neriješeno · porazi', `${st.draws} · ${st.losses}`],
        ['Niz pobjeda', `${st.streak} <small>rekord ${st.bestStreak}</small>`]
      ].concat(st.bigGames ? [['Igre s 3 ili više igrača', st.bigGames]] : [])) +
      group('Bodovi', `<b>${num(st.avgRound)}</b> u prosjeku po rundi`, [
        ['Najbolja igra', st.bestGame.points],
        ['Najbolja runda', `${st.bestRound.points} <small>slovo ${esc(st.bestRound.letter)}</small>`],
        ['Prvi STOP', `${st.stops}×`]
      ]) +
      group('Brzina', `<b>${st.avgTimeSec != null ? num(st.avgTimeSec) + ' s' : '–'}</b> pisanja po rundi, u prosjeku`, [
        ['Najbrže pronalaziš', st.fastestCategory ? esc(label(st.fastestCategory)) : '–']
      ]) +
      group('Riječi', `<b>${st.distinctWords}</b> ${plural(st.distinctWords, 'različita riječ', 'različite riječi', 'različitih riječi')}`, [
        ['Točnih odgovora', st.validRate + '%'],
        ['Naučeno kroz igru', st.learned]
      ]) + '</div>' +
      (st.learnedWords.length ? sec('Naučeno kroz igru', 'Riječi koje je igra pokazala nakon runde, a poslije su točno upisane u igri.',
        `<div class="wchips">${st.learnedWords.map(w => `<span class="wchip mine">${esc(w.word)} <small>${esc(label(w.category))}</small></span>`).join('')}</div>`) : '') +
      sec('Kategorije', 'Prosjek bodova po kategoriji (najviše 15) i koliko ti u prosjeku treba da pronađeš riječ. Zelena traka je tvoja najjača kategorija.',
        `<div class="bars">${cats.map((c, i) =>
          `<div class="bar-row${i === 0 ? ' best' : ''}"><span>${M.iconSvg(c.key)}${esc(label(c.key))}</span>` +
          `<div class="meter"><i style="width:${Math.round((c.avg / 15) * 100)}%"></i></div><b>${num(c.avg)}</b>` +
          `<small>popunjeno ${pct(c.filled, c.played)} · jedinstveno ${pct(c.unique + c.only, c.played)}` +
          `${c.avgFindSec != null ? ` · riječ za ${num(c.avgFindSec)} s` : ''}</small></div>`).join('')}</div>`) +
      sec('Slova', `Najbolje slovo: ${st.bestLetter}, najteže: ${st.worstLetter}. Broj ispod slova je prosjek bodova po rundi.`,
        `<div class="letters">${letters.map(l => `<span><b>${esc(l.letter)}</b>${num(l.avg)}</span>`).join('')}</div>`) +
      sec('Najčešće riječi', `Najduža točna riječ: ${st.longestWord || '–'}.`,
        `<ul class="list">${st.topWords.map(w =>
          `<li class="wrow"><span class="hand">${esc(w.word)}</span><span class="muted">${esc(label(w.category))}</span><b>${w.count}×</b></li>`).join('')}</ul>`) +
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
    else if (S.rulesBack === 's-online') {
      show('s-online');
      if (S.net) { S.net.keys.lobby = null; onNet(S.net.session.state, null); }
    } else show(S.rulesBack);
  });

  // ---------- Učenje: baza odgovora i zanimljivosti ----------
  const LEARN_SHOW = 6;     // koliko prijedloga po kategoriji odmah nakon runde
  const AI_FACTS_MAX = 300;
  const seenCache = {};

  /** "kategorija|riječ" → kad je riječ prvi put prikazana tom igraču (nakon runde ili u bazi). */
  function seenOf(pid) {
    if (!seenCache[pid]) seenCache[pid] = Object.assign({}, store.getPref('seen.' + pid, {}) || {});
    return seenCache[pid];
  }
  function markSeen(pids, keys) {
    if (!keys.length) return;
    const now = Date.now();
    for (const pid of pids) {
      const seen = seenOf(pid);
      let changed = false;
      for (const key of keys) if (!seen[key]) { seen[key] = now; changed = true; }
      if (changed) store.setPref('seen.' + pid, seen);
    }
  }
  /** Kad je igrač koju riječ prvi put točno napisao, u prijašnjim igrama. */
  function usedBefore(pid) { return C.firstUses(store.gamesFor(pid), pid); }

  /** Je li ovo riječ koju je igra prije pokazala igraču, a nije je znao od prije? */
  function learnedNow(pid, key, roundAt) {
    const at = seenOf(pid)[key];
    if (!at || at >= roundAt || !S.game) return false;
    const cache = S.game.usedCache || (S.game.usedCache = {});
    if (!cache[pid]) cache[pid] = usedBefore(pid);
    const used = cache[pid][key];
    return used == null || used > at;
  }

  function factText(k, word) {
    return C.factFor(k, word) || S.aiFacts[k + '|' + word] || null;
  }
  const isAiFact = (k, word) => !C.factFor(k, word) && !!S.aiFacts[k + '|' + word];

  /** Riječ kao gumb: dodir otvara zanimljivost. Riječi igrača imaju točkice u bojama igrača. */
  function wchip(k, word, pids) {
    const fact = factText(k, word);
    const names = pids ? pids.map(pid => byId(pid)).filter(Boolean).map(p => p.name) : [];
    const dots = pids ? `<span class="dots">${pids.map(pid => `<i style="--pc:${colorOf(pid)}"></i>`).join('')}</span>` : '';
    return `<button type="button" class="wchip${fact ? ' has-fact' : ''}${pids ? ' mine' : ''}" data-k="${k}" data-w="${esc(word)}"` +
      `${names.length ? ` title="${esc(joinNames(names))}"` : ''}>${dots}${esc(word)}</button>`;
  }

  function factCard(k, word) {
    const f = factText(k, word);
    const head = `<b>${esc(word)}</b> <small class="muted">${esc(CAT[k].label)}</small>`;
    if (f) {
      return `<div class="fact-card">${head}<p>${esc(f)}</p>` +
        (isAiFact(k, word) ? '<p class="ai-note">Napisao AI – može pogriješiti.</p>' : '') + '</div>';
    }
    return `<div class="fact-card none">${head}<p>Za ovu riječ još nemamo zanimljivost.` +
      (S.ai ? ` <button type="button" class="link" data-ai-k="${k}" data-ai-w="${esc(word)}">Pitaj AI</button>` : '') + '</p></div>';
  }

  /** Model panela nakon runde: što su igrači napisali i što se još moglo. */
  function learnModel(letter, cats, cellsById) {
    const rows = {};
    for (const k of cats) {
      const written = [];
      for (const p of S.players) {
        const cell = cellsById[p.id] && cellsById[p.id][k];
        if (!cell || cell.status !== 'valid' || !cell.canonical) continue;
        let w = written.find(x => x.word === cell.canonical);
        if (!w) written.push(w = { word: cell.canonical, pids: [] });
        w.pids.push(p.id);
      }
      const sug = C.suggest(k, P.candidates(index, k, letter), new Set(written.map(w => w.word)), 999);
      rows[k] = { written, rest: sug.words, open: false };
    }
    return rows;
  }

  function learnRow(k, row, letter) {
    const total = row.written.length + row.rest.length;
    const shown = row.open ? row.rest : row.rest.slice(0, LEARN_SHOW);
    const more = row.rest.length - shown.length;
    const chips = row.written.map(w => wchip(k, w.word, w.pids)).concat(shown.map(w => wchip(k, w)));
    if (more > 0) chips.push(`<button type="button" class="wchip more" data-more="${k}" aria-label="Pokaži još ${more}">+${more}</button>`);
    return `<div class="learn-row" data-k="${k}"><h3>${M.iconSvg(k)}${esc(CAT[k].label)}` +
      `<small>${total ? `u bazi ${total} na ${esc(letter)}` : 'u bazi nema riječi na ovo slovo'}</small></h3>` +
      (chips.length ? `<div class="wchips">${chips.join('')}</div>` : '') + '<div class="fact-slot"></div></div>';
  }

  /** Označi kao viđeno sve što je prikazano, osim riječi koje je taj igrač sam napisao. */
  function seeRow(k, row) {
    const shown = row.open ? row.rest : row.rest.slice(0, LEARN_SHOW);
    for (const p of humans()) {
      const keys = shown.map(w => k + '|' + w)
        .concat(row.written.filter(w => !w.pids.includes(p.id)).map(w => k + '|' + w.word));
      markSeen([p.id], keys);
    }
  }

  function renderLearn(letter, cats, cellsById, key) {
    if (S.learnKey === key) return;
    S.learnKey = key;
    S.learn = { letter, rows: learnModel(letter, cats, cellsById) };
    $('learn-letter').textContent = letter;
    $('learn-list').innerHTML = cats.map(k => learnRow(k, S.learn.rows[k], letter)).join('');
    cats.forEach(k => seeRow(k, S.learn.rows[k]));
    showFeature();
  }

  /** Istaknuta zanimljivost: nasumična riječ iz panela koja ima zanimljivost. */
  function showFeature() {
    const L = S.learn;
    const pool = [];
    for (const [k, row] of Object.entries(L.rows)) {
      row.written.forEach(w => { if (C.factFor(k, w.word)) pool.push([k, w.word]); });
      row.rest.forEach(w => { if (C.factFor(k, w)) pool.push([k, w]); });
    }
    const box = $('learn-feature');
    if (!pool.length) { box.innerHTML = ''; return; }
    const others = pool.filter(([k, w]) => !L.feature || L.feature[0] !== k || L.feature[1] !== w);
    const [k, w] = (others.length ? others : pool)[Math.floor(Math.random() * (others.length || pool.length))];
    L.feature = [k, w];
    box.innerHTML = `<div class="fact-feature"><p class="kicker">★ Zanimljivost · ${esc(CAT[k].label)}</p>` +
      `<p><b>${esc(w)}</b> ${esc(C.factFor(k, w))}</p>` +
      (pool.length > 1 ? '<button type="button" class="link" id="learn-another">Još jedna</button>' : '') + '</div>';
    markSeen(humans().map(p => p.id), [k + '|' + w]);
  }

  async function askAiFact(k, word, slot) {
    if (!S.ai) return;
    slot.innerHTML = `<div class="fact-card"><b>${esc(word)}</b><p>AI traži zanimljivost…</p></div>`;
    const prompt = [
      'U igri "Grad, Država, Selo" igrač uči nove pojmove.',
      `Napiši jednu kratku, provjerljivu zanimljivost na hrvatskom (najviše 25 riječi) o pojmu "${word}" iz kategorije "${CAT[k].label}".`,
      'Ako pojam ne poznaješ ili nisi siguran u činjenicu, vrati praznu zanimljivost.',
      'Vrati samo JSON: {"zanimljivost":"..."}'
    ].join('\n');
    try {
      const out = await S.ai.json(prompt, { modelTier: 'default' });
      const text = String((out && out.zanimljivost) || '').replace(/\s+/g, ' ').trim().slice(0, 240);
      if (!text) {
        slot.innerHTML = `<div class="fact-card none"><b>${esc(word)}</b><p>AI ne zna ništa pouzdano o ovoj riječi.</p></div>`;
        return;
      }
      S.aiFacts[k + '|' + word] = text;
      const keys = Object.keys(S.aiFacts);
      if (keys.length > AI_FACTS_MAX) keys.slice(0, keys.length - AI_FACTS_MAX).forEach(x => delete S.aiFacts[x]);
      store.setPref('aiFacts', S.aiFacts);
      slot.innerHTML = factCard(k, word);
      document.querySelectorAll(`.wchip[data-k="${k}"][data-w="${sel(word)}"]`).forEach(b => b.classList.add('has-fact'));
    } catch (err) {
      if (err && err.code === 'not_granted') S.ai = null;
      slot.innerHTML = `<div class="fact-card none"><b>${esc(word)}</b><p>${err && err.code === 'rate_limited'
        ? 'AI je trenutno zauzet – pokušaj malo kasnije.' : 'AI trenutno nije dostupan.'}</p></div>`;
    }
  }

  /** Dodir na riječ: zanimljivost ispod reda (ponovni dodir je zatvara). */
  function onLearnClick(e, inBaza) {
    const ai = e.target.closest('[data-ai-k]');
    if (ai) { askAiFact(ai.dataset.aiK, ai.dataset.aiW, ai.closest('.fact-slot')); return; }
    const more = e.target.closest('[data-more]');
    if (more && !inBaza && S.learn) {
      const k = more.dataset.more, row = S.learn.rows[k];
      row.open = true;
      const el = more.closest('.learn-row');
      el.outerHTML = learnRow(k, row, S.learn.letter);
      seeRow(k, row);
      const again = document.querySelector(`#learn-list .learn-row[data-k="${k}"] .wchip:not(.mine)`);
      if (again) again.focus();
      return;
    }
    const chip = e.target.closest('.wchip[data-w]');
    if (!chip) return;
    const slot = chip.closest('.learn-row').querySelector('.fact-slot');
    const k = chip.dataset.k, word = chip.dataset.w;
    const open = chip.getAttribute('aria-expanded') === 'true';
    chip.closest('.learn-row').querySelectorAll('.wchip[aria-expanded]').forEach(b => b.removeAttribute('aria-expanded'));
    if (open) { slot.innerHTML = ''; return; }
    chip.setAttribute('aria-expanded', 'true');
    slot.innerHTML = factCard(k, word);
    if (S.me) markSeen(inBaza ? [S.me.id] : humans().map(p => p.id), [k + '|' + word]);
  }
  $('learn-list').addEventListener('click', e => onLearnClick(e, false));
  $('learn-feature').addEventListener('click', e => { if (e.target.id === 'learn-another') showFeature(); });

  // ---------- Baza odgovora ----------
  function openBaza() {
    const cur = document.querySelector('.screen:not([hidden])');
    S.bazaBack = cur ? cur.id : 's-menu';
    show('s-baza');
    renderBaza();
  }

  function renderBaza() {
    const L = S.bazaLetter;
    const letters = ALPHABET.filter(x => ALL_LETTERS.includes(x));
    $('baza-letters').innerHTML = letters.map(x =>
      `<button type="button" data-l="${esc(x)}" aria-pressed="${x === L}">${esc(x)}</button>`).join('');
    $('baza-cats').innerHTML = `<button type="button" class="chip" data-c="all" aria-pressed="${S.bazaCat === 'all'}">Sve kategorije</button>` +
      R.CATEGORIES.map(c => `<button type="button" class="chip" data-c="${c.key}" aria-pressed="${S.bazaCat === c.key}">${M.iconSvg(c.key)}${esc(c.label)}</button>`).join('');
    const single = S.bazaCat !== 'all';
    const cats = single ? [S.bazaCat] : R.CATEGORIES.map(c => c.key);
    let words = 0, facts = 0;
    const seen = [];
    const html = cats.map(k => {
      const all = P.candidates(index, k, L).sort((a, b) => a.localeCompare(b, 'hr'));
      const withFact = all.filter(w => factText(k, w));
      words += all.length;
      facts += withFact.length;
      if (!all.length) return single ? `<p class="muted">U bazi nema riječi za kategoriju ${esc(CAT[k].label)} na slovo ${esc(L)}.</p>` : '';
      if (!single) {
        return `<div class="learn-row" data-k="${k}"><h3>${M.iconSvg(k)}${esc(CAT[k].label)}<small>${all.length}</small></h3>` +
          `<div class="wchips">${all.map(w => wchip(k, w)).join('')}</div><div class="fact-slot"></div></div>`;
      }
      // Jedna kategorija: zanimljivosti odmah vidljive, ostale riječi kao gumbi.
      withFact.forEach(w => seen.push(k + '|' + w));
      const rest = all.filter(w => !factText(k, w));
      return (withFact.length ? `<ul class="fact-list">${withFact.map(w =>
        `<li><b>${esc(w)}</b> ${esc(factText(k, w))}${isAiFact(k, w) ? ' <small class="ai-note">(AI)</small>' : ''}</li>`).join('')}</ul>` : '') +
        (rest.length ? `<div class="learn-row" data-k="${k}"><h3>${withFact.length ? 'Ostale riječi' : 'Riječi'}<small>${rest.length}</small></h3>` +
          `<div class="wchips">${rest.map(w => wchip(k, w)).join('')}</div><div class="fact-slot"></div></div>` : '');
    }).join('');
    $('baza-list').innerHTML = html || `<p class="muted">Nema riječi na slovo ${esc(L)}.</p>`;
    $('baza-count').textContent = `Slovo ${L}: ${words} ${plural(words, 'riječ', 'riječi', 'riječi')} u bazi, ` +
      `${facts} ${plural(facts, 'sa zanimljivošću', 'sa zanimljivošću', 'sa zanimljivošću')}.`;
    if (S.me) markSeen([S.me.id], seen);
  }

  $('baza-letters').addEventListener('click', e => {
    const b = e.target.closest('[data-l]');
    if (!b) return;
    S.bazaLetter = b.dataset.l;
    renderBaza();
    const again = document.querySelector(`#baza-letters [data-l="${sel(S.bazaLetter)}"]`);
    if (again) again.focus();
  });
  $('baza-cats').addEventListener('click', e => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    S.bazaCat = b.dataset.c;
    renderBaza();
    const again = document.querySelector(`#baza-cats [data-c="${S.bazaCat}"]`);
    if (again) again.focus();
  });
  $('baza-list').addEventListener('click', e => onLearnClick(e, true));
  $('baza-back').addEventListener('click', () => {
    if (S.bazaBack === 's-final') show('s-final'); else openMenu();
  });

  // ---------- Online soba: svatko na svom mobitelu ----------
  // Unutar Claudea soba ide preko Claudea; na javnoj stranici preko Supabase Realtime.
  S.roomKind = window.claude ? 'claude' : 'web';
  S.roomP = window.claude && typeof window.claude.use === 'function'
    ? Promise.resolve().then(() => window.claude.use('room')).then(ns => ns || null, () => null)
    : Promise.resolve(!window.claude && window.Realtime ? window.Realtime.create(window.GDS_CONFIG) : null);
  S.roomP.then(ns => {
    S.roomNs = ns;
    if (!$('s-online').hidden && !S.net) renderOnlineStart();
  });

  function openOnline() {
    stopTimer();
    if (!S.me) return openLogin(0);
    if (S.net) leaveOnline();
    S.game = null;
    S.players = [S.me];
    $('on-start').hidden = false;
    $('on-lobby').hidden = true;
    $('on-title').textContent = 'Svatko na svom mobitelu';
    $('on-msg').textContent = '';
    const last = store.getPref('lastRoom', '');
    $('on-code').value = typeof last === 'string' ? last.toUpperCase() : '';
    const back = savedRoom(true);
    $('on-return').hidden = !back;
    if (back) {
      $('on-return-text').textContent = `Tvoja nedavna soba: ${SB.normCode(back.code).toUpperCase()}${back.host ? ' (ti si domaćin)' : ''}. Igra se nastavlja ondje gdje je stala.`;
    }
    renderOnlineStart();
    show('s-online');
  }

  function renderOnlineStart() {
    const off = S.roomNs === null;
    $('on-create').disabled = off;
    $('on-join').disabled = off;
    $('on-code').disabled = off;
    const web = S.roomKind === 'web';
    $('on-note').textContent = S.roomNs === undefined
      ? 'Provjeravam može li se s ovog uređaja igrati online…'
      : off ? (web
        ? 'Online soba ovdje nije dostupna. Možeš igrati protiv računala ili u društvu na jednom uređaju.'
        : 'Online soba radi kad je igra otvorena unutar Claudea: svi igrači moraju biti prijavljeni u Claude i otvoriti isti link igre. Ovdje možeš igrati protiv računala ili u društvu na jednom uređaju.')
        : web ? `Svi igrači otvore ${location.host || 'ovu stranicu'} na svom mobitelu, prijave se i upišu isti kod sobe.`
          : 'Svi igrači trebaju biti prijavljeni u Claude i otvoriti isti link igre.';
  }

  // Soba u kojoj je igrač (i je li domaćin) pamti se, da se nakon povratka u preglednik
  // (mobitel zna ponovno učitati stranicu) vrati ravno u nju – domaćin opet kao domaćin.
  const ROOM_TTL = 6 * 3600 * 1000;
  function saveRoom(net) {
    if (!net || !S.me) return;
    store.setPref('activeRoom', { code: net.code, host: !!net.isHost, who: S.me.key || S.me.id, t: Date.now() });
  }
  function savedRoom(includeLeft) {
    const r = store.getPref('activeRoom', null);
    if (!r || typeof r.code !== 'string' || !SB.normCode(r.code) || !S.me || r.who !== (S.me.key || S.me.id)) return null;
    if (r.left && !includeLeft) return null;
    return Date.now() - (Number(r.t) || 0) < ROOM_TTL ? r : null;
  }

  async function enterRoom(code, isHost, fresh) {
    if (S.joining) return;
    S.joining = true;
    $('on-msg').textContent = isHost ? 'Otvaram sobu…' : 'Ulazim u sobu…';
    try {
      const ns = S.roomNs === undefined ? await S.roomP : S.roomNs;
      if (!ns) { renderOnlineStart(); $('on-msg').textContent = 'Online soba ovdje nije dostupna.'; return; }
      const room = await ns.join(SB.roomName(code));
      if ($('s-online').hidden || S.net) { room.leave(); return; }
      const st = S.settings;
      const session = SB.createSession({
        room, name: S.me.name, isHost, fresh: !!fresh, uid: String(S.me.key || S.me.id || ''), code, P, index, judge: B.judge,
        cats: R.CATEGORIES.map(c => c.key), letters: ALL_LETTERS,
        pool: hard => P.STANDARD_LETTERS.concat(hard ? P.HARD_LETTERS : []),
        settings: { cats: st.categories, nr: st.rounds, sec: st.roundTime, hard: st.hard },
        // Javni poslužitelj ponekad kasni par sekundi: domaćin dulje čeka odgovore (završi čim svi predaju).
        collectMs: S.roomKind === 'web' ? 9000 : undefined
      });
      const net = { session, room, code, isHost, fresh: !!fresh, st: null, atFinal: false, gid: null, doneId: null, flashing: false, keys: {}, voteFocus: null, reacts: {} };
      S.net = net;
      saveRoom(net);
      if (!isHost) store.setPref('lastRoom', code);
      session.onChange((state, info) => { if (S.net === net) onNet(state, info); });
      $('on-msg').textContent = '';
      onNet(session.state, null);
    } catch (e) {
      $('on-msg').textContent = e && e.code === 'limit_reached' ? 'Previše otvorenih soba – pokušaj ponovno za koju sekundu.'
        : e && e.code === 'not_permitted' ? 'S ovog uređaja ne možeš ući u online sobu.'
          : 'Spajanje nije uspjelo. Pokušaj ponovno.';
    } finally {
      S.joining = false;
    }
  }

  function leaveOnline() {
    const net = S.net;
    if (!net) return;
    S.net = null;
    // Izlazak se pamti: soba se ne otvara sama, ali u Online sobi stoji gumb "Vrati se u sobu".
    const ar = store.getPref('activeRoom', null);
    if (ar) store.setPref('activeRoom', Object.assign({}, ar, { left: Date.now() }));
    net.session.leave();
    stopTimer();
    $('overlay').hidden = true;
    S.game = null;
    S.players = S.me ? [S.me] : [];
  }

  $('on-create').addEventListener('click', () => enterRoom(SB.makeCode(), true, true));
  $('on-return-go').addEventListener('click', () => {
    const back = savedRoom(true);
    if (back) enterRoom(SB.normCode(back.code), !!back.host);
  });
  // Poziv u sobu (iz predvorja i tijekom igre, npr. kad igrač slučajno izađe pa treba natrag).
  async function shareInvite() {
    if (!S.net) return;
    const code = S.net.code.toUpperCase(), url = inviteUrl(code);
    const text = `Zaigraj sa mnom Grad, Država, Selo! Otvori poveznicu, prijavi se i ulaziš ravno u moju sobu (kod ${code}).`;
    try {
      if (navigator.share) { await navigator.share({ title: 'STOP! Grad, Država, Selo', text, url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text} ${url}`); toast(`Poziv u sobu ${code} je kopiran – zalijepi ga u poruku.`, 4000); }
    catch (e) { toast(`Kod sobe je ${code}. Poveznica: ${url}`, 9000); }
  }
  $('on-invite').addEventListener('click', shareInvite);
  document.addEventListener('click', e => { if (e.target.closest('[data-invite]')) shareInvite(); });
  // Gumbi za poziv vidljivi su samo u online sobi na javnoj stranici.
  function syncInviteButtons() {
    const on = !!S.net && S.roomKind === 'web';
    document.querySelectorAll('[data-invite]').forEach(b => {
      b.hidden = !on;
      if (on) b.lastChild.textContent = `Pozovi natrag (soba ${S.net.code.toUpperCase()})`;
    });
  }

  $('on-code').addEventListener('input', e => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, SB.CODE_LEN);
  });
  $('on-join-form').addEventListener('submit', e => {
    e.preventDefault();
    const code = SB.normCode($('on-code').value);
    if (!code) { $('on-msg').textContent = 'Kod sobe ima 4 znaka – slova i brojke koje ti je poslao domaćin.'; return; }
    const saved = savedRoom();
    enterRoom(code, !!(saved && saved.host && SB.normCode(saved.code) === code));
  });
  $('on-back').addEventListener('click', () => openMenu());
  $('on-leave').addEventListener('click', () => { leaveOnline(); openOnline(); });
  $('wait-leave').addEventListener('click', () => { leaveOnline(); openOnline(); });
  $('on-rules').addEventListener('click', () => openRules());
  $('on-go').addEventListener('click', () => {
    if (!S.net || !S.net.isHost) return;
    if (!S.net.session.start()) $('on-status').textContent = 'Za igru trebaju barem 2 igrača u sobi i 3 kategorije.';
  });

  /** Sve promjene u sobi prolaze ovuda: odluči koji ekran treba pokazati. */
  function onNet(st, info) {
    const net = S.net;
    if (!net) return;
    net.st = st;
    if (info && info.error) toast('Veza sa sobom zapinje – pokušavam ponovno…');
    showReactions(st);
    if (net.flashing) return;
    const g = st.g;

    // Uloga domaćina može se promijeniti: domaćin je otišao pa je soba prešla na ovaj uređaj,
    // ili se ovaj uređaj vratio kao domaćin, a sobu je u međuvremenu preuzeo netko drugi.
    if (info && info.becameHost) toast('Domaćin je otišao iz sobe – sada si ti domaćin i možeš voditi igru.', 6000);
    if (info && info.lostHost) toast(`Dok te nije bilo, domaćin je postao ${st.host ? st.host.name : 'drugi igrač'}. Igraš dalje kao gost.`, 6000);
    if (net.isHost !== !!st.isHost) { net.isHost = !!st.isHost; saveRoom(net); }

    // Upravo napravljena soba, a kod već ima drugog domaćina (rijetko): otvori novu sobu.
    if (net.fresh && net.isHost && st.ready && st.host && st.host.peer !== st.me && !S.game) {
      S.net = null;
      net.session.leave();
      enterRoom(SB.makeCode(), true, true);
      return;
    }

    if (!g || !g.ro || g.ph === 'lobby') {
      // Domaćin se na trenutak izgubio usred igre: igra se nastavlja kad se vrati.
      if (S.game && !g) { if (st.hostGone) showWait(st, 'host'); return; }
      if (!net.atFinal) renderLobby(st);
      return;
    }
    if (st.myIdx < 0) {
      if (g.ph === 'end') { if (!net.atFinal) renderLobby(st); } else showWait(st, 'late');
      return;
    }
    if (g.ph === 'end') {
      if (net.doneId !== g.id) finishOnline(st);
      else if (!net.atFinal) renderLobby(st);
      return;
    }
    if (net.gid !== g.id || !S.game) newOnlineGame(st);
    let c = S.game.cur;
    if (g.ph === 'play' || g.ph === 'stop') {
      if (!c || c.r !== g.r) return startOnlineRound(st);
      if (c.submitted) return showWait(st, 'collect');
      if (g.ph === 'stop' || st.stopBy) return endOnlineRound(st.stopBy ? 'stop' : 'time');
      return updateOnlineRound(st);
    }
    // Usporedba (review: glasanje u tijeku, score: konačni bodovi).
    if (!c || c.r !== g.r) c = newOnlineCur(st);
    if (!c.submitted) { stopTimer(); c.submitted = true; }
    showOnlineReview(st);
    renderReactBar(st);
  }

  // ---------- Reakcije u online sobi ----------
  function renderReactBar(st) {
    const bar = $('react-bar');
    const r = st.g ? st.g.r : null;
    if (bar.dataset.r === String(r)) { bar.hidden = false; return; }
    bar.dataset.r = String(r);
    bar.innerHTML = '<span class="muted">Reakcija:</span>' + SB.REACTIONS.map(e => `<button type="button" data-e="${e}" aria-label="Pošalji ${e}">${e}</button>`).join('');
    bar.hidden = false;
  }
  $('react-bar').addEventListener('click', e => {
    const b = e.target.closest('[data-e]');
    const net = S.net;
    if (!b || !net || !net.st || !net.st.g) return;
    if (net.reactAt && Date.now() - net.reactAt < 1200) return;   // ne više od jedne reakcije u sekundi
    net.reactAt = Date.now();
    net.session.react(net.st.g.r, b.dataset.e);
    floatReaction(S.me.name, b.dataset.e, colorOf(S.me.id));
  });
  /** Nova reakcija nekog drugog igrača: emoji isplovi na vrh zaslona. */
  function showReactions(st) {
    const net = S.net;
    if (!st.roster) return;
    for (const r of st.roster) {
      if (!r.react || r.me) continue;
      const key = r.peer + ':' + (st.g ? st.g.r : '');
      const prev = net.reacts[key];
      net.reacts[key] = r.react.k;
      if (prev !== undefined && prev !== r.react.k || prev === undefined && net.reactsReady) floatReaction(r.name, r.react.e, COLORS[r.i]);
    }
    net.reactsReady = true;
  }
  function floatReaction(name, emoji, color) {
    const box = $('reacts');
    const el = document.createElement('div');
    el.className = 'react';
    el.style.setProperty('--pc', color || COLORS[0]);
    el.innerHTML = `<b>${esc(emoji)}</b><span>${esc(name)}</span>`;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => el.remove(), reduceMotion ? 2200 : 2600);
  }

  function renderLobby(st) {
    const net = S.net, g = st.g;
    stopTimer();
    S.game = null;
    S.players = [S.me];
    const lobby = st.lobby;
    const key = JSON.stringify([lobby, g, st.host, st.hostGone, st.connected, S.settings, st.takeoverIn == null ? null : Math.ceil(st.takeoverIn / 1000), st.isHost]);
    const onScreen = !$('s-online').hidden && !$('on-lobby').hidden;
    if (net.keys.lobby !== key || !onScreen) {
      net.keys.lobby = key;
      $('on-start').hidden = true;
      $('on-lobby').hidden = false;
      $('on-title').textContent = net.isHost ? 'Tvoja soba' : st.host ? `Soba: ${st.host.name}` : 'Online soba';
      $('on-code-show').textContent = net.code.toUpperCase();
      $('on-invite').hidden = S.roomKind !== 'web';
      $('on-count').textContent = `(${lobby.length} od ${SB.MAX_PLAYERS})`;
      $('on-players').innerHTML = lobby.map((p, i) => {
        const tags = [p.host ? 'domaćin' : '', p.me ? 'ti' : '', p.guest ? 'gost' : '', i >= SB.MAX_PLAYERS ? 'čeka mjesto' : ''].filter(Boolean);
        return `<div class="pl" style="--pc:${COLORS[i % COLORS.length]}"><span class="av">${esc(initial(p.name))}</span>` +
          `<span class="nm">${esc(p.name)}<small>${esc(tags.join(' · ') || 'u sobi')}</small></span></div>`;
      }).join('') || '<p class="muted">Spajam se…</p>';

      const cats = net.isHost ? S.settings.categories : (g && g.cats.length ? g.cats : S.settings.categories);
      M.create($('on-map'), {
        categories: cats, labels: LABELS,
        players: lobby.slice(0, SB.MAX_PLAYERS).map((p, i) => ({ id: p.peer, name: p.name, color: COLORS[i] }))
      });

      $('on-host-settings').hidden = !net.isHost;
      $('on-guest-settings').hidden = net.isHost;
      if (net.isHost) $('on-quiz').hidden = true; else miniQuiz($('on-quiz'));
      if (net.isHost) renderHostSettings();
      else {
        $('on-summary').textContent = g && g.cats.length
          ? `${g.cats.map(k => LABELS[k]).join(', ')} · ${g.nr} ${plural(g.nr, 'runda', 'runde', 'rundi')} · ${g.sec} s po rundi` +
            (g.hard ? ' · i teška slova' : '')
          : 'Domaćin još bira postavke.';
      }

      const n = Math.min(lobby.length, SB.MAX_PLAYERS);
      const nc = S.settings.categories.length;
      let status;
      if (st.host) net.sawHost = true;
      if (!st.connected) status = 'Veza se obnavlja…';
      else if (!net.isHost && !st.host) {
        const later = st.heir && st.takeoverIn != null
          ? ` Ako se ne vrati za ${Math.ceil(st.takeoverIn / 1000)} s, domaćin ${st.heir.me ? 'postaješ ti' : `postaje ${st.heir.name}`}.` : '';
        status = !st.hostGone ? 'Čekam domaćina…'
          : net.sawHost ? `Domaćin trenutačno nije u igri – možda šalje poziv ili mu se ugasio ekran. Ostani ovdje.${later}`
            : `U sobi ${net.code.toUpperCase()} još nema domaćina. Ako je kod točan, domaćin se možda nakratko maknuo iz igre – pričekaj ovdje. Ako nije, provjeri kod.`;
      } else if (net.isHost) {
        status = n < 2 ? 'Čekamo igrače. Pošalji poziv, a zatim se vrati ovamo: soba radi dok je igra otvorena na tvom ekranu.'
          : nc < 3 ? 'Odaberi barem 3 kategorije.'
            : `U sobi ${plural(n, 'je', 'su', 'je')} ${n} ${plural(n, 'igrač', 'igrača', 'igrača')}. Kad su svi tu, pokreni igru.`;
      } else status = `Čekamo da ${st.host.name} pokrene igru.`;
      if (lobby.length > SB.MAX_PLAYERS) status += ` U igri može biti najviše ${SB.MAX_PLAYERS} igrača.`;
      $('on-status').textContent = status;
      $('on-go').hidden = !net.isHost;
      $('on-go').disabled = n < 2 || nc < 3;
    }
    // Pravilnik otvoren iz sobe ostaje otvoren dok ga igrač sam ne zatvori.
    if (!$('s-rules').hidden) return;
    if (!onScreen) show('s-online');
  }

  function renderHostSettings() {
    const st = S.settings;
    $('on-cats').innerHTML = R.CATEGORIES.map(c =>
      `<button type="button" class="chip" data-k="${c.key}" aria-pressed="${st.categories.includes(c.key)}">${M.iconSvg(c.key)}${esc(c.label)}</button>`).join('');
    const nc = st.categories.length;
    $('on-cat-count').textContent = `(${nc} ${plural(nc, 'odabrana', 'odabrane', 'odabranih')})`;
    seg('on-rounds', [[3, '3'], [5, '5'], [7, '7'], [10, '10']], st.rounds, v => { st.rounds = +v; hostConfigure('on-rounds', v); });
    seg('on-time', TIME_OPTIONS, st.roundTime, v => { st.roundTime = +v; hostConfigure('on-time', v); });
    $('on-hard').checked = st.hard;
  }

  function hostConfigure(segId, v) {
    const st = S.settings;
    store.setPref('settings', st);
    if (S.net && S.net.isHost) S.net.session.configure({ cats: st.categories, nr: st.rounds, sec: st.roundTime, hard: st.hard });
    // Postavke se ponovno iscrtaju: fokus ostaje na odabranom gumbu.
    const again = segId && document.querySelector(`#${segId} [data-v="${v}"]`);
    if (again) again.focus();
  }

  $('on-cats').addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const k = b.dataset.k, list = S.settings.categories;
    S.settings.categories = list.includes(k)
      ? list.filter(x => x !== k)
      : R.CATEGORIES.map(c => c.key).filter(x => x === k || list.includes(x));
    hostConfigure();
    const again = document.querySelector(`#on-cats [data-k="${k}"]`);
    if (again) again.focus();
  });
  $('on-hard').addEventListener('change', e => { S.settings.hard = e.target.checked; hostConfigure(); });

  /** Čekanje: poslani odgovori, igra je počela bez tebe ili se domaćin izgubio. */
  function showWait(st, mode) {
    const net = S.net, g = st.g;
    const key = JSON.stringify([mode, g && g.ph, g && g.r, st.roster.map(r => [r.online, r.submitted, r.found.length]), st.lobby.length, st.takeoverIn == null ? null : Math.ceil(st.takeoverIn / 1000)]);
    if (net.keys.wait === key && !$('s-wait').hidden) return;
    net.keys.wait = key;
    if (mode !== 'collect') stopTimer();
    const people = mode === 'late' ? g.ro.map(([peer, name], i) => ({ id: peer, name, i })) : S.players.map((p, i) => ({ id: p.id, name: p.name, i }));
    if (mode === 'collect') {
      $('wait-kicker').textContent = `Runda ${g.n} od ${g.nr} · slovo ${g.L}`;
      $('wait-title').textContent = 'Odgovori su poslani';
      $('wait-text').textContent = 'Čekamo odgovore ostalih – najviše nekoliko sekundi. Zatim slijedi usporedba.';
    } else if (mode === 'late') {
      $('wait-kicker').textContent = `Online soba ${net.code.toUpperCase()}`;
      $('wait-title').textContent = 'Igra je već u tijeku';
      $('wait-text').textContent = `Igra je počela prije tvog ulaska u sobu (runda ${g.n} od ${g.nr}). Ostani u sobi i uključit ćeš se u sljedeću igru.`;
    } else {
      $('wait-kicker').textContent = `Online soba ${net.code.toUpperCase()}`;
      $('wait-title').textContent = 'Domaćin se ne javlja';
      $('wait-text').textContent = st.heir && st.takeoverIn != null
        ? `Igra je stala dok se domaćin ne vrati. Ako se ne vrati za ${Math.ceil(st.takeoverIn / 1000)} s, domaćin ${st.heir.me ? 'postaješ ti' : `postaje ${st.heir.name}`} i igra se nastavlja.`
        : 'Igra je stala dok se domaćin ne vrati. Ostani u sobi.';
    }
    $('wait-list').innerHTML = people.map(p => {
      const r = st.roster[p.i];
      const sub = !r ? '' : !r.online ? 'nije u sobi' : mode === 'collect' ? (r.submitted ? 'predano ✓' : 'šalje…')
        : `${g.tot[p.i]} ${plural(g.tot[p.i], 'bod', 'boda', 'bodova')}`;
      return `<div class="pl" style="--pc:${COLORS[p.i]}"><span class="av">${esc(initial(p.name))}</span>` +
        `<span class="nm">${esc(p.name)}<small>${esc(sub)}</small></span></div>`;
    }).join('');
    if ($('s-wait').hidden) show('s-wait');
    // Dulje čekanje (igra u tijeku, domaćin se ne javlja): pitanje iz zanimljivosti.
    if (mode === 'collect') $('wait-quiz').hidden = true; else miniQuiz($('wait-quiz'));
    const map = M.create($('wait-map'), {
      categories: g ? g.cats : S.settings.categories, labels: LABELS,
      players: people.map(p => ({ id: p.id, name: p.name, color: COLORS[p.i] }))
    });
    if (g && (g.ph === 'play' || g.ph === 'stop')) {
      people.forEach(p => { const r = st.roster[p.i]; if (r) r.found.forEach(ci => map.found(p.id, g.cats[ci], true)); });
    }
  }

  function newOnlineGame(st) {
    const net = S.net, g = st.g;
    net.gid = g.id;
    net.atFinal = false;
    net.keys = {};
    S.learnKey = null;
    S.players = g.ro.map(([peer, name], i) => (i === st.myIdx
      ? Object.assign({}, S.me, { peer })
      : { id: 'net:' + (P.normalize(name) || i), key: null, name, bot: false, net: true, peer }));
    const players = S.players.map(p => ({ id: p.id, name: p.name, bot: false }));
    S.game = {
      online: true,
      pool: P.STANDARD_LETTERS.concat(g.hard ? P.HARD_LETTERS : []),
      used: [], idx: 0, cur: null, roundsByR: {},
      record: {
        id: 'o' + g.id + Date.now().toString(36),
        playedAt: null, mode: 'online', room: net.code, botLevel: null,
        categories: g.cats.slice(), roundCount: g.nr, roundTime: g.sec,
        players, rounds: [],
        totals: Object.fromEntries(players.map(p => [p.id, 0])),
        winner: null
      }
    };
  }

  function newOnlineCur(st) {
    const g = st.g;
    S.game.idx = g.n - 1;
    S.game.used = g.hist.map(h => h[0]);
    const c = S.game.cur = {
      online: true, r: g.r, letter: g.L, limitMs: g.sec * 1000, deadline: st.deadline || Date.now(),
      turn: 0, order: [st.myIdx], active: st.myIdx,
      raw: {}, timeMs: {}, fillMs: {}, found: {}, events: [], stops: [], stopBy: null,
      cells: null, totals: null, at: Date.now(), plans: {}, submitted: false, myFill: {}, myWords: []
    };
    S.players.forEach(p => { c.found[p.id] = {}; });
    return c;
  }

  function startOnlineRound(st) {
    const net = S.net, g = st.g;
    stopTimer();
    $('overlay').hidden = true;
    const c = newOnlineCur(st);
    c.turnLimit = Math.max(1000, c.deadline - Date.now());
    const n = S.players.length;
    renderRoundScreen(`Runda ${g.n} od ${g.nr} · soba ${net.code.toUpperCase()}`,
      `Svi pišu istovremeno: ${n} ${plural(n, 'igrač', 'igrača', 'igrača')}`,
      'Kvačice ostalih pojavljuju se uživo – riječi tek nakon STOP-a.');
    revealLetter(c.letter, () => {
      if (S.game && S.game.cur === c && !c.submitted) { beginClock(); if (S.net) onNet(S.net.st, null); }
    });
  }

  function netSub(i) {
    const st = S.net && S.net.st, r = st && st.roster[i];
    if (S.game && i === S.game.cur.active) return 'ti';
    if (!r) return '';
    if (!r.online) return 'nije u sobi';
    return r.submitted ? 'predano' : 'piše';
  }

  /** Kvačice ostalih igrača uživo (samo koja su polja popunjena, bez riječi). */
  function updateOnlineRound(st) {
    const c = S.game && S.game.cur;
    if (!c || !S.map || $('s-round').hidden) return;
    const cats = S.game.record.categories;
    const hudKey = JSON.stringify(st.roster.map(r => [r.online, r.submitted]));
    if (c.hudKey !== hudKey) { c.hudKey = hudKey; renderHud(); }
    const el = c.t0 ? Math.round(performance.now() - c.t0) : 0;
    st.roster.forEach((r, i) => {
      if (i === c.active) return;
      const p = S.players[i];
      if (!p) return;
      const now = new Set(r.found.map(ci => cats[ci]));
      for (const k of cats) {
        const had = c.found[p.id][k] != null;
        if (now.has(k) && !had) { c.found[p.id][k] = el; markFound(p.id, k, true, shortName(p)); }
        else if (!now.has(k) && had) { delete c.found[p.id][k]; markFound(p.id, k, false, null); }
      }
    });
  }

  /** Runda je gotova za ovaj mobitel: pošalji odgovore. */
  function endOnlineRound(reason) {
    const net = S.net, c = S.game && S.game.cur;
    if (!net || !c || c.submitted) return;
    const st = net.st;
    stopTimer();
    const elapsed = c.t0 ? Math.min(performance.now() - c.t0, c.turnLimit) : 0;
    const me = S.players[c.active];
    const cats = S.game.record.categories;
    const words = cats.map(k => {
      const input = $('in-' + k);
      if (input) input.disabled = true;
      return input ? input.value : '';
    });
    $('stop-btn').disabled = true;
    c.myWords = words;
    c.myFill = {};
    cats.forEach((k, i) => {
      if (words[i].trim()) c.myFill[k] = c.found[me.id][k] != null ? c.found[me.id][k] : Math.round(elapsed);
    });
    c.submitted = true;
    if (reason === 'self') net.session.stop(c.r);
    net.session.submit(c.r, words, Math.round(elapsed));
    const who = st && st.stopBy && st.roster[st.stopBy.i];
    const sign = reason === 'time' ? 'Vrijeme!' : 'STOP!';
    const text = reason === 'self' ? 'Olovke dolje! Šaljem odgovore…'
      : reason === 'time' ? 'Vrijeme je isteklo. Šaljem odgovore…'
        : `Viče: ${who ? who.name : 'netko iz sobe'}. Olovke dolje!`;
    net.flashing = true;
    flash(sign, text, () => {
      net.flashing = false;
      if (S.net === net) onNet(net.session.state, null);
    });
  }

  function showOnlineReview(st) {
    const net = S.net, g = st.g, c = S.game.cur, rec = S.game.record;
    if (!st.result) return;
    c.letter = g.L;
    c.cells = {};
    S.players.forEach((p, i) => {
      c.cells[p.id] = {};
      rec.categories.forEach((k, ci) => { c.cells[p.id][k] = st.result.cells[i][ci]; });
      rec.totals[p.id] = g.tot[i];
      if (g.ms) c.timeMs[p.id] = g.ms[i];
    });
    c.stopBy = g.st && S.players[g.st[0]] ? S.players[g.st[0]].id : null;
    c.stops = c.stopBy ? [c.stopBy] : [];
    if (g.ph === 'score') recordOnlineRound(st);

    const key = JSON.stringify([g.ph, g.r, g.dec, st.tally, st.isHost, st.host && st.host.name]);
    const first = $('s-review').hidden || net.keys.reviewR !== g.r;
    if (!first && net.keys.review === key) return;
    net.keys.review = key;
    if (first) {
      net.keys.reviewR = g.r;
      const who = c.stopBy ? byId(c.stopBy) : null;
      $('review-round').textContent = `Runda ${g.n} od ${g.nr} · slovo ${g.L} · soba ${net.code.toUpperCase()}`;
      $('review-stop').textContent = who
        ? `STOP: ${who.name}, nakon ${Math.round(g.st[1] / 1000)} s.`
        : 'Nitko nije viknuo STOP – isteklo je vrijeme.';
      $('ai-msg').textContent = '';
      $('quit-review').textContent = 'Izađi iz sobe';
      show('s-review');
      S.reviewMap = M.create($('review-map'), { categories: rec.categories, labels: LABELS, players: mapPlayers(), pawns: false });
    }
    renderReview(net.voteFocus);
    net.voteFocus = null;
    renderLearn(g.L, rec.categories, c.cells, rec.id + ':' + g.r);
  }

  /** Konačni bodovi runde: zapis za statistiku na ovom mobitelu. */
  function recordOnlineRound(st) {
    const g = st.g, c = S.game.cur, rec = S.game.record;
    const totals = {}, timeMs = {};
    S.players.forEach((p, i) => {
      totals[p.id] = st.result.totals[i];
      if (g.ms) timeMs[p.id] = g.ms[i];
    });
    const me = S.players[st.myIdx];
    S.game.roundsByR[g.r] = {
      letter: g.L, stopBy: c.stopBy, stops: c.stops, timeMs,
      fillMs: me ? { [me.id]: Object.assign({}, c.myFill) } : {},
      cells: compactCells(c.cells, rec.categories), totals, at: c.at
    };
  }

  function finishOnline(st) {
    const net = S.net, g = st.g;
    if (!S.game || net.gid !== g.id) newOnlineGame(st);
    stopTimer();
    net.doneId = g.id;
    net.atFinal = true;
    const rec = S.game.record;
    const byR = S.game.roundsByR;
    const done = Object.keys(byR).map(Number).sort((a, b) => a - b).map(r => byR[r]);
    // Bodovi iz stanja igre vrijede za sve; runda koju ovaj mobitel nije vidio sprema se bez odgovora.
    rec.rounds = g.hist.map(([L, pts]) => {
      const totals = Object.fromEntries(S.players.map((p, i) => [p.id, pts[i]]));
      const r = done.find(x => x.letter === L);
      return r ? Object.assign({}, r, { totals }) : { letter: L, stopBy: null, stops: [], timeMs: {}, fillMs: {}, cells: {}, totals, at: 0 };
    });
    rec.totals = Object.fromEntries(S.players.map((p, i) => [p.id, g.tot[i]]));
    finishGame();
  }

  // ---------- Kviz znanja, ponavljanje s razmakom, vježba i "Šapni mi" ----------
  const U = window.Ucenje;
  const wordsCache = {};
  /** Sve riječi kategorije iz rječnika (prvi oblik). */
  function wordsOf(cat) {
    if (!wordsCache[cat]) wordsCache[cat] = [...(index[cat] || new Map()).values()].filter(e => e.main).map(e => e.canonical);
    return wordsCache[cat];
  }
  const splitKey = key => { const i = key.indexOf('|'); return [key.slice(0, i), key.slice(i + 1)]; };
  const factOfKey = key => { const [k, w] = splitKey(key); return CAT[k] ? factText(k, w) : null; };
  const hasFact = key => !!factOfKey(key);
  function allFactKeys() {
    const out = [];
    for (const [cat, list] of Object.entries(C.FACTS)) if (CAT[cat]) for (const w of Object.keys(list)) out.push(cat + '|' + w);
    return out;
  }
  const srsOf = pid => Object.assign({}, store.getPref('srs.' + pid, {}) || {});
  const dueFor = pid => U.dueKeys(srsOf(pid), seenOf(pid), hasFact, Date.now());
  function inTime(ms) {
    const d = ms - Date.now();
    if (d <= 60000) return 'za minutu';
    if (d < 3600000) return `za ${Math.round(d / 60000)} min`;
    if (d < 86400000) { const h = Math.round(d / 3600000); return `za ${h} ${plural(h, 'sat', 'sata', 'sati')}`; }
    const n = Math.round(d / 86400000);
    return `za ${n} ${plural(n, 'dan', 'dana', 'dana')}`;
  }

  /** Pitanje s ponuđenim odgovorima u spremniku; opts: step, kicker, nextLabel, onAnswer(ok), onNext(). */
  function renderQuestion(box, q, opts) {
    box.innerHTML = (opts.kicker ? `<p class="kicker">${esc(opts.kicker)}</p>` : '') +
      `<p class="q-ask">${M.iconSvg(q.cat)}${esc(q.ask)}${opts.step ? `<small>${esc(opts.step)}</small>` : ''}</p>` +
      `<p class="q-clue">${esc(q.clue)}</p>` +
      `<div class="q-opts">${q.options.map(w => `<button type="button" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>` +
      '<p class="q-fact" hidden></p>' +
      `<div class="row tight"><button type="button" class="btn primary q-next" hidden>${esc(opts.nextLabel || 'Dalje')}</button></div>`;
    box.hidden = false;
    let answered = false;
    box.querySelector('.q-opts').addEventListener('click', e => {
      const b = e.target.closest('button[data-w]');
      if (!b || answered) return;
      answered = true;
      const ok = b.dataset.w === q.word;
      box.querySelectorAll('.q-opts button').forEach(x => {
        x.disabled = true;
        if (x.dataset.w === q.word) x.classList.add('ok');
      });
      if (!ok) b.classList.add('bad');
      const f = box.querySelector('.q-fact');
      f.innerHTML = `${ok ? 'Točno!' : 'Nije.'} <b>${esc(q.word)}</b>: ${esc(q.fact)}`;
      f.hidden = false;
      sfx(ok ? 'found' : 'wrong');
      if (opts.onAnswer) opts.onAnswer(ok);
      const next = box.querySelector('.q-next');
      next.hidden = false;
      next.focus({ preventScroll: true });
    });
    box.querySelector('.q-next').addEventListener('click', () => { if (opts.onNext) opts.onNext(); });
  }

  function recordAnswer(pid, key, ok, mode) {
    const srs = srsOf(pid);
    // U brzom kvizu pogrešan odgovor ubacuje riječ u ponavljanje; točan na novu riječ je ne dodaje.
    if (mode === 'due' || srs[key] || !ok) {
      U.answer(srs, key, ok, Date.now(), seenOf(pid)[key]);
      store.setPref('srs.' + pid, srs);
    }
    const qs = store.getPref('quiz.' + pid, null) || { n: 0, ok: 0 };
    store.setPref('quiz.' + pid, { n: qs.n + 1, ok: qs.ok + (ok ? 1 : 0) });
    markSeen([pid], [key]);
  }

  function openQuiz() {
    const me = S.me;
    if (!me) return openLogin(0);
    const due = dueFor(me.id);
    const pr = U.progress(srsOf(me.id));
    $('quiz-lead').textContent = 'Riječi koje ti je igra pokazala (nakon runde, u bazi odgovora ili kao šapat) vraćaju se kao pitanja: ' +
      'prvi put nakon 12 sati, a svaki točan odgovor produljuje razmak na 1, 3, 7, 16 i 35 dana.' +
      (pr.total ? ` U ponavljanju je ${pr.total} ${plural(pr.total, 'riječ', 'riječi', 'riječi')}, a ${pr.known} već dobro znaš.` : '');
    const next = U.nextDue(srsOf(me.id), seenOf(me.id), hasFact);
    $('quiz-due-text').textContent = due.length
      ? `Na redu ${due.length === 1 ? 'je' : 'su'} ${due.length} ${plural(due.length, 'pitanje', 'pitanja', 'pitanja')}.`
      : next ? `Sljedeće pitanje stiže ${inTime(next)}.` : 'Još nema riječi za ponavljanje: igraj i otvaraj zanimljivosti nakon runde ili u bazi odgovora.';
    $('quiz-due').disabled = !due.length;
    $('quiz-start').hidden = false;
    $('quiz-box').hidden = true;
    $('quiz-done').hidden = true;
    show('s-quiz');
  }

  function startQuiz(keys, mode) {
    S.quiz = { keys, i: 0, ok: 0, mode, pid: S.me.id };
    $('quiz-start').hidden = true;
    $('quiz-done').hidden = true;
    nextQuestion();
  }

  function nextQuestion() {
    const z = S.quiz;
    if (z.i >= z.keys.length) return finishQuiz();
    const key = z.keys[z.i];
    const q = U.makeQuestion(key, factOfKey(key), wordsOf(splitKey(key)[0]));
    renderQuestion($('quiz-box'), q, {
      step: `${z.i + 1}/${z.keys.length}`,
      nextLabel: z.i + 1 < z.keys.length ? 'Dalje' : 'Rezultat',
      onAnswer: ok => { recordAnswer(z.pid, key, ok, z.mode); if (ok) z.ok++; },
      onNext: () => { z.i++; nextQuestion(); }
    });
    window.scrollTo(0, 0);
  }

  function finishQuiz() {
    const z = S.quiz;
    $('quiz-box').hidden = true;
    const pct = Math.round((z.ok / z.keys.length) * 100);
    $('quiz-done').innerHTML = `<p class="kicker">${z.mode === 'due' ? 'Ponavljanje' : 'Brzi kviz'}</p>` +
      `<p class="q-score">${z.ok} / ${z.keys.length}</p>` +
      `<p>${pct >= 80 ? 'Odlično!' : pct >= 50 ? 'Dobro je, još malo.' : 'Svaki krug je bolji.'} ` +
      (z.mode === 'due' ? 'Točni odgovori vraćaju se tek za nekoliko dana, a pogrešni već za 10 minuta.' : 'Pitanja s pogrešnim odgovorom vraćaju se u ponavljanju.') + '</p>' +
      '<div class="row"><button type="button" class="btn primary" id="quiz-again">Još jedan krug</button></div>';
    $('quiz-done').hidden = false;
    sfx('done');
    checkAchievements(S.me);
  }

  $('go-quiz').addEventListener('click', () => openQuiz());
  $('quiz-back').addEventListener('click', () => openMenu());
  $('quiz-due').addEventListener('click', () => { const due = dueFor(S.me.id); if (due.length) startQuiz(due.slice(0, 10), 'due'); });
  $('quiz-random').addEventListener('click', () => startQuiz(U.shuffle(allFactKeys()).slice(0, 10), 'random'));
  $('quiz-done').addEventListener('click', e => { if (e.target.id === 'quiz-again') openQuiz(); });

  /** Jedno pitanje dok se čeka (online soba): prvo ono na redu za ponavljanje, pa viđeno, pa bilo koje. */
  function miniQuiz(box) {
    const me = S.me;
    if (!me || box.dataset.live === '1') { box.hidden = false; return; }
    box.dataset.live = '1';
    const due = dueFor(me.id);
    const seen = Object.keys(seenOf(me.id)).filter(hasFact);
    const key = due[0] || (seen.length && Math.random() < 0.5 ? seen[Math.floor(Math.random() * seen.length)] : null) ||
      U.shuffle(allFactKeys())[0];
    const q = U.makeQuestion(key, factOfKey(key), wordsOf(splitKey(key)[0]));
    renderQuestion(box, q, {
      kicker: 'Dok čekaš: pitanje iz zanimljivosti',
      nextLabel: 'Novo pitanje',
      onAnswer: ok => recordAnswer(me.id, key, ok, due[0] === key ? 'due' : 'random'),
      onNext: () => { box.dataset.live = ''; miniQuiz(box); }
    });
  }

  // ---------- Šapni mi: trag za jedno polje u rundi ----------
  let lastField = null;
  $('answer-form').addEventListener('focusin', e => { if (e.target.tagName === 'INPUT') lastField = e.target; });
  function updateHintBtn() {
    const c = S.game && S.game.cur;
    const btn = $('hint-btn');
    btn.hidden = !c || !!c.online;
    if (!c || c.online) return;
    const writer = S.players[c.active];
    btn.disabled = !S.timer || !writer || !!(c.hints && c.hints[writer.id]);
  }
  $('hint-btn').addEventListener('click', () => {
    const c = S.game && S.game.cur;
    if (!c || !S.timer || c.online) return;
    const pid = S.players[c.active].id;
    c.hints = c.hints || {};
    if (c.hints[pid]) return;
    const inputs = [...$('answer-form').querySelectorAll('input')];
    const empty = inputs.filter(i => !i.value.trim());
    const target = (lastField && inputs.includes(lastField) && !lastField.value.trim() ? lastField : null) || empty[0] || lastField || inputs[0];
    if (!target) return;
    const k = target.dataset.k;
    const h = U.hint(k, c.letter, P.candidates(index, k, c.letter), factText);
    if (!h) { toast(`Za ${CAT[k].label} na ${c.letter} u bazi nema nijedne riječi – ovdje ni šapat ne pomaže.`); return; }
    c.hints[pid] = k;
    target.closest('.ans').insertAdjacentHTML('beforeend',
      `<p class="hint-bubble"><b>${esc(h.prefix)}…</b>${h.clue ? ' ' + esc(h.clue) : ''}</p>`);
    markSeen([pid], [k + '|' + h.word]);
    sfx('reveal');
    updateHintBtn();
    target.focus();
  });

  // ---------- Vježba jedne kategorije ----------
  const PRACTICE_LETTERS = 8, PRACTICE_MS = 20000;
  function openPractice() {
    const me = S.me;
    if (!me) return openLogin(0);
    const st = ST.computeStats(me.id, store.gamesFor(me.id));
    const weak = st.worstCategory && CAT[st.worstCategory] ? st.worstCategory : null;
    if (!S.prCat || !CAT[S.prCat]) S.prCat = weak || 'drzava';
    $('pr-lead').textContent = (weak ? `Prema tvojoj statistici najslabija ti je kategorija ${CAT[weak].label}. ` : '') +
      `Vježba: jedna kategorija, ${PRACTICE_LETTERS} slova, ${PRACTICE_MS / 1000} sekundi za svako. Nakon svakog slova vidiš što je još moglo proći, sa zanimljivostima. Vježba se ne broji u statistiku igara.`;
    seg('pr-cats', R.CATEGORIES.map(c => [c.key, LABELS[c.key]]), S.prCat, v => { S.prCat = v; });
    $('pr-setup').hidden = false;
    $('pr-play').hidden = true;
    $('pr-done').hidden = true;
    show('s-practice');
  }

  function startPractice() {
    const cat = S.prCat;
    const usable = ALL_LETTERS.filter(l => P.candidates(index, cat, l).length >= 3);
    const letters = U.shuffle(usable).slice(0, PRACTICE_LETTERS);
    if (!letters.length) { toast('Za ovu kategoriju u bazi nema dovoljno riječi.'); return; }
    S.pr = { cat, letters, i: 0, ok: 0, pid: S.me.id };
    $('pr-setup').hidden = true;
    $('pr-done').hidden = true;
    $('pr-play').hidden = false;
    practiceStep();
  }

  function stopPracticeTimer() { clearInterval(S.prTimer); S.prTimer = null; }

  function practiceStep() {
    const z = S.pr;
    const letter = z.letters[z.i];
    z.t0 = performance.now();
    z.done = false;
    $('pr-letter').textContent = letter;
    $('pr-step').textContent = `${CAT[z.cat].label} · slovo ${z.i + 1} od ${z.letters.length}`;
    $('pr-score').textContent = `Pogođeno: ${z.ok}`;
    $('pr-label').innerHTML = `${M.iconSvg(z.cat)}${esc(CAT[z.cat].label)} na ${esc(letter)}`;
    const inp = $('pr-input');
    inp.value = '';
    inp.disabled = false;
    inp.placeholder = letter + '…';
    $('pr-check').disabled = false;
    $('pr-result').hidden = true;
    $('pr-next').hidden = true;
    inp.focus({ preventScroll: true });
    sfx('letter');
    stopPracticeTimer();
    S.prTimer = setInterval(() => {
      const left = Math.max(0, PRACTICE_MS - (performance.now() - z.t0));
      $('pr-bar').style.width = (left / PRACTICE_MS * 100).toFixed(1) + '%';
      $('pr-bar').parentElement.classList.toggle('warn', left < 5000);
      $('pr-time').textContent = `0:${String(Math.ceil(left / 1000)).padStart(2, '0')}`;
      if (left <= 0) practiceCheck();
    }, 100);
  }

  function practiceCheck() {
    const z = S.pr;
    if (!z || z.done) return;
    z.done = true;
    stopPracticeTimer();
    const letter = z.letters[z.i];
    const inp = $('pr-input');
    inp.disabled = true;
    $('pr-check').disabled = true;
    const cell = P.checkAnswer(inp.value, z.cat, letter, index);
    const ok = cell.status === 'valid';
    if (ok) z.ok++;
    const head = ok ? `<p class="pr-res ok">✓ ${esc(cell.canonical || cell.text)}</p>`
      : cell.status === 'empty' ? '<p class="pr-res bad">Vrijeme je isteklo.</p>'
        : cell.status === 'unknown' ? `<p class="pr-res bad">„${esc(cell.text)}” nije u rječniku.</p><p class="muted">Možda je točno, ali u vježbi se broji samo ono što je u rječniku.</p>`
          : `<p class="pr-res bad">✗ ${esc(cell.text)}: ${esc(STATUS[cell.status] || 'ne vrijedi')}.</p>`;
    const used = new Set(ok && cell.canonical ? [cell.canonical] : []);
    const sug = C.suggest(z.cat, P.candidates(index, z.cat, letter), used, 4).words;
    const withFacts = sug.filter(w => factText(z.cat, w));
    markSeen([z.pid], withFacts.map(w => z.cat + '|' + w));
    $('pr-result').innerHTML = head + (sug.length ? `<p class="muted">${ok ? 'Moglo je i' : 'Moglo je'}:</p><ul class="fact-list">${sug.map(w => {
      const f = factText(z.cat, w);
      return `<li><b>${esc(w)}</b>${f ? esc(f) : ''}</li>`;
    }).join('')}</ul>` : '');
    $('pr-result').hidden = false;
    $('pr-score').textContent = `Pogođeno: ${z.ok}`;
    sfx(ok ? 'found' : 'wrong');
    const last = z.i >= z.letters.length - 1;
    $('pr-next').textContent = last ? 'Rezultat' : 'Sljedeće slovo';
    $('pr-next').hidden = false;
    $('pr-next').focus({ preventScroll: true });
  }

  function practiceNext() {
    const z = S.pr;
    if (z.i < z.letters.length - 1) { z.i++; practiceStep(); return; }
    const log = store.getPref('practice.' + z.pid, null) || {};
    const prev = log[z.cat] || { n: 0, ok: 0, best: 0 };
    log[z.cat] = { n: prev.n + z.letters.length, ok: prev.ok + z.ok, best: Math.max(prev.best || 0, z.ok) };
    store.setPref('practice.' + z.pid, log);
    $('pr-play').hidden = true;
    $('pr-done').innerHTML = `<p class="kicker">${esc(CAT[z.cat].label)}</p><p class="q-score">${z.ok} / ${z.letters.length}</p>` +
      `<p>${z.ok === z.letters.length ? 'Savršeno!' : z.ok >= z.letters.length / 2 ? 'Dobra vježba.' : 'Ova kategorija treba još vježbe.'} Riječi sa zanimljivostima iz vježbe vraćaju se u Kvizu znanja.</p>` +
      '<div class="row"><button type="button" class="btn primary" id="pr-again">Još jednom</button><button type="button" class="btn" id="pr-menu">Natrag u izbornik</button></div>';
    $('pr-done').hidden = false;
    sfx('done');
    checkAchievements(S.me);
  }

  $('go-practice').addEventListener('click', () => openPractice());
  $('pr-back').addEventListener('click', () => openMenu());
  $('pr-go').addEventListener('click', () => startPractice());
  $('pr-form').addEventListener('submit', e => { e.preventDefault(); practiceCheck(); });
  $('pr-next').addEventListener('click', () => practiceNext());
  $('pr-quit').addEventListener('click', () => { stopPracticeTimer(); openPractice(); });
  $('pr-done').addEventListener('click', e => {
    if (e.target.id === 'pr-again') startPractice();
    if (e.target.id === 'pr-menu') openMenu();
  });

  // ---------- Postignuća i otok koji raste ----------
  const A = window.Postignuca, I = window.Izazov;
  const dailyLog = pid => Object.assign({}, store.getPref('daily.' + pid, {}) || {});
  const dailyDays = pid => Object.keys(dailyLog(pid)).filter(d => dailyLog(pid)[d].done);
  function achExtra(pid) {
    const quiz = store.getPref('quiz.' + pid, null) || {};
    const pr = store.getPref('practice.' + pid, null) || {};
    return {
      quizOk: quiz.ok || 0,
      practiceBest: Math.max(0, ...Object.values(pr).map(x => (x && x.best) || 0)),
      dailyStreak: I.bestStreak(dailyDays(pid))
    };
  }
  const islandOf = pid => A.island(pid, store.gamesFor(pid));

  /**
   * Zapiše nova postignuća. silent: samo zapiše (npr. igre stigle s poslužitelja), bez obavijesti.
   * Vraća popis poruka "ime: naslov" za nova postignuća.
   */
  // Ikona postignuća: vlastita ili ikona kategorije s karte.
  function achIcon(id) {
    const reuse = { putnik: 'grad', zoolog: 'zivotinja' };
    return reuse[id] ? M.iconSvg(reuse[id]) : window.Ikone ? window.Ikone.svg(id) : '';
  }
  const FLAME = () => (window.Ikone ? window.Ikone.svg('flame', 'ic flame') : '');

  function checkAchievements(who, opts) {
    const people = (Array.isArray(who) ? who : [who]).filter(p => p && !p.bot && !p.net);
    const silent = !!(opts && opts.silent);
    const many = people.length > 1;
    const lines = [];
    for (const p of people) {
      const all = A.compute(p.id, store.gamesFor(p.id), achExtra(p.id));
      const known = store.getPref('ach.' + p.id, null);
      const u = Object.assign({}, known || {});
      const fresh = A.newlyDone(all, u);
      if (!fresh.length && known) continue;
      fresh.forEach(a => { u[a.id] = Date.now(); });
      store.setPref('ach.' + p.id, u);
      fresh.forEach(a => lines.push({ id: a.id, text: `${a.title}${many ? ` (${p.name})` : ''}` }));
    }
    if (!silent && lines.length && opts && opts.toast === false) setTimeout(() => sfx('achieve'), 1100);
    else if (!silent && lines.length) {
      const names = lines.map(l => l.text);
      const shown = names.length > 3 ? names.slice(0, 3).join(', ') + ` i još ${names.length - 3}` : joinNames(names);
      toast(`${lines.length === 1 ? 'Novo postignuće' : 'Nova postignuća'}: ${shown}`, 6000);
      sfx('achieve');
    }
    return silent ? [] : lines;
  }

  /** Što je na otoku naraslo između dva stanja: "Država ★★". */
  function islandGrowth(before, after) {
    return Object.keys(after.levels).filter(k => CAT[k] && (after.levels[k] || 0) > (before.levels[k] || 0))
      .map(k => `${CAT[k].label} ${'★'.repeat(after.levels[k])}`);
  }

  function openAch() {
    const me = S.me;
    if (!me) return openLogin(0);
    const games = store.gamesFor(me.id);
    const isl = islandOf(me.id);
    const cats = R.CATEGORIES.map(c => c.key);
    const maxStars = cats.length * A.LEVELS.length;
    $('ach-title').textContent = `Otok: ${me.name}`;
    $('ach-lead').textContent = `Svako mjesto na otoku raste kad u toj kategoriji skupiš ${A.LEVELS.join(', ').replace(/, (\d+)$/, ' i $1')} različitih točnih riječi: ` +
      `prvo dobije zvjezdicu, onda zastavicu, a na kraju zlatni krug. Otok ima ${isl.total} od ${maxStars} zvjezdica.`;
    M.create($('ach-map'), { categories: cats, labels: LABELS, players: [{ id: me.id, name: me.name, color: COLORS[0] }], levels: isl.levels });
    $('ach-levels').innerHTML = cats.map(k => {
      const n = isl.counts[k] || 0, lvl = isl.levels[k] || 0;
      const next = A.LEVELS[lvl];
      return `<span title="${esc(CAT[k].label)}">${M.iconSvg(k)}${esc(CAT[k].label)} <em>${'★'.repeat(lvl)}${'☆'.repeat(A.LEVELS.length - lvl)}</em>` +
        `<small>${next ? `${n}/${next}` : n}</small></span>`;
    }).join('');
    const list = A.compute(me.id, games, achExtra(me.id));
    const unlocked = store.getPref('ach.' + me.id, null) || {};
    const done = list.filter(a => a.done).length;
    $('ach-count').textContent = `(${done} od ${list.length})`;
    list.sort((a, b) => (b.done - a.done) || (b.have / b.need - a.have / a.need));
    $('ach-list').innerHTML = list.map(a =>
      `<div class="ach${a.done ? ' done' : ''}"><span class="ai">${achIcon(a.id)}</span><b>${esc(a.title)}</b>` +
      `<small>${esc(a.desc)}${a.done && unlocked[a.id] ? ` · ${esc(new Date(unlocked[a.id]).toLocaleDateString('hr-HR').replace(/ /g, '\u00a0'))}` : ''}</small>` +
      `<div class="meter" role="img" aria-label="${a.have} od ${a.need}"><i style="width:${Math.round(a.have / a.need * 100)}%"></i></div></div>`).join('');
    show('s-ach');
  }
  $('go-ach').addEventListener('click', () => openAch());
  $('ach-back').addEventListener('click', () => openMenu());

  // ---------- Slovo dana ----------
  let dailyCache = null;
  function dailyToday() {
    const day = I.dayKey();
    if (!dailyCache || dailyCache.day !== day) {
      dailyCache = I.daily(day, R.CATEGORIES.map(c => c.key), P.STANDARD_LETTERS, (k, l) => P.candidates(index, k, l).length);
    }
    return dailyCache;
  }
  const dailyStreakNow = pid => I.streak(dailyDays(pid), I.dayKey());

  function saveDaily(pid, day, entry) {
    const log = dailyLog(pid);
    log[day] = Object.assign({}, log[day] || {}, entry);
    // Čuva se zadnjih 120 dana.
    const keys = Object.keys(log).sort();
    keys.slice(0, Math.max(0, keys.length - 120)).forEach(k => delete log[k]);
    store.setPref('daily.' + pid, log);
  }

  /** Dani slova dana odigrani na drugim uređajima ulaze u niz (današnji dan rješava se posebno). */
  function mergeServerDays(pid, days, skip) {
    if (!Array.isArray(days)) return;
    const log = dailyLog(pid);
    days.forEach(day => {
      if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && day !== skip && !log[day]) saveDaily(pid, day, { done: true, elsewhere: true });
    });
  }

  function openDaily() {
    const me = S.me;
    if (!me) return openLogin(0);
    const d = dailyToday();
    if (!d) { toast('Slovo dana danas nije dostupno.'); return; }
    S.daily = { day: d.day, pid: me.id, d };
    const mine = dailyLog(me.id)[d.day];
    $('dl-title').textContent = 'Slovo dana';
    $('dl-kicker').textContent = new Date().toLocaleDateString('hr-HR', { weekday: 'long', day: 'numeric', month: 'long' });
    $('dl-play').hidden = true;
    $('dl-result').hidden = true;
    $('dl-after').hidden = true;
    show('s-daily');
    if (mine && mine.started && !mine.done) {
      // Pokušaj je započet pa napušten: vrijedi 0 bodova, kao da je vrijeme isteklo.
      saveDaily(me.id, d.day, { done: true, points: 0, ms: d.seconds * 1000, cells: {}, abandoned: true });
    }
    const now = dailyLog(me.id)[d.day];
    if (now && now.done) { $('dl-intro').hidden = true; renderDailyResult(); return; }
    $('dl-intro').hidden = false;
    $('dl-lead').textContent = `Danas svi igraju isto slovo i istih ${d.categories.length} kategorija. Imaš ${d.seconds} sekundi i samo jedan pokušaj. ` +
      'Slovo se otkriva kad kreneš. Točna riječ vrijedi 10 bodova, a riječ koju prihvati sudac 5. Kad su sva polja točna, svake 3 preostale sekunde donose još 1 bod.';
    $('dl-cats').innerHTML = d.categories.map(k => `<span class="chip">${M.iconSvg(k)}${esc(CAT[k].label)}</span>`).join('');
    const s = dailyStreakNow(me.id);
    $('dl-streak').innerHTML = s ? `${FLAME()}Niz: ${s} ${plural(s, 'dan', 'dana', 'dana')} zaredom. Igraj danas da ga nastaviš.` : 'Igraj svaki dan i skupljaj niz dana zaredom.';
    // Možda je današnji pokušaj već odigran na drugom uređaju.
    const token = tokens[me.id];
    if (remote && token) {
      remote.dailyBoard(d.day, token).then(b => {
        if (!b || !S.daily || S.daily.day !== d.day) return;
        mergeServerDays(me.id, b.dani, d.day);
        if (!$('s-daily').hidden && !$('dl-intro').hidden) {
          const n = dailyStreakNow(me.id);
          if (n) $('dl-streak').innerHTML = `${FLAME()}Niz: ${n} ${plural(n, 'dan', 'dana', 'dana')} zaredom. Igraj danas da ga nastaviš.`;
        }
        if (!b.ja) return;
        const local = dailyLog(me.id)[d.day];
        if (local && (local.done || local.started)) return;
        saveDaily(me.id, d.day, { done: true, points: b.ja.bodovi, ms: b.ja.ms, cells: {}, elsewhere: true });
        if (!$('s-daily').hidden && $('dl-play').hidden) { $('dl-intro').hidden = true; renderDailyResult(b); }
      });
    }
  }

  function startDaily() {
    const z = S.daily, d = z.d;
    saveDaily(z.pid, d.day, { started: true, startedAt: Date.now() });
    z.t0 = performance.now();
    z.over = false;
    $('dl-intro').hidden = true;
    $('dl-play').hidden = false;
    $('dl-letter').textContent = d.letter;
    $('dl-form').innerHTML = d.categories.map((k, i) =>
      `<div class="ans" data-k="${k}"><label for="dl-${k}">${M.iconSvg(k)}${esc(CAT[k].label)}</label>` +
      `<input id="dl-${k}" data-k="${k}" maxlength="40" autocapitalize="words" autocorrect="off" spellcheck="false" ` +
      `placeholder="${esc(d.letter)}…" enterkeyhint="${i === d.categories.length - 1 ? 'done' : 'next'}"></div>`).join('');
    $('dl-stop').disabled = true;
    $('dl-hint').textContent = 'STOP smiješ viknuti kad popuniš sva polja.';
    dailyCount();
    sfx('letter');
    const first = $('dl-form').querySelector('input');
    if (first) first.focus({ preventScroll: true });
    clearInterval(S.dlTimer);
    S.dlTimer = setInterval(() => {
      const limit = d.seconds * 1000;
      const left = Math.max(0, limit - (performance.now() - z.t0));
      const bar = $('dl-bar');
      bar.style.width = (left / limit * 100).toFixed(1) + '%';
      bar.parentElement.classList.toggle('mid', left < limit / 2 && left >= 10000);
      bar.parentElement.classList.toggle('warn', left < 10000);
      const s = Math.ceil(left / 1000);
      $('dl-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (left > 0 && s <= 10 && s !== z.lastTick) { z.lastTick = s; sfx('tick'); }
      if (left <= 0) finishDaily(false);
    }, 100);
  }

  function dailyCount() {
    const inputs = [...$('dl-form').querySelectorAll('input')];
    const n = inputs.filter(i => i.value.trim()).length;
    $('dl-count').textContent = ` · popunjeno ${n}/${inputs.length}`;
    $('dl-stop').disabled = n < inputs.length;
    $('dl-hint').textContent = n < inputs.length ? 'STOP smiješ viknuti kad popuniš sva polja.' : 'Sve je popunjeno – STOP!';
  }

  function finishDaily(stopped) {
    const z = S.daily;
    if (!z || z.over) return;
    z.over = true;
    clearInterval(S.dlTimer);
    S.dlTimer = null;
    const d = z.d;
    const ms = Math.min(d.seconds * 1000, Math.round(performance.now() - z.t0));
    const cells = {};
    for (const k of d.categories) {
      const inp = $('dl-' + k);
      const cell = P.checkAnswer(inp ? inp.value : '', k, d.letter, index);
      if (cell.status === 'unknown') { cell.verdict = B.judge(cell.text); cell.judge = 'racunalo'; }
      cells[k] = cell;
    }
    const sc = I.score(cells, d.categories, ms, d.seconds);
    const compact = {};
    for (const k of d.categories) {
      const c = cells[k];
      compact[k] = { text: c.text || '', status: c.status, canonical: c.canonical || null, verdict: c.verdict || null, points: sc.per[k] };
    }
    saveDaily(z.pid, d.day, { done: true, points: sc.total, base: sc.base, bonus: sc.bonus, ms, cells: compact, stopped: !!stopped });
    sfx(stopped ? 'stop' : 'done');
    $('dl-play').hidden = true;
    renderDailyResult();
    checkAchievements(byId(z.pid) || S.me);
    const token = tokens[z.pid];
    if (remote && token) {
      const odgovori = {};
      for (const k of d.categories) odgovori[k] = cells[k].status === 'valid' ? cells[k].canonical : '';
      remote.dailySubmit(token, d.day, sc.total, ms, odgovori).then(r => {
        if (r && r.odjava) { delete tokens[z.pid]; return; }
        loadBoard();
      });
    }
  }

  function renderDailyResult(board) {
    const z = S.daily, d = z.d;
    const mine = dailyLog(z.pid)[d.day] || {};
    const s = dailyStreakNow(z.pid);
    $('dl-title').textContent = `Slovo dana: ${d.letter}`;
    const rows = d.categories.map(k => {
      const c = (mine.cells || {})[k];
      if (!c) return '';
      const p = c.points || 0;
      const why = c.status === 'valid' ? '' : c.status === 'unknown' ? (c.verdict === 'accepted' ? 'nije u rječniku, sudac prihvaća' : 'nije u rječniku, sudac odbija')
        : STATUS[c.status] || '';
      return `<div class="dl-row">${M.iconSvg(k)}<span class="w">${esc(c.canonical || c.text || '–')}<small>${esc(CAT[k].label)}${why ? ' · ' + esc(why) : ''}</small></span>` +
        `<span class="pts p${p}">${p}</span></div>`;
    }).join('');
    const note = mine.abandoned ? '<p class="muted">Pokušaj je prekinut prije kraja, pa vrijedi 0 bodova.</p>'
      : mine.elsewhere ? '<p class="muted">Današnji pokušaj odigran je na drugom uređaju.</p>' : '';
    // Što je još moglo proći: po dvije riječi iz svake kategorije, sa zanimljivostima.
    const learn = [];
    const seenKeys = [];
    for (const k of d.categories) {
      const c = (mine.cells || {})[k] || {};
      const used = new Set(c.canonical ? [c.canonical] : []);
      const sug = C.suggest(k, P.candidates(index, k, d.letter), used, 2).words;
      sug.forEach(w => { learn.push([k, w]); if (factText(k, w)) seenKeys.push(k + '|' + w); });
    }
    markSeen([z.pid], seenKeys);
    $('dl-result').innerHTML =
      `<div class="dl-score"><b>${num(mine.points || 0)}</b><span>${plural(mine.points || 0, 'bod', 'boda', 'bodova')}` +
      `${mine.bonus ? ` · od toga ${mine.bonus} za brzinu` : ''}${mine.ms ? ` · ${Math.max(1, Math.round(mine.ms / 1000))} s` : ''}</span></div>` +
      (s ? `<p class="dl-streak-line">${FLAME()}${s} ${plural(s, 'dan', 'dana', 'dana')} zaredom</p>` : '') + note +
      (rows ? `<div class="dl-rows">${rows}</div>` : '') +
      '<h2>Ljestvica dana</h2><div id="dl-board"><p class="muted">Učitavam…</p></div>' +
      (learn.length ? `<h2>Moglo je i</h2><ul class="fact-list">${learn.map(([k, w]) => {
        const f = factText(k, w);
        return `<li>${M.iconSvg(k)}<b>${esc(w)}</b>${f ? esc(f) : ''}</li>`;
      }).join('')}</ul>` : '') +
      '<p class="muted">Novo slovo stiže sutra. Riječi sa zanimljivostima vraćaju se u Kvizu znanja.</p>';
    $('dl-result').hidden = false;
    $('dl-after').hidden = false;
    if (board) renderBoard(board); else loadBoard();
  }

  function loadBoard() {
    const z = S.daily;
    if (!z || !$('dl-board')) return;
    if (!remote) {
      $('dl-board').innerHTML = '<p class="muted">Ljestvica radi na javnoj stranici igre, gdje se rezultati spremaju na poslužitelj.</p>';
      return;
    }
    remote.dailyBoard(z.day, tokens[z.pid] || null).then(b => {
      if (S.daily !== z || !$('dl-board')) return;
      if (!b || b.offline || !Array.isArray(b.top)) {
        $('dl-board').innerHTML = '<p class="muted">Ljestvica se trenutno ne može učitati.</p>';
        return;
      }
      mergeServerDays(z.pid, b.dani, null);
      renderBoard(b);
    });
  }

  function renderBoard(b) {
    const z = S.daily, box = $('dl-board');
    if (!box) return;
    const me = byId(z.pid) || S.me;
    const myName = me ? me.name : '';
    const time = ms => (ms ? Math.round(ms / 1000) + ' s' : '');
    let html = b.broj ? `<p class="muted">Danas je igralo ${b.broj} ${plural(b.broj, 'igrač', 'igrača', 'igrača')}.</p>` : '<p class="muted">Danas još nitko nije igrao.</p>';
    html += `<ol class="board-list">${(b.top || []).map((r, i) =>
      `<li class="${b.ja && r.ime === myName ? 'me' : ''}"><span class="rk">${i + 1}.</span><span>${esc(r.ime)}</span><b>${r.bodovi}</b><small>${time(r.ms)}</small></li>`).join('')}</ol>`;
    if (b.ja && b.ja.mjesto > (b.top || []).length) {
      html += `<ol class="board-list"><li class="me"><span class="rk">${b.ja.mjesto}.</span><span>${esc(myName)}</span><b>${b.ja.bodovi}</b><small>${time(b.ja.ms)}</small></li></ol>`;
    }
    if (!tokens[z.pid]) html += '<p class="muted">Tvoj rezultat nije na ljestvici: profil nije prijavljen na poslužitelju (prijavi se ponovno kad je veza dostupna).</p>';
    const mine = dailyLog(z.pid)[z.day] || {};
    if (b.odgovori && Object.keys(b.odgovori).length) {
      html += '<h3>Najčešći odgovori danas</h3><div class="common">' + z.d.categories.filter(k => b.odgovori[k]).map(k => {
        const my = ((mine.cells || {})[k] || {}).canonical;
        return `<div>${M.iconSvg(k)}${b.odgovori[k].map(o => `<span class="${o.rijec === my ? 'mine' : ''}">${esc(o.rijec)} <small>${o.broj}</small></span>`).join('')}</div>`;
      }).join('') + '</div>';
    }
    box.innerHTML = html;
  }

  $('go-daily').addEventListener('click', () => openDaily());
  $('dl-back').addEventListener('click', () => openMenu());
  $('dl-menu').addEventListener('click', () => openMenu());
  $('dl-go').addEventListener('click', () => startDaily());
  $('dl-stop').addEventListener('click', () => { if (!$('dl-stop').disabled) finishDaily(true); });
  $('dl-form').addEventListener('input', () => dailyCount());
  $('dl-form').addEventListener('submit', e => e.preventDefault());
  $('dl-form').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const inputs = [...$('dl-form').querySelectorAll('input')];
    const next = inputs[inputs.indexOf(e.target) + 1];
    if (next) next.focus(); else if (!$('dl-stop').disabled) finishDaily(true);
  });

  // ---------- Prijedlozi za rječnik ----------
  /** Riječi koje nema u rječniku, a igrači su ih prihvatili, idu na popis prijedloga. Vraća broj poslanih. */
  function sendSuggestions(rec) {
    if (!remote) return 0;
    let n = 0;
    for (const p of humans()) {
      const token = tokens[p.id];
      if (!token) continue;
      const seen = new Set();
      for (const r of rec.rounds || []) {
        for (const [k, cell] of Object.entries((r.cells && r.cells[p.id]) || {})) {
          if (!cell || cell.status !== 'unknown' || cell.verdict !== 'accepted' || !cell.text) continue;
          const key = k + '|' + cell.text.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          n++;
          remote.suggest(token, k, cell.text);
        }
      }
    }
    return n;
  }

  // ---------- Moj atlas ----------
  const AT = window.Atlas;
  const ATLAS_VIEWS = [['svijet', 'Svijet'], ['E', 'Europa'], ['A', 'Azija'], ['F', 'Afrika'], ['S', 'Sj. Amerika'], ['J', 'J. Amerika'], ['O', 'Oceanija']];
  // Drugi nazivi koji na karti boje istu državu (Engleska → Ujedinjeno Kraljevstvo).
  const ATLAS_SAME = { amerika: 'sjedinjeneamerickedrzave', engleska: 'ujedinjenokraljevstvo', skotska: 'ujedinjenokraljevstvo', wales: 'ujedinjenokraljevstvo' };
  let worldP = null;
  function loadWorld() {
    if (window.Svijet) return Promise.resolve(window.Svijet);
    if (!worldP) {
      worldP = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'js/svijet.js';
        s.onload = () => (window.Svijet ? resolve(window.Svijet) : reject(new Error('karta')));
        s.onerror = () => { worldP = null; s.remove(); reject(new Error('karta')); };
        document.head.appendChild(s);
      });
    }
    return worldP;
  }
  const groupOf = w => {
    const e = (index.drzava || new Map()).get(P.normalize(w));
    const g = e ? e.group : P.normalize(w);
    return ATLAS_SAME[g] || g;
  };
  /** Sve točno napisane države igrača: iz igara i iz slova dana. */
  function countryWords(pid) {
    const words = [];
    for (const g of store.gamesFor(pid)) {
      for (const r of g.rounds || []) {
        const c = r.cells && r.cells[pid] && r.cells[pid].drzava;
        if (c && (c.status === 'valid' || (c.status === 'unknown' && c.verdict === 'accepted'))) words.push(c.canonical || c.text);
      }
    }
    for (const d of Object.values(dailyLog(pid))) {
      const c = d && d.cells && d.cells.drzava;
      if (c && c.status === 'valid') words.push(c.canonical || c.text);
    }
    return words;
  }
  /** Broj različitih država iz rječnika (bez učitavanja karte), za pločicu u izborniku. */
  function countryCount(pid) {
    return new Set(countryWords(pid).filter(w => (index.drzava || new Map()).has(P.normalize(w))).map(groupOf)).size;
  }

  function openAtlas() {
    const me = S.me;
    if (!me) return openLogin(0);
    $('atlas-title').textContent = `Atlas: ${me.name}`;
    $('atlas-lead').textContent = 'Učitavam kartu…';
    $('atlas-map').innerHTML = '';
    $('atlas-info').innerHTML = '';
    $('atlas-conts').innerHTML = '';
    $('atlas-todo').innerHTML = '';
    show('s-atlas');
    loadWorld().then(world => {
      if ($('s-atlas').hidden) return;
      const codes = AT.codeIndex(world, w => ATLAS_SAME[P.normalize(w)] || P.normalize(w));
      const done = AT.written(countryWords(me.id), groupOf, codes);
      const byCode = Object.fromEntries(world.COUNTRIES.map(c => [c.code, c]));
      S.atlas = { world, done, byCode, view: S.atlas && S.atlas.view || 'svijet', pid: me.id };
      const pr = AT.progress(world, done);
      $('atlas-lead').textContent = pr.done
        ? `Na karti je ${pr.done} od ${pr.total} ${plural(pr.total, 'države', 'država', 'država')}. Svaka država koju točno napišeš u igri ili u slovu dana oboji se zeleno.`
        : `Karta je još siva. Svaka država koju točno napišeš u igri ili u slovu dana oboji se zeleno – ima ih ${pr.total}.`;
      S.atlas.map = AT.render($('atlas-map'), world, { done, view: S.atlas.view, onPick: code => atlasInfo(code) });
      seg('atlas-views', ATLAS_VIEWS, S.atlas.view, v => { S.atlas.view = v; S.atlas.map.setView(v === 'svijet' ? null : v); atlasTodo(); });
      $('atlas-conts').innerHTML = Object.entries(world.CONTINENTS).map(([k, label]) => {
        const b = pr.by[k];
        return `<button type="button" class="ac" data-v="${k}"><span>${esc(label)}</span><b>${b.done}/${b.total}</b>` +
          `<span class="meter"><i style="width:${Math.round(b.done / b.total * 100)}%"></i></span></button>`;
      }).join('');
      atlasTodo();
    }).catch(() => {
      $('atlas-lead').textContent = 'Karta se nije učitala. Provjeri vezu i pokušaj ponovno.';
    });
  }

  /** Neotkrivene države u trenutnom pogledu: do 12 nasumičnih, prednost onima sa zanimljivošću. */
  function atlasTodo() {
    const a = S.atlas;
    const pool = a.world.COUNTRIES.filter(c => !a.done[c.code] && (a.view === 'svijet' || c.cont === a.view));
    const withFact = U.shuffle(pool.filter(c => factText('drzava', c.name)));
    const rest = U.shuffle(pool.filter(c => !factText('drzava', c.name)));
    const pick = withFact.concat(rest).slice(0, 12).sort((x, y) => x.name.localeCompare(y.name, 'hr'));
    $('atlas-todo-h').textContent = pool.length ? `Još neotkrivene (${pool.length})` : 'Sve države ovdje su otkrivene!';
    $('atlas-todo-lead').hidden = !pool.length;
    $('atlas-todo').innerHTML = pick.map(c => `<button type="button" class="wchip" data-c="${c.code}">${esc(c.name)}</button>`).join('');
  }

  function atlasInfo(code) {
    const a = S.atlas, c = a.byCode[code];
    if (!c) return;
    const n = a.done[code] || 0;
    const fact = factText('drzava', c.name);
    if (fact) markSeen([a.pid], ['drzava|' + c.name]);
    $('atlas-info').innerHTML = `<div class="fact-card${n ? ' on' : ''}"><b>${esc(c.name)}</b>` +
      `<small>${esc(a.world.CONTINENTS[c.cont])} · ${n ? `napisano ${n}×` : `još nije napisano – počinje slovom ${esc(P.firstLetter(c.name))}`}</small>` +
      (fact ? `<p>${esc(fact)}</p>` : '') + '</div>';
    sfx(n ? 'found' : 'reveal');
  }

  $('go-atlas').addEventListener('click', () => openAtlas());
  $('atlas-back').addEventListener('click', () => openMenu());
  $('atlas-todo').addEventListener('click', e => {
    const b = e.target.closest('[data-c]');
    if (!b || !S.atlas) return;
    S.atlas.map.select(b.dataset.c);
    atlasInfo(b.dataset.c);
    $('atlas-map').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  });
  $('atlas-conts').addEventListener('click', e => {
    const b = e.target.closest('[data-v]');
    if (!b || !S.atlas) return;
    S.atlas.view = b.dataset.v;
    S.atlas.map.setView(b.dataset.v);
    $('atlas-views').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === b.dataset.v)));
    atlasTodo();
    $('atlas-map').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  });

  /** Pločice u izborniku: koliko pitanja čeka i najslabija kategorija. */
  function renderTiles() {
    const me = S.me;
    if (!me) return;
    const due = dueFor(me.id).length;
    $('quiz-badge').hidden = !due;
    $('quiz-badge').textContent = due > 99 ? '99+' : String(due);
    $('quiz-tile-text').textContent = due ? `${due} ${plural(due, 'pitanje čeka', 'pitanja čekaju', 'pitanja čeka')} ponavljanje` : 'Pitanja iz zanimljivosti';
    const st = ST.computeStats(me.id, store.gamesFor(me.id));
    $('practice-tile-text').textContent = st.worstCategory && CAT[st.worstCategory]
      ? `Najslabija kategorija: ${CAT[st.worstCategory].label}` : 'Jedna kategorija, 8 slova';
    const d = dailyToday();
    const today = d && dailyLog(me.id)[d.day];
    const streak = dailyStreakNow(me.id);
    $('go-daily').classList.toggle('hot', !(today && (today.done || today.started)));
    $('daily-tile-text').textContent = today && today.done
      ? `Danas: ${today.points != null ? today.points + ' ' + plural(today.points, 'bod', 'boda', 'bodova') : 'odigrano'}${streak ? ` · niz ${streak} ${plural(streak, 'dan', 'dana', 'dana')}` : ''}`
      : streak ? `Niz: ${streak} ${plural(streak, 'dan', 'dana', 'dana')} zaredom – nastavi ga` : 'Isto slovo za sve, jedan pokušaj';
    const ach = A.compute(me.id, store.gamesFor(me.id), achExtra(me.id));
    const nc = countryCount(me.id);
    $('atlas-tile-text').textContent = nc ? `${nc} ${plural(nc, 'država', 'države', 'država')} na karti svijeta` : 'Tvoje države na karti svijeta';
    $('ach-tile-text').textContent = `${ach.filter(a => a.done).length} od ${ach.length} · otok ${islandOf(me.id).total}\u00a0★`;
  }

  // ---------- Prekid igre ----------
  function armQuit(btn) {
    let label = btn.textContent;
    let armed = null;
    btn.addEventListener('click', () => {
      if (armed) {
        clearTimeout(armed);
        armed = null;
        btn.textContent = label;
        stopTimer();
        if (S.net) { leaveOnline(); openOnline(); } else openMenu();
        return;
      }
      label = btn.textContent;
      btn.textContent = S.net ? 'Sigurno? Dodirni ponovno – izlaziš iz sobe' : 'Sigurno? Dodirni ponovno – igra se neće spremiti';
      armed = setTimeout(() => { armed = null; btn.textContent = label; }, 3500);
    });
  }
  armQuit($('quit-round'));
  armQuit($('quit-review'));

  openLogin(0);
}
