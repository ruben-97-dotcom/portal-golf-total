"use client";
/**
 * React-binding til tjenestene. Komponentene bruker disse, aldri mock/ eller real/ direkte.
 *
 * Sidene bygges statisk (klar for Capacitor), så serveren vet ikke hva som ligger på telefonen.
 * Hookene gir derfor `undefined` til siden er hydrert, og komponenten viser en plassholder så lenge.
 */
import { useSyncExternalStore } from "react";
import type { AuthSession, ClubMessage, CourseConditions } from "@/lib/domain/types";
import { getServices } from "@/lib/services";
import type { ThemeChoice } from "@/lib/services/types";

const noop = () => () => {};
const undef = () => undefined;

export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function useAuth(): AuthSession | null | undefined {
  const { auth } = getServices();
  return useSyncExternalStore(auth.subscribe.bind(auth), () => auth.snapshot(), undef);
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

/** Demomodus er bestemt ved bygg, så den kan leses med en gang. */
export function useIsDemo(): boolean {
  return getServices().mode === "demo";
}
