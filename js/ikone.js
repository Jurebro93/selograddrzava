/*
 * Ikone postignuća i sitnih oznaka, u istom stilu kao ikone kategorija na karti:
 * okvir 100×100, ravne boje, tamni obrub (klasa "o").
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Ikone = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const INK = '#1b2140';
  const T = (x, y, size, text, fill = INK) =>
    `<text x="${x}" y="${y}" text-anchor="middle" font-family="'Baloo 2', Nunito, sans-serif" font-weight="800" font-size="${size}" fill="${fill}">${text}</text>`;
  const pin = (x, c) => `<path class="o" d="M${x} 84c-8-10-15-17-15-27a15 15 0 0 1 30 0c0 10-7 17-15 27z" fill="${c}"/><circle cx="${x}" cy="57" r="6" fill="#fff"/>`;
  const flame = `<path class="o" d="M50 90c-17 0-28-11-28-26 0-12 8-20 14-28 2 8 6 12 10 13-2-12 4-25 14-33 0 14 18 24 18 46 0 16-12 28-28 28z" fill="#ff7a2f"/>` +
    `<path d="M50 87c-9 0-15-6-15-14 0-7 5-11 9-16 1 5 4 7 7 7-1-7 2-13 7-17 1 8 8 13 8 24 0 9-7 16-16 16z" fill="#ffd23f"/>`;

  const ICONS = {
    prva: `<path d="M22 32l28 14v36L22 68z" fill="#e3e8f5"/><path d="M78 32L50 46v36l28-14z" fill="#fff"/><path d="M22 32l28-14 28 14-28 14z" fill="#fff"/>` +
      `<path class="o" d="M22 32l28-14 28 14v36L50 82 22 68z" fill="none"/><path class="o" d="M22 32l28 14 28-14M50 46v36" fill="none"/>` +
      `<ellipse cx="50" cy="32" rx="5.5" ry="3.4" fill="${INK}"/><circle cx="31" cy="49" r="3.8" fill="${INK}"/><circle cx="41" cy="67" r="3.8" fill="${INK}"/>` +
      `<circle cx="58" cy="66" r="3.8" fill="${INK}"/><circle cx="64" cy="58" r="3.8" fill="${INK}"/><circle cx="70" cy="50" r="3.8" fill="${INK}"/>`,
    pobjeda: `<path class="o" d="M30 22H17c0 13 6 19 15 19M70 22h13c0 13-6 19-15 19" fill="none"/>` +
      `<path class="o" d="M30 14h40v22c0 15-9 25-20 25S30 51 30 36z" fill="#ffd23f"/><path d="M39 22v14" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/>` +
      `<path class="o" d="M44 61h12v11H44z" fill="#f2a900"/><path class="o" d="M30 72h40v13H30z" fill="#8a5a36"/><rect x="40" y="76" width="20" height="5" rx="1.5" fill="#ffd23f"/>`,
    niz3: flame,
    igara10: `<rect class="o" x="26" y="12" width="56" height="76" rx="6" fill="#4f7df0"/><rect x="40" y="28" width="30" height="14" rx="3" fill="#fff"/>` +
      `<path d="M40 52h30M40 60h22" stroke="#cfdcff" stroke-width="4" stroke-linecap="round"/>` +
      `<path class="o" d="M18 22h14M18 36h14M18 50h14M18 64h14M18 78h14" fill="none"/>`,
    igara50: `<rect class="o" x="14" y="64" width="72" height="18" rx="3" fill="#e5332a"/><path d="M22 73h44" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` +
      `<rect class="o" x="20" y="46" width="64" height="18" rx="3" fill="#3fb950"/><path d="M28 55h36" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` +
      `<g transform="rotate(-7 46 36)"><rect class="o" x="14" y="27" width="64" height="18" rx="3" fill="#4f7df0"/><path d="M22 36h40" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>`,
    munja: `<path class="o" d="M60 6L22 56h23l-9 38 42-54H54z" fill="#ffd23f"/><path d="M52 20L36 44" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity=".9"/>`,
    savrseno: `<path d="M26 22h48l16 20-40 46-40-46z" fill="#5cc3f5"/><path d="M26 22l12 20H10z" fill="#c8eeff"/><path d="M38 42l12-20 12 20z" fill="#a6e2ff"/>` +
      `<path d="M10 42h28l12 46z" fill="#8fd6ff"/><path d="M62 42h28L50 88z" fill="#3aa6e0"/>` +
      `<path class="o" d="M26 22h48l16 20-40 46-40-46z" fill="none"/><path d="M10 42h80M26 22l12 20 12-20 12 20 12-20M38 42l12 46 12-46" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" fill="none"/>`,
    jedini: `<path class="o" d="M12 12 34 36h32l22-24-2 40Q50 100 14 52z" fill="#8f99b0"/><path d="M30 60Q50 90 70 60 50 70 30 60z" fill="#eef1f7"/>` +
      `<path d="M24 26l8 9M76 26l-8 9" stroke="#c9cfdc" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M33 50l9 3M67 50l-9 3" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/><ellipse cx="50" cy="73" rx="5.5" ry="4.5" fill="${INK}"/>`,
    stop: `<path class="o" d="M34 6h32l24 24v32L66 86H34L10 62V30z" fill="#e5332a"/><path d="M36 13h28l19 19v28L64 79H36L17 60V32z" fill="none" stroke="#fff" stroke-width="2.5"/>` +
      T(50, 57, 24, 'STOP', '#fff'),
    abeceda: `<g transform="rotate(-8 30 52)"><rect class="o" x="10" y="28" width="40" height="46" rx="7" fill="#ffd23f"/>${T(30, 63, 32, 'A')}</g>` +
      `<g transform="rotate(7 70 50)"><rect class="o" x="50" y="26" width="40" height="46" rx="7" fill="#fff"/>${T(70, 61, 32, 'B')}</g>`,
    drustvo: pin(24, '#2f6bff') + pin(76, '#1fb25a') +
      `<path class="o" d="M50 80c-9-11-17-19-17-30a17 17 0 0 1 34 0c0 11-8 19-17 30z" fill="#ff6b3d"/><circle cx="50" cy="50" r="7" fill="#fff"/>`,
    kartograf: `<path d="M10 24l26-8 28 8 26-8v60l-26 8-28-8-26 8z" fill="#f3e6c3"/><path d="M36 16l28 8v60l-28-8z" fill="#e6d4a4"/>` +
      `<path class="o" d="M10 24l26-8 28 8 26-8v60l-26 8-28-8-26 8z" fill="none"/><path class="o" d="M36 16v60M64 24v60" fill="none"/>` +
      `<path d="M18 66c8-4 12-14 22-14s14 10 24 4 10-18 18-22" fill="none" stroke="#e5332a" stroke-width="3.5" stroke-dasharray="5 5" stroke-linecap="round"/>` +
      `<path d="M76 28l8 8M84 28l-8 8" stroke="#e5332a" stroke-width="4" stroke-linecap="round"/>`,
    otok: `<ellipse cx="50" cy="78" rx="42" ry="11" fill="#56bfdf"/><path class="o" d="M16 78q34-24 68 0z" fill="#f2deaa"/>` +
      `<path d="M55 72q-4-24 7-42" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M55 72q-4-24 7-42" fill="none" stroke="#a0703f" stroke-width="4" stroke-linecap="round"/>` +
      `<path class="o" d="M62 30q-20-8-34 6 17-1 34-6zM62 30q18-10 30 4-15-3-30-4zM62 30q-7 15-19 21 9-15 19-21zM62 30q12 9 14 23-9-12-14-23z" fill="#3fb950"/>`,
    ucenik: `<path class="o" d="M26 46v18c0 9 48 9 48 0V46L50 56z" fill="#2c3566"/><path class="o" d="M50 18L8 37l42 19 42-19z" fill="#3a4580"/>` +
      `<path d="M50 37l34 0v24" fill="none" stroke="#ffd23f" stroke-width="4" stroke-linecap="round"/><circle cx="84" cy="64" r="6" fill="#ffd23f" stroke="${INK}" stroke-width="2.5"/>`,
    kviz: `<path class="o" d="M16 16h68a7 7 0 0 1 7 7v42a7 7 0 0 1-7 7H46L28 88V72H16a7 7 0 0 1-7-7V23a7 7 0 0 1 7-7z" fill="#8f74c4"/>` + T(50, 62, 46, '?', '#fff'),
    vjezba: `<circle class="o" cx="46" cy="54" r="36" fill="#fff"/><circle class="o" cx="46" cy="54" r="26" fill="#e5332a"/><circle class="o" cx="46" cy="54" r="16" fill="#fff"/><circle cx="46" cy="54" r="7" fill="#e5332a"/>` +
      `<path class="o" d="M46 54L84 16" fill="none"/><path class="o" d="M76 12l8 4 4 8-8-2z" fill="#ffd23f"/>`,
    dan7: `<rect class="o" x="14" y="20" width="72" height="68" rx="9" fill="#fff"/><path class="o" d="M14 29a9 9 0 0 1 9-9h54a9 9 0 0 1 9 9v12H14z" fill="#e5332a"/>` +
      `<path class="o" d="M32 10v18M68 10v18" fill="none"/>${T(50, 80, 38, '7')}`,
    flame
  };

  function svg(name, cls) {
    const body = ICONS[name];
    if (!body) return '';
    return `<svg class="${cls || 'ic'}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  return { ICONS, svg };
});
