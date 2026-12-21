/*
 * Računi na poslužitelju (Supabase): prijava imenom i PIN-om s bilo kojeg uređaja.
 * - Poziva samo javne funkcije baze (gds_*); tablice nisu dostupne izravno.
 * - PIN provjerava poslužitelj (bcrypt) i zaključava profil nakon 5 pogrešnih pokušaja.
 * - Nakon prijave poslužitelj vraća token sesije; igra ga drži samo u memoriji.
 * - Kad poslužitelj ne odgovori (nema mreže, projekt pauziran), rezultat ima `offline: true`
 *   i igra se vraća na profile spremljene u pregledniku.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Racun = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TIMEOUT_MS = 8000;

  /**
   * @param {{url: string, key: string, timeout?: number}} cfg  adresa projekta i javni (publishable) ključ
   * @param {Function} [fetchImpl]  zamjena za fetch (u testovima)
   * @returns {object|null}  null kad poslužitelj nije podešen
   */
  function create(cfg, fetchImpl) {
    const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!cfg || !cfg.url || !cfg.key || !f) return null;
    const base = String(cfg.url).replace(/\/+$/, '') + '/rest/v1/rpc/';
    const timeout = cfg.timeout || TIMEOUT_MS;

    async function call(name, body) {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeout) : null;
      try {
        const res = await f(base + name, {
          method: 'POST',
          headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: ctrl ? ctrl.signal : undefined
        });
        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }
        if (!res.ok || !data || typeof data !== 'object' || Array.isArray(data)) {
          return { offline: true, greska: 'Poslužitelj trenutno ne odgovara.' };
        }
        return data;
      } catch (e) {
        return { offline: true, greska: 'Nema veze s poslužiteljem.' };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    return {
      /** → {kljuc, ime, token} ili {greska, zauzeto?} */
      register: (ime, pin) => call('gds_registracija', { p_ime: ime, p_pin: pin }),
      /** → {kljuc, ime, token} ili {greska, nema?, preostalo?, zakljucano?} */
      login: (ime, pin) => call('gds_prijava', { p_ime: ime, p_pin: pin }),
      /** → {ok} ili {greska, odjava?} */
      saveGame: (token, igra) => call('gds_spremi_igru', { p_token: token, p_igra: igra }),
      /** → {igre: [...]} ili {greska, odjava?} */
      games: token => call('gds_igre', { p_token: token }),
      logout: token => call('gds_odjava', { p_token: token }),
      /** Slovo dana: → {ok, vec} ili {greska} */
      dailySubmit: (token, dan, bodovi, ms, odgovori) =>
        call('gds_izazov_predaj', { p_token: token, p_dan: dan, p_bodovi: bodovi, p_ms: ms, p_odgovori: odgovori }),
      /** → {top, broj, ja, odgovori, dani} */
      dailyBoard: (dan, token) => call('gds_izazov_ljestvica', { p_dan: dan, p_token: token || null }),
      /** Prihvaćena riječ koje nema u rječniku → prijedlog za rječnik */
      suggest: (token, kategorija, rijec) => call('gds_predlozi', { p_token: token, p_kategorija: kategorija, p_rijec: rijec })
    };
  }

  /** "Pokušaj ponovno za …" – sekunde do minuta. */
  function waitText(seconds) {
    const s = Math.max(1, Math.ceil(seconds));
    if (s < 90) return `${s} s`;
    return `${Math.ceil(s / 60)} min`;
  }

  return { TIMEOUT_MS, create, waitText };
});
