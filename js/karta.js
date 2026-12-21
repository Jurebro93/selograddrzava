/*
 * Imaginarna karta: otok na kojem je svaka kategorija jedno mjesto.
 * SVG crta teren i znamenitosti; HTML sloj iznad nosi figurice igrača,
 * kvačice "pronađeno", oblačiće i kućice igrača, da se sve glatko animira.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Karta = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 1000, H = 660;
  const HUB = { x: 500, y: 392 };

  // Položaj svakog mjesta (središte ikone) u koordinatama karte.
  const PLACES = {
    planina: { x: 215, y: 138 }, zivotinja: { x: 410, y: 128 }, boja: { x: 600, y: 122 }, drzava: { x: 795, y: 148 },
    tijelo: { x: 118, y: 285 }, rijeka: { x: 305, y: 282 }, hrana: { x: 500, y: 242 }, grad: { x: 690, y: 272 }, sport: { x: 875, y: 298 },
    selo: { x: 160, y: 432 }, biljka: { x: 345, y: 428 }, zanimanje: { x: 668, y: 428 }, stvar: { x: 862, y: 452 },
    prezime: { x: 292, y: 556 }, musko: { x: 432, y: 545 }, zensko: { x: 578, y: 545 }, auto: { x: 742, y: 556 }
  };

  // Rezervna mjesta za kućice igrača (ako na karti nema dovoljno slobodnog prostora).
  const HOMES = [
    { x: 236, y: 222 }, { x: 590, y: 338 }, { x: 418, y: 336 }, { x: 784, y: 372 },
    { x: 690, y: 200 }, { x: 150, y: 532 }, { x: 236, y: 362 }, { x: 860, y: 380 }
  ];

  // Grubi obris otoka (nešto uži od nacrtanog) da kućice ne završe u moru.
  const LAND = [[160, 140], [420, 105], [730, 100], [920, 215], [930, 450], [765, 585], [475, 595], [185, 560], [100, 375]];
  function onLand(x, y) {
    let inside = false;
    for (let i = 0, j = LAND.length - 1; i < LAND.length; j = i++) {
      const [xi, yi] = LAND[i], [xj, yj] = LAND[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const homeBox = (x, y) => [x - 58, y - 78, x + 58, y + 2];

  /**
   * Mjesta za kućice koja ne prekrivaju prikazane znamenitosti, natpise,
   * kružiće ni figurice; što dalje jedno od drugog.
   */
  function homeSpots(cats, n) {
    const taken = [[450, 330, 550, 425]];
    cats.forEach(k => {
      const p = PLACES[k];
      if (!p) return;
      taken.push([p.x - 46, p.y - 50, p.x + 46, p.y + 42], [p.x - 78, p.y + 46, p.x + 78, p.y + 82],
        [p.x + 42, p.y - 12, p.x + 72, p.y + 52], [p.x - 70, p.y - 82, p.x + 70, p.y - 30]);
    });
    const free = [];
    for (let x = 150; x <= 860; x += 10) {
      for (let y = 180; y <= 600; y += 10) {
        const b = homeBox(x, y);
        if (onLand(x - 40, y) && onLand(x + 40, y) && onLand(x - 30, y - 70) && onLand(x + 30, y - 70) &&
          !taken.some(r => overlaps(r, b))) free.push({ x, y });
      }
    }
    const out = [];
    while (out.length < n) {
      let best = null, bestD = -Infinity;
      for (const f of free) {
        if (out.some(o => overlaps(homeBox(o.x, o.y), homeBox(f.x, f.y)))) continue;
        const d = out.length ? Math.min(...out.map(o => Math.hypot(o.x - f.x, o.y - f.y))) : -Math.hypot(f.x - HUB.x, f.y - HUB.y);
        if (d > bestD) { bestD = d; best = f; }
      }
      if (!best) break;
      out.push(best);
    }
    for (let i = 0; out.length < n; i++) out.push(HOMES[i % HOMES.length]);
    return out;
  }

  const INK = '#1b2140';

  // Ikone u okviru 100×100; klasa "o" dobiva tamni obrub.
  const petals = Array.from({ length: 10 }, (_, i) =>
    `<ellipse class="o" rx="7" ry="13" transform="translate(50 36) rotate(${i * 36}) translate(0 -16)" fill="#ffc928"/>`).join('');

  const ICONS = {
    grad: `<rect class="o" x="12" y="40" width="26" height="50" rx="2" fill="#8fb4ff"/><rect class="o" x="38" y="14" width="26" height="76" rx="2" fill="#5b86f2"/><rect class="o" x="64" y="48" width="24" height="42" rx="2" fill="#b7cdfc"/><g fill="#fff"><rect x="18" y="48" width="5" height="7"/><rect x="27" y="48" width="5" height="7"/><rect x="18" y="62" width="5" height="7"/><rect x="27" y="62" width="5" height="7"/><rect x="44" y="24" width="6" height="7"/><rect x="53" y="24" width="6" height="7"/><rect x="44" y="38" width="6" height="7"/><rect x="53" y="38" width="6" height="7"/><rect x="44" y="52" width="6" height="7"/><rect x="53" y="52" width="6" height="7"/><rect x="70" y="56" width="5" height="7"/><rect x="78" y="56" width="5" height="7"/></g>`,
    drzava: `<path class="o" d="M50 42V8" fill="none"/><path class="o" d="M50 9h26l-7 7 7 7H50z" fill="#e5332a"/><path class="o" d="M14 90V42h10v8h9v-8h10v8h14v-8h10v8h9v-8h10v48z" fill="#efe2c9"/><path class="o" d="M40 90V68a10 10 0 0 1 20 0v22z" fill="#7a5a3c"/>`,
    selo: `<path class="o" d="M10 90V60h32v30z" fill="#fff4dc"/><path class="o" d="M5 62 26 42l21 20z" fill="#e2553f"/><path class="o" d="M44 90V64h28v26z" fill="#fff4dc"/><path class="o" d="M40 66 58 48l18 18z" fill="#e2553f"/><path class="o" d="M76 90V42h14v48z" fill="#ffffff"/><path class="o" d="M74 44 83 20l9 24z" fill="#6b7fa8"/><rect x="21" y="74" width="9" height="16" fill="#8a5a36"/><rect x="54" y="76" width="8" height="14" fill="#8a5a36"/>`,
    rijeka: `<path d="M2 72q12-8 24 0t24 0 24 0 24 0V96H2z" fill="#4fb0ee"/><path d="M14 84q6-5 12 0M56 86q6-5 12 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><path class="o" d="M4 74Q50 22 96 74H84Q50 40 16 74z" fill="#b07a4a"/><path class="o" d="M10 56H90" fill="none"/>`,
    planina: `<path class="o" d="M2 90 36 30l34 60z" fill="#9aa3b5"/><path class="o" d="M34 90 64 16l34 74z" fill="#7d879c"/><path d="M55 38 64 17l9 21-6-4-4 6-4-6z" fill="#fff"/><path d="M28 45 36 31l8 14-5-3-3 4-3-4z" fill="#fff"/>`,
    zivotinja: `<path class="o" d="M12 18 34 38h32l22-20-2 34Q50 100 14 52z" fill="#f08a3c"/><path d="M28 58Q50 88 72 58 50 68 28 58z" fill="#fff"/><circle cx="37" cy="50" r="4.5" fill="${INK}"/><circle cx="63" cy="50" r="4.5" fill="${INK}"/><circle cx="50" cy="72" r="5" fill="${INK}"/>`,
    biljka: `<path d="M50 56v38" stroke="#3f8f4c" stroke-width="6"/><path class="o" d="M50 82Q34 66 20 74q14 16 30 8z" fill="#5bb04f"/><path class="o" d="M50 74q16-16 30-8-14 16-30 8z" fill="#5bb04f"/>${petals}<circle class="o" cx="50" cy="36" r="11" fill="#7a4a24"/>`,
    stvar: `<path class="o" d="M12 50h76v40H12z" fill="#b5713a"/><path class="o" d="M12 50q0-26 38-26t38 26z" fill="#c98446"/><path d="M32 26v64M68 26v64" stroke="#7a4a24" stroke-width="5"/><rect class="o" x="42" y="42" width="16" height="18" rx="3" fill="#ffd23f"/>`,
    musko: `<path class="o" d="M18 94q0-30 32-30t32 30z" fill="#3b82f6"/><circle class="o" cx="50" cy="40" r="20" fill="#f6c9a3"/><path class="o" d="M30 38q1-22 20-21 19-1 20 21-10-10-20-6-10-4-20 6z" fill="#5a3a22"/>`,
    zensko: `<path class="o" d="M25 72q-5-32 5-44 20-20 40 0 10 12 5 44z" fill="#c2662d"/><path class="o" d="M18 94q0-30 32-30t32 30z" fill="#ef4f86"/><circle class="o" cx="50" cy="43" r="19" fill="#f6c9a3"/><path class="o" d="M31 41q3-19 19-18 16-1 19 18-11-10-19-7-8-3-19 7z" fill="#c2662d"/>`,
    prezime: `<path d="M48 60v36" stroke="#7a5a3c" stroke-width="8"/><path class="o" d="M14 64V38q0-16 16-16h40q16 0 16 16v26z" fill="#4f7df0"/><path class="o" d="M30 22q16 0 16 16v26" fill="none"/><path class="o" d="M72 34V8h16v12H76" fill="#e5332a"/><rect x="54" y="42" width="24" height="7" rx="2" fill="#fff"/>`,
    hrana: `<path d="M34 36q-7-9 0-17t0-17M50 36q-7-9 0-17t0-17M66 36q-7-9 0-17t0-17" stroke="#9fb3d1" stroke-width="4" fill="none" stroke-linecap="round"/><path class="o" d="M16 48h68v22q0 20-20 20H36q-20 0-20-20z" fill="#e5332a"/><path class="o" d="M8 48h84M6 56h10M84 56h10" fill="none"/>`,
    zanimanje: `<path class="o" d="M16 68q0-38 34-38t34 38z" fill="#ffc928"/><path class="o" d="M44 30h12v38H44z" fill="#ffe07a"/><path class="o" d="M6 68h88v11H6z" fill="#f2a900"/>`,
    sport: `<circle class="o" cx="50" cy="52" r="36" fill="#fff"/><path class="o" d="M50 37l14 10-5 16H41l-5-16z" fill="${INK}"/><path class="o" d="M50 37V17M64 47l18-6M59 63l9 16M41 63l-9 16M36 47l-18-6" fill="none"/>`,
    boja: `<path d="M8 82a42 42 0 0 1 84 0" stroke="#e5332a" stroke-width="10" fill="none"/><path d="M18 82a32 32 0 0 1 64 0" stroke="#ffb020" stroke-width="10" fill="none"/><path d="M28 82a22 22 0 0 1 44 0" stroke="#3fb950" stroke-width="10" fill="none"/><path d="M38 82a12 12 0 0 1 24 0" stroke="#3b82f6" stroke-width="10" fill="none"/><circle class="o" cx="12" cy="84" r="10" fill="#fff"/><circle class="o" cx="88" cy="84" r="10" fill="#fff"/>`,
    tijelo: `<path class="o" d="M50 88C16 66 8 44 17 29s28-12 33 3c5-15 24-18 33-3s1 37-33 59z" fill="#ff5a6e"/><path d="M27 34q4-7 11-5" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    auto: `<path class="o" d="M6 72V58q0-7 8-7l13-17q4-5 12-5h24q7 0 11 6l10 16q10 0 10 9v12z" fill="#e5332a"/><path class="o" d="M31 50l8-12h11v12zM56 50V38h9l8 12z" fill="#cfe6ff"/><circle class="o" cx="27" cy="73" r="10" fill="${INK}"/><circle class="o" cx="73" cy="73" r="10" fill="${INK}"/>`
  };

  const HUB_ICON = `<ellipse class="o" cx="50" cy="86" rx="42" ry="12" fill="#f0d79a"/><path d="M50 86V34" stroke="#7a5a3c" stroke-width="7"/><path class="o" d="M36 6h28l14 14v26L64 60H36L22 46V20z" fill="#e5332a"/><text x="50" y="39" text-anchor="middle" font-size="15" font-weight="900" fill="#fff" font-family="Nunito, sans-serif">START</text>`;

  function icon(key) { return ICONS[key] || ''; }
  function iconSvg(key, cls) {
    return `<svg class="${cls || 'ic'}" viewBox="0 0 100 100" aria-hidden="true">${icon(key)}</svg>`;
  }

  // Stabilni pseudoslučajni brojevi: karta izgleda isto pri svakom crtanju.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash(text) {
    let h = 2166136261;
    for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  const ISLAND = 'M140 120C210 60 330 55 420 80C510 40 650 45 730 75C830 55 935 105 945 205C975 290 945 370 955 450C965 545 870 615 770 610C665 630 565 600 475 620C370 640 255 625 175 585C90 545 55 460 72 375C45 290 65 190 140 120Z';
  const ISLET = 'M880 610c10-22 52-26 70-10 16 14 4 36-22 40-28 4-56-8-48-30z';
  const RIVER = 'M250 162C285 215 300 245 305 282C312 335 255 362 248 422C242 482 228 540 208 612';
  const TREES = [[352, 182], [462, 182], [478, 100], [346, 92], [560, 196], [92, 372], [112, 478], [222, 506], [612, 410], [806, 236], [926, 372], [520, 470], [760, 470], [420, 610], [640, 610], [185, 300], [910, 520], [380, 360]];
  const FIELDS = [[394, 486, -12], [616, 478, 8], [772, 428, -6]];
  const MOUNTS = [[118, 190, 34], [322, 106, 30], [276, 186, 26]];

  function terrain() {
    const r = rng(7);
    const waves = Array.from({ length: 34 }, () => {
      const x = Math.round(r() * W), y = Math.round(r() * H);
      return `<path class="m-wave" d="M${x} ${y}q8-7 16 0t16 0"/>`;
    }).join('');
    const trees = TREES.map(([x, y]) =>
      `<g class="m-tree-g"><path class="m-trunk" d="M${x} ${y + 6}v12"/><circle class="m-tree" cx="${x}" cy="${y}" r="15"/><circle class="m-tree2" cx="${x - 5}" cy="${y - 5}" r="6"/></g>`).join('');
    const fields = FIELDS.map(([x, y, a]) =>
      `<g transform="rotate(${a} ${x} ${y})"><rect class="m-field" x="${x - 34}" y="${y - 18}" width="68" height="36" rx="5"/>` +
      `<path class="m-field-line" d="M${x - 26} ${y - 18}v36M${x - 13} ${y - 18}v36M${x} ${y - 18}v36M${x + 13} ${y - 18}v36M${x + 26} ${y - 18}v36"/></g>`).join('');
    const mounts = MOUNTS.map(([x, y, s]) =>
      `<path class="m-mount" d="M${x - s} ${y + s * .7}L${x} ${y - s * .8}L${x + s} ${y + s * .7}Z"/><path class="m-snow" d="M${x - s * .3} ${y - s * .3}L${x} ${y - s * .8}L${x + s * .3} ${y - s * .3}Z"/>`).join('');
    const compass = `<g transform="translate(940 62)" class="m-compass"><circle r="34"/><path d="M0-30L8 0 0 30-8 0z"/><path class="m-compass-n" d="M0-30L8 0H-8z"/><text y="-38" text-anchor="middle">S</text></g>`;
    const boat = `<g transform="translate(70 600)" class="m-boat"><path d="M-30 0h60l-10 14h-40z"/><path class="m-sail" d="M0-2V-46L26-6z"/></g>`;
    return `<rect class="m-sea" width="${W}" height="${H}"/>${waves}` +
      `<path class="m-sand" d="${ISLAND}"/><path class="m-land" d="${ISLAND}"/><path class="m-shore" d="${ISLAND}"/>` +
      `<path class="m-sand" d="${ISLET}" style="stroke-width:14"/><path class="m-land" d="${ISLET}"/><path class="m-shore" d="${ISLET}"/>` +
      `${fields}<path class="m-river" d="${RIVER}"/>${mounts}${trees}${compass}${boat}`;
  }

  function roads(cats) {
    return cats.map((k, i) => {
      const p = PLACES[k];
      if (!p) return '';
      const mx = (HUB.x + p.x) / 2, my = (HUB.y + p.y) / 2;
      const dx = p.x - HUB.x, dy = p.y - HUB.y;
      const s = (i % 2 ? 1 : -1) * 0.18;
      return `<path class="m-road" d="M${HUB.x} ${HUB.y + 30}Q${Math.round(mx - dy * s)} ${Math.round(my + dx * s)} ${p.x} ${p.y + 30}"/>`;
    }).join('');
  }

  // Otok raste: razina mjesta (0–3) prema broju različitih riječi u toj kategoriji.
  function growth(p, level) {
    if (!level) return '';
    const gold = level >= 3 ? `<circle class="m-gold" cx="${p.x}" cy="${p.y}" r="58"/>` : '';
    const flag = level >= 2
      ? `<g class="m-flag"><path d="M${p.x + 34} ${p.y - 30}V${p.y - 76}" stroke-width="4"/><path d="M${p.x + 36} ${p.y - 76}l26 9-26 9z"/></g>` : '';
    const stars = `<text class="m-stars" x="${p.x}" y="${p.y - 58}">${'★'.repeat(level)}</text>`;
    return { back: gold, front: flag + stars };
  }

  function landmarks(cats, labels, levels) {
    const hub = `<g class="ic" transform="translate(${HUB.x - 38} ${HUB.y - 52}) scale(.76)">${HUB_ICON}</g>`;
    return hub + cats.map(k => {
      const p = PLACES[k];
      if (!p) return '';
      const gr = growth(p, levels && levels[k]) || { back: '', front: '' };
      return `<g class="m-place" data-k="${k}"><circle class="m-focus" cx="${p.x}" cy="${p.y}" r="62"/>${gr.back}` +
        `<g class="ic" transform="translate(${p.x - 44} ${p.y - 48}) scale(.88)">${icon(k)}</g>${gr.front}` +
        `<text class="m-label" x="${p.x}" y="${p.y + 72}">${escapeHtml(labels[k] || k)}</text></g>`;
    }).join('');
  }

  const pct = (v, total) => (v / total * 100).toFixed(2) + '%';
  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /**
   * Crta kartu u host element.
   * opts: { categories, labels, players: [{id, name, color}], homes: [{key, name}], onHome(key), levels: {kategorija: 0–3} }
   */
  function create(host, opts) {
    const cats = (opts.categories || []).filter(k => PLACES[k]);
    const players = opts.players || [];
    const labels = opts.labels || {};
    host.innerHTML = `<div class="map"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Karta otoka s mjestima za svaku kategoriju">` +
      `${terrain()}${roads(cats)}${landmarks(cats, labels, opts.levels)}</svg><div class="map-layer"></div></div>`;
    const map = host.firstElementChild;
    const layer = map.querySelector('.map-layer');
    const pos = {};

    // Kružići "pronađeno" uz svako mjesto, po jedan za svakog igrača (u dva stupca kad ih je više od 3).
    if (players.length) {
      const many = players.length > 3;
      layer.innerHTML += cats.map(k => {
        const p = PLACES[k];
        return `<div class="m-slot${many ? ' many' : ''}" data-k="${k}" style="left:${pct(p.x + (many ? 66 : 56), W)};top:${pct(p.y + 6, H)}">` +
          players.map(pl => `<i class="m-dot" data-p="${escapeHtml(pl.id)}" style="--pc:${pl.color}"></i>`).join('') + '</div>';
      }).join('');
    }

    // Figurice igrača kreću sa starta.
    const pawns = {};
    (opts.pawns === false ? [] : players).forEach((pl, i) => {
      const el = document.createElement('div');
      el.className = 'pawn';
      el.style.setProperty('--pc', pl.color);
      el.innerHTML = `<i><b>${escapeHtml(initial(pl.name))}</b></i>`;
      el.title = pl.name;
      layer.appendChild(el);
      pawns[pl.id] = { el, i };
      pos[pl.id] = 'hub';
    });
    layout(null, true);

    // Kućice igrača (ekran prijave).
    const homes = opts.homes || [];
    const spots = homes.length ? homeSpots(cats, homes.length) : [];
    homes.forEach((u, i) => {
      const spot = spots[i];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'm-home';
      b.style.left = pct(spot.x, W);
      b.style.top = pct(spot.y, H);
      b.innerHTML = `<span class="m-home-pin"><b>${escapeHtml(initial(u.name))}</b></span><span class="m-home-name">${escapeHtml(u.name)}</span>`;
      b.setAttribute('aria-label', `Prijavi se kao ${u.name}`);
      b.addEventListener('click', () => opts.onHome && opts.onHome(u.key));
      layer.appendChild(b);
    });

    /**
     * Raspoređuje figurice: one koje stoje na istom mjestu stanu jedna do druge
     * (lijevo i desno od ikone, a kad ih je više, u redu iznad nje).
     */
    function layout(moved, instant) {
      const groups = {};
      Object.keys(pawns).forEach(pid => { (groups[pos[pid]] = groups[pos[pid]] || []).push(pid); });
      Object.entries(groups).forEach(([where, ids]) => {
        const p = where === 'hub' ? HUB : PLACES[where];
        if (!p) return;
        ids.sort((a, b) => pawns[a].i - pawns[b].i);
        const k = ids.length;
        const step = where === 'hub' ? (k <= 2 ? 60 : Math.min(36, 120 / (k - 1))) : (k === 2 ? 92 : k === 3 ? 46 : 100 / (k - 1));
        ids.forEach((pid, j) => {
          const pw = pawns[pid];
          // Jedna figurica stoji lijevo od ikone (desno su kružići).
          const x = p.x + (k === 1 ? (where === 'hub' ? -30 : -46) : (j - (k - 1) / 2) * step);
          const y = p.y - (where === 'hub' ? 40 : 34);
          const left = pct(x, W), top = pct(y, H);
          if (pw.el.style.left === left && pw.el.style.top === top) return;
          if (instant) pw.el.style.transition = 'none';
          pw.el.style.left = left;
          pw.el.style.top = top;
          if (instant) { void pw.el.offsetWidth; pw.el.style.transition = ''; }
          else if (pid === moved) {
            pw.el.classList.remove('hop');
            void pw.el.offsetWidth;
            pw.el.classList.add('hop');
          }
        });
      });
    }

    function place(pid, where, instant) {
      if (!pawns[pid]) return;
      if (where !== 'hub' && !PLACES[where]) return;
      pos[pid] = where;
      layout(pid, instant);
    }

    function dot(pid, cat) {
      return layer.querySelector(`.m-slot[data-k="${cat}"] .m-dot[data-p="${cssEscape(pid)}"]`);
    }

    return {
      el: map,
      /** Igrač je pronašao (ili obrisao) riječ za kategoriju. */
      found(pid, cat, on) {
        const d = dot(pid, cat);
        if (d) d.classList.toggle('on', on !== false);
        if (on !== false) place(pid, cat);
        else if (pos[pid] === cat) place(pid, 'hub');
      },
      moveTo: place,
      bubble(cat, text, color) {
        const p = cat === 'hub' ? HUB : PLACES[cat];
        if (!p) return;
        const b = document.createElement('div');
        b.className = 'bubble';
        b.style.left = pct(p.x, W);
        b.style.top = pct(p.y - 58, H);
        b.style.setProperty('--pc', color || INK);
        b.textContent = text;
        layer.appendChild(b);
        setTimeout(() => b.remove(), 1900);
      },
      focus(cat) {
        map.querySelectorAll('.m-place').forEach(g => g.classList.toggle('focus', g.dataset.k === cat));
      },
      /** Bodovi na karti: points[pid][cat] = broj. */
      results(points) {
        layer.querySelectorAll('.m-dot').forEach(d => {
          const cat = d.parentElement.dataset.k;
          const v = points[d.dataset.p] ? points[d.dataset.p][cat] : 0;
          d.className = 'm-dot res p' + (v || 0);
          d.textContent = v || 0;
        });
      }
    };
  }

  function initial(name) {
    const n = String(name || '?').trim();
    const two = n.slice(0, 2).toLowerCase();
    if (two === 'dž' || two === 'lj' || two === 'nj') return n.charAt(0).toUpperCase() + n.charAt(1).toLowerCase();
    return n.charAt(0).toUpperCase();
  }

  function cssEscape(s) {
    return typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&');
  }

  return { W, H, HUB, PLACES, HOMES, ICONS, create, iconSvg, hash, homeSpots };
});
