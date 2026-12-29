"use client";
/**
 * React-binding til tjenestene. Komponentene bruker disse, aldri mock/ eller real/ direkte.
 *
 * Sidene bygges statisk (klar for Capacitor), så serveren vet ikke hva som ligger på telefonen.
 * Hookene gir derfor `undefined` til siden er hydrert, og komponenten viser en plassholder så lenge.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import type { AuthSession, ClubConfig, ClubMessage, CourseConditions, EpochMs, LatLng, TodaySummary } from "@/lib/domain/types";
import { offerAccess, type OfferAccess } from "@/lib/domain/membership";
import type { Account } from "@/lib/domain/account";
import type { Weather } from "@/lib/domain/weather";
import { getServices } from "@/lib/services";
import type { BonusState, ShareState, ThemeChoice, WalletState } from "@/lib/services/types";

const noop = () => () => {};
const undef = () => undefined;

export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function useAuth(): AuthSession | null | undefined {
  const { auth } = getServices();
  return useSyncExternalStore(auth.subscribe.bind(auth), () => auth.snapshot(), undef);
}

/** Kontoen hos koblede klubber (Apple/Google). undefined før hydrering, null når man ikke er logget inn. */
export function useAccount(): Account | null | undefined {
  const { account } = getServices();
  return useSyncExternalStore(account.subscribe.bind(account), () => account.snapshot(), undef);
}

/** Om man får se tilbudene i klubben (bare medlemmer). `undefined` før hydrering. */
export function useOfferAccess(clubSlug: string): OfferAccess | undefined {
  const session = useAuth();
  return session === undefined ? undefined : offerAccess(session, clubSlug);
}

export function useCourseConditions(clubSlug: string): CourseConditions | undefined {
  const { courseStatus } = getServices();
  return useSyncExternalStore(courseStatus.subscribe.bind(courseStatus), () => courseStatus.snapshot(clubSlug), undef);
}

export function useClubMessages(clubSlug: string): readonly ClubMessage[] | undefined {
  const { messages } = getServices();
  return useSyncExternalStore(messages.subscribe.bind(messages), () => messages.snapshot(clubSlug), undef);
}

export function useSelectedClub(): string | null | undefined {
  const { preferences } = getServices();
  return useSyncExternalStore(preferences.subscribe.bind(preferences), () => preferences.getSelectedClub(), undef);
}

export function useTheme(): ThemeChoice | undefined {
  const { preferences } = getServices();
  return useSyncExternalStore(preferences.subscribe.bind(preferences), () => preferences.getTheme(), undef);
}

/** Medlemmets driverlengde (meter). undefined før hydrering. */
export function useDriverLength(): number | undefined {
  const { preferences } = getServices();
  return useSyncExternalStore(preferences.subscribe.bind(preferences), () => preferences.getDriverLength(), undef);
}

/** Demomodus er bestemt ved bygg, så den kan leses med en gang. */
export function useIsDemo(): boolean {
  return getServices().mode === "demo";
}

/** Det forsiden viser for i dag, for den som er logget inn (eller ingen). */
export function useToday(clubSlug: string): TodaySummary | undefined {
  const { today } = getServices();
  const session = useAuth();
  const profileId = session?.profile.id ?? null;
  const snap = useSyncExternalStore(today.subscribe.bind(today), () => today.snapshot(clubSlug, profileId), undef);
  return session === undefined ? undefined : snap;
}

/** Været nå på et sted (Yr). undefined mens det hentes og før hydrering, null når det ikke kan vises. */
export function useWeather(location: LatLng): Weather | null | undefined {
  const { weather } = getServices();
  return useSyncExternalStore(weather.subscribe.bind(weather), () => weather.snapshot(location), undef);
}

/** Klokka fra tjenestene, oppdatert jevnlig (nedtelling til neste booking). undefined før hydrering. */
export function useNow(everyMs = 30_000): EpochMs | undefined {
  const [now, setNow] = useState<EpochMs | undefined>(undefined);
  useEffect(() => {
    const { clock } = getServices();
    const tick = () => setNow(clock.now());
    tick();
    const id = setInterval(tick, everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** Om telefonen deler (anonym) posisjon med SafeGolf nå. */
export function useSharing(): ShareState {
  const { safegolf } = getServices();
  return useSyncExternalStore(safegolf.subscribe.bind(safegolf), () => safegolf.snapshot(), () => "off");
}

/** Klubbonus i klubben (portalens navn, tom når klubben ikke er koblet til). undefined til det er hentet. Hentes når noen ser på det, og når man kommer tilbake til appen. */
export function useBonus(portalSlug: string, force = false): BonusState | undefined {
  const { bonus } = getServices();
  const who = useAccount();
  const signedIn = !!who && portalSlug !== "";
  useEffect(() => {
    if (!signedIn) return;
    void getServices().bonus.load(portalSlug, force);
    const back = () => void (document.visibilityState === "visible" && getServices().bonus.load(portalSlug, force));
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [portalSlug, force, signedIn]);
  return useSyncExternalStore(bonus.subscribe.bind(bonus), () => bonus.snapshot(portalSlug), undef);
}

/** Lommeboka i klubben. undefined til den er hentet. Hentes når noen ser på den, og når man kommer tilbake til appen. Testkundene først. */
export function useWallet(club: Pick<ClubConfig, "syntriq" | "test">, force = false): WalletState | undefined {
  const { wallet } = getServices();
  const slug = club.test ? (club.syntriq?.slug ?? "") : "";
  const signedIn = !!useAccount() && slug !== "";
  useEffect(() => {
    if (!signedIn) return;
    void getServices().wallet.load(slug, force);
    const back = () => void (document.visibilityState === "visible" && getServices().wallet.load(slug, true));
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [slug, force, signedIn]);
  const state = useSyncExternalStore(wallet.subscribe.bind(wallet), () => wallet.snapshot(slug), undef);
  return slug === "" ? OFF : state;
}
const OFF: WalletState = { state: "off" };
