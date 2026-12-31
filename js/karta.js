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
  const HUB = { x: 500, y: 386 };

  // Položaj svakog mjesta (središte ikone) u koordinatama karte.
  const PLACES = {
    planina: { x: 226, y: 150 }, zivotinja: { x: 414, y: 141 }, boja: { x: 596, y: 136 }, drzava: { x: 783, y: 159 },
    tijelo: { x: 133, y: 288 }, rijeka: { x: 305, y: 281 }, hrana: { x: 500, y: 252 }, grad: { x: 682, y: 276 }, sport: { x: 858, y: 298 },
    selo: { x: 174, y: 431 }, biljka: { x: 351, y: 427 }, zanimanje: { x: 661, y: 427 }, stvar: { x: 846, y: 449 },
    prezime: { x: 302, y: 540 }, musko: { x: 434, y: 532 }, zensko: { x: 574, y: 532 }, auto: { x: 726, y: 540 }
  };

  // Rezervna mjesta za kućice igrača (ako na karti nema dovoljno slobodnog prostora).
  const HOMES = [
    { x: 236, y: 222 }, { x: 590, y: 338 }, { x: 418, y: 336 }, { x: 784, y: 372 },
    { x: 690, y: 200 }, { x: 150, y: 532 }, { x: 236, y: 362 }, { x: 860, y: 380 }
  ];

  // Kućice igrača moraju stajati na kopnu (provjera na pravoj obali otoka).
  function onLand(x, y) {
    return buildTerrain().land(x, y) > 26;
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
    boja: `<path d="M8 82a42 42 0 0 1 84 0" stroke="#e5332a" stroke-width="10" fill="none"/><path d="M18 82a32 32 0 0 1 64 0" stroke="#ffb020" stroke-width="10" fill="none"/><path d="M28 82a22 22 0 0 1 44 0" stroke="#3fb950" stroke-width="10" fill="none"/><path d="M38 82a12 12 0 0 1 24 0" stroke="#3b82f6" stroke-width="10" fill="none"/><path class="o" d="M-2 92a6 6 0 0 1 2-11 8 8 0 0 1 12-5 7 7 0 0 1 12 4 6 6 0 0 1 2 12z" fill="#fff"/><path class="o" d="M74 92a6 6 0 0 1 2-11 8 8 0 0 1 12-5 7 7 0 0 1 12 4 6 6 0 0 1 2 12z" fill="#fff"/>`,
    tijelo: `<path class="o" d="M50 88C16 66 8 44 17 29s28-12 33 3c5-15 24-18 33-3s1 37-33 59z" fill="#ff5a6e"/><path d="M27 34q4-7 11-5" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    auto: `<path class="o" d="M6 72V58q0-7 8-7l13-17q4-5 12-5h24q7 0 11 6l10 16q10 0 10 9v12z" fill="#e5332a"/><path class="o" d="M31 50l8-12h11v12zM56 50V38h9l8 12z" fill="#cfe6ff"/><circle class="o" cx="27" cy="73" r="10" fill="${INK}"/><circle class="o" cx="73" cy="73" r="10" fill="${INK}"/>`
  };

  // Na karti most stoji na pravoj rijeci: kameni luk bez vlastite vode.
  const MAP_ICONS = {
    rijeka: `<path d="M8 74V60h14v14z" fill="#b8a27a"/><path d="M78 74V60h14v14z" fill="#b8a27a"/>` +
      `<path class="o" d="M4 76V56Q50 30 96 56v20H82v-6Q50 40 18 70v6z" fill="#e3d3ad"/>` +
      `<path d="M18 70Q50 40 82 70v-5Q50 34 18 65z" fill="#b59e74"/>` +
      `<path class="o" d="M2 52Q50 24 98 52" fill="none"/>` +
      `<path d="M30 46v-5M42 41v-5M58 41v-5M70 46v-5" stroke="#1b2140" stroke-width="3" stroke-linecap="round"/>` +
      `<path class="o" d="M2 46Q50 18 98 46" fill="none"/>`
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

  /* ---------- Teren: jadranski otok ----------
   * Sve se računa jednom (stabilni slučajni brojevi) i sprema; svaka karta
   * zatim samo bira koja stabla i staze crta za odabrane kategorije.
   * Svjetlo pada odozgo slijeva: svijetle strane lijevo, sjene dolje desno. */
  const f1 = v => Math.round(v * 10) / 10;

  // Midpoint displacement: prirodno nazubljena obala od grubog obrisa.
  function fractal(pts, seed, iterations, rough, closed = true) {
    const r = rng(seed);
    let p = pts.map(q => q.slice());
    let amp = rough;
    for (let it = 0; it < iterations; it++) {
      const out = [];
      const n = closed ? p.length : p.length - 1;
      for (let i = 0; i < n; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        out.push(a);
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        const off = (r() * 2 - 1) * amp * Math.min(1, len / 50);
        out.push([(a[0] + b[0]) / 2 - dy / len * off, (a[1] + b[1]) / 2 + dx / len * off]);
      }
      if (!closed) out.push(p[p.length - 1]);
      p = out;
      amp *= 0.56;
    }
    return p;
  }

  // Catmull-Rom → kubni Bézier.
  function smooth(p, closed = true) {
    const n = p.length;
    let d = `M${f1(p[0][0])} ${f1(p[0][1])}`;
    const at = i => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = at(i - 1), q1 = at(i), q2 = at(i + 1), p3 = at(i + 2);
      d += `C${f1(q1[0] + (q2[0] - p0[0]) / 6)} ${f1(q1[1] + (q2[1] - p0[1]) / 6)} ` +
        `${f1(q2[0] - (p3[0] - q1[0]) / 6)} ${f1(q2[1] - (p3[1] - q1[1]) / 6)} ${f1(q2[0])} ${f1(q2[1])}`;
    }
    return closed ? d + 'Z' : d;
  }

  // Točke uzduž glatke krivulje (za rijeku i staze).
  function spline(pts, step) {
    const out = [];
    const n = pts.length;
    const at = i => pts[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n - 1; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const k = Math.max(2, Math.ceil(len / step));
      for (let j = 0; j < k; j++) {
        const t = j / k, t2 = t * t, t3 = t2 * t;
        const c = (a, b, c2, d) => 0.5 * ((2 * b) + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3);
        out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push(pts[n - 1].slice());
    return out;
  }

  function inPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  function distPts(x, y, pts) {
    let m = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i][0] - x, dy = pts[i][1] - y, d = dx * dx + dy * dy;
      if (d < m) m = d;
    }
    return Math.sqrt(m);
  }

  // Polje udaljenosti od obale na mreži (računa se jednom); upiti su zatim trenutačni.
  // Pozitivno na kopnu, negativno u moru.
  function field(poly, step) {
    const cols = Math.ceil(W / step) + 1, rows = Math.ceil(H / step) + 1;
    const d = new Float32Array(cols * rows);
    const sparse = poly.filter((_, i) => i % 3 === 0);
    for (let r = 0; r < rows; r++) {
      const y = r * step;
      // presjeci reda s obalom: unutra je između parova presjeka
      const xs = [];
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a[1] > y) !== (b[1] > y)) xs.push((b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]);
      }
      xs.sort((p, q) => p - q);
      for (let c = 0; c < cols; c++) {
        const x = c * step;
        let k = 0;
        while (k < xs.length && xs[k] <= x) k++;
        const dist = distPts(x, y, sparse);
        d[r * cols + c] = k % 2 ? dist : -dist;
      }
    }
    return (x, y) => {
      const c = Math.max(0, Math.min(cols - 1, Math.round(x / step))), r = Math.max(0, Math.min(rows - 1, Math.round(y / step)));
      return d[r * cols + c];
    };
  }

  // Grubi obris otoka (u smjeru kazaljke na satu, od sjeverozapada).
  const COAST_BASE = [
    [92, 118], [132, 96], [180, 78], [236, 70], [284, 82], [318, 108], [350, 92], [380, 64], [444, 60], [500, 46],
    [560, 56], [620, 50], [690, 54], [742, 66], [792, 84], [836, 92], [866, 118], [884, 160], [926, 190], [958, 236],
    [968, 292], [958, 344], [922, 368], [902, 392], [930, 420], [958, 458], [960, 506], [930, 540], [896, 560], [866, 590],
    [842, 626], [800, 640], [744, 628], [690, 642], [620, 634], [556, 646], [480, 640], [404, 646], [348, 632], [290, 626],
    [244, 612], [212, 588], [188, 556], [150, 548], [110, 530], [80, 498], [64, 456], [76, 414], [96, 384], [66, 362],
    [36, 340], [30, 300], [42, 252], [54, 204], [70, 156]
  ];
  const ISLET_BASE = [[888, 604], [900, 586], [920, 576], [944, 580], [962, 594], [970, 614], [958, 632], [936, 642], [910, 640], [892, 626]];
  const ROCKS = [[30, 516, 8], [46, 534, 5], [328, 84, 6], [960, 540, 6], [40, 400, 6], [26, 380, 4], [870, 612, 5], [600, 656, 5]];
  const RIVER_PTS = [[270, 118], [286, 158], [282, 196], [300, 238], [305, 281], [290, 322], [299, 358], [276, 394], [262, 436], [241, 470], [236, 506], [212, 538], [190, 568]];

  // Polja i maslinici (središte, širina, visina, kut, vrsta).
  const FIELDS = [
    { x: 566, y: 222, w: 62, h: 38, a: -8, kind: 'wheat' },
    { x: 744, y: 384, w: 64, h: 38, a: 6, kind: 'lavender' },
    { x: 540, y: 522, w: 60, h: 34, a: -4, kind: 'vine' },
    { x: 410, y: 336, w: 64, h: 40, a: -10, kind: 'wheat' },
    { x: 226, y: 352, w: 54, h: 36, a: -14, kind: 'lavender' },
    { x: 510, y: 476, w: 46, h: 28, a: 0, kind: 'vine' }
  ];
  // Brda: x, y (podnožje), širina, visina, vrsta.
  const HILLS = [
    [104, 226, 84, 70, 'rock'], [150, 206, 70, 50, 'rock'], [72, 236, 50, 34, 'green'],
    [508, 106, 86, 34, 'green'], [904, 238, 70, 36, 'green'], [430, 600, 70, 26, 'green']
  ];

  const C = {
    deep: '#1d5aa6', deep2: '#2a74bf', mid: '#3c95d3', shallow: '#56bfdf', reef: '#7fdcdf', foam: '#eafcff',
    line: '#7fb6e6', cliff: '#b98f5a', cliffDark: '#9a7344', rim: '#efe6cf', beach: '#f2deaa',
    grass: '#b4cf6e', grassLight: '#c9de86', grassDark: '#9cbd5e', tuft: '#6f9440',
    shadow: '#47662f', river: '#5cc0e2', riverLight: '#a9e6f2', riverEdge: '#3b9ccd',
    path: '#f1e3bd', pathEdge: '#cdb685', wall: '#ece5d2', wallShadow: '#8d9a62'
  };

  function hillSvg([x, y, w, h, kind]) {
    const l = x - w / 2, rr = x + w / 2, top = y - h;
    const body = `M${l} ${y}C${l + w * .2} ${top + h * .3} ${x - w * .14} ${top} ${x} ${top}C${x + w * .16} ${top} ${rr - w * .2} ${top + h * .32} ${rr} ${y}Z`;
    const lit = `M${l} ${y}C${l + w * .2} ${top + h * .3} ${x - w * .14} ${top} ${x} ${top}C${x - w * .04} ${top + h * .42} ${x - w * .12} ${y - h * .25} ${x + w * .04} ${y}Z`;
    let out = `<ellipse cx="${f1(x + w * .14)}" cy="${y + 2}" rx="${f1(w * .54)}" ry="${f1(h * .1 + 3)}" fill="${C.shadow}" fill-opacity=".24"/>`;
    if (kind === 'rock') {
      // vapnenački vrh i zelene padine
      const cap = `M${f1(x - w * .27)} ${f1(top + h * .42)}C${f1(x - w * .14)} ${f1(top + h * .12)} ${f1(x - w * .07)} ${top} ${x} ${top}C${f1(x + w * .08)} ${top} ${f1(x + w * .18)} ${f1(top + h * .16)} ${f1(x + w * .3)} ${f1(top + h * .44)}` +
        `l${f1(-w * .07)} ${f1(h * .06)}l${f1(-w * .06)} ${f1(-h * .07)}l${f1(-w * .07)} ${f1(h * .09)}l${f1(-w * .07)} ${f1(-h * .06)}l${f1(-w * .08)} ${f1(h * .07)}z`;
      out += `<path d="${body}" fill="#88ab55"/><path d="${lit}" fill="#a8c76f"/>` +
        `<path d="${cap}" fill="#c3bcaa"/>` +
        `<path d="M${f1(x - w * .27)} ${f1(top + h * .42)}C${f1(x - w * .14)} ${f1(top + h * .12)} ${f1(x - w * .07)} ${top} ${x} ${top}C${f1(x - w * .03)} ${f1(top + h * .2)} ${f1(x - w * .09)} ${f1(top + h * .36)} ${f1(x - w * .12)} ${f1(top + h * .47)}l${f1(-w * .07)} ${f1(-h * .06)}z" fill="#ebe6d8"/>`;
    } else {
      out += `<path d="${body}" fill="#97b95f"/><path d="${lit}" fill="#b6d27c"/>`;
    }
    return out;
  }

  function fieldSvg(fd, r) {
    const { x, y, w, h, a, kind } = fd;
    const j = () => (r() - .5) * 5;
    const q = [[-w / 2 + j(), -h / 2 + j()], [w / 2 + j(), -h / 2 + j()], [w / 2 + j(), h / 2 + j()], [-w / 2 + j(), h / 2 + j()]];
    const poly = q.map(v => `${f1(v[0])} ${f1(v[1])}`).join('L');
    const id = `k-f${Math.round(x)}${Math.round(y)}`;
    let rows = '', fill;
    if (kind === 'wheat') {
      fill = '#e8c463';
      for (let i = 1; i < 8; i++) rows += `M${f1(-w / 2 + i * w / 8)} ${-h / 2 - 4}v${h + 8}`;
      rows = `<path d="${rows}" stroke="#d1a443" stroke-width="2" stroke-linecap="round"/>`;
    } else if (kind === 'lavender') {
      fill = '#cdb88b';
      for (let i = 0; i < 5; i++) rows += `M${-w / 2 - 4} ${f1(-h / 2 + 5 + i * (h - 10) / 4)}H${w / 2 + 4}`;
      rows = `<path d="${rows}" stroke="#8f74c4" stroke-width="5.4" stroke-linecap="round"/>` +
        `<path d="${rows}" stroke="#b9a3ea" stroke-width="2" stroke-linecap="round" transform="translate(0 -1.2)"/>`;
    } else {
      fill = '#cfb581';
      for (let i = 0; i < 5; i++) rows += `M${-w / 2 - 4} ${f1(-h / 2 + 5 + i * (h - 10) / 4)}H${w / 2 + 4}`;
      rows = `<path d="${rows}" stroke="#6a9640" stroke-width="4.6" stroke-linecap="round" stroke-dasharray="0.1 6.4"/>`;
    }
    const edge = { wheat: '#c79d40', lavender: '#a8915f', vine: '#a98f5d' }[kind];
    EXTRA_DEFS.push(`<clipPath id="${id}"><path d="M${poly}Z" transform="translate(${x} ${y}) rotate(${a})"/></clipPath>`);
    return `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M${poly}Z" fill="${C.shadow}" fill-opacity=".18" transform="translate(1.5 2.5)"/>` +
      `<path d="M${poly}Z" fill="${fill}"/></g><g clip-path="url(#${id})"><g transform="translate(${x} ${y}) rotate(${a})">${rows}</g></g>` +
      `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M${poly}Z" fill="none" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/></g>`;
  }

  // Stabla: čempres, pinija, hrast, maslina. (x, y) je podnožje debla.
  function treeSvg(kind, x, y, s, r) {
    const sh = (cx, rx, ry) => `<ellipse cx="${f1(cx)}" cy="${f1(y + 1)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${C.shadow}" fill-opacity=".3"/>`;
    if (kind === 'cypress') {
      const h = (26 + r() * 12) * s, w = (5.4 + r() * 1.4) * s;
      return sh(x + w * .9, w * 1.5, 2.6 * s) +
        `<path d="M${f1(x)} ${f1(y)}C${f1(x - w * 1.1)} ${f1(y - h * .3)} ${f1(x - w * .5)} ${f1(y - h * .82)} ${f1(x)} ${f1(y - h)}C${f1(x + w * .5)} ${f1(y - h * .82)} ${f1(x + w * 1.1)} ${f1(y - h * .3)} ${f1(x)} ${f1(y)}Z" fill="#2c6338"/>` +
        `<path d="M${f1(x - w * .1)} ${f1(y - 2)}C${f1(x - w * 1)} ${f1(y - h * .32)} ${f1(x - w * .48)} ${f1(y - h * .8)} ${f1(x)} ${f1(y - h)}C${f1(x - w * .12)} ${f1(y - h * .7)} ${f1(x - w * .42)} ${f1(y - h * .35)} ${f1(x - w * .1)} ${f1(y - 2)}Z" fill="#4c8c4a"/>`;
    }
    if (kind === 'fir') {
      // crni bor: stožasta krošnja u slojevima
      const h = (24 + r() * 9) * s, w = (8.5 + r() * 2) * s;
      const tier = (k, c, c2) => {
        const ty = y - h * (k * .3 + .22), tw = w * (1 - k * .22), th = h * .42;
        return `<path d="M${f1(x - tw)} ${f1(ty)}L${f1(x)} ${f1(ty - th)}L${f1(x + tw)} ${f1(ty)}Q${f1(x)} ${f1(ty + 3 * s)} ${f1(x - tw)} ${f1(ty)}Z" fill="${c}"/>` +
          `<path d="M${f1(x - tw)} ${f1(ty)}L${f1(x)} ${f1(ty - th)}L${f1(x - tw * .1)} ${f1(ty + 1.5 * s)}Q${f1(x - tw * .5)} ${f1(ty + 1.6 * s)} ${f1(x - tw)} ${f1(ty)}Z" fill="${c2}"/>`;
      };
      return sh(x + w * .8, w * 1.3, 2.8 * s) +
        `<path d="M${f1(x)} ${f1(y)}v${f1(-h * .25)}" stroke="#6e5034" stroke-width="${f1(2.6 * s)}" stroke-linecap="round"/>` +
        tier(0, '#24583a', '#3a7a4a') + tier(1, '#2a6240', '#45875a') + tier(2, '#306a45', '#509463');
    }
    if (kind === 'pine') {
      // pinija: ravna, razlomljena krošnja na kosom deblu
      const lean = (r() - .45) * 7 * s, h = (17 + r() * 6) * s, rx = (11 + r() * 4) * s, ry = rx * .46;
      const cx = x + lean, cy = y - h;
      const lump = (dx, dy, k, c) => `<ellipse cx="${f1(cx + dx * rx)}" cy="${f1(cy + dy * ry)}" rx="${f1(rx * k)}" ry="${f1(ry * k * 1.05)}" fill="${c}"/>`;
      return sh(x + rx * .6, rx * 1.1, ry * .55) +
        `<path d="M${f1(x)} ${f1(y)}Q${f1(x + lean * .15)} ${f1(y - h * .55)} ${f1(cx)} ${f1(cy + ry * .4)}" stroke="#6e5034" stroke-width="${f1(3 * s)}" fill="none" stroke-linecap="round"/>` +
        lump(-.45, .15, .62, '#2f6a3b') + lump(.42, .18, .66, '#2b6236') + lump(0, -.05, .78, '#3a7742') +
        lump(-.35, -.32, .45, '#5c9750') + lump(.18, -.42, .36, '#6ea85c');
    }
    if (kind === 'olive') {
      const rad = (5.6 + r() * 2) * s, cy = y - rad * .95;
      return sh(x + rad * .7, rad * 1.15, rad * .4) +
        `<path d="M${f1(x - .6 * s)} ${f1(y)}q${f1(1.4 * s)} ${f1(-rad * .35)} ${f1(.4 * s)} ${f1(-rad * .6)}" stroke="#6f5a40" stroke-width="${f1(2.2 * s)}" fill="none" stroke-linecap="round"/>` +
        `<circle cx="${f1(x - rad * .45)}" cy="${f1(cy + rad * .1)}" r="${f1(rad * .7)}" fill="#7c9a5c"/>` +
        `<circle cx="${f1(x + rad * .5)}" cy="${f1(cy + rad * .12)}" r="${f1(rad * .66)}" fill="#738f55"/>` +
        `<circle cx="${f1(x)}" cy="${f1(cy - rad * .2)}" r="${f1(rad * .74)}" fill="#8aa76a"/>` +
        `<circle cx="${f1(x - rad * .32)}" cy="${f1(cy - rad * .4)}" r="${f1(rad * .4)}" fill="#b4c99a"/>`;
    }
    // hrast / listopadno drvo
    const rad = (8.5 + r() * 3.5) * s, cy = y - rad * 1.15;
    return sh(x + rad * .7, rad * 1.2, rad * .4) +
      `<path d="M${f1(x)} ${f1(y)}v${f1(-rad * .8)}" stroke="#76563a" stroke-width="${f1(2.6 * s)}" stroke-linecap="round"/>` +
      `<circle cx="${f1(x - rad * .42)}" cy="${f1(cy + rad * .18)}" r="${f1(rad * .72)}" fill="#3f8644"/>` +
      `<circle cx="${f1(x + rad * .42)}" cy="${f1(cy + rad * .2)}" r="${f1(rad * .7)}" fill="#357a3d"/>` +
      `<circle cx="${f1(x)}" cy="${f1(cy - rad * .25)}" r="${f1(rad * .78)}" fill="#428c46"/>` +
      `<circle cx="${f1(x - rad * .3)}" cy="${f1(cy - rad * .45)}" r="${f1(rad * .42)}" fill="#6aaa58"/>`;
  }

  // Šume: gustoća po zonama, vrsta stabla po predjelu.
  const GROVES = [
    { x: 112, y: 250, r: 72, d: .9, kind: 'fir' }, { x: 190, y: 214, r: 40, d: .65, kind: 'fir' },
    { x: 504, y: 140, r: 46, d: .7, kind: 'oak' }, { x: 892, y: 214, r: 60, d: .85, kind: 'fir' },
    { x: 920, y: 384, r: 34, d: .6, kind: 'oak' }, { x: 340, y: 196, r: 44, d: .6, kind: 'oak' },
    { x: 640, y: 196, r: 38, d: .55, kind: 'oak' }, { x: 76, y: 380, r: 34, d: .65, kind: 'oak' },
    { x: 560, y: 600, r: 44, d: .5, kind: 'oak' }, { x: 356, y: 606, r: 36, d: .45, kind: 'fir' },
    { x: 760, y: 610, r: 30, d: .5, kind: 'cypress' }, { x: 960, y: 300, r: 22, d: .5, kind: 'pine' },
    { x: 196, y: 476, r: 24, d: .5, kind: 'cypress' }, { x: 818, y: 268, r: 26, d: .4, kind: 'oak' }
  ];
  // Maslinici: uredni redovi stabala unutar suhozida.
  const ORCHARDS = [
    { x: 392, y: 474, w: 64, h: 40, a: -6 }, { x: 640, y: 480, w: 70, h: 40, a: 5 }, { x: 800, y: 528, w: 56, h: 36, a: -10 },
    { x: 470, y: 590, w: 70, h: 36, a: 3 }, { x: 250, y: 596, w: 50, h: 30, a: 12 }, { x: 760, y: 212, w: 56, h: 34, a: -8 }
  ];

  let TERRAIN = null;
  const EXTRA_DEFS = [];
  function buildTerrain() {
    if (TERRAIN) return TERRAIN;
    const coast = fractal(COAST_BASE, 11, 4, 11);
    const islet = fractal(ISLET_BASE, 5, 3, 4);
    const coastD = smooth(coast), isletD = smooth(islet);
    const r = rng(23);

    // Rijeka: poligon promjenjive širine.
    const rc = spline(RIVER_PTS, 6);
    const left = [], right = [];
    rc.forEach((q, i) => {
      const a = rc[Math.max(0, i - 1)], b = rc[Math.min(rc.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      const t = i / (rc.length - 1);
      const w = 2 + t * 8.5 + (t > .9 ? (t - .9) * 45 : 0) + Math.sin(t * 19) * .8;
      left.push([q[0] - dy / len * w, q[1] + dx / len * w]);
      right.push([q[0] + dy / len * w, q[1] - dx / len * w]);
    });
    const riverD = smooth(left.concat(right.reverse()));
    const riverMid = smooth(rc.slice(Math.round(rc.length * .12), Math.round(rc.length * .9)), false);

    // Zone bez stabala.
    const blocked = (x, y) =>
      distPts(x, y, rc) < 20 ||
      FIELDS.some(fd => Math.abs(x - fd.x) < fd.w / 2 + 12 && Math.abs(y - fd.y) < fd.h / 2 + 12) ||
      HILLS.some(([hx, hy, w, h]) => Math.abs(x - hx) < w / 2 && y < hy + 6 && y > hy - h - 4) ||
      Math.hypot(x - HUB.x, (y - HUB.y) * 1.3) < 62;

    const trees = [];
    const coastInner = fractal(COAST_BASE, 11, 2, 11);
    const land = field(coast, 10);   // >0 kopno, <0 more; vrijednost je udaljenost od obale
    const isletDist = field(islet, 10);
    for (let gx = 40; gx < W - 30; gx += 13) {
      for (let gy = 50; gy < H - 20; gy += 12) {
        const x = gx + (r() - .5) * 11, y = gy + (r() - .5) * 10;
        if (land(x, y) < 18 || blocked(x, y)) { r(); r(); continue; }
        if (ORCHARDS.some(o => Math.abs(x - o.x) < o.w / 2 + 10 && Math.abs(y - o.y) < o.h / 2 + 10)) { r(); r(); continue; }
        let d = .014, kind = 'oak';
        for (const g of GROVES) {
          const k = 1 - Math.hypot(x - g.x, y - g.y) / g.r;
          if (k > 0 && g.d * k * 1.6 > d) { d = Math.min(g.d, g.d * k * 1.6); kind = g.kind; }
        }
        if (r() > d) { r(); continue; }
        const s = .82 + r() * .36;
        trees.push({ x: f1(x), y: f1(y), kind, svg: treeSvg(kind, x, y, s, r) });
      }
    }
    const orchards = [];
    ORCHARDS.forEach(o => {
      let orchardSvg = '';
      const olives = [];
      const rad = o.a * Math.PI / 180, ca = Math.cos(rad), sa = Math.sin(rad);
      const corner = (u, v) => [o.x + u * ca - v * sa, o.y + u * sa + v * ca];
      const wall = [corner(-o.w / 2, -o.h / 2), corner(o.w / 2, -o.h / 2), corner(o.w / 2, o.h / 2), corner(-o.w / 2, o.h / 2)];
      const wd = smooth(fractal(wall, Math.round(o.x + o.y * 3), 2, 1.6));
      orchardSvg += `<path d="${wd}" fill="#c6d88e" fill-opacity=".7"/><path d="${wd}" fill="none" stroke="#9db561" stroke-width="1.6"/>`;
      for (let u = -o.w / 2 + 11; u <= o.w / 2 - 9; u += 14) {
        for (let v = -o.h / 2 + 14; v <= o.h / 2 - 3; v += 13) {
          const [x, y] = corner(u + (r() - .5) * 2, v + (r() - .5) * 2);
          olives.push({ y, svg: treeSvg('olive', x, y, .95 + r() * .15, r) });
        }
      }
      olives.sort((a, b) => a.y - b.y);
      const ext = Math.max(o.w, o.h) / 2 + 8;
      orchards.push({ box: [o.x - ext, o.y - ext, o.x + ext, o.y + ext], svg: orchardSvg + olives.map(v => v.svg).join('') });
    });
    // Drvored čempresa uz seosko groblje i uz obalu.
    [[86, 448], [96, 452], [106, 457], [858, 520], [870, 524]].forEach(([x, y]) =>
      trees.push({ x, y, kind: 'cypress', svg: treeSvg('cypress', x, y, 1, r) }));
    trees.sort((a, b) => a.y - b.y);

    // Valovi samo na dubokoj vodi.
    const waves = [];
    for (let i = 0; i < 400 && waves.length < 46; i++) {
      const x = 20 + r() * (W - 40), y = 14 + r() * (H - 28);
      if (land(x, y) > -46 || isletDist(x, y) > -34 || (x > 880 && y < 120)) continue;
      if (waves.some(w => Math.hypot(w[0] - x, w[1] - y) < 40)) continue;
      waves.push([x, y, .6 + r() * .6]);
    }
    const waveSvg = waves.map(([x, y, s], i) => i % 5 === 4
      ? `<path d="M${f1(x)} ${f1(y - 4 * s)}v${f1(8 * s)}M${f1(x - 4 * s)} ${f1(y)}h${f1(8 * s)}" stroke="#d9efff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>`
      : `<path d="M${f1(x - 9 * s)} ${f1(y)}q${f1(4.5 * s)} ${f1(-4 * s)} ${f1(9 * s)} 0t${f1(9 * s)} 0" fill="none" stroke="#9fd0f5" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/>`).join('');

    // Busenje trave.
    let tufts = '';
    for (let i = 0, n = 0; i < 900 && n < 120; i++) {
      const x = 50 + r() * (W - 100), y = 70 + r() * (H - 120);
      if (land(x, y) < 22 || blocked(x, y)) continue;
      n++;
      tufts += `M${f1(x - 3)} ${f1(y)}l2 -4.2M${f1(x)} ${f1(y)}l0 -5M${f1(x + 3)} ${f1(y)}l-2 -4.2`;
    }

    // Tonski mrlje na livadi.
    let patches = '';
    for (let i = 0; i < 16; i++) {
      const x = 90 + r() * 820, y = 90 + r() * 500, rx = 40 + r() * 70, ry = rx * (.45 + r() * .3);
      patches += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(ry)}" transform="rotate(${Math.round(r() * 60 - 30)} ${f1(x)} ${f1(y)})" fill="${i % 3 ? C.grassDark : C.grassLight}" fill-opacity=".55"/>`;
    }

    const rocks = ROCKS.map(([x, y, sz]) => {
      const pts = Array.from({ length: 7 }, (_, i) => {
        const a2 = i / 7 * Math.PI * 2, k = .75 + r() * .45;
        return [x + Math.cos(a2) * sz * 1.5 * k, y + Math.sin(a2) * sz * .75 * k];
      });
      const top = pts.map(q => [q[0] - sz * .15, q[1] - sz * .35]);
      return `<ellipse cx="${x}" cy="${y + sz * .45}" rx="${f1(sz * 2.2)}" ry="${f1(sz * .9)}" fill="${C.reef}" fill-opacity=".9"/>` +
        `<path d="${smooth(pts)}" fill="#a39c8c"/><path d="${smooth(top)}" fill="#d9d3c4"/>` +
        `<path d="M${f1(x - sz * .8)} ${f1(y - sz * .2)}q${f1(sz * .5)} ${f1(-sz * .4)} ${f1(sz)} ${f1(-sz * .2)}" stroke="#f3efe6" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
    }).join('');

    // Brod na otvorenom moru, ne u pjeni uz obalu.
    const boatAt = [[70, 628], [56, 600], [110, 640], [40, 560]].find(([x, y]) => land(x, y) < -40 && land(x - 40, y) < -30) || [56, 630];
    // Svjetionik na otočiću, brodovi, galebovi, ruža vjetrova.
    const lighthouse = `<g transform="translate(930 612)">` +
      `<ellipse cx="6" cy="1" rx="11" ry="3" fill="${C.shadow}" fill-opacity=".3"/>` +
      `<path d="M-6 0l2.4-30h7.2L6 0z" fill="#f7f4ec"/><path d="M0 0l0-30h3.6L6 0z" fill="#d9d3c4"/>` +
      `<path d="M-4.7 -16h9.4l-.5-6h-8.4z" fill="#e5332a"/><path d="M-5.6-30h11.2v-3h-11.2z" fill="#1b2140"/>` +
      `<path d="M-3.4-33h6.8v-6h-6.8z" fill="#ffe28a"/><path d="M-4.6-39h9.2l-4.6-5z" fill="#e5332a"/></g>`;
    const sail = (x, y, s, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">` +
      `<path d="M-30 6c-6 0-10-3-12-6M-34 9c-9 0-15-4-18-8" stroke="#eafcff" stroke-opacity=".8" stroke-width="2" fill="none" stroke-linecap="round"/>` +
      `<path d="M-20 0h40l-7 9h-27z" fill="#f4efe4"/><path d="M-20 0h40l-1.4 2h-37.4z" fill="#2c4fa8"/>` +
      `<path d="M1-1V-40" stroke="#5b4630" stroke-width="2"/><path d="M3-38c10 8 14 20 14 34H3z" fill="#fffdf6"/>` +
      `<path d="M3-38c4 9 5 21 4 34H3z" fill="#e6dfcf"/><path d="M-1-34c-7 7-11 17-12 30h12z" fill="#f2ead8"/></g>`;
    const fisher = `<g transform="translate(560 30) rotate(-6)">` +
      `<path d="M-26 6c-6 0-9-2-11-5" stroke="#eafcff" stroke-opacity=".7" stroke-width="2" fill="none" stroke-linecap="round"/>` +
      `<path d="M-16 0h32c-2 6-6 9-12 9h-12c-5 0-7-4-8-9z" fill="#e8dcc0"/><path d="M-16 0h32l-.6 2h-31z" fill="#b5372f"/>` +
      `<rect x="-4" y="-7" width="9" height="7" rx="1" fill="#f6f1e6"/><rect x="-4" y="-7" width="9" height="2" fill="#2c4fa8"/></g>`;
    const gulls = [[150, 40, 1], [168, 50, .8], [700, 24, .9]].map(([x, y, s]) =>
      `<path d="M${x - 7 * s} ${y}q${3.5 * s} ${-4 * s} ${7 * s} 0q${3.5 * s} ${-4 * s} ${7 * s} 0" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
    const compass = `<g transform="translate(944 66)">` +
      `<circle r="31" fill="#f6f1e3" fill-opacity=".92"/><circle r="31" fill="none" stroke="#1b2140" stroke-width="2"/>` +
      `<circle r="24" fill="none" stroke="#1b2140" stroke-opacity=".35" stroke-width="1" stroke-dasharray="1.4 3.2"/>` +
      `<g fill="#9aa6bd"><path d="M0 0L-4 -4 0 -18z" transform="rotate(45)"/><path d="M0 0L-4 -4 0 -18z" transform="rotate(135)"/><path d="M0 0L-4 -4 0 -18z" transform="rotate(225)"/><path d="M0 0L-4 -4 0 -18z" transform="rotate(315)"/></g>` +
      `<path d="M0-26L6 0H-6z" fill="#e5332a"/><path d="M0-26L0 0H-6z" fill="#ff6b5e"/>` +
      `<path d="M0 26L6 0H-6z" fill="#1b2140"/><path d="M0 26L0 0H-6z" fill="#4a5578"/>` +
      `<path d="M26 0L0 5V-5z" fill="#1b2140"/><path d="M26 0L0 0V-5z" fill="#4a5578"/>` +
      `<path d="M-26 0L0 5V-5z" fill="#1b2140"/><path d="M-26 0L0 0V-5z" fill="#4a5578"/>` +
      `<circle r="3" fill="#f6f1e3" stroke="#1b2140" stroke-width="1.5"/>` +
      `<text y="-36" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="15" fill="#ffffff" stroke="#1b2140" stroke-width="4" paint-order="stroke">S</text></g>`;

    const plaza = `<g><ellipse cx="${HUB.x + 4}" cy="${HUB.y + 32}" rx="56" ry="17" fill="${C.shadow}" fill-opacity=".2"/>` +
      `<ellipse cx="${HUB.x}" cy="${HUB.y + 28}" rx="54" ry="18" fill="#e7dcc0"/>` +
      `<ellipse cx="${HUB.x}" cy="${HUB.y + 28}" rx="54" ry="18" fill="none" stroke="#c9b88f" stroke-width="2"/>` +
      `<ellipse cx="${HUB.x}" cy="${HUB.y + 28}" rx="38" ry="12" fill="none" stroke="#d6c7a1" stroke-width="1.6" stroke-dasharray="4 3"/>` +
      `<ellipse cx="${HUB.x}" cy="${HUB.y + 28}" rx="21" ry="6.5" fill="none" stroke="#d6c7a1" stroke-width="1.6" stroke-dasharray="4 3"/></g>`;

    // Brda i polja crtaju se samo ako ih ne presijeca staza ni ne pokriva mjesto (vidi decorFor).
    const hills = HILLS.map(h => ({ box: [h[0] - h[2] / 2, h[1] - h[3], h[0] + h[2] / 2, h[1] + 4], svg: hillSvg(h) }));
    const fields = FIELDS.map(fd => { const e = Math.max(fd.w, fd.h) / 2 + 4; return { box: [fd.x - e, fd.y - e * .8, fd.x + e, fd.y + e * .8], svg: fieldSvg(fd, r) }; });
    const base =
      `<rect width="${W}" height="${H}" fill="url(#k-sea)"/>` +
      // linije dubine kao na starim pomorskim kartama
      [190, 150].map(w => `<use href="#k-coast-s" fill="none" stroke="${C.line}" stroke-opacity=".5" stroke-width="${w + 2.4}" stroke-linejoin="round"/>` +
        `<use href="#k-coast-s" fill="none" stroke="url(#k-sea)" stroke-width="${w}" stroke-linejoin="round"/>`).join('') +
      `<use href="#k-islet" fill="none" stroke="${C.line}" stroke-opacity=".55" stroke-width="92.4" stroke-linejoin="round"/><use href="#k-islet" fill="none" stroke="url(#k-sea)" stroke-width="90" stroke-linejoin="round"/>` +
      waveSvg + gulls +
      // pličina: svjetlija što je bliže obali
      [[104, C.deep2, 1], [66, C.mid, 1], [38, C.shallow, 1], [18, C.reef, 1]].map(([w, c, o]) =>
        `<use href="${w > 30 ? '#k-coast-s' : '#k-coast'}" fill="none" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}" stroke-linejoin="round"/>` +
        `<use href="#k-islet" fill="none" stroke="${c}" stroke-opacity="${o}" stroke-width="${w * .7}" stroke-linejoin="round"/>`).join('') +
      `<use href="#k-coast" fill="none" stroke="${C.foam}" stroke-opacity=".55" stroke-width="13" stroke-linejoin="round" stroke-dasharray="38 14 9 22 60 10 16 30"/>` +
      `<use href="#k-coast" fill="none" stroke="${C.foam}" stroke-width="5" stroke-linejoin="round"/>` +
      `<use href="#k-islet" fill="none" stroke="${C.foam}" stroke-opacity=".55" stroke-width="11" stroke-linejoin="round" stroke-dasharray="22 9 6 14"/>` +
      `<use href="#k-islet" fill="none" stroke="${C.foam}" stroke-width="4.5" stroke-linejoin="round"/>` +
      rocks +
      `<ellipse cx="${RIVER_PTS[RIVER_PTS.length - 1][0] - 12}" cy="${RIVER_PTS[RIVER_PTS.length - 1][1] + 22}" rx="18" ry="8" fill="${C.riverLight}" fill-opacity=".22" transform="rotate(-30 ${RIVER_PTS[RIVER_PTS.length - 1][0] - 12} ${RIVER_PTS[RIVER_PTS.length - 1][1] + 22})"/>` +
      // debljina otoka (klif) i sjena na vodi
      `<use href="#k-coast" fill="#123f78" fill-opacity=".2" transform="translate(4 15)"/>` +
      `<use href="#k-coast" fill="${C.cliffDark}" transform="translate(0 11)"/><use href="#k-coast" fill="${C.cliff}" transform="translate(0 6.5)"/>` +
      `<use href="#k-islet" fill="${C.cliffDark}" transform="translate(0 6)"/><use href="#k-islet" fill="${C.cliff}" transform="translate(0 4)"/>` +
      `<use href="#k-coast" fill="url(#k-land)"/><use href="#k-islet" fill="${C.grass}"/>` +
      `<g clip-path="url(#k-clip)">${patches}` +
      `<use href="#k-coast" fill="none" stroke="${C.beach}" stroke-width="16"/>` +
      `<use href="#k-coast" fill="none" stroke="${C.rim}" stroke-width="7"/></g>` +
      `<use href="#k-islet" fill="none" stroke="${C.rim}" stroke-width="7" clip-path="url(#k-clip2)"/>` +
      `<path d="${tufts}" stroke="${C.tuft}" stroke-opacity=".45" stroke-width="1.5" stroke-linecap="round" fill="none"/>` +
      `<g clip-path="url(#k-clip-cliff)"><path d="${riverD}" fill="#3a8fc4"/></g>` +
      `<g clip-path="url(#k-clip)"><path d="${riverD}" fill="${C.riverEdge}" transform="translate(0 1.5)"/><path d="${riverD}" fill="${C.river}"/></g>` +
      `<ellipse cx="${RIVER_PTS[0][0] + 1}" cy="${RIVER_PTS[0][1] + 2}" rx="15" ry="9" fill="${C.riverEdge}"/>` +
      `<ellipse cx="${RIVER_PTS[0][0]}" cy="${RIVER_PTS[0][1]}" rx="14" ry="8.5" fill="${C.river}"/>` +
      `<ellipse cx="${RIVER_PTS[0][0] - 3}" cy="${RIVER_PTS[0][1] - 2}" rx="6" ry="2.6" fill="${C.riverLight}" fill-opacity=".8"/>` +
      `<path d="M${RIVER_PTS[0][0] - 17} ${RIVER_PTS[0][1] + 4}q3 -6 6 0M${RIVER_PTS[0][0] + 12} ${RIVER_PTS[0][1] - 6}q3 -6 6 0" stroke="#5f8f3e" stroke-width="2" fill="none" stroke-linecap="round"/>` +
      `<path d="${riverMid}" fill="none" stroke="${C.riverLight}" stroke-opacity=".75" stroke-width="2.2" stroke-linecap="round" transform="translate(-1.6 -.6)"/>` +
      plaza + lighthouse + sail(boatAt[0], boatAt[1], 1, false) + fisher + compass;

    const defs = `<linearGradient id="k-sea" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${H}">` +
      `<stop offset="0" stop-color="#2b77c4"/><stop offset="1" stop-color="${C.deep}"/></linearGradient>` +
      `<linearGradient id="k-land" gradientUnits="userSpaceOnUse" x1="100" y1="60" x2="900" y2="640">` +
      `<stop offset="0" stop-color="${C.grassLight}"/><stop offset=".55" stop-color="${C.grass}"/><stop offset="1" stop-color="${C.grassDark}"/></linearGradient>` +
      `<radialGradient id="k-glow"><stop offset="0" stop-color="#fff3b0" stop-opacity=".95"/><stop offset=".55" stop-color="#ffe066" stop-opacity=".6"/><stop offset="1" stop-color="#ffe066" stop-opacity="0"/></radialGradient>` +
      `<path id="k-coast" d="${coastD}"/><path id="k-coast-s" d="${smooth(fractal(COAST_BASE, 11, 2, 9))}"/><path id="k-islet" d="${isletD}"/>` +
      `<clipPath id="k-clip-cliff"><use href="#k-coast" transform="translate(0 11)"/></clipPath><clipPath id="k-clip"><use href="#k-coast"/></clipPath><clipPath id="k-clip2"><use href="#k-islet"/></clipPath>` + EXTRA_DEFS.join('');

    TERRAIN = { base, defs, trees, coast, orchards, land, hills, fields, rc };
    return TERRAIN;
  }

  // Zajedničke definicije (gradijenti, obala) jednom u dokumentu.
  function ensureDefs() {
    if (typeof document === 'undefined' || document.getElementById('karta-defs')) return;
    const t = buildTerrain();
    const holder = document.createElement('div');
    holder.innerHTML = `<svg id="karta-defs" aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden"><defs>${t.defs}</defs></svg>`;
    document.body.appendChild(holder.firstChild);
  }

  // Staza od trga do mjesta: zakrivljenost ovisi samo o mjestu, pa je uvijek ista.
  const PLAZA = { x: HUB.x, y: HUB.y + 28, rx: 54, ry: 18 };
  function pathPts(k) {
    const p = PLACES[k];
    // staza do rijeke završava na istočnom kraju mosta
    const ex = k === 'rijeka' ? p.x + 36 : p.x - 4, ey = k === 'rijeka' ? p.y + 17 : p.y + 37;
    const t0 = Math.atan2((ey - PLAZA.y) * PLAZA.rx, (ex - PLAZA.x) * PLAZA.ry);
    const sx = PLAZA.x + Math.cos(t0) * (PLAZA.rx - 4), sy = PLAZA.y + Math.sin(t0) * (PLAZA.ry - 2);
    const dx = ex - sx, dy = ey - sy;
    const s = (hash(k) % 2 ? 1 : -1) * 0.14;
    const cx = (sx + ex) / 2 - dy * s, cy = (sy + ey) / 2 + dx * s;
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      pts.push([u * u * sx + 2 * u * t * cx + t * t * ex, u * u * sy + 2 * u * t * cy + t * t * ey]);
    }
    return { d: `M${f1(sx)} ${f1(sy)}Q${f1(cx)} ${f1(cy)} ${ex} ${ey}`, pts, k };
  }

  // Drveni mostić gdje staza prelazi rijeku.
  function bridges(ps) {
    const rc = buildTerrain().rc, rp = PLACES.rijeka;
    let out = '';
    ps.forEach(p => {
      for (let i = 2; i < p.pts.length - 2; i++) {
        const [x, y] = p.pts[i];
        if (Math.hypot(x - rp.x, y - rp.y) < 46) continue;
        if (distPts(x, y, rc) > 6) continue;
        const a = p.pts[i - 1], b = p.pts[i + 1];
        const deg = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
        out += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(deg)})">` +
          `<rect x="-15" y="-6" width="30" height="13" rx="2" fill="#123f78" fill-opacity=".25" transform="translate(1 3)"/>` +
          `<rect x="-15" y="-6.5" width="30" height="13" rx="2" fill="#c08f58"/>` +
          `<path d="M-10 -6.5v13M-4 -6.5v13M2 -6.5v13M8 -6.5v13" stroke="#93683a" stroke-width="1.5"/>` +
          `<path d="M-16 -7.5h32M-16 7.5h32" stroke="#6b4a2a" stroke-width="2.4" stroke-linecap="round"/></g>`;
        break;
      }
    });
    return out;
  }

  function roads(cats) {
    const ps = cats.filter(k => PLACES[k]).map(pathPts);
    return ps.map(p => `<path d="${p.d}" fill="none" stroke="${C.pathEdge}" stroke-width="10" stroke-linecap="round"/>`).join('') +
      ps.map(p => `<path d="${p.d}" fill="none" stroke="${C.path}" stroke-width="6.5" stroke-linecap="round"/>`).join('') +
      ps.map(p => `<path d="${p.d}" fill="none" stroke="#fffaf0" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1 9"/>`).join('') + bridges(ps);
  }

  // Stabla koja ne smetaju odabranim mjestima, natpisima ni stazama.
  function treesFor(cats, labelBoxes) {
    const t = buildTerrain();
    const paths = cats.map(k => pathPts(k).pts);
    const clear = cats.map(k => { const p = PLACES[k]; return [p.x - 66, p.y - 66, p.x + 92, p.y + 50]; }).concat(labelBoxes || []);
    const boxHit = b => clear.some(c => overlaps(c, b)) ||
      paths.some(pp => pp.some(q => q[0] > b[0] - 6 && q[0] < b[2] + 6 && q[1] > b[1] - 6 && q[1] < b[3] + 6));
    const pick = list => list.filter(o => !boxHit(o.box)).map(o => o.svg).join('');
    return pick(t.hills) + pick(t.fields) + pick(t.orchards) + t.trees.filter(tr =>
      !clear.some(b => tr.x > b[0] - 6 && tr.x < b[2] + 6 && tr.y > b[1] && tr.y < b[3] + 26) &&
      !paths.some(pp => pp.some(q => Math.abs(q[0] - tr.x) < 14 && tr.y - q[1] > -8 && tr.y - q[1] < 30))
    ).map(tr => tr.svg).join('');
  }

  // Natpisi: tamna pločica s bijelim slovima, pod ikonom ili iznad nje ako se sudara.
  const SHORT = { auto: 'Auto', tijelo: 'Dio tijela' };
  let measureCtx = null;
  function textWidth(text, size) {
    try {
      if (typeof document !== 'undefined') {
        measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
        measureCtx.font = `800 ${size}px Nunito, system-ui, sans-serif`;
        return measureCtx.measureText(text).width;
      }
    } catch (e) { /* bez platna */ }
    return text.length * size * .56;
  }
  function labelLayout(cats, labels, size) {
    const boxes = [];
    const icons = cats.map(k => { const p = PLACES[k]; return [p.x - 42, p.y - 46, p.x + 42, p.y + 40]; })
      .concat([[HUB.x - 34, HUB.y - 52, HUB.x + 34, HUB.y + 44]]);
    return cats.map(k => {
      const p = PLACES[k];
      const text = SHORT[k] || labels[k] || k;
      const w = textWidth(text, size) + size * .9, h = size * 1.3;
      const at = (dx, y) => [p.x - w / 2 + dx, y, p.x + w / 2 + dx, y + h];
      const hits = b => boxes.filter(o => overlaps(o, b)).length * 2 + icons.filter(o => overlaps(o, b)).length +
        (b[0] < 30 || b[2] > W - 30 || b[1] < 20 || b[3] > H - 22 ? 3 : 0);
      const tries = [at(0, p.y + 46)];
      for (const dx of [18, -18, 36, -36, 56, -56]) tries.push(at(dx, p.y + 46));
      tries.push(at(0, p.y + 60), at(0, p.y - 56 - h));
      let box = tries[0], best = hits(box);
      for (const t of tries) { const hcount = hits(t); if (hcount < best) { best = hcount; box = t; } if (!best) break; }
      boxes.push(box);
      return { k, text, box, w, h };
    });
  }

  function labelSvg(l, size) {
    const [x0, y0] = l.box;
    const cx = x0 + l.w / 2;
    return `<g class="m-lab"><rect x="${f1(x0 + 1.5)}" y="${f1(y0 + 3)}" width="${f1(l.w)}" height="${f1(l.h)}" rx="${f1(l.h / 2)}" fill="#0d1430" fill-opacity=".28"/>` +
      `<rect x="${f1(x0)}" y="${f1(y0)}" width="${f1(l.w)}" height="${f1(l.h)}" rx="${f1(l.h / 2)}" fill="#1b2140"/>` +
      `<text class="m-label" x="${f1(cx)}" y="${f1(y0 + l.h * .7)}" font-size="${size}">${escapeHtml(l.text)}</text></g>`;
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

  function landmarks(cats, levels) {
    const hub = `<g class="ic" transform="translate(${HUB.x - 38} ${HUB.y - 50}) scale(.76)">${HUB_ICON}</g>`;
    return hub + cats.map(k => {
      const p = PLACES[k];
      if (!p) return '';
      const gr = growth(p, levels && levels[k]) || { back: '', front: '' };
      const pad = MAP_ICONS[k] ? '' :
        `<ellipse cx="${p.x - 2}" cy="${p.y + 38}" rx="60" ry="15" fill="#c9b384"/>` +
        `<ellipse cx="${p.x - 2}" cy="${p.y + 36.5}" rx="59" ry="14" fill="#ecdfba"/>` +
        `<ellipse cx="${p.x + 8}" cy="${p.y + 37}" rx="38" ry="8" fill="${C.shadow}" fill-opacity=".26"/>`;
      return `<g class="m-place" data-k="${k}"><ellipse class="m-focus" cx="${p.x}" cy="${p.y + 6}" rx="70" ry="58" fill="url(#k-glow)"/>${gr.back}${pad}` +
        `<g class="ic" transform="translate(${p.x - 44} ${p.y - 48}) scale(.88)">${MAP_ICONS[k] || icon(k)}</g>${gr.front}</g>`;
    }).join('');
  }

  // Veličina natpisa u jedinicama karte, da na ekranu budu oko 12–14 px.
  function labelSize(host) {
    let w = host && host.clientWidth;
    if (!w && typeof window !== 'undefined') w = window.innerWidth < 600 ? window.innerWidth - 40 : 620;
    w = w || 620;
    return Math.round(Math.max(16, Math.min(32, 13 / (w / 1000))));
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
    ensureDefs();
    const size = labelSize(host);
    const labs = labelLayout(cats, labels, size);
    host.innerHTML = `<div class="map"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Karta otoka s mjestima za svaku kategoriju">` +
      `${buildTerrain().base}${roads(cats)}${treesFor(cats, labs.map(l => l.box))}${landmarks(cats, opts.levels)}` +
      `${labs.map(l => labelSvg(l, size)).join('')}</svg><div class="map-layer"></div></div>`;
    const map = host.firstElementChild;
    const layer = map.querySelector('.map-layer');
    const pos = {};

    // Kružići "pronađeno" uz svako mjesto, po jedan za svakog igrača (u dva stupca kad ih je više od 3).
    if (players.length) {
      const many = players.length > 3, crowd = players.length > 6;
      layer.innerHTML += cats.map(k => {
        const p = PLACES[k];
        return `<div class="m-slot${many ? ' many' : ''}${crowd ? ' crowd' : ''}" data-k="${k}" style="left:${pct(p.x + (crowd ? 72 : many ? 66 : 56), W)};top:${pct(p.y + (crowd ? 0 : 6), H)}">` +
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
      const c = homeColor(u.key);
      b.style.setProperty('--hc', c);
      b.innerHTML = `<svg class="m-house" viewBox="0 0 48 48" aria-hidden="true">` +
        `<ellipse cx="25" cy="45" rx="17" ry="3" fill="#47662f" fill-opacity=".35"/>` +
        `<path d="M8 22h32v22H8z" fill="#fff8ea" stroke="#1b2140" stroke-width="2.6" stroke-linejoin="round"/>` +
        `<path d="M30 22h10v22H30z" fill="#efe3c8"/><path d="M8 22h32v22H8z" fill="none" stroke="#1b2140" stroke-width="2.6" stroke-linejoin="round"/>` +
        `<path d="M3 24L24 5l21 19z" fill="${c}" stroke="#1b2140" stroke-width="2.6" stroke-linejoin="round"/>` +
        `<path d="M33 12V5h5v11" fill="#d9cdb5" stroke="#1b2140" stroke-width="2.2" stroke-linejoin="round"/>` +
        `<text x="21" y="40" text-anchor="middle" font-family="'Baloo 2', Nunito, sans-serif" font-weight="800" font-size="17" fill="#1b2140">${escapeHtml(initial(u.name))}</text></svg>` +
        `<span class="m-home-name">${escapeHtml(u.name)}</span>`;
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
        ids.forEach((pid, j) => {
          const pw = pawns[pid];
          // Jedna figurica stoji lijevo od ikone (desno su kružići).
          // na trgu svaki igrač ima svoje stalno mjesto (naizmjence lijevo i desno od znaka),
          // pa se figurice ne premještaju kad netko ode
          const n = Object.keys(pawns).length, si = pw.i;
          const hubX = (si % 2 ? 1 : -1) * (n > 6 ? 50 + Math.floor(si / 2) * 12 : 60 + Math.floor(si / 2) * (n > 4 ? 16 : 22));
          const spread = k === 2 ? 52 : k === 3 ? 40 : 96 / (k - 1);
          const x = p.x + (where === 'hub' ? hubX : (k === 1 ? -40 : -8 + (j - (k - 1) / 2) * spread));
          const y = p.y + (where === 'hub' ? 40 : 42);
          const left = pct(x, W), top = pct(y, H);
          if (pw.el.style.left === left && pw.el.style.top === top) return;
          const from = pw.el.style.left ? [parseFloat(pw.el.style.left) / 100, parseFloat(pw.el.style.top) / 100] : null;
          pw.el.style.left = left;
          pw.el.style.top = top;
          if (!instant && from) hop(pw.el, (from[0] - x / W) * layer.clientWidth, (from[1] - y / H) * layer.clientHeight, pid === moved);
        });
      });
    }

    // Skok po paraboli: glavni skok za figuricu koja je našla riječ, mali poskok za susjede koji se razmiču.
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function hop(el, dx, dy, main) {
      if (still || !el.animate || (!dx && !dy)) return;
      const dist = Math.hypot(dx, dy);
      const h = main ? Math.min(70, 16 + dist * .32) : Math.min(14, 4 + dist * .2);
      const dur = main ? Math.min(760, 420 + dist * .9) : 300;
      const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      const frames = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18, e = ease(t);
        frames.push({ translate: `${(dx * (1 - e)).toFixed(1)}px ${(dy * (1 - e) - h * 4 * t * (1 - t)).toFixed(1)}px` });
      }
      el.getAnimations().forEach(a => a.cancel());
      el.animate(frames, { duration: dur, easing: 'linear' });
      if (main) {
        el.animate([{ scale: '1 1' }, { scale: '1.14 .8', offset: .45 }, { scale: '.96 1.06', offset: .75 }, { scale: '1 1' }],
          { duration: 260, delay: dur - 40, easing: 'ease-out' });
      }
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
        // Mirni sjaj iza mjesta u kojem igrač piše (bez beskonačne animacije: karta se ne precrtava stalno).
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

  // Svaka kućica ima svoju boju krova (stalnu za isti profil).
  const HOME_COLORS = ['#e5533d', '#2f6bff', '#1fa35a', '#9b5de5', '#f2a900', '#0f9fb5', '#e0478a', '#8a5a36'];
  function homeColor(key) { return HOME_COLORS[hash(String(key)) % HOME_COLORS.length]; }

  function initial(name) {
    const n = String(name || '?').trim();
    const two = n.slice(0, 2).toLowerCase();
    if (two === 'dž' || two === 'lj' || two === 'nj') return n.charAt(0).toUpperCase() + n.charAt(1).toLowerCase();
    return n.charAt(0).toUpperCase();
  }

  function cssEscape(s) {
    return typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&');
  }

  return { W, H, HUB, PLACES, HOMES, ICONS, create, iconSvg, hash, homeSpots, homeColor };
});
