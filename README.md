# STOP! Grad · Država · Selo

Digitalna verzija klasične igre papira i olovke *Grad, Država, Selo* (Grad-Država-Rijeka-Selo-Stvar).

- **[KONCEPT.md](KONCEPT.md)**: cijeli koncept igre (pitch, pravila, tijek runde, načini igranja, sporovi, račun s PIN-om, statistika, napredovanje, nazivi, monetizacija, tehnička skica).
- **Prototip za 2 do 6 igrača**: `index.html` (ljudi na istom uređaju i računala), s prijavom korisničkim imenom i sigurnosnim PIN-om, statistikom u pozadini, kartom otoka na kojoj figurice skaču, a kvačice zelene uživo kad netko pronađe riječ, i **pravilnikom** u igri (gumb „Pravila igre”).
- **Online soba**: svatko na svom mobitelu, s kodom sobe od 4 znaka. Radi kad je igra otvorena kao Claude artefakt (svi igrači prijavljeni u Claude); u običnom pregledniku ostali načini rade, a online soba se ne može otvoriti.
- **Učenje kroz igru**: nakon svake runde popis riječi koje su još mogle proći, sa zanimljivostima, te **Baza odgovora** u izborniku. Riječi koje igrač nauči tako bilježe se u statistici.

## Pokretanje

Nije potrebna instalacija ni build. Otvori `index.html` u pregledniku ili pokreni lokalni poslužitelj:

```bash
python3 -m http.server 8000
# zatim otvori http://localhost:8000
```

Profili i statistika spremaju se u `localStorage` preglednika (samo na tom uređaju).

### Besplatno objavljivanje

Igra je statična stranica, pa je može poslužiti bilo koji besplatni statični hosting (Render Static Site, Netlify, GitHub Pages): bez build naredbe, s korijenom repozitorija kao mapom za objavu. Online soba i AI sudac tada nisu dostupni jer trebaju Claude.

## Testovi

```bash
node --test tests/*.test.js
```

Testovi pokrivaju pravila (slova, Dž/Lj/Nj, kvačice, bodovanje 0/5/10/15), rječnik, PIN (sažetak, zaključavanje), statistiku (brzinu po kategoriji, mjesto i omjer u igrama s više igrača, naučene riječi), računalnog protivnika, raspored mjesta na karti, primjer bodovanja iz pravilnika, zanimljivosti (svaka pripada riječi iz rječnika) i protokol online sobe (tri mobitela u lažnoj sobi: STOP, glasanje, povratak nakon ponovnog učitavanja, ograničenje od 4 KiB).

## Struktura

| Datoteka | Sadržaj |
|---|---|
| `js/pravila.js` | slova, normalizacija, provjera riječi, bodovanje (čiste funkcije) |
| `js/rjecnik.js` | kategorije i rječnik (~2.000 riječi) |
| `js/korisnici.js` | registracija, PIN (SHA-256 + sol), zaključavanje, pohrana |
| `js/statistika.js` | izračun statistike iz zapisa igara |
| `js/racunalo.js` | računalni protivnik (3 razine) |
| `js/karta.js` | karta otoka (SVG): znamenitosti, figurice, kvačice, oblačići, bodovi, kućice igrača |
| `js/soba.js` | protokol online sobe (bez DOM-a): prisutnost igrača, stanje igre kod domaćina, glasanje |
| `js/cinjenice.js` | zanimljivosti, prijedlozi nakon runde i naučene riječi |
| `js/app.js` | sučelje i tijek igre |
| `css/style.css` | izgled društvene igre: obrubi, sjene, karta, svijetla i tamna tema |
