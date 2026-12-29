@AGENTS.md

# CLAUDE.md – Clubkey

Les denne før du endrer noe. Den beskriver hvordan prosjektet er bygd, slik at neste økt kan fortsette der forrige slapp.

## Hva dette er
Clubkey er appen og medlemsportalen som gir medlemmene i en golfklubb alt fra klubben på ett sted: booking
(simulator, golfbil, scooter, protimer), baller på rangen, kurs, kafé og proshop, banestatus og varsler.
Navnet betyr «nøkkelen til klubben». Klubber med SafeGolf (kameraer og sikkerhet) får SafeGolf-fanen.
Webapp (Next.js App Router + TypeScript strict + Tailwind v4), mobil først, PWA og app for iPhone og Android (Capacitor).
Portalen på klubbens nettside er den samme appen (nordvegen.clubkey.no; i demoen `/nordvegen`).

## Kommandoer
- Next.js 16.4.6 (samme som skjermergolfbil, se `AGENTS.md`): middleware heter `proxy.web.ts`, dokumentasjonen ligger i
  `node_modules/next/dist/docs/`. `params` er en Promise.
- `npm run dev` · `npm test` · `npm run typecheck` · `npm run build`
- **Kjør `npm test` og `npm run typecheck` før hver commit.**

## Merkevarene
- **Clubkey** er «glass over flyfoto» (designpakke v4 i `clubkey-design/`, fasit for alle sider): hver side har et bilde
  bak (flyfotoet på forsiden, uskarpt så det ikke blir rotete; et uskarpt bilde øverst på undersidene), mørk bunn (`--ck-bg`), hvit tekst og frostede
  glasskort (`glass`). Skriften er Outfit. Primærknappene er signalgrønne, sekundærknappene hvite piller. Logoen ligger i
  `public/brand/` og vises bare gjennom `components/brand/ClubkeyLogo.tsx` (negativ).
- **Gull** (`--gold-*`) brukes BARE til salg av pakker og klippekort (`GoldOfferCard`).
- **Klubben** kommer frem gjennom sitt eget flyfoto, sine bilder og sin logo (`config/clubs` → `images`, `logo`).
  Klubbfargene (`colors`) står i konfigurasjonen, men brukes ikke som flater.
- **SafeGolf** vises bare hos klubber med `features.safegolf`: SafeGolf-boksen på forsiden, den hevede knappen midt i
  bunnmenyen, SafeGolf-radene i Meg og SafeGolf-fanen. Alltid i SafeGolf sitt eget uttrykk (`--sg-*`: mørkegrønt,
  signalgrønt, Sora, logo og trafikklys). Klubber uten SafeGolf ser INGEN spor av det – ingen salg til medlemmene.

## Arkitektur: grensesnitt + mock (som golfbilskjermen)
```
lib/ballflight.ts  «Driveren i dag»: tommelfingerregler for temperatur, høyde og vind (med tester)
lib/preview/       DEMODATA for det designet viser, men appen ikke har ennå (pakker, klipp, saldo, ledige tider,
                   dørkode, HCP). Samlet ett sted og merket; erstattes fase for fase. Ingen forretningslogikk her.
lib/domain/        Rene typer og forretningslogikk. INGEN React, INGEN tjenester. Alt her har Vitest-tester.
  types.ts         Datamodellen (ClubConfig, CourseConditions, Profile, Seller, ShopItem/OrderLine/Order …)
  clubs.ts         Søk, nærmeste klubb, modulene og bunnmenyens faner (navTabs, navTabsInBar)
  basket.ts        Handlekurven (antall per vare, sum): mat og drikke i golfbilen
  booking.ts       Kalenderen (i dag ut neste måned, månedsrutenett), starttider og om en økt får plass, protimer
                   (lessonStarts/lessonFits), og fristen for mat og drikke i golfbilen (canAddExtras: 24 t før start)
  courses.ts       VTG-kurs: neste kurs i sesongen (april–september) ut fra klubbens `vtg.schedule`
  home.ts          Forsiden: bildeflisene (rangeballer, simulator) og kortene i Book-karusellen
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
config/clubs/      De fire demoklubbene (ekte logo, bilder, fakta) og testkunden golfTest.ts og haugalandTest.ts. Ett flagg per klubb: features.safegolf
components/ui/     Felles byggeklosser: PhotoBackground, GlassCard, Chip, PillButton (white/green/gold/glass/vipps),
                   SectionHeader, StickyActionBar, GoldOfferCard, BackButton, PhotoTile, GlassRow,
                   ClubPhoto (bilde eller mørk flate med ikon), ActionLink, DemoBadge, icons
components/brand/  ClubkeyLogo, SafeGolfLogo, SafeGolfLight (trafikklyset i bunnmenyen)
components/club/   BookingParts (Fact, Legend, Segmented), DatePicker (månedskalender), GolfCartPage + GolfCartBookedPage,
                   Screen + PageHeader (undersidene), FloatingTabBar (TabBar.tsx), forsiden (ClubHome: HomeHero med
                   WeatherLine og ballflukt, SafeGolfCard, HomeTiles, BookCarousel), BookIndex, SimulatorPage,
                   BookedPage, RangePage + RangeFetchPage, ProtimePage + ProBookedPage, VtgPage + VtgBookedPage,
                   ShopPage (saldo for alle, klippekort og pakker i lister, filter), MyBookingsPage (Meg → Bookinger og
                   mat og drikke til golfbilen), MePage (gjest/innlogget + «Klubben»: banestatus, Meld fra,
                   meldinger, om klubben)
components/game/   Banespillet (se «Banen i 3D»): scene.ts er 3D-motoren (three.js), resten er sidene oppå
lib/domain/course/ Banespillet uten React: banen, ballflukt, forslag, runden, golfbilen og forholdene (med tester)
lib/game/          Henter banefilene, og husker runden på telefonen
scripts/build-course.py Pakker en 3D-modell av en bane til public/bane3d/<bane>
components/demo/   /demo: iPhone-ramme + panel
supabase/migrations/ Datamodellen med RLS (demoen bruker den ikke)
public/brand/      Clubkey- og SafeGolf-logoene
public/klubber/    Logoer og bilder per klubb + KILDER.md
public/varer/      Produktbilder til mat og drikke i golfbilen (Open Food Facts, CC BY-SA) + KILDER.md
design/            Skjermbildene designet er laget etter (forsiden)
```
Koblingen til Syntriq-portalen (ekte bookinger):
```
config/clubs/*.ts → syntriq: { slug }   Slår koblingen på for klubben. Bare testkundene (golfTest.ts, haugalandTest.ts) har den (test i clubs.test.ts).
lib/domain/portal.ts                    Typer, ledige tider (norsk tid), tolkning av svarene, kontaktkrav
lib/services/real/syntriqClient.ts      Anonym RPC med fetch (ingen cookies, innlogging eller referrer)
lib/services/real/syntriqPortal.ts      PortalService: tider, golfbil, kurs, baller, mine bookinger, avbestilling
lib/services/real/syntriqCourseStatus.ts Banestatus fra portalen for koblede klubber, ellers mock/Supabase
components/live/                        Sidene mot portalen. ForClub velger live eller forhåndsvisning per klubb
supabase/syntriq/                       SQL-en som er kjørt i portalens database (funksjonene public_clubkey_*)
lib/services/real/syntriqAccount.ts     Kontoen (Apple/Google): økt, synk av bookinger mellom telefoner, klubbvalg, sletting
supabase/functions/clubkey-konto/       Innlogging med Apple og Google (Edge Function). core.ts er ren logikk med tester
supabase/functions/clubkey-betaling/    Betaling med Stripe Connect (Edge Function). core.ts er ren logikk med tester
```
- **Golf Test** (`/golf-test`) er testkunden, både i portalen og her. Alt som testes mot portalen, testes DER.
- **Haugaland Golfklubb Test** (`/haugaland-test`, `config/clubs/haugalandTest.ts`) er en egen testkunde som viser hvordan alt kan se ut for klubben, med
  Haugaland Golfbane i 3D (bane-nøkkel `haugaland` i `bane3d`, eget nullpunkt og `kx`). Egen kunde i portalen (`db/haugaland-test-2026-12-24.sql` i
  portal-syntriq, kjørt 24.12.2026). Den ekte klubben (`haugaland-golf` i portalen, `/haugaland` her) er i bruk og røres ALDRI. SafeGolf-appen vises fra
  app.safegolf.no/haugaland-test (`safegolfApp`).
- **Betaling (Stripe Connect):** hver klubb har sin egen Stripe-konto (`stripe_tilkoblinger`), og betalingen skjer rett på den.
  Den samme koblingen brukes på klubbens nettside (`public/betaling.js`, handlingen `nettside` i `core.ts`; `db/golf-felles-betaling-*.sql` i portal-syntriq,
  på arbeidsgrenen fra 29.12.2026, ikke lagt ut). Pris og klubb kommer fra databasen, og kunden sendes bare tilbake til `tenants.domain`
  eller prøvesiden `/prove-nettside`. Hvert salg har `kanal` (app/nettside) og ordrenummer per klubb. Merkelappene hos Stripe lages av
  `clubkey_betaling_merke` og skal aldri ha noe om kunden. Delvise refusjoner og tapte kortklager gjort hos Stripe føres av webhooken
  (`charge.refunded` og `charge.dispute.*`, må være valgt på Connect-webhooken). Klubben betaler tilbake fra portalen: databasen setter
  `refunderes`, og `status` gjør refusjonen. Utleggingen går i rekkefølge: database, `clubkey-betaling`, appen, portalen.
  Man booker først og kan så betale i appen (`PayButton` → Stripe → `/[klubb]/betaling?id=`); ellers betales det til klubben.
  I SafeGolf vises betalingen inne i appen (`StripeSheet`, Stripes eget skjema) når `STRIPE_CONNECT_PUBLIC_KEY` (`pk_…`, samme modus som
  den hemmelige nøkkelen) er satt; ellers, i mobilappen og på PC åpnes Stripe som før. Vipps må alltid åpnes, og `lib/shopReturn.ts` fører kunden
  tilbake til hullet. `EMBED_VERSION` i `core.ts` må følge `@stripe/stripe-js` (test). Baller må betales før koden lages. Reglene, beløpet og hvem som eier hva står i databasen
  (`supabase/syntriq/clubkey-betaling-2026-12-22.sql`), og Stripe er fasit for om noe er betalt. Full refusjon til 24 timer
  før start (`REFUND_HOURS` og SQL-en må være like). Testpenger gjelder bare demokunder, ekte penger bare ekte klubber.
  Kjørt i portalen 21.12.2026. Begge serverfunksjonene er lagt ut. De i portal-syntriq (e-post, `stripe-oppsett`) legges ut automatisk når
  de endres på main (nytt token 23.12.2026, må byttes når det utløper); `clubkey-*` her i repoet legges ut for hånd. Nordvegen, Karmøy, Sveio og
  Haugaland har nettsider i drift og skal ikke endres: de står i `UENDRET_AVSENDER` i `notify-events` og får samme e-post som før. Til klubben er koblet til viser appen «Betales til klubben». Nøklene `STRIPE_CONNECT_KEY` og
  `STRIPE_CONNECT_WEBHOOK_SECRET` ligger bare som hemmeligheter på serveren. Klubben kobler til selv i kundeportalen
  (repoet portal-syntriq: Innstillinger → Betaling, `db/stripe-oppsett-*.sql`, serverfunksjonen `stripe-oppsett`), bare
  administratoren i klubben, og bare med `golf_clubkey` på. Klubbkontoene lages og leses i Stripes
  Accounts v2 (v1 avvises for nye plattformer); betaling og refusjon går fortsatt i v1. SQL-en her må kjøres før den i portalen. Det er én nøkkel for
  hele plattformen, så testkunden og ekte klubber kan ikke ta betalt samtidig før begge funksjonene får hver sin nøkkel.
- **Konto (Apple og Google):** valgfri, man kan alltid booke uten. Medlemmene ligger ALDRI i portalens innlogging (`auth.users`),
  men i egne tabeller (`supabase/syntriq/clubkey-konto-2026-12-22.sql`) som bare serverfunksjonen når. Ikke bytt til Supabase Auth:
  da ville hvem som helst med en Google-konto blitt portalbruker. Siden er `/[klubb]/logg-inn`, kortet ligger på Meg.
  Etter første innlogging velger man klubbene man er medlem i, «en annen klubb» eller «ikke medlem» (`klubber`: null = ikke spurt,
  tom = ikke medlem). Det er bare det personen selv sier, og gir ALDRI medlemspris før klubben har bekreftet det.
  Knappene vises bare for det som er satt opp (hemmelighetene står i `clubkey-konto/index.ts`). `CLUBKEY_KONTO_SECRET` byttes aldri.
  Apple og Google med samme e-post er to kontoer. I Capacitor-appen er innloggingen skjult: den trenger en lenke tilbake til appen
  og Apples egen innlogging (bygges før App Store). SQL-en og funksjonen er lagt ut i portalen 22.12.2026.
  Google er satt opp 23.12.2026, foreløpig bare for testbrukere hos Google. Apple gjenstår; til hemmelighetene er lagt inn, vises ikke den knappen.
- **Forsiden for innlogging** (`components/welcome/`, bare testkundene, `useWelcome`): Google, Apple («Kommer snart» til nøklene er inne), videre uten
  konto, og nederst turmodus: en ren lenke til app.safegolf.no/tur med klubben, aldri noe om kontoen (`WalkLink`, test i `anonymousPosition.test.ts`).
- **Face ID og fingeravtrykk** (passnøkkel, `clubkey-konto/passkey.ts`): slås på etter første innlogging, og serveren får bare en offentlig nøkkel.
  IKKE lagt ut ennå. Rekkefølge: `clubkey-konto-passnokkel-2026-12-28.sql`, så serverfunksjonen `clubkey-konto`, så hemmeligheten `CLUBKEY_PASSNOKKEL=true`.
  Til da svarer serveren uten `passnokkel`, og appen viser ingenting om det. `CLUBKEY_KONTO_SECRET` røres ikke.
- **Klubbmål på forsiden** (`BonusWidget`, bare testkundene): start-, måneds- og sesongbonus under Book. Uten bonus fra portalen vises `demoBonus`, merket «Eksempel».
- **Medlemskap:** velger man en koblet klubb, får klubben en forespørsel (`clubkey_medlemskap`,
  `supabase/syntriq/clubkey-medlem-2026-12-23.sql`), og svarer i kundeportalen (Medlemmer, `db/golf-medlemmer-*.sql`), der den også
  kan laste opp medlemslisten å sammenligne med. Ingen bekreftes automatisk. Bare «bekreftet» gir medlemspris (`medlemspris_ore` på varen,
  `withMemberPrices`), og databasen avgjør det på nytt ved kjøp ut fra økten. Appen sender økten bare for bekreftede medlemmer
  (`memberKey`), og bare med kjøp i butikken. SafeGolf har sin egen klient. Rekkefølge i portalen: `tilgang-per-person`,
  `clubkey-butikk`, `clubkey-medlem`, `golf-butikk`, `golf-medlemmer`, så serverfunksjonene, så kundeportalen. SQL-en og serverfunksjonene er lagt ut 23.12.2026; siden i
  kundeportalen venter på at PR-en i portal-syntriq slås sammen. Prøves med en ekte forespørsel når Google eller Apple er satt opp.
- **Sider utenfor appen** (Stripe, Apple, Google) åpnes med `leaveTo()` (`lib/leave.ts`), ellers stopper de i telefonrammen på PC.
- **Butikken:** varer, menyer, lager og bestillinger ligger i portalen (`supabase/syntriq/clubkey-butikk-2026-12-22.sql`), og klubben
  styrer dem i kundeportalen (portal-syntriq: `page-golf-butikk.jsx`, `db/golf-butikk-*.sql`). Kjøres i rekkefølgen
  `tilgang-per-person`, `clubkey-butikk`, `golf-butikk`. Pris og lager avgjøres alltid i databasen. `steder` på varen sier hvor den
  selges (appen, nettsiden, golfbilskjermen, SafeGolf; bare appen er koblet til ennå), `anledninger` når den kan bestilles til.
  Regler: `lib/domain/shop.ts`. Handlekurven: `lib/hooks/useCart.ts`.
- **Boblen** (`OrderBubble`, `inBubble` i `lib/domain/shop.ts`): en bestilling som er på vei, ligger i en boble som kan flyttes, på alle sider:
  mottatt, gjøres klar, klar, hentet, og så 1–5 stjerner og kommentar. Når kunden avslutter, står kjøpet under «Bookinger og kjøp»
  (kommende øverst, tidligere under, `splitBookings`). Skal den hentes om mer enn to timer, står den der så lenge. Klubben ser svaret på bestillingen i
  kundeportalen. SQL: `clubkey-butikk-tilbakemelding-2026-12-23.sql` (kjørt 23.12.2026), etter `clubkey-butikk`. Bare den
  siste bestillingen spør om tilbakemelding i boblen; eldre kan besvares under «Bookinger og kjøp».
- **Hentetid:** klubben skriver hvor mange minutter hver vare tar å lage (`lagetid_min`, det som tar lengst gjelder). Kunden velger «Så fort den
  er klar» med et anslag, eller et klokkeslett som ikke er tidligere, og kan endre det til klubben har begynt (`components/live/PickupTime.tsx`,
  `public_clubkey_butikk_hentetid`). Databasen avgjør. Anslaget tar ikke hensyn til kø. SQL-en står i `clubkey-butikk`, `clubkey-butikk-tilbakemelding` og
  portalens `golf-butikk`; kjørt i portalen 23.12.2026.
- **Bestillingsskjermen** (`/store`, `components/store/`, bare web, tenkt på www.clubkey.no/store): kobles til med en engangskode fra
  portalen, uten innlogging. Stasjonene er kjøkken (mat og drikke), proshop (resten), alle og tavle (bare numre). Arbeidsflyten
  er klubbens egen (portalen: Butikk → Åpning og skjermer → «Slik jobber vi»): hva stedene heter, hvor kunden henter, og hvem som
  samler bestillinger fra begge (`samling`: kjokken, proshop eller felles disk). Det andre stedet trykker «Levert til …», og bare den
  som samler, gir kunden beskjed med hentenummeret. Er alt fra ett sted, leverer det ut selv. Kunden får beskjed så lenge
  appen er åpen. Ordentlige push-varsler kommer med App Store-appen. Skjermene får aldri telefon eller e-post, tavla aldri navn.
- **SafeGolf i Clubkey** (`SafeGolfEmbed`, `lib/domain/safegolfBridge.ts`): SafeGolf-appen (repoet app-safegolf) vises i en ramme når klubben har
  `syntriq.safegolfApp`. Den settes først når banen ligger ute på app.safegolf.no; uten den vises den gamle delingssiden. Clubkey eier den
  anonyme delingen og butikken. Rammen får bare den tilfeldige nøkkelen, og bare mens det deles (og om det deles, innstillingene og TrackMan-tallene, hver for seg), så «spill igjennom» virker (faste svar, aldri fri tekst).
  **Butikken åpnes inne i SafeGolf** (`SafeGolfShop`, et ark over rammen, som blir stående på hullet): bare varene klubben har krysset av for SafeGolf
  (`steder`), alltid «nå», med egen handlekurv, kasse og betaling der, og den samme boblen. Laget kjenner kunden, og får derfor aldri vite noe om
  delingen (test i `anonymousPosition.test.ts`). SQL: `clubkey-butikk-2026-12-22.sql` (sted `safegolf`), test i `clubkey-butikk-safegolf.test.sql` (lagt ut 26.12.2026; mat, drikke og baller er krysset av hos testkundene). Betalingen inne i laget er ikke prøvd med ekte Stripe ennå. Hullene der butikken foreslås, velger klubben i
  kundeportalen (`golf_butikk.popup_hull`). Banen fyller hele skjermen: bryteren for delingen, turneringsmodus og veien
  tilbake ligger i «Innstillinger» på hullet i SafeGolf. SafeGolf sier fra om det i «hei» (`innstillinger: true`); uten det viser Clubkey sin egen linje øverst.
  Ja eller nei til deling huskes på telefonen (aldri nøkkelen), og et ja starter delingen neste gang, med ny nøkkel. I turneringsmodus vises bare lengder fra kartet.
  Flaggene kommer fra Flaggplassering. SQL: `db/safegolf-clubkey-*.sql` i portal-syntriq (kjørt 23.12.2026). På for begge testkundene.
- **Ark over banen:** butikken (`components/ui/Sheet.tsx`), og innstillinger, score, spill og turnering i SafeGolf (`components/felles/Ark.tsx` der) åpnes likt: opp fra
  bunnen, og lukkes med krysset øverst til høyre eller ved å dra toppen ned. Grensene for draget er de samme (`lib/dragDown.ts` og `lib/ark.ts` der). `StickyActionBar` legger seg nederst i arket
  av seg selv. `Sheet` skal ligge inne i `FullScreen`. I SafeGolf gjelder det foreløpig bare testkundene.
- **TrackMan** (Meg → TrackMan, `TrackmanPage`; fra «Lengdene mine» i SafeGolf åpnes de i et ark over banen, `SafeGolfNumbers`, man forlater aldri hullet; `lib/domain/trackman.ts`, `lib/hooks/useTrackman.ts`): tallene per kølle, bare for klubber med
  `safegolfApp`. De ligger på telefonen, og i kontoen når man er logget inn (`supabase/syntriq/clubkey-trackman-2026-12-24.sql` og handlingen `trackman` i
  `clubkey-konto`; lagt ut 24.12.2026). SafeGolf-rammen får dem i en egen melding (`numbersMessage`), bare tall,
  aldri sammen med nøkkelen til runden, og SafeGolf sender dem aldri til en server. Der brukes de i «Simuler slag» og til «kan du slå»: lengste kølle med
  rull pluss 10 %. SafeGolf legger på GPS-feil, medvind, nedoverbakke og tynn luft (`lib/hull/sikkerhet.ts` der, bare Golf Test). Uten tall gjelder 250 meter, og uten driver aldri mindre enn 250.
- **Banen i 3D** (`/[klubb]/info/spill`, `GamePage`): spill banen med egne lengder fra TrackMan (ellers vanlige lengder), eller kjør fritt rundt i golfbil.
  Bare klubber med `course3d` i konfigurasjonen, foreløpig bare `haugaland-test` (test i clubs.test.ts). Været er det som er nå fra Yr, eller det spilleren
  velger, og det påvirker slagene. «Tips» viser hvordan hullet bør spilles (`plan.ts`). Fysikken er en tilnærming (`shot.ts`): sprett, rull og vind er
  tilpasset vanlige tall, og flaggene er ikke de ekte plasseringene. På greenen og ved chip (under 40 m) siktes det rett på
  hullet med omtrentlig fart, og kurven vises ikke: man leser helningen av rutenettet med kuler (`green.ts`), som bruker samme helning som ballen. Alt skjer på telefonen, ingenting sendes. three.js lastes bare på denne siden.
  Ny bane: `python3 -I scripts/build-course.py <bane3d-mappen i portal-syntriq> <nøkkel> <mappe>`, og skriv kildene i `public/bane3d/KILDER.md`.
- **Feltet bak klokka** (iPhone): bildet i SafeGolf, slagsimulatoren og spillet går helt opp. Der Safari ikke slipper bildet bak klokka, får feltet fargen øverst i bildet
  (`useStatusBar(…, true)`, `scene.onEdge`, og meldingen `safegolf:kant` fra SafeGolf). SafeGolf får plassen klokka tar med `clubkey:kant`. Bare prøvd i Chromium.
  Sidene ligger i `FullScreen` (`lib/runway.ts`): i en fane i Safari gir alt som er `fixed` i full bredde øverst en ensfarget stripe, så de ligger i vanlig flyt og er
  rullet litt ned. De går også ned bak knappene til Safari. Bruk `absolute`, `var(--top)` og `var(--bottom)` inne i dem, aldri `fixed` eller `env(safe-area-inset-*)`.
  SafeGolf får begge med `clubkey:kant` (`topp`, `bunn`), når den sier fra i «hei» at den kjenner dem.
- **Green i 3D i SafeGolf** (app-safegolf: `public/bane3d/safegolf.js`): knappen «Green» viser den ekte 3D-modellen på skrå, med flagget der Flaggplassering sist fant det, når det var,
  og helningen som rutenett med kuler, som kan slås av. Av i turneringsmodus. Bare baner med 3D-modell.
- **Golfbil, 9 eller 18 hull** (`supabase/syntriq/clubkey-golfbil-hull-2026-12-27.sql`, `public_clubkey_golfbil` og `public_clubkey_book_golfbil_hull`): 18 hull er klubbens vanlige leie. 9 hull vises bare når klubben
  har satt leietid og pris for det (`rentalHours9`, `price9`, i kundeportalen under Golfbiler → Biler og innstillinger); nå bare testkundene. Appen bruker sine egne funksjoner, og `public_book_buggy` og
  `public_get_buggy_availability` er urørt: 18 hull skal gi de samme tidene som dem (test i `clubkey-golfbil-hull.test.sql`).
- **Slagsimulatoren** (`ShotSimulator`, `lib/domain/course/place.ts`, `lib/hooks/positionOnce.ts`): «Simuler slag» på hullet i SafeGolf åpner et lag over rammen med motoren fra banespillet: velg
  kølle, slå fra der du står (eller en tee, eller der ballen ligger), med egne lengder og været nå. Bare klubber med `course3d`; ellers brukes simulatoren i SafeGolf. Posisjonen leses én
  gang, ligger i minnet og sendes ikke noe sted, og laget kjenner ikke delingen (test i `anonymousPosition.test.ts`). Flagget kommer fra SafeGolf og brukes bare når det står på greenen.
  Kameraet i 3D stiller seg selv så ball, landing og green ligger mellom linja øverst og panelet nederst (`show` i `scene.setView`, `useCover`, `lib/domain/course/frame.ts`). Gjelder også banespillet.
- **Nødfunksjon i SafeGolf** (app-safegolf og safegolf-portal, SQL-en kjørt 24.12.2026, bare med `golf_clubkey`): «Ring 113», møtepunkt og hjertestartere, og
  alarm til klubben med åpningstider. Appen varsler ALDRI 113. Alt om en alarm slettes senest etter 24 timer. Gjenstår: leverandør av SMS og oppringning
  (eieren velger), varsel til spillere i nærheten (trenger push), og juridisk kontroll av `docs/nodfunksjon-personvern.md` i safegolf-portal.
- **Klubbene holdes adskilt:** hver spørring er bundet til klubbens id OG nøkkelen til bookingen. Nye funksjoner skal testes
  med to klubber, som i `clubkey-betaling.test.sql` (kjøres i en tom lokal Postgres, aldri mot portalen).
- **ABSOLUTT REGEL: ikke rør golfbilbookingen Haugaland Golfklubb bruker i portalen** (bookinger, innstillinger,
  `public_book_buggy`, `public_get_buggy_availability`). De bruker den til egen oversikt. Endringer i portalen skal bare
  legge til, bak modulen `golf_clubkey`, som er av hos alle ekte klubber. Sammenlign innstillingene før og etter.
- En ekte klubb kobles på bare når klubben har bestemt det: `golf_clubkey` på i portalen
  (bryteren «Clubkey-appen» under Golfmoduler i admin-portalen; appen følger den) OG `syntriq` i konfigurasjonen.
- Koblede klubber viser aldri tall fra `lib/preview/`. Man booker med navn, mobil og e-post, og
  telefonen beholder en nøkkel per booking. Baller er testkjøp (bare demokunder) til Stripe er koblet til.

Regler:
- **UI importerer aldri fra `lib/services/mock` eller `lib/services/real`**, bare `getServices()` og hookene.
- Ny ekstern integrasjon: utvid grensesnittet i `lib/services/types.ts`, lag mock + ekte stubb, velg i `index.ts`.
- Ny forretningsregel: ren funksjon i `lib/domain/` med test ved siden av (`*.test.ts`).
- Tid: `services.clock.now()`, aldri `Date.now()` i logikk. (`format.ts` tar `now` inn.)
- Snapshots fra tjenestene må være stabile referanser (SharedStore cacher). Hookene gir `undefined` før hydrering:
  vis en plassholder da, så statiske sider ikke spriker mot det som ligger på telefonen.

## iPhone- og Android-appen (Capacitor)
Samme kode, to bygg (`next.config.ts`): web med alt, og app (`npm run build:app`) som statiske filer i `out/`, pakket i
`android/` og `ios/`. Filer som bare gjelder web heter `*.web.ts(x)` (`/api/vaer`, `/demo`, `/store`, `/innsjekk`, `proxy`) og er ikke med i appen.
- Capacitor-CLI-en krever Node 24 (`npx -p node@24 -c 'npm run build:app'`). Android: `cd android && ./gradlew assembleDebug`
  (JDK 21, SDK 37). iPhone må bygges i Xcode på en Mac: `npx cap open ios`.
- `appId` er `no.clubkey.app` og kan ikke endres etter første publisering.
- Været i appen krever at webappen ligger ute: sett `NEXT_PUBLIC_API_BASE` ved bygget. Uten den skjules værlinja.
- Posisjon går gjennom `devicePosition.ts`, bare mens appen er i bruk. Ikke legg til bakgrunnsposisjon uten at brukeren har
  bestemt det. Android har `allowBackup=false`, så bookingnøklene ikke havner i en sikkerhetskopi.

Sidene under `app/[klubb]/` bygges statisk (`generateStaticParams`, `dynamicParams = false`), og alt medlemmet ser er
klientkode mot tjenestene. Ikke legg server-only kode (server actions, API-ruter, cookies) i medlemssidene, og ikke
bruk vindusmål som brekker i en WebView (bruk `dvh` og `env(safe-area-inset-*)`). Bruk Next-lenker mellom sidene: en full
sidelasting i appen starter på forsiden.

## Innlogging og personvern
- Innlogging bare når det trengs: booking og kreditter. Banestatus, kurs, butikk, feilmelding og SafeGolf virker uten.
  Kurs og butikk uten konto får navn og telefon fra Vipps-betalingen.
- Vipps Login (mock: ett trykk → Ola Nordmann, medlem i klubben man logget inn fra). Én konto per person.
- **Tilbud er bare for medlemmer i klubben** (`lib/domain/membership.ts`, `useOfferAccess`): pakker, klippekort,
  rangekort og klipp på simulatoren. Ikke innlogget eller gjest (medlem i en annen klubb) → vanlig pris; i butikken ser
  de prisene («Medlemspris», hengelås, «Kun medlemmer») med `MembersOnlyCard` øverst (logg inn / bli medlem), men kan ikke kjøpe.
  Rangekortet vises også ved ballmaskinen for alle, med «Kun medlemmer» i stedet for «Kjøp». Demopanelet kan gjøre den innloggede til gjest i klubben («Medlemskap»).
- **ABSOLUTT REGEL: SafeGolf-posisjonen fra mobilen er anonym.** Tilfeldig nøkkel per runde, aldri bruker-ID, ingen tabell
  kobler nøkkel til konto, slettes når runden er ferdig (senest samme dag). Kontoen og posisjonen møtes aldri i koden.
  Følg turgåermodusen i Fairview. Det skal finnes en Vitest-test som sikrer at posisjonskallet ikke har bruker-ID (fase 7).
  Bygd i `lib/domain/anonymousPosition.ts` og `lib/services/real/syntriqSafeGolf.ts`, voktet av `anonymousPosition.test.ts`
  (nøyaktige felter, forbudte importer, ny nøkkel per deling, sletting ved stopp). Ikke mykne den testen.

## Design
Fasiten er `clubkey-design/` (skjermbilder og referanse-HTML i 390 px). Tokenene står ETT sted: `app/globals.css`
(`--ck-*` for Clubkey, `--sg-*` for SafeGolf og primærknapper, `--gold-*` for pakker og klippekort), mappet til
Tailwind-farger (`bg`, `glass`, `muted`, `faint`, `sg-signal`, `gold-text` …) og verktøy (`glass`, `bg-gold`,
`bg-gold-card`, `blur-bar`). Ingen hardkodede farger i komponentene. Bygg skjermer av komponentene i `components/ui/`.
Former: glasskort 22 px radius, store kort 24–28, bilder i kort 14–16, knapper og chips er piller. Sidetitler 38/700,
forsidens overskrift 36/300 med statusordet i 700 («Banen er **åpen**»), seksjonstitler 17–19/600, brødtekst 13–15.
Outfit overalt, Sora bare i SafeGolf. Tall med `tabular`. Skriftene ligger lokalt i `public/fonts/` (ikke next/font:
den frittstående demoen bygger dem inn).
Forsiden er én skjerm på 390 × 844 (scroller ikke; lavere skjermer scroller): toppen (Clubkey og «Logg inn»/initialer,
klubben, banestatus som overskrift – aldri en hilsen –, detaljlinja, været fra Yr og «Driveren i dag»), klubbens
påminnelse om den har en (`homeReminder`, f.eks. Haugaland: registrer deg i proshopen; da mister SafeGolf-boksen
underteksten så alt får plass, og påminnelsen vises først som en boks man krysser ut, `ReminderPopup`, én gang per gang appen åpnes), SafeGolf-boksen,
to bildefliser (Rangeballer, Simulator) og Book-karusellen (140 px glasskort, tredje kort halvveis synlig).
Hos koblede klubber (foreløpig testkundene) har bunnmenyen Info i stedet for Meg (`/[klubb]/info`, `InfoPage`: banestatus, klubbens turneringer som
eksempler, om klubben). Meg ligger øverst til høyre på Hjem, Book, Butikk og Info,
og viser alle klubbene man har valgt med svaret fra hver (`MyClubs`, også på `/meg`).
Bunnmenyen svever (14 px fra sidene, 18 px fra bunnen) med en mørk overgang under; SafeGolf i midten er hevet 34 px.
Ingenting ligger under SafeGolf-knappen. Detaljsidene (simulator, rangeballer) har `StickyActionBar` i stedet for
bunnmenyen (`hidesTabBar` i TabBar.tsx). Et bilde som mangler gir en mørk flate med modulens ikon (`ClubPhoto`).
Trykkflater ≥ 44 px, tekst ≥ 4,5:1 (designTokens.test.ts legger gjennomsiktige farger over bunnen før kontrasten regnes).
Temavalget i tjenestene (`clubkey.tema`) finnes fortsatt, men designet har ett mørkt uttrykk.
Statusfarger som golfbilskjermen: `go`, `caution`, `wait`, `stop`.
Statuslinja på telefonen følger flaten øverst (`useStatusBar` → theme-color og demorammen).
«Demodata» vises på hver skjerm i demomodus, og alt fra `lib/preview/` er demodata uansett modus.

## På PC: appen på en telefon
Appen er laget for mobilen. På en PC (mus og minst 700 px bred) vises den på en telefon midt på skjermen:
`components/frame/PhoneOnDesktop.tsx` i rotlayouten tegner `PhoneFrame` med den ekte appen i en iframe, og adressen
og fanetittelen følger siden i telefonen (oppfrisking, tilbake og delte lenker virker). Regelen står i
`lib/phoneFrame.ts` (med test) og kjøres også i `<head>`, så siden ikke blinker i full bredde. Telefoner, nettbrett,
Capacitor-appen, /demo og /api får appen direkte.

## Demosiden
`/demo`: appen i en iPhone-ramme (iframe) og et panel: bytt klubb, logg inn/ut, banestatus (golfbilforbud,
vintergreener, stengt), tema, start på nytt. Lynvarsel (fase 6) og «bestilling klar» (fase 3) er lagt inn som
avslåtte knapper. (Temavalget er tatt ut av panelet: designet har ett uttrykk.) Blokkert i produksjon av `proxy.web.ts`, og `DemoStage` tegner ingenting utenfor demomodus.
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
7. SafeGolf-fanen: SafeGolf-appen vises inne i Clubkey (se «SafeGolf i Clubkey»).
8. Klubbadmin og «Meg».
**Plan 23.12.2026** (foreslått til eieren, i denne rekkefølgen; alt først på Golf Test):
1. Butikken: SQL og `clubkey-betaling` er lagt ut 23.12.2026, og Golf Test har åtte eksempelvarer. Kundeportalen (portal-syntriq nr. 311) er slått sammen.
Etterpå: prøv AI-tekst, og refusjon når Stripe er koblet til. 2. Medlemslisten: databasen og serverfunksjonene er lagt ut (se «Medlemskap»). 3. Meld fra og meldinger fra klubben mot portalen (i dag plassholder og demodata). 4. Personvernerklæring og
vilkår (utkast, og sider i appen). 5. Gebyr til Syntriq per klubb (bygd, se under). 6. Samlet gjennomgang på telefon.
Utsatt: kassamodulen. Venter på andre: ballmaskin (maskintype), SafeGolf-kart og kameraer, GolfBox.

Etter Stripe-oppsettet, avtalt med eieren (som ser over rapportene før noen klubb får dem):
- **Økonomi i kundeportalen – lagt ut 22.12.2026** (portal-syntriq): menygruppen «Økonomi» med
  «Oversikt og rapporter» (`page-golf-okonomi.jsx`) og Betaling, bak `golf_clubkey`. Tallene kommer fra den låste salgsboken
  `golf_salg` (`db/golf-okonomi-2026-12-22.sql`), der hvert salg har kilde (app, nettside, terminal, ført av klubben).
  Kjente grenser: beløpene er før betalingsgebyr, og bookinger i
  handlekurven på nettsiden har ikke beløp. Mva velges per klubb og type salg (`golf_mva`), og satsen låses på hvert salg. SQL-en er
  kjørt i portalen, med eksempelsalg for Golf Test. Eieren ser over rapporten.
- **Årshjul i kundeportalen – lagt ut 22.12.2026** (`page-golf-arshjul.jsx`): under Internt, bak `golf_arshjul`
  (slås på per klubb i admin-portalen, skal foreløpig bare være på for Golf Test; krever `golf_boardroom`). Bruker radene til Årshjul i Styrerom. Påminnelser vises i portalen og kan lastes ned til
  kalenderen. E-postvarsel er ikke bygd.
- **Stripe er prøvd på Golf Test 23.12.2026** (testpenger): simulatortime betalt med Vipps gjennom Stripe, avbestilt og refundert, og begge
  deler ført i salgsboken. Kortbetaling av simulatortime er også prøvd. Kjøp i butikken er ikke prøvd ennå.
- **Alt nytt vises bare hos Golf Test** til eieren har prøvd det og bestemt noe annet, også for demokundene (Gjøvik-Toten, Ålesund): lås det til
  `golf_clubkey`, og la den gamle siden stå urørt for de andre.
- **Simulatorer og Protimer i kundeportalen** (lagt ut 23.12.2026): to sider i stedet for «Simulator og pro»
  (`page-golf-tider.jsx`, utregninger i `page-golf-tider.js`), med kalender, kommende bookinger og analyse av når det er stille.
  Hver pro får en privat lenke til sin egen kalender (`/protimer`, `db/golf-protimer-*.sql`). Egen pris på rolige tider er ikke bygd: prisen
  avgjøres i databasen og må gjelde likt i appen og på nettsiden.
- **Rangeballmaskin i kundeportalen** (lagt ut 23.12.2026): erstatter «Betalingsterminal» bare når klubben har `golf_clubkey`
  (`page-golf-ballmaskin.jsx`, `db/golf-ballmaskin-*.sql`). Status, anslått beholdning, priser og statistikk, oppå terminalkoblingen som alt finnes
  (Verifone UX700, `docs/BETALINGSTERMINAL.md` i portalen). Kontrakten med terminalen skal ikke endres. Beholdningen er et anslag.
- **Golfbiler i kundeportalen** (lagt ut 23.12.2026): egen side bare med `golf_clubkey` (`page-golf-biler.jsx`, `db/golf-biler-*.sql`).
  Haugaland og alle andre beholder den gamle siden urørt. Utlevering, kalender, statistikk, feil og service, og 3D-kart (`bane3d`, kopiert fra Sola-siden)
  med bilene på. Skjermen i bilen kobles til med engangskode og sender posisjon (`public_golf_bil_posisjon`); `skjermergolfbil` har koblingen klar, men ingen
  ekte skjerm er koblet til ennå. Bare siste
  posisjon lagres, den slettes etter 12 timer, og kartet viser aldri hvem som leier.
  Siden viser også én dag om gangen, med når hver bil er booket.
- **Flåten og «Meld problem»** (SQL-en `db/golf-bil-problemer-2026-12-27.sql` i portal-syntriq kjørt 27.12.2026; siden og e-posten kommer når PR-en slås sammen): førstesiden under Golfbiler blir en oversikt over
  bilene det er noe med. Kunden melder problemet på skjermen i bilen, klubben får beskjed og følger det opp. Bare med `golf_clubkey`.
- **Skjermen i golfbilen** (`skjermergolfbil`) bruker en kopi av 3D-motoren her (`components/game`, `lib/domain/course`). Rett feil begge steder. Haugaland Golfklubb Test har 20 golfbiler.
- **Flaggplassering i kundeportalen** (lagt ut 23.12.2026): GPS-moduler i flaggene (LoRaWAN → The Things
  Network → serverfunksjonen `ttn-webhook`), 3D-kart, pinneark, varsler og flytting for hånd (`page-golf-flagg.jsx`, `db/flaggplassering-*.sql`,
  `docs/FLAGGPLASSERING.md` der). Bare med `golf_clubkey`. Golf Test har eksempelmoduler (DevEUI `DE30…`). `TTN_WEBHOOK_SECRET` settes når den første ekte modulen kommer.
- **Greenkeeper i kundeportalen** (lagt ut 24.12.2026): tre sider under Internt: Greenkeeper (oppgaver, vær, områder i 3D-kartet, arbeidslogg og
  sprøytejournal), Maskiner og Robotgressklippere (Husqvarna med klubbens egen nøkkel, bare lesing). Krever både `golf_greenkeeper` og `golf_clubkey`; andre
  klubber beholder den gamle siden. SQL: `db/golf-greenkeeper-2026-12-23.sql` der. Ikke prøvd mot et ekte Husqvarna, og journalen er ikke kontrollert mot Mattilsynets krav.
- **Protimer på ukenivå** (lagt ut 23.12.2026): alle proene samlet, én rad per pro og én kolonne per dag.
- **Oppfølging fra proen** (lagt ut 23.12.2026; videoopplasting fra en ekte telefon er ikke prøvd ennå): proen bruker den private siden sin (`/protimer` i kundeportalen) med en
  egen kode, og har elever, notater, svingvideo med tegning og øvelser (`db/golf-oppfolging-*.sql`, `api/_lib/ovelser-handler.js`). Eleven ser
  det som er delt, på `/[klubb]/ovelser` (`TrainingPage`, `lib/domain/training.ts`), med inngang fra Meg og Rangeballer når det finnes noe. Tilgangen er
  nøkkelen til en protime booket i appen, og proen knytter selv timen til eleven. **Proens notater og videoer som ikke er delt, skal aldri ut i appen.**
  Proen har to slags notater i hver sin tabell: interne (`golf_pro_notater`) og til eleven (`golf_pro_elevnotater`, det eneste `clubkey_ovelser` leser). Meg har
  alltid raden «Protimer» når klubben har protimer. Testkundene kan ha en oppdiktet eksempelelev (`eksempel`), som vises uten booking og bare hos demokunder
  (Gavin hos Haugaland Golfklubb Test, `db/haugaland-test-gavin-2026-12-26.sql` i portal-syntriq, kjørt 26.12.2026).
  Tegningen lagres som figurer (0–1) og må tegnes likt i `shapePath` og i portalens `protimer.js`.
- **Øvelsene i 3D, med kamera og lyd** (`components/training/`, `lib/coach/`, `lib/domain/{movement,coach}.ts`): proen velger en bevegelse på øvelsen
  (`bevegelse`: tempo, hoyde, avslutning, putt) og hvor mange gode som skal til (`gode`). Appen viser den i 3D (`ExerciseStage`), og `CoachSession` ser svingen
  gjennom kameraet, sier fra i headsettet og går videre når den sitter. Kroppen finnes med MediaPipe **på telefonen**: bildet tas aldri opp og sendes aldri
  (`coachPrivacy.test.ts`, ikke mykne den). `@mediapipe/tasks-vision` er låst til 0.10.32, fordi nyere utgaver sender statistikk til Google. Filene kopieres til `public/pose/` av
  `scripts/pose-files.mjs`. Grensene (`LIMITS`) er anslag og må prøves med en pro; putt er minst sikker. Ikke prøvd med et ekte menneske, headset eller stativ.
- **AI-trener** (`/[klubb]/ai-trener`, raden over Protimer på Meg; `components/aitrainer/`, `lib/aitrainer/`, `lib/domain/aiTrainer.ts`): **en tjeneste Clubkey selger selv, ikke klubben**
  (bestemt av eieren 26.12.2026). Clubkey er sin egen kunde i portalen (`clubkey`, `CLUBKEY_SLUG` i `syntriqAiTrainer.ts`), så kjøp, abonnement, salgsbok og Stripe-konto hører til den, uansett klubb.
  Syntriq åpner den og setter pris og veiledning i admin-portalen (Økonomi → AI-trener, `page-clubkey-ai.jsx`); klubbene har ingen innstilling for den.
  Den filmer slaget (jern, driver, wedge, chip, bunker, putt) fra opptil tre vinkler, finner svingen på telefonen, og sender høyst 15 stillbilder med sladdet ansikt etter et eget ja. Svaret
  lages av Claude i portalen (portal-syntriq: `api/_lib/ai-trener-handler.js`, krever `ANTHROPIC_API_KEY` på Vercel). Videoen, navn og konto sendes aldri, og verken bilder eller råd lagres hos
  oss (tester i `aiTrainer.test.ts`). Anthropic kan beholde det i 30 dager. Skilt fra kameraet på øvelsene, der bildet ALDRI forlater telefonen. Betales per analyse eller med abonnement
  (`supabase/syntriq/clubkey-ai-trener-2026-12-26.sql`, handlingene `ai`, `ai-abo`, `ai-sjekk`, `ai-si-opp` og `abonnementer` i `clubkey-betaling`). En analyse som ikke ble noe av, er ikke brukt.
  Rekkefølge: `clubkey-ai-trener`, portalens `golf-ai-trener`, så `clubkey-ai-egen-2026-12-26.sql` (lager kunden og fjerner klubbenes funksjoner). Alt er kjørt 26.12.2026. AI-treneren er stengt til Syntriq åpner den.
  Kjøp er skjult i Capacitor-appen: App Store krever Apples eget kjøp for digitale abonnementer (booking, baller, mat og protimer kan betales med Stripe). Kjøpt på nettsiden kan det brukes i
  appen, men da må det også kunne kjøpes der. Bygges sammen med App Store-appen (sjekket hos Apple 26.12.2026). **Før den åpnes for ekte klubber:** Clubkey sin egen Stripe-konto på kunden
  `clubkey`, personvernerklæring, databehandleravtale, vilkår med angrerett, og prøving med en pro.
- **Mine baner** (`/[klubb]/meg/baner`, og `/baner` fra menyen og Meg på forsiden, `CourseMapPage`, `NorwayMap`, `lib/domain/courseMap.ts`, `config/norway/`): skrapekart over 164 norske golfbaner fra OpenStreetMap (ODbL, kilden må stå
  på siden). På forsiden for alle; inne i en klubb bare hos koblede klubber foreløpig. Man skraper selv, eller banen skrapes når SafeGolf sier «spilt» (`safegolf:spilt`: tre ulike hull samme dag, `lib/hull/spilt.ts` der; uten hull,
  tid eller sted). Hos testkundene holder det å åpne tre hull. `courseId` på klubben sier hvilken bane det er. **Ligger bare på telefonen**, aldri i kontoen og aldri sammen med
  posisjonen (test i `courseMap.test.ts`). `id` på en bane endres aldri.
  Kartet fyller hele skjermen, uten bunnmeny. Det tegnes rett på et lerret utenom React (`Chart` i `NorwayMap.tsx`), så det følger fingeren: ikke legg uskarphet (`glass`) over det, og ikke la
  dra og knip gå gjennom React-tilstand. Baner som ligger tett, samles i ett merke med antallet (`groupCourses`).
- **Klubbonus** (het «Mål og premier»; nytt navn bestemt av eieren 27.12.2026: det skal føles som en bonus for å bruke klubben, aldri som noe man må. Bruk aldri ordet «mål» i
  tekster medlemmene ser. Fra 28.12.2026 ser medlemmene heller ikke ordet «Klubbonus»: bare Startbonus, Månedsbonus og Sesongbonus, med hvor mye som gjenstår til premien (`togoText`). Klubbonus er navnet i kundeportalen. De tekniske navnene, `golf_maal` og `clubkey-maal`, står som før) (bestilt 26.12.2026, bare Golf Test og Haugaland Golfklubb Test): startmål, månedsmål og sesongmål med premier. Fire steg, og stopp etter hvert: 1 databasen
  (`supabase/syntriq/clubkey-maal-2026-12-26.sql`, med `clubkey-maal.test.sql`; kjørt i portalen 26.12.2026), 2 siden i kundeportalen (portal-syntriq: `page-golf-maal.jsx`, malene i `page-golf-maal.js`, `db/golf-maal-*.sql`, SQL-en kjørt 26.12.2026), 3 appen med skjermen for innsjekk, 4 innløsing og push. Krever `golf_clubkey` OG `golf_maal`, som bare en Syntriq-administrator slår på i admin-portalen (Golfmoduler); vernet i databasen stopper alle andre.
  Hver booking og hvert kjøp blir én rad i loggen (`golf_maal_hendelser`, unik `kilde`), og framgangen regnes alltid ut fra den: aldri lagre den for seg. Bookingene leses bare (`golf_maal_kilde`), uten
  triggere på dem. En booking teller når tiden er ute, den er betalt (golfbil også når den er utlevert) og ikke avbestilt; baller når maskinen har meldt levert. Det som er betalt med en premie, teller aldri.
  Bare medlemmer klubben har bekreftet, og som selv har slått det på. Melder man seg av, slettes framgangen, men utdelte premier står, så startpremien ikke gis to ganger. En publisert pakke kan bare bli
  snillere (triggere). Rekkefølge: etter `clubkey-konto`, `clubkey-medlem`, `clubkey-butikk`, `clubkey-gebyr`, `betalingsterminal` og `golf-biler`. Portalens `golf-maal` kjøres etterpå. Klubben ser bare tall, aldri hvem som er med. **SafeGolf-posisjoner skal aldri brukes her.**
  **Steg 3, appen:** `lib/domain/bonus.ts` (tolking, framgang, knappen på hver aktivitet, QR-koden), `lib/services/real/syntriqBonus.ts`, `components/bonus/` og `/[klubb]/bonus`. Kortet på forsiden vises bare når klubben har
  det på, for bekreftede medlemmer, og SafeGolf-boksen mister underteksten så alt får plass. Alt går gjennom handlingen `bonus` i `clubkey-konto` (personen finnes fra økten, aldri fra det appen sender). Bookingene synkes til kontoen
  først, så en ny booking vises straks som «venter på bekreftelse». Hva som er «nytt» siden sist, ligger på telefonen og brukes bare til animasjonen.
  Innsjekk: `/innsjekk` (bare web, `CheckInScreenPage`) kobles til med en engangskode fra portalen (Klubbonus → Innsjekk) og viser en QR-kode som byttes hvert halve minutt. Den leses i appen (`CheckInScanner`, jsQR på telefonen,
  bildet lagres eller sendes aldri) eller med kameraet på telefonen (koden ligger etter `#`, så den aldri havner i en serverlogg). Rekkefølge: `clubkey-konto` legges ut før appen. Gjenstår til steg 4: trekke simulatortid fra ved
  booking, skanneren i portalen for andre premier, og push.
- **Lære av proene (avtalt retning, ikke bygd):** AI-en følger veiledningen proen skriver. Notater og videoer av elever brukes aldri til AI uten eget, frivillig ja fra både eleven og proen.
- **Utsatt oppsett av Google og Apple (eieren gjør det):** Google: OAuth-klient (Web application) med returadressen
  `https://mwbhevrybjlhzgsyrrwy.supabase.co/functions/v1/clubkey-konto/google`, og `CLUBKEY_GOOGLE_ID`, `CLUBKEY_GOOGLE_SECRET` og
  `CLUBKEY_KONTO_SECRET` i Supabase. Apple: når utviklerkontoen er godkjent, samme adresse med `/apple` til slutt og `CLUBKEY_APPLE_*`.
  Så: test på to telefoner, og publiser Google-appen når domenet og personvernerklæringen er klare.
- **Navnet i Google-innloggingen (må gjøres før en ekte klubb tar den i bruk):** Google viser databaseadressen i stedet for «Clubkey». Flytt returadressen
  til clubkey.no (`selfUrl` i `clubkey-konto/index.ts`, og en videresending i webappen), legg den inn hos Google, bekreft domenet, og send navn, logo,
  forside, personvernerklæring og vilkår til godkjenning. Den gamle adressen skal stå til den nye virker.
- **Gjennomgang av portalen 22.12.2026:** se over punktene på nytt sammen med eieren og ta stilling til hvert av dem. Detaljene står
  ikke her, fordi repoet er offentlig.
- **Bekrefte medlemskap mot GolfBox:** NGF har en standard medlemsintegrasjon mot GolfBox (levert 26.10.2023). Vilkår, felter og pris må
  avklares med NGF. Klubben må godkjenne, og det trengs databehandleravtale. Lagre bare det som trengs for å sjekke. Reserve:
  klubben laster opp medlemslisten, eller godkjenner enkeltvis i portalen.
- **Send faktura** (VTG-kurs o.l.) fra Økonomi: fakturaen lages i klubbens eget regnskapssystem. Bygges sammen med koblingen under.
- **Regnskap i kundeportalen** (lagt ut 23.12.2026; portal-syntriq: `page-golf-regnskap.jsx`, `db/golf-regnskap-*.sql`,
  `api/_lib/regnskap-*.js`, `docs/REGNSKAP.md` der): Økonomi → Regnskap, bare med `golf_clubkey`. Ett bilag per dag fra den låste salgsboken `golf_salg`,
  ført i Tripletex, PowerOffice Go eller Fiken, eller lastet ned som fil for andre systemer. En dag føres bare én gang, og et svar som uteblir, må klubben
  avgjøre. Demokunder når bare testmiljøene. Koblingene er bare prøvd mot falske systemer: Syntriq må først få avtale og nøkler hos hvert av dem.
  Gebyrene til Stripe og Syntriq for betalinger i appen føres som kostnad uten mva (standard 7770), og motkontoen er 1920. Stripe-gebyret hentes per betaling (`stripe_gebyr_ore`, handlingen
  `gebyrer` i `clubkey-betaling`, hvert kvarter), og dagen venter til det er på plass. Rekkefølge: `clubkey-gebyr`, `clubkey-betaling`, `golf-regnskap`.
  Betalingssteder som alt føres fra en kasse, skal ikke krysses av. Ikke bygg kassaoppgjør eller daglig signering.
- **Kassasystem (må løses før en ekte klubb åpner butikken):** Skatteetaten har uttalt at en restaurant ikke kan basere seg på en app der
  gjesten bestiller og betaler i forbindelse med måltidet, uten at appen snakker med et godkjent kassasystem (prinsipputtalelsen om
  ladestasjoner; bare lest i utdrag 22.12.2026). Salg under runden og betaling ved henting må derfor regnes som kontantsalg og inn i
  selgerens egen kasse. Forhåndsbestilt og forhåndsbetalt er uklart. Clubkey er ikke et kassasystem og skal ikke bli det: kassen er
  fasit og tar dagsoppgjøret. Regnskapsfører må bekrefte. Utsatt av eieren 23.12.2026. Bestemt: ikke føring for
  hånd, men en modul som kobler klubben til kassasystemet i restauranten og i proshopen hver for seg. Hver kasse får sin del, og
  kvitteringen derfra legges i posen (to kvitteringer når det er to bedrifter). Kunden betaler én gang, og gebyret følger
  hver bedrifts beløp. Hvilke kassasystemer klubbene har, må avklares før koblingen bygges: ikke alle tar imot salg utenfra. Gjelder også golfbilskjermene og SafeGolf.
- **Restaurant og proshop som to selskaper:** i dag går hele betalingen til klubbens ene Stripe-konto. Hver linje i en butikkbestilling
  har sitt eget beløp (også i menyer). Hver selger må ha sitt salg i sin egen kasse, så et oppgjør dem imellom er ikke nok alene.
  Målet er én betaling per selger rett på hver sin konto. Med én betaling som deles (separate charges and transfers) blir Syntriq
  selger og ansvarlig for refusjon og tvister. Må avklares med Stripe og regnskapsfører.
- **Nettsidene** tar betalt med den samme Stripe-koblingen.
- **Gebyr til Syntriq per betaling** (lagt ut 23.12.2026): prosent og fast beløp per klubb, som Syntriq endrer i admin-portalen
  (Økonomi → Clubkey-gebyr). 0 til det settes, høyst 10 % + 20 kr og aldri mer enn halve kjøpet. Satsen låses på hver betaling
  (`clubkey_betalinger.gebyr_ore`) og sendes til Stripe som `application_fee_amount`. Refunderes kjøpet, refunderes gebyret også. Klubben ser satsen under
  Betaling og summen i Økonomi, men kan ikke endre den. SQL: `clubkey-gebyr-2026-12-23.sql`, før `clubkey-betaling` legges ut. Må prøves med testpenger:
  det er ikke bekreftet at kontotypen vår hos Stripe tillater gebyr. Avklar også avtalen. Gebyret føres foreløpig uten mva (eieren 23.12.2026).
  **Må dobbeltsjekkes med regnskapsfører før en ekte klubb betaler gebyr:** mva på gebyrene til Syntriq og Stripe, og kontoene 1920 og 7770.

**Forsiden før man går inn i en klubb** (`components/picker/`, `HomeShell` har menyen): Klubber (`/?velg=1`), Spill (`/spill`: velg hva, så hvor),
Turneringer (`/turneringer`) og Mine baner (`/baner`, hele skjermen). Meg (`/meg`: bookingene fra alle koblede klubber, og Mine baner) er en sirkel øverst til høyre. Har man valgt klubb, åpner `/` den rett. Turneringene er eksempler
(`lib/preview/tournaments.ts`) hos oppdiktede klubber og Golf Test; det neste er at klubbene legger dem inn i portalen (bak `golf_clubkey`), med påmelding.
Posisjonen (`usePosition`) er bare i minnet og sendes ikke noe sted.

Modulene som ikke er bygd ennå viser `ComingSoon` med fasenummeret. Disse er forhåndsvisninger med demodata fra
`lib/preview/` (ingenting lagres):
- Simulator (`/book/simulator`, `/bekreftet`): kalender til og med neste måned, 06–23, tre simulatorer i demoen
  (`DEMO_SIMULATOR.bays`): hver tid viser 1 2 3 med de ledige uthevet, og man velger simulator blant de ledige.
- Golfbil og scooter (`/book/golfbil`, `/book/scooter`, `/bekreftet`; samme GolfCartPage med `kind`): dag, 9/18 hull,
  ledige per starttid, golfbilforbud stenger i dag, kode etterpå. Golfbilen har mat og drikke som står klar i bilen
  (`RefreshmentPicker`, bilder i `public/varer/` fra Open Food Facts, se KILDER.md der).
- Protime (`/book/protime`, `/bekreftet`): velg pro (klubbens `pros`, portretter i `public/klubber/<klubb>/proer/`),
  lengde og pris fra `proLessons`.
- VTG-kurs (`/kurs`, `/kurs/bekreftet`): kursene i sesongen fra klubbens `vtg` (priser, timeplan, plasser), betal med Vipps.
- Rangeballer (`/baller` → `/baller/hent`): kjøp først, så «Sett kurven under maskinen» og «Hent baller».
- Butikk (`/butikk`, `?vis=range` for bare rangeballer): saldo til ballmaskinen som ALLE kan fylle på, og kombipakker, klippekort
  og pakker som bare medlemmer kan kjøpe. «Fyll på» under Meg går til `?vis=range`. «Kjøp kortet» og handlekurven går
  rett til betalingen (`/butikk/kjop?tilbud=rangekort`, OfferCheckoutPage).
- Meg → Bookinger (`/meg/bookinger`): kommende bookinger; golfbilen har «Legg til mat og drikke»
  (`/meg/bookinger/mat?id=`) til 24 timer før start, etter det står det at det er for sent.
- Butikk hos koblede klubber (Golf Test): `LiveShopPage` og kassen (`/butikk/kjop`, `ShopCheckoutPage`), se «Butikken» over. Når
  klubben har stengt butikken, viser siden «Kommer snart».
Kafé og proshop (fase 3) ligger på `/kafe`; Kafé-kortet på forsiden går dit.
