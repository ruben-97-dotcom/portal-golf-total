# Clubkey

Appen og medlemsportalen for golfklubber: **nøkkelen til klubben**. Medlemmet laster ned én app (og har den samme
portalen på klubbens nettside) og kan booke simulator, golfbil og protimer, kjøpe baller på rangen, melde seg på kurs,
bestille fra kafeen og proshopen, se banestatus og få varsler. Klubber med SafeGolf får SafeGolf-fanen.

Dette er grunnmuren: en klikkbar demo som er den ekte arkitekturen. UI-et snakker bare med tjenestegrensesnitt, og
mock-implementasjonene byttes senere mot Supabase, Vipps, GolfBox og maskinvaren. Se `CLAUDE.md` for detaljene.

## Kom i gang
```bash
npm install
npm run dev
```
Åpne <http://localhost:3000/demo> for demoen med iPhone-ramme og panel, eller <http://localhost:3000> for appen.

**Uten miljøvariabler kjører appen i demomodus** på mock-tjenester og viser «Demodata» på hver skjerm, så ingen tror
tallene er ekte. Se `.env.example`.

| Kommando | Hva |
| --- | --- |
| `npm run dev` | Utviklingsserver |
| `npm test` | Vitest (domenelogikk, klubbkonfigurasjon, kontrast) |
| `npm run typecheck` | TypeScript uten emit |
| `npm run build` | Produksjonsbygg (klubbsidene bygges statisk) |
| `npm run build:demo-page` | Demoen som ÉN HTML-fil (`out-demo/index.html`, alt innebygd) – åpnes rett i nettleseren uten server |

### Dele demoen
- **Vercel:** koble repoet til Vercel (som SafeGolf-appen). Uten miljøvariabler blir det demomodus, og
  `<adresse>/demo` er demosiden med iPhone-ramme og panel.
- **Én fil:** `npm run build:demo-page` lager `out-demo/index.html`. Dobbeltklikk, eller send fila. På PC vises
  telefonrammen med panelet, på mobil appen i full skjerm. Ruteren går i minnet (`standalone/`), som i golfbilskjermen.
- Demoen viser klubbenes ekte logoer: ikke legg den ut offentlig før klubbene har godkjent det.

### Turneringer på klubbens nettside
Samme turneringer, plasser og venteliste som i appen. Lim inn der de skal stå:
```html
<script src="https://www.clubkey.no/turneringer.js" data-klubb="haugaland-test" data-farge="#1f5a3d" defer></script>
```
Har klubben koblet til Stripe, får kunden «Betal nå» etter påmeldingen. Andre påmeldinger på nettsiden (kurs, simulator, arrangement) tar betalt slik:
```html
<script src="https://www.clubkey.no/betaling.js" data-klubb="golf-test" defer></script>
```
```js
const svar = await ClubkeyBetaling.betal({ paamelding: id }); // eller { kurs: id }. Går det ikke: svar.error
```
`id` er svaret fra `public_golf_paamelding` eller `public_golf_kurs_paamelding` (samme som `public_course_signup`, men med `id`). Pris, klubb og
Stripe-konto kommer fra databasen, og kunden kan bare sendes tilbake til domenet klubben er registrert med. Pengene går til klubbens egen
Stripe-konto, som i appen. `/prove-nettside?klubb=golf-test` er en prøveside som ligner på en klubbs nettside.
Har nettsiden en streng sikkerhetsregel (CSP), må den slippe til `www.clubkey.no` (script) og Supabase-adressen (connect).

## Sider
| Rute | Hva |
| --- | --- |
| `/` | Klubbvelger: nærmeste klubb med posisjon, eller søk. Husker valgt klubb (`/?velg=1` for å bytte) |
| `/[klubb]` | Klubbforside på én skjerm: flyfoto, banestatus, været fra Yr, «Driveren i dag», SafeGolf-boksen, Rangeballer, Simulator og Book-karusellen |
| `/turneringer` | Turneringene klubbene har åpnet påmelding for i portalen. `?vis=<id>` er lenken klubben deler, og går rett til påmeldingen |
| `/[klubb]/turnering?id=` | En turnering med påmelding (pris for medlemmer og for andre, venteliste). Vises og meldes av under Meg → Bookinger |
| `/[klubb]/book` | Book: pakkekortet, enkelttimer med pris, startid i GolfBox |
| `/[klubb]/book/simulator` (+ `/bekreftet`) | Simulator: dag, simulator, varighet, ledige tider og booking. Forhåndsvisning med demodata (motoren kommer i fase 2) |
| `/[klubb]/baller` | Rangeballer: saldo, bøtter, rangekort. Forhåndsvisning med demodata (fase 4) |
| `/[klubb]/butikk` | Butikk: pakker og klippekort. Forhåndsvisning med demodata (fase 3) |
| `/[klubb]/kafe`, `/kurs`, `/meld-fra`, `/book/golfbil` … | Kommer i fase 2–6 |
| `/[klubb]/safegolf` | Bare SafeGolf-klubber (fase 7) |
| `/[klubb]/meg` | Meg: Vipps-innlogging (mock), medlemskort, driverlengde, konto og «Klubben» |
| `/demo` | Demosiden. 404 i produksjon |

Designet («glass over flyfoto») er designpakke v4 i `clubkey-design/`. Det appen ikke har ennå (pakker, klippekort,
saldo, ledige tider, dørkode, HCP) er demodata samlet i `lib/preview/demoData.ts`.

## Klubbene i demoen
| Klubb | slug | SafeGolf | Kilde |
| --- | --- | --- | --- |
| Nordvegen Golfklubb | `nordvegen` | Ja | Nettsiden vi har laget (staalestokkeland1997-web/Nordvegen-Golf) |
| Haugaland Golfklubb | `haugaland` | Ja | Nettsiden vi har laget (staalestokkeland1997-web/Haugaland-golf-klubb) |
| Karmøy Golfklubb | `karmoy` | Nei | www.karmoy-golfklubb.no |
| Sola Golfklubb | `sola` | Nei | solagk.no |

Konfigurasjonen ligger i `config/clubs/`. SafeGolf styres med ett flagg per klubb: `features.safegolf`. Modulene slås
av og på i `features.modules` (Karmøy har ikke butikk i demoen). Fakta som ikke står på klubbens nettside er
demodata; hvilke som er bekreftet står i `verified`. Logoenes kilder: `public/klubber/KILDER.md`. **Logoene er til
demo for klubbene – klubben må godkjenne bruken før noe publiseres offentlig.**

## Database
`supabase/migrations/` har hele datamodellen med RLS: clubs, sellers, profiles, club_memberships, resources, bookings,
credit_transactions, courses_offered, enrollments, shop_items, orders, order_lines, course_status, club_messages,
fault_reports og staff_codes. Ingen tabell lagrer SafeGolf-posisjoner koblet til en profil. Demoen bruker ikke databasen.

## Felles med de andre produktene
- Butikken bruker samme modell som golfbilskjermen (ruben-97-dotcom/skjermergolfbil): `ShopItem`, `OrderLine`, `Order`,
  utvidet med selger. Bookingkoden for golfbil (fire sifre) skal passe `BookingService.validateCode` der.
- SafeGolf-fanen kopieres fra SafeGolf-appen (ruben-97-dotcom/fairview) i fase 7. Målet er en felles pakke.
- Statusfarger og ikoner er de samme som i golfbilskjermen.
