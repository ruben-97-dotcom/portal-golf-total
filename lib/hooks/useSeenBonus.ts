"use client";
import { useEffect, useState } from "react";
import { finishedIds, type Bonus } from "@/lib/domain/bonus";

const key = (slug: string) => `clubkey.bonus.sett.${slug}`;
const read = (slug: string): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key(slug)) ?? "[]");
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};

/** Det som er fullført siden sist man så på siden. Bare til animasjonen: telefonen husker hva den har vist, serveren bestemmer hva som er gjort. */
export function useSeenBonus(slug: string, bonus: Bonus | null): (id: string) => boolean {
  const [before] = useState(() => new Set(typeof window === "undefined" ? [] : read(slug)));
  const now = bonus ? finishedIds(bonus).join() : null;
  useEffect(() => {
    if (now === null) return;
    try {
      localStorage.setItem(key(slug), JSON.stringify(now ? now.split(",") : []));
    } catch {
      // Blokkert lagring: animasjonen kommer igjen neste gang.
    }
  }, [slug, now]);
  return (id) => bonus !== null && !before.has(id);
}
