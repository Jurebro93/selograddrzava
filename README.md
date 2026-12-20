# STOP! Grad · Država · Selo

Digitalna verzija klasične igre papira i olovke *Grad, Država, Selo* (Grad-Država-Rijeka-Selo-Stvar).

- **[KONCEPT.md](KONCEPT.md)**: cijeli koncept igre (pitch, pravila, tijek runde, načini igranja, sporovi, račun s PIN-om, statistika, napredovanje, nazivi, monetizacija, tehnička skica).
- **Prototip za 2 igrača**: `index.html` (igrač protiv računala ili dva igrača na istom uređaju), s prijavom korisničkim imenom i sigurnosnim PIN-om te statistikom u pozadini.

## Pokretanje

Nije potrebna instalacija ni build. Otvori `index.html` u pregledniku ili pokreni lokalni poslužitelj:

```bash
python3 -m http.server 8000
# zatim otvori http://localhost:8000
```

Profili i statistika spremaju se u `localStorage` preglednika (samo na tom uređaju).

## Testovi

```bash
node --test tests/*.test.js
```

Testovi pokrivaju pravila (slova, Dž/Lj/Nj, kvačice, bodovanje 0/5/10/15), rječnik, PIN (sažetak, zaključavanje), statistiku i računalnog protivnika.

## Struktura

| Datoteka | Sadržaj |
|---|---|
| `js/pravila.js` | slova, normalizacija, provjera riječi, bodovanje (čiste funkcije) |
| `js/rjecnik.js` | kategorije i rječnik (~2.000 riječi) |
| `js/korisnici.js` | registracija, PIN (SHA-256 + sol), zaključavanje, pohrana |
| `js/statistika.js` | izračun statistike iz zapisa igara |
| `js/racunalo.js` | računalni protivnik (3 razine) |
| `js/app.js` | sučelje i tijek igre |
| `css/style.css` | izgled „bilježnica na kockice” |
