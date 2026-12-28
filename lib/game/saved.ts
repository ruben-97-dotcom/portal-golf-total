import { readFigure, type FigureId } from "@/lib/domain/course/figure";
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

/** Spilleren man valgte sist. Den samme på alle banene. */
const FIGURE_KEY = "clubkey.banespill.spiller";
export function readSavedFigure(): FigureId {
  try {
    return readFigure(localStorage.getItem(FIGURE_KEY));
  } catch {
    return readFigure(null);
  }
}
export function saveFigure(id: FigureId): void {
  try {
    localStorage.setItem(FIGURE_KEY, id);
  } catch {
    // Blokkert lagring: valget gjelder til siden lukkes.
  }
}
