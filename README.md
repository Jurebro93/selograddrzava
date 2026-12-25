# STOP! Grad · Država · Selo

Digitalna verzija klasične igre papira i olovke *Grad, Država, Selo* (Grad-Država-Rijeka-Selo-Stvar).

- **[KONCEPT.md](KONCEPT.md)**: cijeli koncept igre (pitch, pravila, tijek runde, načini igranja, sporovi, račun s PIN-om, statistika, napredovanje, nazivi, monetizacija, tehnička skica).
- **Javna stranica:** https://stop-grad-drzava-selo.onrender.com (Render, besplatno). Tu se profil sprema na poslužitelju, pa se s istim imenom i PIN-om prijavljuješ na bilo kojem uređaju.
- **Prototip za 2 do 6 igrača**: `index.html` (ljudi na istom uređaju i računala), s prijavom korisničkim imenom i sigurnosnim PIN-om, statistikom u pozadini, kartom otoka na kojoj figurice skaču, a kvačice zelene uživo kad netko pronađe riječ, i **pravilnikom** u igri (gumb „Pravila igre”).
- **Online soba**: svatko na svom mobitelu, s kodom sobe od 4 znaka i emoji reakcijama u usporedbi. Na javnoj stranici radi preko Supabase Realtime, a unutar Claudea preko Claudea.
- **Učenje kroz igru**: nakon svake runde popis riječi koje su još mogle proći, sa zanimljivostima, **Baza odgovora**, **Kviz znanja** s ponavljanjem s razmakom, **Vježba** najslabije kategorije, **Šapni mi** (trag za jedno polje) i **Moj atlas** (napisane države na karti svijeta).
- **Razlozi za povratak**: **Slovo dana** (isto slovo za sve, jedan pokušaj, niz dana i ljestvica), **postignuća** i **otok koji raste**.
- **Udobnost**: zvuk i vibracija, veća slova, instalacija na početni zaslon (PWA) i igra bez mreže, traka s kvačicama na mobitelu, vođena prva igra.

## Pokretanje

Nije potrebna instalacija ni build. Otvori `index.html` u pregledniku ili pokreni lokalni poslužitelj:

```bash
python3 -m http.server 8000
# zatim otvori http://localhost:8000
```

Profili i statistika spremaju se na poslužitelju (Supabase, adresa i javni ključ u `js/config.js`), a preglednik čuva kopiju u `localStorage` za povratak i igru bez mreže. S praznim `url` u `js/config.js` igra radi samo s profilima u pregledniku, kao i unutar Claudea.

### Poslužitelj za račune (Supabase)

Baza ima zatvorene tablice (`igraci`, `sesije`, `igre`, `izazovi`, `prijedlozi`, `prijedlozi_igraci`, s uključenim RLS-om i bez prava za javnu ulogu) i javne funkcije koje igra zove preko `/rest/v1/rpc/`:

| Funkcija | Što radi |
|---|---|
| `gds_registracija(p_ime, p_pin)` | novi profil (ime jedinstveno bez obzira na velika i mala slova), PIN kao bcrypt sažetak; vraća token |
| `gds_prijava(p_ime, p_pin)` | provjera PIN-a; nakon 5 pogrešnih zaključavanje 1 min, svako sljedeće dvostruko dulje (najviše 1 h) |
| `gds_spremi_igru(p_token, p_igra)` | sprema zapis igre u kojoj je igrač sudjelovao (najviše 200 KB, čuva se 300 zadnjih) |
| `gds_igre(p_token)` | igre prijavljenog igrača |
| `gds_odjava(p_token)` | poništava token |
| `gds_izazov_predaj(p_token, p_dan, p_bodovi, p_ms, p_odgovori)` | rezultat slova dana (dan najviše ±1 od današnjeg, vrijedi prvi pokušaj) |
| `gds_izazov_ljestvica(p_dan, p_token)` | 10 najboljih, broj igrača, moje mjesto, najčešći odgovori (tek nakon vlastitog pokušaja) i moji dani za niz |
| `gds_predlozi(p_token, p_kategorija, p_rijec)` | prihvaćena riječ koje nema u rječniku (jedan glas po igraču, najviše 100 dnevno) |

Online soba na javnoj stranici koristi **Supabase Realtime** (prisutnost i brze poruke na javnom kanalu `gds-<kod>`); u bazi se za nju ništa ne sprema.

Besplatni Supabase projekt pauzira se nakon otprilike tjedan dana bez korištenja. Dok je pauziran, igra radi s profilima iz preglednika, a projekt se ponovno pokreće na supabase.com.

### Besplatno objavljivanje

Igra je statična stranica, pa je može poslužiti bilo koji besplatni statični hosting (Render Static Site, Netlify, GitHub Pages): bez build naredbe, s korijenom repozitorija kao mapom za objavu. Ova je na Renderu i objavljuje se sama kad se promjene pošalju na granu s koje se objavljuje. AI sudac i AI zanimljivosti rade samo unutar Claudea.

## Testovi

```bash
node --test tests/*.test.js
```

Testovi pokrivaju kviz i ponavljanje s razmakom, šapat (trag bez riječi, najviše 5 bodova), slovo dana (isto na svakom uređaju, bodovanje, niz dana), postignuća i otok, atlas (svaka država iz rječnika ima mjesto na karti, drugi nazivi boje istu državu), klijent za Supabase Realtime (lažni WebSocket), popis datoteka za igru bez mreže, pravila (slova, Dž/Lj/Nj, kvačice, bodovanje 0/5/10/15), rječnik, PIN (sažetak, zaključavanje), statistiku (brzinu po kategoriji, mjesto i omjer u igrama s više igrača, naučene riječi), računalnog protivnika, raspored mjesta na karti, primjer bodovanja iz pravilnika, zanimljivosti (svaka pripada riječi iz rječnika), račune na poslužitelju (pozivi s lažnim poslužiteljem, prekid kad ne odgovara, kopija profila i uvoz igara) i protokol online sobe (tri mobitela u lažnoj sobi: STOP, glasanje, povratak nakon ponovnog učitavanja, ograničenje od 4 KiB).

## Struktura

| Datoteka | Sadržaj |
|---|---|
| `js/pravila.js` | slova, normalizacija, provjera riječi, bodovanje (čiste funkcije) |
| `js/rjecnik.js` | kategorije i rječnik (~2.000 riječi) |
| `js/korisnici.js` | profili u pregledniku: PIN (SHA-256 + sol), zaključavanje, pohrana, kopija profila i igara s poslužitelja |
| `js/racun.js` | računi na poslužitelju (Supabase): registracija, prijava, spremanje i preuzimanje igara |
| `js/config.js` | adresa poslužitelja i javni ključ |
| `js/statistika.js` | izračun statistike iz zapisa igara |
| `js/racunalo.js` | računalni protivnik (3 razine) |
| `js/karta.js` | ilustrirana karta jadranskog otoka (SVG): obala, pličina, šume, polja i rijeka računaju se jednom iz stabilnih slučajnih brojeva; znamenitosti, natpisi, figurice, kvačice, oblačići, bodovi, kućice igrača |
| `js/ikone.js` | SVG ikone postignuća u stilu ikona kategorija |
| `fonts/` | pisma Nunito, Baloo 2 i Caveat (WOFF2, latinica s hrvatskim znakovima), da igra izgleda isto i bez mreže |
| `js/soba.js` | protokol online sobe (bez DOM-a): prisutnost igrača, stanje igre kod domaćina, glasanje |
| `js/cinjenice.js` | zanimljivosti, prijedlozi nakon runde i naučene riječi |
| `js/ucenje.js` | kviz (pitanja iz zanimljivosti), ponavljanje s razmakom, Šapni mi |
| `js/izazov.js` | slovo dana: slovo i kategorije iz datuma, bodovanje, niz dana |
| `js/postignuca.js` | postignuća i razine mjesta na otoku |
| `js/atlas.js` | Moj atlas: napisane države, napredak po kontinentima, crtanje karte |
| `js/svijet.js` | karta svijeta (Natural Earth preko paketa world-atlas, javno vlasništvo), unaprijed izračunate SVG putanje; učitava se tek kad se atlas otvori |
| `js/realtime.js` | online soba na javnoj stranici: mali klijent za Supabase Realtime (prisutnost + brze poruke) |
| `js/zvuk.js` | zvukovi (Web Audio) i vibracija |
| `sw.js`, `manifest.webmanifest`, `icons/` | instalacija na početni zaslon i igra bez mreže |
| `js/app.js` | sučelje i tijek igre |
| `css/style.css` | izgled društvene igre: obrubi, sjene, karta, svijetla i tamna tema |
