"use client";
import { useSyncExternalStore } from "react";
import { addPlayed, markSeen, parsePlayed, removePlayed, type Played } from "@/lib/domain/courseMap";
import type { EpochMs } from "@/lib/domain/types";

/**
 * Banene man har spilt (Meg → Mine baner). Bare på denne telefonen, med vilje: hvor man har spilt, sendes aldri og knyttes aldri
 * til kontoen. SafeGolf-rammen kan legge til banen den viser, og ingenting annet.
 */
const KEY = "clubkey.baner";
const listeners = new Set<() => void>();
const NONE: Played[] = [];
let cache: { raw: string | null; value: Played[] } | undefined;

function read(): Played[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Blokkert lagring: som et nytt kart.
  }
  if (!cache || cache.raw !== raw) {
    let value = NONE;
    try {
      value = parsePlayed(JSON.parse(raw ?? "[]"));
    } catch {
      // Ødelagt innhold: som et nytt kart.
    }
    cache = { raw, value };
  }
  return cache.value;
}
function change(next: (list: Played[]) => Played[]) {
  const before = read();
  const after = next(before);
  if (after === before) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(after));
  } catch {
    // Blokkert lagring: kartet blir ikke husket.
  }
  listeners.forEach((cb) => cb());
}

/** Skrapt av seg selv: banen SafeGolf viser. Kartet viser den frem neste gang det åpnes. */
export const scratchFromSafeGolf = (id: string, at: EpochMs) => change((l) => addPlayed(l, { id, at, auto: true, fresh: true }));
export const scratch = (id: string, at: EpochMs) => change((l) => addPlayed(l, { id, at, auto: false }));
export const unscratch = (id: string) => change((l) => removePlayed(l, id));
export const seen = () => change(markSeen);

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
};
/** Udefinert før siden er klar. */
export function usePlayedCourses(): Played[] | undefined {
  return useSyncExternalStore<Played[] | undefined>(subscribe, read, () => undefined);
}
