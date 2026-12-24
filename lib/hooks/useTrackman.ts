"use client";
import { useSyncExternalStore } from "react";
import { parseTrackman, type SpeedUnit, type TrackmanData } from "@/lib/domain/trackman";

/**
 * TrackMan-tallene på denne telefonen. Kjenner ikke kontoen: siden på Meg er den som legger dem der (TrackmanPage).
 * SafeGolf-rammen leser bare herfra, og får bare tallene.
 */
const KEY = "clubkey.trackman";
const UNIT = "clubkey.trackman.enhet";
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: TrackmanData | null } | undefined;

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    // Blokkert lagring: tallene blir ikke husket.
  }
};

export function readTrackman(): TrackmanData | null {
  const raw = get(KEY);
  if (!cache || cache.raw !== raw) {
    let value: TrackmanData | null = null;
    try {
      value = parseTrackman(JSON.parse(raw ?? "null"));
    } catch {
      // Ødelagt innhold: som om ingenting er lagt inn.
    }
    cache = { raw, value };
  }
  return cache.value;
}
export function writeTrackman(d: TrackmanData | null) {
  set(KEY, d && JSON.stringify(d));
  listeners.forEach((cb) => cb());
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
/** Udefinert før siden er klar, null når ingenting er lagt inn. */
export function useTrackman(): TrackmanData | null | undefined {
  return useSyncExternalStore<TrackmanData | null | undefined>(subscribe, readTrackman, () => undefined);
}

export const readSpeedUnit = (): SpeedUnit => {
  const u = get(UNIT);
  return u === "ms" || u === "kmh" ? u : "mph";
};
export const writeSpeedUnit = (u: SpeedUnit) => set(UNIT, u);
