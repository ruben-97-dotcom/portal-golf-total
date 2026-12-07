# Prompt til Claude Code: nytt design på Clubkey (glass over flyfoto)

Legg mappen `clubkey-design` i roten av Clubkey-prosjektet. Erstatt en eventuell eldre `clubkey-design`-mappe. Dra skjermbildene i `skjermbilder/` inn i Claude Code, og lim inn alt under streken.

---

## Oppdrag

Clubkey-appen er allerede bygget. **Nå skal designet byttes ut med dette.** Ikke endre datamodell, tjenester eller forretningslogikk som finnes, og ikke fjern funksjoner. Dette designet erstatter alle tidligere designinstrukser (det lyse designet med hvitt ark, det mørke med oransje, marineblått og messing). Der designet viser noe appen ikke har ennå (for eksempel pakker, klippekort eller ballflukt), lag det med demodata bak et tydelig skille, og list det opp i oppsummeringen.

Les guiden i `node_modules/next/dist/docs/` for det du trenger (fonter, bilder, metadata, routing) før du skriver kode, slik `AGENTS.md` sier.

**Fasit** (390 px bredde):

| Skjermbilde | Referanse-HTML | Side |
| --- | --- | --- |
| `skjermbilder/1-forside.png` | `referanse/1-forside.html` | Hjem (ikke innlogget) |
| `skjermbilder/2-book.png` | `referanse/2-book.html` | Book |
| `skjermbilder/3-simulator.png` | `referanse/3-simulator.html` | Simulator: velg tid og book |
| `skjermbilder/4-simulator-bekreftet.png` | `referanse/4-simulator-bekreftet.html` | Booking bekreftet |
| `skjermbilder/5-rangeballer.png` | `referanse/5-rangeballer.html` | Rangeballer |
| `skjermbilder/6-butikk.png` | `referanse/6-butikk.html` | Butikk |
| `skjermbilder/7-meg.png` | `referanse/7-meg.html` | Meg (innlogget) |
| `skjermbilder/8-meg-gjest.png` | `referanse/8-meg-gjest.html` | Meg (ikke innlogget) |

Referanse-HTML-en har alle mål, farger, ikoner og tekster. Åpne den i en nettleser i 390 px bredde og bruk den som fasit for mål og avstander. **Ikke kopier HTML-en inn.** Bygg med prosjektets egne komponenter, Tailwind-tokens og ekte data. Lange sider scroller. Skjermbildene viser hele siden.

## Prinsipper

- Appen skal kunne brukes **uten innlogging**. Toppen er aldri personlig. Innlogging (Vipps) trengs for å booke, kjøpe og se Meg.
- **Glass over bilde:** hver side har et bilde i bakgrunnen (flyfoto på forsiden, uskarpt bilde på undersider), og innholdet ligger i frostede glasskort.
- **SafeGolf** har sitt eget mørkegrønne uttrykk og Sora-fonten, og vises bare for klubber med `features.safegolf`.
- **Gull** brukes bare til salg av pakker og klippekort, så det skiller seg ut.
- Bunnmenyen har fem faner: **Hjem, Book, SafeGolf (midten), Butikk, Meg.** Fanen som før het Kafé heter nå Butikk.

## Design-tokens

Legg alt som CSS-variabler i Tailwind v4 (`@theme`). Ingen hardkodede farger i komponentene.

**Grunnfarger**

| Token | Verdi | Bruk |
| --- | --- | --- |
| `--ck-bg` | `#0A0F0C` | Bakgrunn under bildene |
| `--ck-text` | `#FFFFFF` | Tekst |
| `--ck-muted` | `rgba(255,255,255,.72)` | Dempet tekst |
| `--ck-glass` | `rgba(255,255,255,.14)` | Glasskort |
| `--ck-glass-border` | `rgba(255,255,255,.24)` | Kant på glass |
| `--ck-glass-blur` | `blur(20px) saturate(140%)` | `backdrop-filter` på glass |
| `--ck-on-white` | `#111111` | Tekst på hvite knapper |

**Grønt (SafeGolf og primærknapper)**

| Token | Verdi |
| --- | --- |
| `--sg-green` | `#0E3B2C` |
| `--sg-green-deep` | `#081F17` |
| `--sg-border` | `#2B5A48` |
| `--sg-signal` | `#3CCB7F` (primærknapper, valgt tid, ledig-prikker) |
| `--sg-signal-soft` | `#7FE2AD` (lenker og fremhevet tekst på mørkt) |
| `--sg-text-muted` | `#B5C9BF` |

**Gull (bare pakker og klippekort)**

| Token | Verdi |
| --- | --- |
| `--gold` | `linear-gradient(135deg, #E8C878 0%, #C9A24E 100%)` |
| `--gold-text` | `#E8C878` |
| `--gold-ink` | `#2A2008` (tekst på gull) |
| `--gold-card` | `linear-gradient(160deg, rgba(42,32,8,.92), rgba(15,14,8,.96))`, kant `rgba(232,200,120,.4)` |

**Annet:** `--ck-warn: #FFC857` (siste ledige), `--ck-headwind: #FF9C8A` (motvind), Vipps-knapp `#FF5B24`.

**Typografi**
- **Outfit** (300–800) i hele appen. Sidetitler 38 px/700. Overskriften på forsiden er 36 px i 300 med «åpen» i 700. Seksjonstitler 17–19 px/600, brødtekst 13–15 px.
- **Sora** (600–700) bare i SafeGolf-elementer.
- Last begge med `next/font/google`. Tabulære tall.

**Former:** glasskort 22 px radius, store kort 24–28 px, bilder i kort 14–16 px, knapper og chips er piller (999 px). Trykkflater minst 44 px.

## Felles komponenter

Bygg disse og bruk dem overalt:

- `PhotoBackground`: bilde som dekker siden (`object-fit: cover`) med mørk overgang. Forsiden: `linear-gradient(180deg, rgba(0,0,0,.4) 0%, rgba(0,0,0,.15) 25%, rgba(0,0,0,.55) 48%, rgba(0,0,0,.78) 100%)`. Undersider: bildet er uskarpt (`blur(26px)`) øverst og går over i `--ck-bg` rundt 380 px.
- `PageHeader`: Clubkey-logo (negativ, 20 px) øverst, til høyre en rund knapp på 40 px (profil med initialer, handlekurv eller «Logg inn»). Tittel 38 px og undertittel under.
- `GlassCard`, `Chip`, `PillButton` (hvit, grønn eller gull), `SectionHeader` (tittel og «Se alt →»).
- `FloatingTabBar`: svevende pille 14 px fra sidene og 18 px fra bunnen, 64 px høy, bakgrunn `rgba(20,22,24,.6)`, kant `rgba(255,255,255,.18)`, blur. Aktiv fane er hvit og 700, de andre `rgba(255,255,255,.6)`. **SafeGolf i midten** er en rund knapp på 62 px i `--sg-green` med trafikklyset, 4 px kant `rgba(255,255,255,.9)` og ring `0 0 0 2px --sg-signal`, hevet 34 px over menyen. Klubber uten SafeGolf har fire faner. Under menyen ligger en mørk overgang så innholdet ikke kolliderer.
- `StickyActionBar` (på detaljsider uten bunnmeny): mørk glasslinje nederst med sammendrag til venstre og en stor grønn knapp til høyre (54 px).
- `GoldOfferCard`: se Rangeballer og Butikk.
- `BackButton`: rund glassknapp på 42 px med pil.

## Sidene

### 1. Hjem (forsiden)
**Én skjerm uten scroll** på 390 × 844. Ingenting skal ligge under SafeGolf-knappen i menyen.
1. Topplinje: Clubkey-logo og en glasspille «Logg inn» (innlogget: profilknapp med initialer).
2. Klubblogo (hvit flis 30 px) og klubbnavn. Overskriften er banestatus: «Banen er **åpen**» (eller delvis åpen eller stengt). Under står detaljlinjen fra banestatus.
3. **Værlinje** fra Yr: ikon og temperatur med beskrivelse, vind med en liten pil som peker dit vinden blåser, nedbør og «Yr» til høyre.
4. **Ballfluktlinje** (12 px): «Driveren i dag **198 m** · motvind 185 (rød) · medvind 207 (grønn)». Se utregning under.
5. **SafeGolf-boksen**: `rgba(14,59,44,.9)`, radius 28, padding `18px 16px 16px`, skygge, Sora. Øverst SafeGolf-logoen og en pille «● 4 kameraer live». Så «Skal du ut og spille?» (26 px), teksten «Se hvem som står foran deg på blindhullene før du slår.», og en grønn knapp på 58 px: «Jeg skal ut og spille» med trafikklys og en mørk rund pilknapp. Knappen åpner SafeGolf.
6. **To bildefliser** side om side (112 px høye): **Rangeballer** («Til ballmaskinen», hvit «Kjøp») og **Simulator** («Ledig fra 19:00», hvit «Book»). Navn og status nederst på bildet, knappen øverst til høyre.
7. **Book** og «Se alt →», og en karusell med glasskort (140 px brede, bilde 126 × 80): Golfbil, Protime, **Startid (GolfBox ↗)**, Kurs, Kafé. To kort vises helt og det tredje halvveis.
8. Bunnmeny med Hjem aktiv.

### 2. Book
1. `PageHeader` med «Book» og «Simulator, golfbil, protime og kurs».
2. **Pakkekort** i grønn gradient: «PAKKER OG KLIPPEKORT» og tre små runde bilder, «Kjøp mer, betal mindre», en kort tekst, og en grønn «Se alle pakker» med hvit pilknapp. Kortet går til Butikk.
3. «Book enkelttimer»: glassrader med bilde (56 px), navn, status og pris til høyre («per time» eller «per runde»).
4. Et grønt tips nederst: «Booker du simulator ofte? 10-klipp gir 250 kr per time. Se klippekort →».

### 3. Simulator (detalj)
Ingen bunnmeny, bare `StickyActionBar`.
1. Bilde øverst (360 px) med tilbake- og lagre-knapp, merkelapper (Trackman, Inne, Åpent 07–23), tittel og sted.
2. Tre faktabokser: fra-pris, antall spillere og antall baner.
3. **Klippekort-boks** (grønn kant) hvis medlemmet har klipp: «Du har 6 klipp igjen», og klippet brukes automatisk.
4. Velg dag (dagsstripe), velg simulator (segmentert valg med ledige tider), varighet med pris, og **ledige tider** i rutenett med fire kolonner: valgt i grønt, siste ledige med gul kant, opptatt streket over. Under er en liten forklaring av fargene.
5. Antall spillere med −/+, mersalg («Legg til 4 brus og snacks»), «Inkludert» med haker, og vilkår for avbestilling.
6. `StickyActionBar`: «I dag · 19:00–20:00 · Simulator 2 / **1 klipp** eller 300 kr» og «Book 19:00».

### 4. Booking bekreftet
Grønn hake, «Du er booket!», dørkoden stort i en grønn boks, sammendrag (når, hvor, spillere, betalt med), «Legg i kalender» og «Inviter venner», og mersalg av brus til rommet.

### 5. Rangeballer
`StickyActionBar` i stedet for bunnmeny.
1. Bilde øverst (180 px) med «Maskinen er klar» og «12 matter».
2. **Saldo**: grønn linje «Saldo på ballkortet **240 kr** ≈ 4 bøtter» og «Fyll på».
3. **Velg størrelse**: to kort side om side, **Halv bøtte** (30 baller, 30 kr) og **Full bøtte** (60 baller, 50 kr), med en tegnet bøtte, pris per ball og radioknapp. Valgt kort har grønn kant og grønn bakgrunn.
4. **«Lønner seg»: `GoldOfferCard`** (`--gold-card`, padding `18px 16px 16px`, margin-top 30 px). Et gyllent rangekort (132 × 84, rotert −7°, skygge) stikker opp over kanten til høyre, med 10 baller på rad og klubbnavnet. I kortet: «SPAR 20 %», «Få 10 bøtter for prisen av 8», tre fordeler med gull-hake, prisen **400 kr** med 500 kr strøket over, og en gull-knapp «Kjøp kortet».
5. `StickyActionBar`: «Full bøtte · trekkes fra saldoen / **50 kr** · 190 kr igjen» og «Hent bøtte». Er saldoen for lav, blir knappen «Betal med Vipps».

### 6. Butikk
1. `PageHeader` med «Butikk», «Pakker og klippekort» og handlekurv-knapp (med antall når noe ligger i kurven).
2. To bildefliser (130 px): **Pakker** og **Klippekort**.
3. `GoldOfferCard` for klippekortet til simulatoren: «KLIPPEKORT», «Simulator 10-klipp», fordeler (250 kr per time, gyldig i 12 måneder, kan deles med andre), 2 500 kr med 3 000 kr strøket over, og «Kjøp». Ingen «ukens tilbud»-tekst. Det skal se profesjonelt ut.
4. «Populært nå»: karusell med produktkort (bilde, gull rabattmerke, navn, innhold, pris med førpris og +).
Kafé og proshop ligger **ikke** i Butikk. Kafé-kortet på forsiden åpner den eksisterende bestillingen til hull 9 eller klubbhuset.

### 7. Meg (innlogget)
Medlemskort i grønn gradient (klubb, «Aktivt 2026», navn, medlemsnummer, HCP), to bokser (saldo på ballmaskinen med «Fyll på», kommende bookinger), SafeGolf-klubb («Posisjonen din deles anonymt, aldri med navn»), «Spillet mitt» (**min driverlengde**, hjemmeklubb), «Konto» (varsler, betaling, kvitteringer, personvern) og «Logg ut».

### 8. Meg (ikke innlogget)
Glasskort «Logg inn for å booke og kjøpe» med tre fordeler, Vipps-knapp (`#FF5B24`), og teksten «Banestatus og SafeGolf kan du bruke uten å logge inn.» Under ligger en SafeGolf-lenke.

## Data og regler

**Vær (Yr):** MET Norway Locationforecast 2.0 (`/compact`) med klubbens koordinater, hentet via serveren med `User-Agent` og cache etter `Expires`. Bruk `air_temperature`, `wind_speed`, `wind_from_direction` (vist som N, NØ, Ø, SØ, S, SV, V, NV), `next_1_hours.precipitation_amount` (0 betyr «Tørt») og `symbol_code` for ikon og tekst. «Yr» lenker til yr.no. Hvis været ikke kan hentes, skjules vær- og ballfluktlinjen.

**Ballflukt** (`lib/ballflight.ts` med tester). Utgangspunkt: medlemmets driverlengde fra Meg (standard 200 m), ved havnivå og 20 °C.
- Temperatur: lengde × 0,0018 × (T − 20) (cirka 0,36 m per grad på 200 m).
- Høyde: lengde × 0,012 × (moh ÷ 305). Klubbens høyde over havet legges inn per klubb i konfigurasjonen.
- Luftfuktighet: regnes som 0 (har nesten ingen effekt).
- Vind (v i m/s, 1 m/s ≈ 2,237 mph): motvind −0,75 % per mph, medvind +0,5 % per mph.
- Vis «i dag» (temperatur og høyde), «motvind» og «medvind». Avrund til hele meter. Dette er tommelfingerregler, ikke fasit, og det skal stå i koden.

**Klubbinnstillinger:** `images` (hero, simulator, golfbil, protime, ballmaskin, kurs, kafe, startid), `altitudeM`, koordinater, `features.safegolf`, og pakker og klippekort med pris og førpris. Bildene til Nordvegen ligger i `public/klubber/nordvegen/` og er til demo. Skriv det i `public/klubber/KILDER.md`. Mangler et bilde, brukes en mørk flate med modulens ikon.

**Demodata** som må merkes: saldo, klipp, pakker og priser, «4 kameraer live», ledige tider, «Maskinen er klar», dørkode og HCP.

## Filer i `clubkey-design/`

- `public/brand/`: Clubkey- og SafeGolf-logoer. Flytt dem til `public/brand/`.
- `public/klubber/nordvegen/`: `logo-emblem.png` og `bilder/` (hero, simulator, golfbil, protime, ballmaskin, kurs, kafe, startid).
- `ikoner/`: trafikklyset, faneikoner, vær, vind, retningspil, tilbake, hake og piler. Lag React-komponenter som tar `color` og `size`.
- `referanse/`: fasit-HTML for alle åtte sidene.

## Når du er ferdig

- Kjør tester og typecheck. Ingen eksisterende tester skal brekke.
- Ta skjermbilder av alle åtte sidene for Nordvegen i 390 px bredde og sammenlign med `skjermbilder/`. Rett avvik.
- Sjekk at forsiden ikke scroller på 390 × 844, at tredje kort i Book-karusellen er halvveis synlig, og at ingenting ligger under SafeGolf-knappen eller den faste linjen nederst.
- Sjekk at en klubb uten SafeGolf og uten bilder ser ryddig ut, med fire faner og reserveflater.
- Gi meg en kort oppsummering av hva som er endret, og hva som er demodata.
