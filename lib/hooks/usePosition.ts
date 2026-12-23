"use client";
import { useSyncExternalStore } from "react";
import type { LatLng } from "@/lib/domain/types";

/**
 * Hvor telefonen er, for avstand til klubber og turneringer. Bare når man trykker på knappen, og bare i minnet:
 * den lagres ikke og sendes ikke noe sted. Har ingenting med SafeGolf å gjøre.
 */
export type PositionState = { state: "off" | "locating" | "failed" | "unavailable"; position: null } | { state: "on"; position: LatLng };
const OFF: PositionState = { state: "off", position: null };
let current: PositionState = OFF;
const listeners = new Set<() => void>();
const set = (s: PositionState) => {
  current = s;
  listeners.forEach((l) => l());
};

export function locate(): Promise<LatLng | null> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    set({ state: "unavailable", position: null });
    return Promise.resolve(null);
  }
  set({ state: "locating", position: null });
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const position = { lat: p.coords.latitude, lng: p.coords.longitude };
        set({ state: "on", position });
        resolve(position);
      },
      () => {
        set({ state: "failed", position: null });
        resolve(null);
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 60_000 },
    ),
  );
}

export function usePosition(): PositionState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => OFF,
  );
}
