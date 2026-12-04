@AGENTS.md

# CLAUDE.md – Clubkey

Les denne før du endrer noe. Den beskriver hvordan prosjektet er bygd, slik at neste økt kan fortsette der forrige slapp.

## Hva dette er
Clubkey er appen og medlemsportalen som gir medlemmene i en golfklubb alt fra klubben på ett sted: booking
(simulator, golfbil, scooter, protimer), baller på rangen, kurs, kafé og proshop, banestatus og varsler.
Navnet betyr «nøkkelen til klubben». Klubber med SafeGolf (kameraer og sikkerhet) får SafeGolf-fanen.
Webapp (Next.js App Router + TypeScript strict + Tailwind v4), mobil først, PWA nå og Capacitor-app senere.
Portalen på klubbens nettside er den samme appen (nordvegen.clubkey.no; i demoen `/nordvegen`).

## Kommandoer
- Next.js 16.4.6 (samme som skjermergolfbil, se `AGENTS.md`): middleware heter `proxy.ts`, dokumentasjonen ligger i
  `node_modules/next/dist/docs/`. `params` er en Promise.
- `npm run dev` · `npm test` · `npm run typecheck` · `npm run build`
- **Kjør `npm test` og `npm run typecheck` før hver commit.**

## Merkevarene
- **Clubkey** er lys og rolig: klubbens flyfoto i toppen, et hvitt ark (`--ck-surface`), `--ck-soft`-kort uten kant,
  svarte pilleknapper, grønn lenkefarge (`--ck-accent`) og skriften Inter. Logoen ligger i `public/brand/` og vises bare
  gjennom `components/brand/ClubkeyLogo.tsx` (negativ på flyfotoet).
- **Klubben** kommer frem gjennom sitt eget flyfoto, sine bilder og sin logo (`config/clubs` → `images`, `logo`).
  Klubbfargene (`colors`) står i konfigurasjonen, men brukes ikke som flater lenger.
- **SafeGolf** vises bare hos klubber med `features.safegolf`: SafeGolf-kortet på forsiden, den hevede knappen midt i
  bunnmenyen og SafeGolf-fanen. Alltid i SafeGolf sitt eget uttrykk (`--sg-*`: banegrønt, signalgrønt, Sora, logo i
  `public/brand/`). Klubber uten SafeGolf ser INGEN spor av det – ingen salg til medlemmene.

## Arkitektur: grensesnitt + mock (som golfbilskjermen)
```
lib/domain/        Rene typer og forretningslogikk. INGEN React, INGEN tjenester. Alt her har Vitest-tester.
  types.ts         Datamodellen (ClubConfig, CourseConditions, Profile, Seller, ShopItem/OrderLine/Order …)
  clubs.ts         Søk, nærmeste klubb, modulene og bunnmenyens faner (navTabs, navTabsInBar)
  home.ts          Forsiden: kortene i Book-karusellen
  courseStatus.ts  Banestatus → åpen / åpen med begrensninger / stengt, og detaljlinja («Sommergreener · golfbil tillatt»)
  weather.ts       Været fra MET Norway / Yr: tolke svaret, vindretning, symbol, ikke vise gamle tall
  color.ts         WCAG-kontrast (klubbfargene og design-tokenene sjekkes, designTokens.test.ts)
lib/services/
  types.ts         Grensesnittene: Clock, ClubRepository, PreferenceStore, AuthService, CourseStatusService,
                   ClubMessageService, TodayService (forsiden: neste booking, status per kort, SafeGolf-tall),
                   WeatherService (Yr), DemoControls
  index.ts         ETT sted der mock eller ekte velges (demomodus = Supabase ikke satt, eller NEXT_PUBLIC_DEMO_MODE=true)
  mock/            Demo. sharedStore.ts: localStorage delt mellom vinduer, så demopanelet styrer appen i iframen
  real/            Ekte: stubber med TODO (Supabase, Vipps). systemClock og yrWeather er ekte.
app/api/vaer/      Været via vår server (MET krever User-Agent med kontakt, MET_CONTACT; cache til Expires).
                   Det ekte været brukes også i demomodus; bare den frittstående demofilen har fast demovær.
lib/hooks/         useServices.ts (useAuth, useCourseConditions …, via useSyncExternalStore), useStatusBar.ts
lib/i18n/nb.ts     ALLE UI-tekster. Ingen hardkodet tekst i komponenter. `useT()` og `fmt()`. sv.ts kommer.
config/clubs/      De fire demoklubbene (ekte logo, bilder, fakta). Ett flagg per klubb: features.safegolf
components/ui/     Felles byggeklosser: PhotoHeader, Sheet, Card, ListCard, BookCard, PillButton, LinkRow,
                   ClubPhoto (bilde eller --ck-soft med ikon), ActionLink, DemoBadge, icons
components/brand/  ClubkeyLogo, SafeGolfLogo, SafeGolfLight (trafikklyset i bunnmenyen)
components/club/   Klubbforside (HomeHero med WeatherLine, SafeGolfCard, RangeCard, BookCarousel, StartTimeRow),
                   TabBar (bunnmenyen), Book, Meg (med neste booking og «Klubben»: banestatus, Meld fra, meldinger)
components/demo/   /demo: iPhone-ramme + panel
supabase/migrations/ Datamodellen med RLS (demoen bruker den ikke)
public/brand/      Clubkey- og SafeGolf-logoene
public/klubber/    Logoer og bilder per klubb + KILDER.md
design/            Skjermbildene designet er laget etter (forsiden)
```
Regler:
- **UI importerer aldri fra `lib/services/mock` eller `lib/services/real`**, bare `getServices()` og hookene.
- Ny ekstern integrasjon: utvid grensesnittet i `lib/services/types.ts`, lag mock + ekte stubb, velg i `index.ts`.
- Ny forretningsregel: ren funksjon i `lib/domain/` med test ved siden av (`*.test.ts`).
- Tid: `services.clock.now()`, aldri `Date.now()` i logikk. (`format.ts` tar `now` inn.)
- Snapshots fra tjenestene må være stabile referanser (SharedStore cacher). Hookene gir `undefined` før hydrering:
  vis en plassholder da, så statiske sider ikke spriker mot det som ligger på telefonen.

## Capacitor senere
Sidene under `app/[klubb]/` bygges statisk (`generateStaticParams`, `dynamicParams = false`), og alt medlemmet ser er
klientkode mot tjenestene. Ikke legg server-only kode (server actions, API-ruter, cookies) i medlemssidene, og ikke
bruk vindusmål som brekker i en WebView (bruk `dvh` og `env(safe-area-inset-*)`). `proxy.ts` gjelder bare webdrift.

## Innlogging og personvern
- Innlogging bare når det trengs: booking og kreditter. Banestatus, kurs, butikk, feilmelding og SafeGolf virker uten.
  Kurs og butikk uten konto får navn og telefon fra Vipps-betalingen.
- Vipps Login (mock: ett trykk → Ola Nordmann, medlem i klubben man logget inn fra). Én konto per person.
- **ABSOLUTT REGEL: SafeGolf-posisjonen fra mobilen er anonym.** Tilfeldig nøkkel per runde, aldri bruker-ID, ingen tabell
  kobler nøkkel til konto, slettes når runden er ferdig (senest samme dag). Kontoen og posisjonen møtes aldri i koden.
  Følg turgåermodusen i Fairview. Det skal finnes en Vitest-test som sikrer at posisjonskallet ikke har bruker-ID (fase 7).

## Design
Tokenene står ETT sted: `app/globals.css` (`--ck-*` for Clubkey, `--sg-*` for SafeGolf, mappet til Tailwind-farger som
`surface`, `soft`, `line`, `ink`, `muted`, `accent`, `sg-green`). Ingen hardkodede farger i komponentene. Bygg skjermer
av komponentene i `components/ui/` – ikke lag nye varianter per skjerm. Det hvite arket 28 px radius øverst, kort 18,
Book-bilder 16, små bilder 12, knapper er runde piller. Stor overskrift 40 px/800/−0,04em (`headline`), ellers `tight`.
Tall med `tabular`. Inter overalt, Sora bare i SafeGolf. Skriftene ligger lokalt i `public/fonts/` (ikke next/font:
den frittstående demoen bygger dem inn).
Forsiden er én skjerm i tre lag: flyfotoet bak alt, toppen (klubb, banestatus som overskrift – aldri en hilsen –, detaljer
og været fra Yr), og det hvite arket fra 258 px (+ safe area) ned til bunnmenyen. Siden scroller aldri; arket scroller
internt på lave skjermer. Innhold i arket må slutte minst 10 px over den hevede SafeGolf-knappen.
Book-karusellen: kort på (skjerm − 36 px) / 2,5, maks 180 px, så tredje kort alltid er kuttet på skjermkanten.
Et bilde som mangler gir `--ck-soft` med modulens ikon (`ClubPhoto`); mangler flyfoto, er toppen mørkegrønn.
Premium og rolig: mye luft, store trykkflater (≥ 44 px), lesbart i sol (tekst ≥ 4,5:1; inaktive faner ≥ 3:1).
Lyst er standard; mørkt og «som telefonen» kan velges i Meg (`data-theme` på `<html>`, settes av skriptet i
`app/layout.tsx` før første maling; valget i `clubkey.tema`, tomt = lyst).
Statusfarger som golfbilskjermen: `go` (åpen/klart), `caution` (begrensninger), `wait`, `stop` (stengt/lyn).
Ikonene i `components/ui/icons.tsx` følger skjermens stil (24-rutenett, tykke runde streker).
Statuslinja på telefonen følger flaten øverst (`useStatusBar` → theme-color og demorammen).
«Demodata» vises på hver skjerm i demomodus.

## Demosiden
`/demo`: appen i en iPhone-ramme (iframe) og et panel: bytt klubb, logg inn/ut, banestatus (golfbilforbud,
vintergreener, stengt), tema, start på nytt. Lynvarsel (fase 6) og «bestilling klar» (fase 3) er lagt inn som
avslåtte knapper. Blokkert i produksjon av `proxy.ts`, og `DemoStage` tegner ingenting utenfor demomodus.
På smal skjerm åpner demoen appen direkte.
`npm run build:demo-page` (scripts/build-demo-page.mjs) lager den samme demoen som én HTML-fil: `standalone/` erstatter
`next/navigation` og `next/link` med en ruter i minnet, `standalone/routes.tsx` speiler `app/`, og appen tegnes rett i
rammen (`DemoStage inline`). Logoer og fonter bygges inn (`assetUrl()` i lib/assetUrl.ts). Ny side i app/ → legg den
også i `standalone/routes.tsx`.

## Faser
1. Grunnmur – **ferdig**: oppsett, arkitektur, i18n, fire klubber, klubbvelger, klubbforside, bunnmeny, Demodata, /demo.
2. Bookingmotoren (simulator, golfbil/scooter med kode, protimer) + mock Vipps-innlogging i flyten + GolfBoxAdapter.
3. Butikken med ordreskjermen for ansatte (`/[klubb]/ansatt/bestillinger`). Gjenbruk `order.ts` fra skjermergolfbil.
4. Ballmaskin og kreditter (transaksjonslogg, BallMachineAdapter).
5. Kurs og trening.
6. Banestatus fra admin, push/banner, lynvarsel (SafeGolf), feilmelding til greenkeeper.
7. SafeGolf-fanen kopiert fra Fairview inn i `modules/safegolf/` (commit-hash i README der).
8. Klubbadmin og «Meg».
Modulene som ikke er bygd ennå viser `ComingSoon` med fasenummeret.
