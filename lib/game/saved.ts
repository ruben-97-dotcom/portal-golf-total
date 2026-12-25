import { parseRound, type SavedRound } from "@/lib/domain/course/round";

/** Runden i banespillet, på denne telefonen. Sendes ikke noe sted. */
const key = (slug: string) => `clubkey.banespill.${slug}`;

export function readRound(slug: string, holes: number, tees: number): SavedRound | null {
  try {
    return parseRound(JSON.parse(localStorage.getItem(key(slug)) ?? "null"), holes, tees);
  } catch {
    return null;
  }
}
export function saveRound(slug: string, r: SavedRound | null): void {
  try {
    if (r) localStorage.setItem(key(slug), JSON.stringify(r));
    else localStorage.removeItem(key(slug));
  } catch {
    // Blokkert lagring: runden huskes bare til siden lukkes.
  }
}
