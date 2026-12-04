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
- **Klubben** er det medlemmet ser mest av: inne i en klubb dominerer klubbens logo og farger (`ClubShell` setter
  `--club`, `--on-club`, `--club-accent`). Clubkey er en diskret avsender («Levert av Clubkey» nederst på forsiden).
- **Clubkey** har ingen endelig logo: ordmerket ligger i ÉN komponent, `components/brand/ClubkeyLogo.tsx`.
  Nøytral ramme: off-white `#f6f5f1`, mørk tekst `#15171a`, én aksent (messing `#7a5c24`).
- **SafeGolf** vises bare hos klubber med `features.safegolf`: merket «SafeGolf-klubb» på forsiden og SafeGolf-fanen,
  i SafeGolf sitt eget uttrykk (banegrønn `#0E3B2C`, signalgrønn `#3CCB7F`, Sora, logo i `public/merke/safegolf/`).
  Klubber uten SafeGolf ser INGEN spor av det – ingen salg til medlemmene.

## Arkitektur: grensesnitt + mock (som golfbilskjermen)
```
lib/domain/        Rene typer og forretningslogikk. INGEN React, INGEN tjenester. Alt her har Vitest-tester.
  types.ts         Datamodellen (ClubConfig, CourseConditions, Profile, Seller, ShopItem/OrderLine/Order …)
  clubs.ts         Søk, nærmeste klubb, modulene og bunnmenyens faner (navTabs)
  courseStatus.ts  Banestatus → åpen / åpen med begrensninger / stengt
  color.ts         WCAG-kontrast (klubbfargene sjekkes)
lib/services/
  types.ts         Grensesnittene: Clock, ClubRepository, PreferenceStore, AuthService, CourseStatusService,
                   ClubMessageService, DemoControls
  index.ts         ETT sted der mock eller ekte velges (demomodus = Supabase ikke satt, eller NEXT_PUBLIC_DEMO_MODE=true)
  mock/            Demo. sharedStore.ts: localStorage delt mellom vinduer, så demopanelet styrer appen i iframen
  real/            Ekte: stubber med TODO (Supabase, Vipps). systemClock er ekte.
lib/hooks/         useServices.ts (useAuth, useCourseConditions …, via useSyncExternalStore), useStatusBar.ts
lib/i18n/nb.ts     ALLE UI-tekster. Ingen hardkodet tekst i komponenter. `useT()` og `fmt()`. sv.ts kommer.
config/clubs/      De fire demoklubbene (ekte logo, farger og fakta). Ett flagg per klubb: features.safegolf
components/brand/  ClubkeyLogo, SafeGolfLogo, SafeGolfBadge
components/club/   Klubbforside, banestatus, modulknapper, bunnmeny, Meg
components/demo/   /demo: iPhone-ramme + panel
supabase/migrations/ Datamodellen med RLS (demoen bruker den ikke)
public/klubber/    Logoer per klubb + KILDER.md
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
Premium og rolig: mye luft, store trykkflater (≥ 56 px, hansker), lesbart i sol (tekst ≥ 4,5:1), lyst og mørkt tema
(`data-theme` på `<html>`, settes av skriptet i `app/layout.tsx` før første maling; valget i `clubkey.tema`).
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
