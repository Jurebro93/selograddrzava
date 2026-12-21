/*
 * Moj atlas: države koje je igrač točno napisao, obojene na karti svijeta.
 * Podaci karte su u svijet.js (učitava se tek kad se atlas otvori).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Atlas = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Ključ grupe (normalizirani glavni naziv) → kod države. */
  function codeIndex(world, normalize) {
    const out = {};
    for (const c of world.COUNTRIES) out[normalize(c.name)] = c.code;
    for (const [alias, code] of Object.entries(world.ALIAS || {})) out[normalize(alias)] = code;
    return out;
  }

  /**
   * Koliko je puta koja država napisana.
   * @param {string[]} words  točno napisane države (kako su zapisane u igri)
   * @param {(w: string) => string} groupOf  riječ → ključ grupe iz rječnika
   */
  function written(words, groupOf, codes) {
    const out = {};
    for (const w of words) {
      const code = codes[groupOf(w)];
      if (code) out[code] = (out[code] || 0) + 1;
    }
    return out;
  }

  /** Napredak ukupno i po kontinentima. */
  function progress(world, done) {
    const by = {};
    for (const k of Object.keys(world.CONTINENTS)) by[k] = { done: 0, total: 0 };
    let n = 0;
    for (const c of world.COUNTRIES) {
      by[c.cont].total++;
      if (done[c.code]) { by[c.cont].done++; n++; }
    }
    return { done: n, total: world.COUNTRIES.length, by };
  }

  /**
   * Nacrta kartu. opts: { done: {kod: broj}, view: 'svijet'|kontinent, onPick(kod), selected }
   * Vraća { setView(k), select(kod) }.
   */
  function render(host, world, opts) {
    const o = Object.assign({ done: {}, view: 'svijet' }, opts || {});
    const paths = world.COUNTRIES.filter(c => c.d).map(c =>
      `<path class="w-c${o.done[c.code] ? ' on' : ''}" data-c="${c.code}" d="${c.d}"><title>${esc(c.name)}</title></path>`).join('');
    const dots = world.COUNTRIES.filter(c => c.dot).map(c =>
      `<g class="w-dot${o.done[c.code] ? ' on' : ''}" data-c="${c.code}"><circle class="hit" cx="${c.dot[0]}" cy="${c.dot[1]}" r="9"/>` +
      `<circle class="d" cx="${c.dot[0]}" cy="${c.dot[1]}" r="2.6"/><title>${esc(c.name)}</title></g>`).join('');
    host.innerHTML = `<svg class="world" viewBox="0 0 ${world.W} ${world.H}" role="img" aria-label="Karta svijeta">` +
      `<rect class="w-sea" x="-2000" y="-2000" width="5000" height="5000"/><path class="w-o" d="${world.OTHER}"/>${paths}<g class="w-dots">${dots}</g></svg>`;
    const svg = host.querySelector('svg');
    function setView(k) {
      const v = (k && world.VIEWS[k]) || [0, 0, world.W, world.H];
      // Okvir karte prati oblik pogleda (kontinent je viši od cijelog svijeta).
      svg.setAttribute('viewBox', v.join(' '));
      svg.style.aspectRatio = String(Math.max(1.1, Math.min(2, v[2] / v[3])).toFixed(3));
      const scale = v[2] / world.W;
      svg.style.setProperty('--z', String(scale));
      svg.querySelectorAll('.w-dot .d').forEach(c => c.setAttribute('r', (2.6 * Math.max(scale, 0.25) * (scale < 1 ? 1.6 : 1)).toFixed(2)));
      svg.querySelectorAll('.w-dot .hit').forEach(c => c.setAttribute('r', (9 * Math.max(scale, 0.25)).toFixed(2)));
    }
    function select(code) {
      svg.querySelectorAll('.sel').forEach(e => e.classList.remove('sel'));
      if (!code) return;
      const dotsLayer = svg.querySelector('.w-dots');
      svg.querySelectorAll(`[data-c="${code}"]`).forEach(e => {
        e.classList.add('sel');
        // Odabrana država iznad susjeda (vidi se cijeli obrub), ali ispod točaka malih država.
        if (e.parentNode === dotsLayer) dotsLayer.appendChild(e); else svg.insertBefore(e, dotsLayer);
      });
    }
    svg.addEventListener('click', e => {
      const el = e.target.closest('[data-c]');
      if (!el) return;
      select(el.dataset.c);
      if (o.onPick) o.onPick(el.dataset.c);
    });
    setView(o.view === 'svijet' ? null : o.view);
    if (o.selected) select(o.selected);
    return { setView, select };
  }

  return { codeIndex, written, progress, render };
});
