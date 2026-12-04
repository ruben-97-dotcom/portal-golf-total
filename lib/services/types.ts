/**
 * Tjenestegrensesnitt. UI-koden snakker KUN med disse – aldri direkte med mock- eller Supabase-kode.
 * Implementasjon velges ett sted: ./index.ts.
 *
 * Mønster: data UI-et viser hele tiden (banestatus, innlogging, meldinger) har en synkron `snapshot`
 * og `subscribe`, så de kan leses med useSyncExternalStore. Handlinger er asynkrone (nettverk).
 */
import type { AuthSession, ClubConfig, ClubMessage, CourseConditions, EpochMs } from "@/lib/domain/types";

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

/** Valg som huskes på telefonen (ikke i kontoen): valgt klubb og tema. */
export interface PreferenceStore {
  getSelectedClub(): string | null;
  setSelectedClub(slug: string | null): void;
  getTheme(): ThemeChoice;
  setTheme(theme: ThemeChoice): void;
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

/** Bare i demo: det demopanelet trenger utover de vanlige tjenestene. */
export interface DemoControls {
  /** Nullstiller alt demoen har lagret (innlogging, banestatus, bestillinger …). */
  reset(): void;
}

export interface Services {
  mode: "demo" | "production";
  clock: Clock;
  clubs: ClubRepository;
  preferences: PreferenceStore;
  auth: AuthService;
  courseStatus: CourseStatusService;
  messages: ClubMessageService;
  demo: DemoControls | null;
}
