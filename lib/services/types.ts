/**
 * Tjenestegrensesnitt. UI-koden snakker KUN med disse – aldri direkte med mock- eller Supabase-kode.
 * Implementasjon velges ett sted: ./index.ts.
 *
 * Mønster: data UI-et viser hele tiden (banestatus, innlogging, meldinger) har en synkron `snapshot`
 * og `subscribe`, så de kan leses med useSyncExternalStore. Handlinger er asynkrone (nettverk).
 */
import type { AuthSession, ClubConfig, ClubMessage, CourseConditions, EpochMs, LatLng, TodaySummary } from "@/lib/domain/types";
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
  snapshot(clubSlug: string): CourseConditions;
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
  courseStatus: CourseStatusService;
  messages: ClubMessageService;
  today: TodayService;
  weather: WeatherService;
  demo: DemoControls | null;
}
