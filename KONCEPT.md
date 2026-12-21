# STOP! Grad · Država · Selo – koncept igre

> Klasična igra papira i olovke, digitalno unaprijeđena: isto slovo, isti sat, isti uzvik **STOP!**, uz poštene presude, statistiku i društvo, bez obzira jeste li u istoj sobi ili ne.

Radni prototip za **2 do 6 igrača** (ljudi na jednom uređaju i računala), s ugrađenim pravilnikom, nalazi se u ovom repozitoriju (`index.html`). Opis prototipa je na kraju dokumenta.

---

## 1. Pitch

Svi smo je igrali u školi, na moru i u autobusu. Izvuče se slovo, svi pišu i netko vikne **STOP**, a onda nastane rasprava je li „Brkovina” stvarno selo. *STOP!* zadržava pravila i duh te igre, a mijenja četiri stvari:

1. **Nitko ne mora biti sudac.** Rječnik i AI sudac provjeravaju riječi, a o graničnim slučajevima odlučuju igrači glasanjem.
2. **Igra pamti umjesto vas.** Svaka runda ulazi u statistiku: najjače i najslabije kategorije, slova, niz pobjeda i omjer protiv svakog protivnika.
3. **Igra se uvijek.** Protiv računala, s prijateljem na istom mobitelu ili u online sobi, a svaki dan postoji i zajednički izazov.
4. **Vidi se kako drugi pišu.** Svaka kategorija je mjesto na ilustriranoj karti otoka. Kad netko pronađe riječ, njegova figurica skoči na to mjesto, a njegov kružić pozeleni. Riječ ostaje tajna do STOP-a, ali pritisak je stvaran, kao kad za stolom vidiš da susjed već piše treći redak.

Runda traje 1 do 3 minute, a cijela igra 5 do 10 minuta.

---

## 2. Pravila (vjerna originalu)

1. Na početku runde izvlači se **jedno slovo** abecede.
2. Svi igrači **istovremeno** pišu po jednu riječ u svakoj kategoriji koja **počinje tim slovom**.
3. Tko prvi ispuni **sva** polja, viče **STOP**. Tada svi odmah prestaju pisati. Ako nitko ne vikne STOP, rundu završava vremensko ograničenje.
4. Odgovori se uspoređuju i boduju.

### Bodovanje

| Bodovi | Kada |
|---:|---|
| **0** | prazno polje ili nevažeća riječ |
| **5** | ista riječ kao barem jedan drugi igrač |
| **10** | jedinstvena riječ (nitko drugi nije napisao istu) |
| **15** | jedini si u toj kategoriji uopće upisao (važeću) riječ |

### Tumačenja koja igra primjenjuje dosljedno

- **Hrvatska abeceda.** Č, Ć, Đ, Š i Ž su zasebna slova, a isto vrijedi i za dvoslove **Dž, Lj i Nj**. „Njemačka” zato ne vrijedi za slovo N.
- **Kvačice se opraštaju.** Ako netko upiše „Cakovec”, igra ga prepozna kao „Čakovec” (i tada ta riječ vrijedi za Č, ali ne i za C).
- **Ista riječ.** Pri usporedbi se zanemaruju velika i mala slova, razmaci i kvačice. Zamjenski nazivi računaju se kao ista riječ (npr. „SAD” i „Sjedinjene Američke Države”, „BiH” i „Bosna i Hercegovina”).
- **15 bodova** dobiva igrač koji je jedini imao *važeću* riječ u kategoriji. Ako je protivnik nešto upisao, ali je riječ odbijena, to se ne računa.
- **Slova se ne ponavljaju** unutar jedne igre dok se sva ne potroše.
- Teška slova (Ć, Dž, Đ, Lj, Nj) i slova kojih nema u hrvatskoj abecedi (Q, W, X, Y) prema zadanim postavkama su isključena. Teška se mogu uključiti.

---

## 3. Kategorije

**Klasične:** Grad, Država, Selo, Rijeka, Planina, Životinja, Biljka, Stvar (predmet), Muško ime, Žensko ime, Prezime.

**Dodatne:** Hrana, Zanimanje, Sport, Boja, Dio tijela, Auto (marka). Kasnije dolaze Film, Pjevač/bend, Nogometni klub, Otok i Jelo iz bakine kuhinje.

**Zadani izbor** ima 7 kategorija (Grad, Država, Selo, Rijeka, Životinja, Biljka, Stvar), tako da runda traje oko minute i pol. Domaćin bira 3 do 17 kategorija.

---

## 4. Tijek jedne runde (core loop)

```
 izvlačenje slova ─► pisanje (sat + STOP) ─► usporedba ─► sporne riječi ─► bodovi ─► sljedeće slovo
      2 s               do 60–180 s              auto        AI / glas        auto
```

1. **Izvlačenje.** Slovo se „vrti” dvije sekunde (kao kad netko u sebi govori abecedu, a drugi kaže „stani!”).
2. **Pisanje.** Svaki igrač vidi samo svoja polja. Gornja traka pokazuje preostalo vrijeme (zelena, pa žuta, a zadnjih 10 sekundi crvena). Uz svako polje stoji po jedan kružić za svakog igrača: kad netko pronađe riječ za tu kategoriju, njegov kružić pozeleni, a figurica mu skoči na to mjesto na karti (vidi „Karta otoka” niže). Gumb **STOP** postaje aktivan tek kad su sva polja popunjena, baš kao na papiru.
3. **STOP.** Kad netko vikne STOP, svima se polja zaključavaju u istom trenutku (online sinkronizira poslužitelj). Pojavi se veliki crveni znak STOP uz natpis „Olovke dolje!”.
4. **Usporedba.** Odgovori se prikazuju po kategorijama, jedan pokraj drugoga. Riječi iz rječnika odmah dobivaju kvačicu, a nepoznate se označe kao **sporne**.
5. **Presuda.** Spornu riječ prvo provjerava AI sudac, a igrači mogu potvrditi ili promijeniti presudu (vidi poglavlje 6).
6. **Bodovi.** Bodovi se upisuju uz svaki odgovor i u kružiće na karti, u boji igrača: 15 dobiva zlatni obrub, a 0 je sivo. Na karti se odmah vidi gdje je tko bio jači.
7. Nakon zadanog broja rundi (3, 5, 7 ili 10) slijedi **kraj igre**: postolje s figuricama (visina stupca prati bodove, pobjednik dobiva krunu), bodovi po slovima i ažurirana statistika.

### Karta otoka: vidi se tko je što pronašao

- **Otok kategorija.** Svaka odabrana kategorija je jedno mjesto na karti: Grad su neboderi, Država utvrda, Selo kućice s crkvicom, Rijeka most, Planina vrhovi, Životinja lisica, Stvar škrinja i tako dalje. Sve ceste vode od znaka START u sredini.
- **Figurice.** Svaki igrač ima figuricu u svojoj boji. Na početku runde sve stoje na STARTU. Kad igrač pronađe riječ, figurica skoči do tog mjesta, a uz mjesto se pojavi oblačić („Računalo ✓”).
- **Kvačice uživo.** Uz svako mjesto i uz svako polje za upis stoji po jedan kružić za svakog igrača. Kružić pozeleni kad igrač upiše barem dva slova i zastane (pola sekunde), a ponovno se isprazni ako riječ obriše. Protivnik vidi **da** je nešto pronađeno, ali ne i **što**: riječi se otkrivaju tek nakon STOP-a.
- **Brojač i vijesti.** Gornja traka pokazuje „4/7” za svakog igrača i zadnji događaj („Ivo: Rijeka ✓”).
- **Rezultati na karti.** Nakon STOP-a kružići se pretvore u bodove (15, 10, 5 ili 0) u boji igrača.
- **Kućice igrača.** Na ekranu prijave svaki profil s uređaja ima svoju kućicu na otoku: dodirneš svoju i potvrdiš PIN-om.
- **Igra u društvu na jednom uređaju.** Dok igrač piše, na karti se vrti **snimka** svih koji su u toj rundi već pisali: njihove kvačice pale se u istim sekundama u kojima su pronašli riječ. Tako se i bez više uređaja osjeti utrka.
- **Online.** Klijent šalje samo događaj „pronađeno” (igrač, kategorija, vrijeme), nikad riječ, pa nema varanja prepisivanjem.

---

## 5. Načini igranja

### Solo protiv računala
- Tri razine: **Lagano** (često ostavi prazno, bira najčešće riječi, rijetko vikne STOP), **Srednje** i **Teško** (popuni gotovo sve, bira rjeđe riječi zbog jedinstvenih bodova i vikne STOP već na 40 do 65 % vremena).
- Računalo poštuje ista pravila: STOP smije viknuti samo kad je popunilo sva polja, a predaje samo ono što je stiglo napisati do trenutka kad je netko viknuo STOP.
- Napredak računala vidi se uživo: njegova figurica skače po karti, a kvačice mu pozelene u trenutku kad „pronađe” riječ („Računalo 5/7”). To stvara pritisak kao kad gledate kako susjed za stolom piše.

### Lokalni multiplayer (jedan uređaj)
- Igra **2 do 6 igrača**: ljudi se izmjenjuju na istom mobitelu (*pass-and-play*), a u igru se mogu dodati i računala, svako sa svojom razinom. Slovo je isto za sve, a otkriva se tek kad igrač na redu dodirne „Kreni”.
- **Prvi STOP određuje tempo:** ako netko vikne STOP nakon 47 s, svi koji pišu poslije imaju najviše 47 s (a najmanje 5 s). Redoslijed se mijenja svake runde.
- **Računala pišu zajedno s prvim igračem** u rundi. Ako računalo vikne STOP, to je prvi STOP te runde.
- **Snimka ostalih:** dok igrač piše, kvačice i figurice onih koji su već pisali pojavljuju se na karti u istim sekundama kao u njihovom potezu.
- **Poredak na kraju:** postolje za prva tri mjesta i popis ostalih; izjednačeni igrači dijele mjesto.
- Varijanta za kasnije: **soba u istoj prostoriji**, u kojoj svatko igra na svom mobitelu preko koda sobe, bez prijave i bez interneta (lokalna mreža).

### Online soba s prijateljima
- Domaćin otvori sobu i podijeli **kod od 4 slova** ili poveznicu. U sobi može biti 2 do 8 igrača.
- Igra je u stvarnom vremenu: svi pišu istovremeno, a STOP zaključava sve uređaje u istoj sekundi. Poslužitelj je mjerodavan za vrijeme, a klijent samo prikazuje sat.
- Na karti se vide figurice svih igrača u sobi (do 8 boja), a kvačice se šire svima čim netko pronađe riječ.
- Domaćin bira kategorije, broj rundi, vrijeme i teška slova. Postavke sobe mogu se spremiti kao „naša pravila”.
- Ako netko izgubi vezu, njegovi dotad upisani odgovori se čuvaju i može se vratiti u sljedeću rundu.
- Kasnije: **javne sobe** s nasumičnim protivnicima i **rangirane igre** (poglavlje 8).

### Učenje kroz igru: baza odgovora i zanimljivosti
- Nakon svake runde, ispod usporedbe, igra pokaže **što se još moglo napisati** na to slovo, za svaku kategoriju: prvo riječi koje su igrači napisali (s točkicama u njihovim bojama), zatim nekoliko prijedloga iz rječnika i gumb „+N” za ostale.
- Riječi sa zvjezdicom imaju **zanimljivost** (npr. glavni grad države, kroz koje zemlje teče rijeka, po čemu je grad poznat). Dodir na riječ otvara je, a jedna nasumična zanimljivost istaknuta je iznad popisa.
- U izborniku je **Baza odgovora**: za svako slovo i kategoriju sve riječi koje igra prihvaća; za jednu kategoriju zanimljivosti su odmah ispisane.
- Igra pamti koje je riječi igraču pokazala. Kad igrač poslije točno napiše takvu riječ, a prije toga je nije imao među svojim odgovorima, riječ se bilježi kao **naučena**. Naučene riječi vide se na kraju igre, u usporedbi („naučeno kroz igru”) i u statistici.
- Riječ bez zanimljivosti može se poslati AI-ju (kad igra radi unutar Claudea). Takva zanimljivost označena je kao AI-jeva i pamti se na uređaju.
- **Kviz znanja s ponavljanjem s razmakom:** riječi koje je igra pokazala vraćaju se kao pitanje s četiri odgovora („Koja država? Glavni grad je ___ …”), prvi put nakon 12 sati, a svaki točan odgovor produljuje razmak (1, 3, 7, 16, 35 dana). Jedno pitanje dobiva se i dok se čeka u online sobi.
- **Šapni mi:** jednom po rundi trag za jedno polje (početak riječi i zanimljivost bez same riječi); to polje vrijedi najviše 5 bodova, pa pomoć nije besplatna, ali zastoj postaje učenje.
- **Vježba najslabije kategorije:** 8 slova po 20 sekundi u jednoj kategoriji, nakon svakog slova pokazuje što je još moglo proći.
- **Moj atlas:** karta svijeta na kojoj se oboji svaka država koju je igrač točno napisao, s napretkom po kontinentima i zanimljivošću na dodir.
- Za kasnije: urednički provjerene zanimljivosti za cijeli rječnik i slični atlasi za rijeke i planine Hrvatske.

---

## 6. Sporovi oko valjanosti riječi

Spor se rješava u tri sloja, od najbržeg prema najljudskijem:

1. **Rječnik.** Ugrađeni rječnik po kategorijama (hrvatski i regionalni pojmovi, svjetski zemljopis, egzonimi poput „Beč” i „Napulj”). Pogodak znači da je riječ važeća i ne treba rasprave.
2. **AI sudac.** Riječ koje nema u rječniku provjerava jezični model. Model dobiva slovo, kategoriju, pravila hrvatske abecede i uputu da prihvati stvarne nazive iz cijelog svijeta, a odbije izmišljene riječi, krivu kategoriju i krivo slovo. Vraća **odluku i kratko obrazloženje** („stvarno naselje kod Šibenika”).
   - Presude se pamte. Riječ koju AI i igrači više puta prihvate ulazi u rječnik, koji tako s vremenom raste i pojeftinjuje igru.
3. **Glasanje igrača.** Igrači vide presudu AI suca i mogu je potvrditi ili osporiti.
   - **Više ljudi na jednom uređaju:** o spornoj riječi odlučuju **ostali igrači** zajedničkim „Prihvati / Odbij”, a AI presuda je zadani prijedlog.
   - **Jedan čovjek protiv računala:** nema tko glasati, pa odlučuje sudac (AI ili jednostavno pravilo prepoznavanja riječi).
   - **Online soba s 3 ili više igrača:** odlučuje većina ostalih igrača. Kod neriješenog glasanja vrijedi presuda AI suca.
   - **Rangirane igre:** nema glasanja jer je AI sudac konačan. Tako se sprječava dogovaranje.
- Uz spornu riječ prikazuje se **pomoć**, npr. „U rječniku je pod: Grad” kad netko u Selo upiše Zagreb.
- **Zaštita od zloupotrebe:** besmislice („kkkk”, „xq”) automatski su nevažeće. Statistika bilježi koliko je spornih riječi igraču prihvaćeno, a koliko odbijeno, pa je očito ako netko stalno izmišlja.

---

## 7. Račun igrača: korisničko ime i sigurnosni PIN

Cilj je da igrač uđe u igru za 10 sekundi, ali da njegov profil i statistika ostanu njegovi.

**Prvi ulazak**
1. Igrač upiše samo **korisničko ime** (3 do 16 znakova, slova, brojke te `_ . -`).
2. Igra mu **predloži sigurnosni PIN od 4 znamenke**. Igrač ga može prihvatiti ili upisati svoj. Prelagani PIN-ovi (`1234`, `0000`) nisu dopušteni.
3. Profil je spreman i obavijest podsjeća: „Tvoj PIN je 4821 – zapamti ga!”.

**Povratak**
1. Igra **ponudi poznata korisnička imena** s tog uređaja, sortirana od zadnje prijave.
2. Igrač dodirne svoje ime i potvrdi ga PIN-om. Nakon 4 znamenke prijava se pokreće sama.
3. Nakon **5 pogrešnih PIN-ova** profil se zaključava na 60 sekundi.

**Zašto PIN, a ne lozinka:** brže je na mobitelu, dovoljno je za dijeljeni uređaj (obitelj, razred) i ne djeluje kao „prava registracija”.

**U produkciji (online):**
- PIN se provjerava **na poslužitelju**: sažetak s Argon2id i soli, ograničenje pokušaja po računu i po IP adresi, rastuće zaključavanje.
- Uređaj dobiva **token** koji pamti zadnje igrače, tako da se ime nudi i nakon zatvaranja aplikacije.
- **Oporavak** ide preko neobaveznog e-maila ili kôda za oporavak koji se prikaže jednom. Ako se ni to ne koristi, profil se može zaključati, ali ne i izgubiti.
- Korisničko ime je jedinstveno globalno, uz filtar uvredljivih imena.
- **U prototipu (javna stranica):** računi su u besplatnoj Supabase bazi. Tablice su zatvorene, a igra zove samo četiri javne funkcije: registracija, prijava, spremanje igre i popis igara. PIN se sprema kao bcrypt sažetak i provjerava na poslužitelju. Nakon 5 pogrešnih pokušaja profil se zaključava na 1 minutu, a svako sljedeće zaključavanje traje dvostruko dulje, najviše sat vremena. Nakon prijave uređaj dobiva token sesije koji vrijedi 30 dana od zadnjeg korištenja; igra ga drži samo dok je stranica otvorena.
- Preglednik čuva kopiju profila i igara, pa se ime nudi pri povratku i igra radi kad poslužitelj ne odgovara. Igre odigrane bez mreže šalju se pri sljedećoj prijavi, a profil napravljen bez mreže prenosi se na poslužitelj ako je ime još slobodno.
- Unutar Claudea stranica ne smije zvati druge adrese, pa tamo profili ostaju samo u pregledniku.
- Još nedostaje: ograničenje po IP adresi, oporavak profila i filtar imena. PIN od 4 znamenke štiti od slučajne zamjene, ne od upornog napadača: tko ima pristup pregledniku, iz lokalne kopije može doći do PIN-a.

---

## 8. Statistika, napredovanje, rang liste i dnevni izazovi

### Statistika u pozadini
Igrač ne mora ništa raditi. Svaka završena igra sprema se kao **zapis događaja**: slova, svi odgovori, presude, bodovi, vrijeme pisanja i tko je viknuo STOP. Iz tih zapisa računa se sve ostalo, pa se novi pokazatelji mogu dodati i unatrag, za već odigrane igre.

| Što igrač vidi | Primjer |
|---|---|
| Igre, pobjede, neriješeno, porazi, postotak pobjeda | 24 · 14–3–7 · 58 % |
| Prosjek bodova po rundi i po igri, najbolja igra, najbolja runda | 71,5 po rundi · rekord 455 |
| Niz pobjeda (trenutni i rekordni) | 3 · rekord 6 |
| Koliko puta je igrač viknuo STOP, prosječno vrijeme pisanja | 19× · 52 s |
| **Brzina**: koliko u prosjeku treba do riječi u svakoj kategoriji, najbrža i najsporija kategorija | Grad 4,2 s · najsporije Biljka 21 s |
| Popunjenost i točnost polja | 91 % · 84 % |
| **Kategorije**: prosjek bodova, popunjenost, udio jedinstvenih odgovora | najjača Država 13,2 · najslabija Selo 6,1 |
| **Slova**: prosjek po slovu, najbolje i najteže slovo | najbolje S · najteže F |
| **Riječi**: najčešće riječi, najduža točna riječ, broj različitih riječi | Zagreb 7× · „Sveti Filip i Jakov” |
| Sporne riječi: prihvaćene i odbijene | 12 · 3 |
| Omjer protiv svakog protivnika (u igri s više igrača: tko je imao više bodova), zadnje igre i mjesto | Ivo 5–1–2 · 2. od 5 |
| **Naučeno kroz igru**: riječi koje je igra pokazala nakon runde ili u bazi, a igrač ih je poslije točno napisao | 37 · zadnje: Sinj, Sava |

### Napredovanje
- **Iskustvo i razine s tematskim titulama:** Zaselak → Selo → Općina → Grad → Metropola → Država → Kontinent.
- **Postignuća:** „Cijela abeceda” (pobjeda sa svakim slovom), „Samo ja” (pet puta po 15 bodova u jednoj igri), „Brzi prsti” (STOP prije 30 s), „Poznavatelj sela” (50 prihvaćenih sela).
- **Otok koji raste:** svako mjesto na karti otoka raste s brojem različitih točnih riječi u toj kategoriji (5, 15, 40): zvjezdica, zastavica, zlatni krug.
- Napredak se računa iz iste statistike, pa ne treba poseban sustav.

### Rang liste
- **Rejting** (sličan Elo sustavu) za rangirane online igre, s **ligama koje traju sezonu** od 4 tjedna.
- Rang liste **prijatelja**, **države** i **svijeta**. Zasebna lista vodi se za dnevni izazov.

### Dnevni izazov
- Svaki dan svi igraju **isto slovo i iste kategorije**, s jednim pokušajem i istim vremenom.
- Bodovanje je posebno: 10 bodova za riječ koju je napisalo manje od 5 % igrača, 5 bodova za češće riječi i 2 boda za najčešću riječ. Tako se nagrađuje originalnost na razini cijele zajednice. (Prototip zasad boduje jednostavnije: 10 za točnu riječ, 5 za riječ koju prihvati sudac i bonus za brzinu kad je sve točno, jer se rijetkost može pošteno računati tek kad igra dovoljno ljudi.)
- Nakon izazova prikazuje se zanimljiva statistika: „Najčešći grad na B danas: Beograd (41 %). Bizovac je napisao samo jedan igrač – ti.”
- Niz dana zaredom potiče povratak bez reklama i bez pritiska.

---

## 9. Prijedlozi naziva

1. **STOP!**: najprepoznatljiviji trenutak igre (radni naziv)
2. **Olovke dolje**: ono što svi viknu nakon STOP-a
3. **Slovo po slovo**: jednostavno i opisno
4. **Kockica**: prema bilježnici na kockice na kojoj smo je svi igrali

---

## 10. Monetizacija (bez agresivnih reklama)

- **Igra je besplatna u cijelosti:** solo, lokalni način, online sobe i dnevni izazov. **Nema reklama koje prekidaju igru.**
- **STOP! Plus** (jednokratna kupnja ili mala godišnja pretplata): neograničena povijest statistike, napredni grafovi, privatne sobe do 12 igrača, vlastite kategorije, spremljena „pravila ekipe”.
- **Tematski paketi kategorija:** Nogomet, Film i serije, Glazba (domaća scena), Hrvatski otoci, „Dalmacija”, „Slavonija”, „Zagorje”, a za školu Lektira i Kemijski elementi.
- **Kozmetika:** teme bilježnice (kockice, crte, stara školska, noćna), boje kemijske, rukopisni fontovi i animacije znaka STOP. Ništa od toga ne daje prednost u igri.
- **Za škole i tvrtke:** paket za razred ili team building s turnirom, ljestvicom i vlastitim kategorijama (npr. pojmovi iz struke).
- **Bez plaćanja za prednost:** nema kupovine savjeta, dodatnog vremena ni naklonosti AI suca.
- Neobavezno, samo ako zatreba: reklama na izričit zahtjev igrača (npr. za drugi pokušaj dnevnog izazova), nikad automatski.

---

## 11. Tehnička skica

| Dio | Prijedlog |
|---|---|
| Klijent | PWA (radi i kao aplikacija na mobitelu), kasnije omotač za trgovine aplikacija |
| Stvarno vrijeme | WebSocket sobe, poslužitelj je mjerodavan za sat i STOP; događaji „pronađeno” (igrač, kategorija, ms) bez same riječi |
| Pozadina | Node.js API, PostgreSQL (računi, igre, presude), Redis za sobe |
| AI sudac | jezični model sa strogim JSON odgovorom; presude se pamte i pune rječnik |
| Statistika | zapisi igara (događaji), a agregati se računaju u pozadini i keširaju po igraču |
| Rječnik | kategorije u bazi, regionalni paketi, uređivanje i glasanje zajednice za nove riječi |

---

## 12. Prototip u ovom repozitoriju (2 do 6 igrača)

Prototip dokazuje osnovnu petlju, prijavu i statistiku. Otvara se u pregledniku i ne treba instalaciju (vidi `README.md`).

**Što radi:**
- Prijava **korisničkim imenom i predloženim PIN-om**, na poslužitelju (Supabase), pa se igrač s istim imenom i PIN-om prijavljuje na bilo kojem uređaju i dobiva svoju statistiku („Već imam profil”). Pri povratku igra nudi imena s uređaja. Nakon 5 krivih pokušaja profil se zaključava, svaki put dulje. Bez mreže igra radi s kopijom profila iz preglednika.
- **2 do 6 igrača:** ljudi na istom uređaju (*pass-and-play*, svaki pod svojim profilom) i računala (3 razine, svako s vlastitom razinom). Prvi STOP određuje vrijeme svima nakon njega, a redoslijed se mijenja svake runde.
- **Pravilnik u igri** („Pravila igre” na prijavi, u izborniku i u postavkama): cilj, tijek runde, bodovanje s primjerom za tri igrača, što vrijedi, sporne riječi, igra u društvu, karta, razine računala i kraj igre. Primjer iz pravilnika provjerava se automatskim testom, pa se pravilnik i igra ne mogu razići.
- Točna pravila: izvlačenje slova bez ponavljanja, STOP tek kad su sva polja puna, bodovanje 0/5/10/15, Dž/Lj/Nj kao jedno slovo, opraštanje kvačica, zamjenski nazivi.
- Rječnik od oko 2.000 riječi u 17 kategorija.
- **Karta otoka** sa znamenitošću za svaku od 17 kategorija: figurice skaču na mjesto pronađene riječi, kružići uz mjesto i uz polje pozelene, brojač i vijesti u gornjoj traci, oblačići, snimka ostalih igrača u igri u društvu, bodovi na karti nakon STOP-a i kućice igrača na ekranu prijave.
- Postolje i poredak na kraju igre, svijetla i tamna tema, prilagodba mobitelu i širokom zaslonu.
- Sporne riječi: kad igra jedan čovjek, odlučuje sudac računalo, a kad igra više ljudi, odlučuju ostali igrači. Kad stranica radi unutar Claudea, dostupan je i gumb **„Pitaj AI suca”**.
- **Statistika u pozadini** sa svim pokazateljima iz poglavlja 8 (uključujući brzinu po kategoriji i naučene riječi) i prikazom po igraču.
- **Online soba za 2 do 6 igrača**, svatko na svom mobitelu: domaćin napravi sobu i dobije kod od 4 znaka, ostali ga upišu. Svi pišu istovremeno, kvačice ostalih stižu uživo (bez riječi), prvi STOP zaključava sve, a o spornim riječima glasaju ostali igrači (neriješeno odlučuje sudac računalo). Igrač koji ispadne vraća se s istim imenom. U usporedbi se šalju emoji reakcije. Na javnoj stranici soba ide preko **Supabase Realtime** (prisutnost + brze poruke), a unutar Claudea preko Claudeove sobe uživo; stanje igre drži domaćinov uređaj, a svaki uređaj sam računa iste bodove.
- **Baza odgovora i zanimljivosti** (oko 720 zanimljivosti, svaka država s glavnim gradom) nakon svake runde i u izborniku, s bilježenjem naučenih riječi.
- **Kviz znanja** s ponavljanjem s razmakom, **Šapni mi**, **Vježba** najslabije kategorije i **Moj atlas** (karta svijeta s napisanim državama).
- **Slovo dana** s nizom dana zaredom i ljestvicom na poslužitelju (s najčešćim odgovorima), **postignuća** (19) i **otok koji raste**.
- Prihvaćene riječi kojih nema u rječniku šalju se na poslužitelj kao **prijedlozi za rječnik**.
- Zvuk i vibracija, veća slova, **instalacija na početni zaslon** i igra bez mreže (service worker), traka s kvačicama na mobitelu, način **Munja** (30 s), otkrivanje bodova u usporedbi i **vođena prva igra**.

**Što još nije u prototipu:** rang liste prijatelja i sezone, oporavak profila, nastavak igre kad domaćin izađe, školski način i tematski paketi.

**Sljedeći koraci:**
1. Preuzimanje domaćina u online sobi i mjerodavni sat poslužitelja.
2. Oporavak profila (kôd za oporavak) i ograničenje pokušaja po IP adresi.
3. Pregled prijedloga za rječnik (urednik prihvaća ili odbija) i rast rječnika.
4. AI sudac na poslužitelju s pamćenjem presuda.
5. Školski način (nastavnik slaže kategorije iz gradiva) i prvi tematski paket.

---

## 13. Otvorena pitanja

- Treba li „Selo” prihvaćati samo naselja u Hrvatskoj ili cijelu regiju i svijet? Prijedlog: cijeli svijet, uz regionalni paket kao opciju.
- Smiju li u kategoriji Država vrijediti Engleska, Škotska i Wales? Prijedlog: da, jer tako igra većina.
- Treba li igračima koji pišu nakon prvog STOP-a dati 5 sekundi „milosti”?
- Treba li u igri u društvu prvi STOP vrijediti za sve koji pišu poslije (sadašnje pravilo) ili bi svaki novi, raniji STOP trebao još više skratiti vrijeme onima nakon njega?
- Koliko strog treba biti AI sudac u rangiranim igrama?
- Treba li postojati „skriveni” način bez kvačica uživo, za igrače koji žele igrati potpuno naslijepo kao na papiru?
- Treba li u online sobi, kad domaćin izađe, igru preuzeti sljedeći igrač (sada se igra prekida)?
- Treba li riječ prikazanu u bazi odgovora računati kao „naučenu” tek ako je igrač otvorio njezinu zanimljivost (strože), ili je dovoljno da ju je vidio (sadašnje pravilo)?
- Treba li slovo dana bodovati rijetkost riječi (kao u poglavlju 8) kad bude dovoljno igrača?
- Tko pregledava prijedloge za rječnik i kada prihvaćena riječ ulazi u rječnik za sve?
