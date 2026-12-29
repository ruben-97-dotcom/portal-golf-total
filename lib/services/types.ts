/**
 * Tjenestegrensesnitt. UI-koden snakker KUN med disse – aldri direkte med mock- eller Supabase-kode.
 * Implementasjon velges ett sted: ./index.ts.
 *
 * Mønster: data UI-et viser hele tiden (banestatus, innlogging, meldinger) har en synkron `snapshot`
 * og `subscribe`, så de kan leses med useSyncExternalStore. Handlinger er asynkrone (nettverk).
 */
import type { GolferInfo, Tournament } from "@/lib/domain/tournaments";
import type { AiTrainerInfo, Analysis, AnalysisBody } from "@/lib/domain/aiTrainer";
import type { Exercise, Training } from "@/lib/domain/training";
import type { PortalShop, ShopPlace, ShopOrder } from "@/lib/domain/shop";
import type { StoreAction, StoreFeed } from "@/lib/domain/storeScreen";
import type { Bonus, CheckIn, CheckInScreen, Coupon, Quiz, QuizResult } from "@/lib/domain/bonus";
import type { AuthSession, ClubConfig, ClubMessage, CourseConditions, EpochMs, LatLng, TodaySummary } from "@/lib/domain/types";
import type { SafeGolfOverview } from "@/lib/domain/anonymousPosition";
import type { SafeGolfSettings } from "@/lib/domain/safegolfBridge";
import type { PackageShop, ShopPackage } from "@/lib/domain/packages";
import type { BucketCode, RefundQuote, Wallet, WalletFit } from "@/lib/domain/wallet";
import type { BallProduct, CartOption, Contact, PortalBooking, PortalCourse, TimeKind, TimeResource, PaymentMode, PaymentStatus } from "@/lib/domain/portal";
import type { Account, AccountProvider } from "@/lib/domain/account";
import type { Weather } from "@/lib/domain/weather";

export type Unsubscribe = () => void;

/** Tidskilde. Bruk alltid denne i logikk, aldri Date.now() direkte. */
export interface Clock {
  now(): EpochMs;
}

/** Klubbene og konfigurasjonen deres (tabellen `clubs`). */
export interface ClubRepository {
  list(): readonly ClubConfig[];
  get(slug: string): ClubConfig | undefined;
}

/** Valg som huskes på telefonen (ikke i kontoen): valgt klubb, tema og driverlengde. */
export interface PreferenceStore {
  getSelectedClub(): string | null;
  setSelectedClub(slug: string | null): void;
  getTheme(): ThemeChoice;
  setTheme(theme: ThemeChoice): void;
  /** Medlemmets driverlengde i meter (Meg → «Min driverlengde»). Brukes til «Driveren i dag» på forsiden. */
  getDriverLength(): number;
  setDriverLength(meters: number): void;
  /** Om man har sagt ja (true) eller nei (false) til å dele posisjonen anonymt i SafeGolf. `null`: ikke spurt. Bare ja eller nei, aldri nøkkelen. */
  getShareChoice(): boolean | null;
  setShareChoice(share: boolean): void;
  /** Innstillingene på hullet i SafeGolf (turneringsmodus o.l.). */
  getSafeGolfSettings(): SafeGolfSettings | null;
  setSafeGolfSettings(settings: SafeGolfSettings): void;
  subscribe(cb: () => void): Unsubscribe;
}
export type ThemeChoice = "auto" | "light" | "dark";

/** Innlogging med Vipps Login. Én konto per person. */
export interface AuthService {
  snapshot(): AuthSession | null;
  subscribe(cb: () => void): Unsubscribe;
  /** Åpner Vipps Login. `clubSlug` er klubben brukeren logger inn fra (blir medlemskap i demoen). */
  signInWithVipps(clubSlug: string): Promise<AuthSession>;
  signOut(): Promise<void>;
}

/** Banestatus per klubb. Klubbens admin setter den, medlemmene leser den. */
export interface CourseStatusService {
  /** `undefined` mens den hentes fra portalen. */
  snapshot(clubSlug: string): CourseConditions | undefined;
  subscribe(cb: () => void): Unsubscribe;
  /** Klubbadmin. */
  update(clubSlug: string, patch: Partial<Omit<CourseConditions, "updatedAt">>): Promise<void>;
}

/** Meldinger fra klubben (nyheter på klubbforsiden). */
export interface ClubMessageService {
  snapshot(clubSlug: string): readonly ClubMessage[];
  subscribe(cb: () => void): Unsubscribe;
}

/**
 * Det klubbforsiden viser for i dag: medlemmets neste booking, en statuslinje per flis og SafeGolf-tallene.
 * Lesemodell over bookingmotoren (fase 2), kreditter (fase 4), kurs (fase 5) og SafeGolf (fase 7).
 * `profileId` er null når ingen er logget inn: da finnes ingen booking og ingen saldo.
 */
export interface TodayService {
  snapshot(clubSlug: string, profileId: string | null): TodaySummary;
  subscribe(cb: () => void): Unsubscribe;
}

/**
 * Været nå på klubbens koordinater (MET Norway / Yr). `undefined` mens det hentes, `null` når det ikke kan vises
 * (ikke svar, eller for gamle tall) – da skjuler appen værlinja.
 */
export interface WeatherService {
  snapshot(location: LatLng): Weather | null | undefined;
  subscribe(cb: () => void): Unsubscribe;
}

/**
 * Booking, kurs og baller hos klubber som er koblet til Syntriq-portalen (`club.syntriq.slug`).
 * Klubben ser bookingene i portalen sammen med dem fra nettsiden. Feiler med en melding fra portalen
 * (`BookingRejected`, kan vises) eller når portalen ikke svarer.
 */
export interface PaymentStart {
  id: string;
  /** Betalingssiden. null når det ikke er noe å betale lenger (allerede betalt), eller når betalingen vises i appen. */
  url: string | null;
  /** Betalingen skal vises inne i appen (StripeSheet), i stedet for å gå til Stripe. */
  embedded: EmbeddedPayment | null;
}
/** Bare offentlige verdier: klientnøkkelen til denne ene betalingen, plattformens offentlige nøkkel og klubbens konto. */
export interface EmbeddedPayment {
  clientSecret: string;
  publicKey: string;
  account: string;
}

export interface PortalService {
  times(portalSlug: string, kind: TimeKind): Promise<TimeResource[]>;
  /** null når klubben ikke leier ut golfbil på nett. `date`: «2027-06-01». */
  carts(portalSlug: string, date: string): Promise<CartOption[] | null>;
  courses(portalSlug: string): Promise<PortalCourse[]>;
  balls(portalSlug: string): Promise<BallProduct[]>;
  bookTime(portalSlug: string, resource: TimeResource, date: string, startMin: number, contact: Contact): Promise<PortalBooking>;
  bookCart(portalSlug: string, date: string, start: string, holes: number, contact: Contact): Promise<PortalBooking>;
  bookCourse(portalSlug: string, courseId: string, contact: Contact): Promise<PortalBooking>;
  /** Turneringene som kommer hos klubbene i appen, med påmelding. Tom når ingen har lagt ut noe. */
  tournaments(): Promise<Tournament[]>;
  /** Meld på. `priceNok` er prisen spilleren så; er den endret, avvises påmeldingen. Er det fullt, havner man på venteliste. */
  joinTournament(tournament: Tournament, priceNok: number, golfer: GolferInfo, contact: Contact): Promise<PortalBooking>;
  /** Testkjøp (bare testkunden, til Stripe er koblet til). Svaret har koden til ballmaskinen. */
  buyBalls(portalSlug: string, productId: string): Promise<PortalBooking>;
  /** Bookingene gjort på denne telefonen, med status fra portalen. null når klubben har slått av Clubkey. */
  mine(portalSlug: string): Promise<PortalBooking[] | null>;
  /** Avbestill. Er bookingen betalt, betales pengene tilbake. */
  cancel(portalSlug: string, booking: PortalBooking): Promise<void>;
  /** Øvelser, svingvideo og «dette jobber du med nå» fra proen, og notatene til eleven. Aldri de interne notatene.
   *  `example`: testklubbene har en oppdiktet elev i portalen, som vises også uten en booket time. */
  training(portalSlug: string, example?: boolean): Promise<Training>;
  /** Ferdig med øvelsen i dag. Proen ser det. */
  trained(portalSlug: string, exercise: Exercise): Promise<void>;
  paymentMode(portalSlug: string): Promise<PaymentMode>;
  /** Betal en booking. Åpner Stripe hos klubben; `returnPath` er siden man kommer tilbake til. */
  pay(portalSlug: string, bookingId: string, returnPath: string): Promise<PaymentStart>;
  /** Kjøp baller. Koden kommer først når betalingen er bekreftet. */
  payBalls(portalSlug: string, productId: string, returnPath: string): Promise<PaymentStart>;
  /** Kjøp en pakke. Krever konto og bekreftet medlemskap; serveren avgjør. Er pakken endret siden kunden så den, avvises kjøpet. */
  /** `startNow`: kunden har selv krysset av for å kunne bruke pakken før angrefristen er ute. */
  payPackage(portalSlug: string, pack: Pick<ShopPackage, "id" | "priceNok" | "version">, startNow: boolean, returnPath: string): Promise<PaymentStart>;
  paymentStatus(paymentId: string): Promise<{ status: PaymentStatus; bookingId: string }>;
  /** Butikken: det klubben selger i appen nå, eller midt i runden (`place` = safegolf). */
  shop(portalSlug: string, place?: ShopPlace): Promise<PortalShop>;
  /** Klubber uten kortbetaling i appen: bestill nå, betal når du henter. */
  orderShop(portalSlug: string, order: ShopOrder, contact: Contact): Promise<PortalBooking>;
  /** Bestill og betal med Stripe. Klubben får bestillingen når den er betalt. I SafeGolf vises betalingen i appen når den kan. */
  payShop(portalSlug: string, order: ShopOrder, contact: Contact, returnPath: string): Promise<PaymentStart>;
  /** Man gikk tilbake fra Stripe: gi varene fra seg med en gang. Svaret er statusen etterpå, null når det ikke er vår. */
  releaseShop(portalSlug: string, bookingId: string): Promise<PaymentStatus | null>;
  /** Endre når bestillingen hentes. null = så fort den er klar. Går til klubben har begynt på den. */
  changePickup(portalSlug: string, bookingId: string, at: EpochMs | null): Promise<void>;
  /** Kunden er ferdig med en hentet bestilling. Uten stjerner lukkes bare boblen. */
  orderFeedback(portalSlug: string, bookingId: string, stars: number | null, comment: string): Promise<void>;
  /** Sier fra når noe er booket, kjøpt eller lukket på telefonen. */
  subscribe(cb: () => void): Unsubscribe;
  /** Navn, telefon og e-post fra forrige booking, husket på telefonen. */
  contact(): Contact;
  forgetContact(): void;
}

/** AI-treneren: kjøp per analyse eller abonnement hos klubben, og selve analysen. Bildene sendes bare med `analyse`. */
export interface AiTrainerService {
  info(): Promise<AiTrainerInfo>;
  /** Prisen er den kunden så. Er den endret, avvises kjøpet. Svaret er siden hos Stripe, eller null når det er betalt (testkjøp). */
  buy(what: "one" | "sub", info: AiTrainerInfo, returnPath: string): Promise<string | null>;
  /** Spør Stripe om det er betalt, når man kommer tilbake eller åpner siden. `paymentId` er betalingen for én analyse. */
  refresh(paymentId?: string): Promise<void>;
  /** Løper ut måneden som er betalt. */
  cancel(): Promise<void>;
  /** Feiler med AnalysisFailed. Den samme `body.id` kan sendes på nytt uten å koste en analyse til. */
  analyse(body: AnalysisBody): Promise<Analysis>;
}

/** Bestillingsskjermen i klubben (/store). Kobles til med en engangskode fra portalen, ingen innlogging. */
export interface StoreScreenService {
  paired(): boolean;
  pair(code: string): Promise<void>;
  /** null når klubben har koblet fra skjermen. Da må den kobles til på nytt. */
  load(): Promise<StoreFeed | null>;
  act(orderId: string, action: StoreAction, lineId?: string): Promise<StoreFeed | null>;
}

/**
 * Kontoen hos klubber som er koblet til portalen (Apple og Google). Valgfri: alt kan bookes uten.
 * Aldri noe om SafeGolf eller posisjon her.
 */
export interface AccountService {
  snapshot(): Account | null;
  subscribe(cb: () => void): Unsubscribe;
  /** Det som er satt opp på serveren. Tom = innloggingen vises ikke. */
  providers(): Promise<AccountProvider[]>;
  /** Adressen hos Apple eller Google. `returnPath` er innloggingssiden man kommer tilbake til. */
  start(provider: AccountProvider, returnPath: string): Promise<string>;
  /** Face ID, fingeravtrykk eller skjermlås. `ready`: telefonen og serveren har det. `known`: slått på her før. */
  quickLogin(): Promise<{ ready: boolean; known: boolean }>;
  /** Slår det på for kontoen man er inne i. false når man lukket boksen. */
  addQuickLogin(): Promise<boolean>;
  /** Logger inn. null når man lukket boksen. */
  quickSignIn(): Promise<Account | null>;
  /** Fullfør med engangskoden man kom tilbake med. */
  finish(code: string): Promise<Account>;
  /** Legg bookingene på telefonen i kontoen, og hent dem fra andre telefoner. Feiler aldri. */
  sync(): Promise<void>;
  /** Klubbene man sier man er medlem i. Tom = ikke medlem noe sted. */
  setClubs(clubs: readonly string[]): Promise<void>;
  /** Pakkene klubben selger til medlemmene, og de man har kjøpt. Også uten konto: da bare hvor mange som finnes. */
  packages(portalSlug: string): Promise<PackageShop>;
  signOut(): Promise<void>;
  /** Sletter kontoen. Bookingene står hos klubben. */
  remove(): Promise<void>;
}

/** `off`: ikke logget inn, eller klubben har det ikke. */
export type BonusState = { state: "off" } | { state: "error" } | { state: "ready"; data: Bonus };

/**
 * Klubbonus: bonus når man bruker klubben. Krever konto, og at klubben har bekreftet medlemskapet. Serveren teller og deler ut premiene.
 * Aldri noe om SafeGolf eller posisjon her.
 */
export interface BonusService {
  /** undefined til det er hentet første gang. */
  snapshot(portalSlug: string): BonusState | undefined;
  subscribe(cb: () => void): Unsubscribe;
  /** Henter hvis det er en stund siden sist, eller alltid med `force`. Feiler aldri: se tilstanden. */
  load(portalSlug: string, force?: boolean): Promise<void>;
  join(portalSlug: string): Promise<void>;
  /** Sletter framgangen. Premier man har fått, beholdes. */
  leave(portalSlug: string): Promise<void>;
  /** Det egne samtykket til runder, for teksten man så. */
  consent(portalSlug: string, version: number): Promise<void>;
  /** Trekker samtykket og sletter rundene. Premier beholdes. */
  withdraw(portalSlug: string): Promise<void>;
  /** Én runde, eller alle. */
  deleteRounds(portalSlug: string, id?: string): Promise<void>;
  checkIn(portalSlug: string, code: string): Promise<CheckIn>;
  /** Koden på en kupong. Den byttes hvert halve minutt, så hent den på nytt mens den vises. */
  coupon(portalSlug: string, id: string): Promise<Coupon>;
  quiz(portalSlug: string, id: string): Promise<Quiz>;
  answer(portalSlug: string, id: string, answers: readonly number[]): Promise<QuizResult | "wait">;
}

/** `off`: ikke logget inn, eller klubben har ikke lommebok. */
export type WalletState = { state: "off" } | { state: "error" } | { state: "ready"; data: Wallet };

/** Lommeboka: det man har til gode fra pakker og bonus. Krever konto. Serveren avgjør hva som trekkes, og trekker det gratis først. */
export interface WalletService {
  /** undefined til den er hentet første gang. */
  snapshot(portalSlug: string): WalletState | undefined;
  subscribe(cb: () => void): Unsubscribe;
  /** Henter hvis det er en stund siden sist, eller alltid med `force`. Feiler aldri: se tilstanden. */
  load(portalSlug: string, force?: boolean): Promise<void>;
  /** Dekker lommeboka denne timen? */
  fits(portalSlug: string, resource: TimeResource, date: string, startMin: number): Promise<WalletFit>;
  fitsBooking(portalSlug: string, bookingId: string): Promise<WalletFit>;
  /** Betaler en time som er booket. Feiler det, står bookingen som ubetalt. */
  pay(portalSlug: string, bookingId: string): Promise<void>;
  /** Koden til neste bøtte. Har man alt en ubrukt kode, får man den samme. */
  bucket(portalSlug: string, productId: string): Promise<BucketCode>;
  /** Hva man får tilbake for det som er igjen av en pakke. */
  refundQuote(portalSlug: string, packId: string): Promise<RefundQuote>;
  /** Ber om pengene. Beløpet er det man så, og har det endret seg, sier serveren nei. */
  askRefund(portalSlug: string, packId: string, amountNok: number): Promise<void>;
  /** Beholder pakken likevel. Går bare til klubben har svart. */
  withdrawRefund(portalSlug: string, packId: string): Promise<void>;
}

/** Skjermen i klubbhuset med QR-koden for innsjekk (/innsjekk). Kobles til med en engangskode fra portalen, ingen innlogging. */
export interface CheckInScreenService {
  paired(): boolean;
  pair(code: string): Promise<void>;
  /** null når klubben har koblet fra skjermen. */
  load(): Promise<CheckInScreen | null>;
}

export type ShareState = "off" | "starting" | "on" | "outside" | "denied" | "error";

/**
 * SafeGolf: anonym posisjonsdeling. Tar ALDRI imot noe om hvem man er (se lib/domain/anonymousPosition.ts).
 * Ikke legg til parametere for bruker, konto eller booking.
 */
export interface SafeGolfService {
  snapshot(): ShareState;
  subscribe(cb: () => void): Unsubscribe;
  start(portalSlug: string): Promise<void>;
  stop(): Promise<void>;
  overview(portalSlug: string): Promise<SafeGolfOverview | null>;
  /** Den tilfeldige nøkkelen for runden mens man deler. Bare til SafeGolf-appen i rammen (safegolfBridge), aldri lagret. */
  roundKey(): string | null;
}

/** Bare i demo: det demopanelet trenger utover de vanlige tjenestene. */
export interface DemoControls {
  /** Nullstiller alt demoen har lagret (innlogging, banestatus, bestillinger …). */
  reset(): void;
  /** Gjør den innloggede personen til medlem eller gjest i klubben (for å vise hva gjester ser). */
  setMember(clubSlug: string, member: boolean): void;
}

export interface Services {
  mode: "demo" | "production";
  clock: Clock;
  clubs: ClubRepository;
  preferences: PreferenceStore;
  auth: AuthService;
  account: AccountService;
  courseStatus: CourseStatusService;
  messages: ClubMessageService;
  today: TodayService;
  weather: WeatherService;
  portal: PortalService;
  aiTrainer: AiTrainerService;
  safegolf: SafeGolfService;
  storeScreen: StoreScreenService;
  bonus: BonusService;
  wallet: WalletService;
  checkInScreen: CheckInScreenService;
  demo: DemoControls | null;
}
