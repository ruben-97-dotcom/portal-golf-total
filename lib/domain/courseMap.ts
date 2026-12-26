/**
 * Banekartet på Meg: alle golfbanene i Norge, og hvilke man har spilt. Kartet er i kilometer (config/norway).
 * En bane skrapes frem når man sier at man har spilt den, eller av seg selv når SafeGolf sier at man har vært på tre hull.
 * Det siste er bare «spilt», aldri en posisjon, og alt ligger bare på telefonen: ingenting her kjenner kontoen.
 */
import type { EpochMs } from "./types";

export const REGIONS = ["Østlandet", "Sørlandet", "Vestlandet", "Trøndelag", "Nord-Norge"] as const;
export type Region = (typeof REGIONS)[number];
export interface NorwayCourse {
  id: string;
  name: string;
  region: Region;
  x: number;
  y: number;
}
export interface Played {
  id: string;
  at: EpochMs;
  /** Skrapt av seg selv i SafeGolf. */
  auto: boolean;
  /** Ikke vist på kartet ennå. */
  fresh?: boolean;
}

/** Bare det vi kjenner, uansett hva som ligger lagret. */
export function parsePlayed(raw: unknown): Played[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((r: Record<string, unknown> | null) => {
    if (typeof r?.id !== "string" || typeof r.at !== "number" || !Number.isFinite(r.at) || seen.has(r.id)) return [];
    seen.add(r.id);
    return [{ id: r.id, at: r.at, auto: r.auto === true, ...(r.fresh === true && { fresh: true }) }];
  });
}

/** Den samme listen tilbake når banen alt er skrapt: den første gangen gjelder. */
export const addPlayed = (list: Played[], p: Played): Played[] => (list.some((x) => x.id === p.id) ? list : [...list, p]);
export const removePlayed = (list: Played[], id: string): Played[] => list.filter((p) => p.id !== id);
export const markSeen = (list: Played[]): Played[] => (list.some((p) => p.fresh) ? list.map(({ fresh: _, ...p }) => p) : list);

export function progress(courses: readonly NorwayCourse[], played: readonly Played[]) {
  const ids = new Set(played.map((p) => p.id));
  const count = (list: readonly NorwayCourse[]) => ({ played: list.filter((c) => ids.has(c.id)).length, total: list.length });
  return { ...count(courses), regions: REGIONS.map((region) => ({ region, ...count(courses.filter((c) => c.region === region)) })) };
}

export function searchCourses(courses: readonly NorwayCourse[], query: string): NorwayCourse[] {
  const words = query.toLocaleLowerCase("nb").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return courses.filter((c) => {
    const text = `${c.name} ${c.region}`.toLocaleLowerCase("nb");
    return words.every((w) => text.includes(w));
  });
}

/** Utsnittet av kartet, i kilometer. Høyden følger formen på skjermen. */
export interface View {
  x: number;
  y: number;
  w: number;
}
export interface MapSize {
  width: number;
  height: number;
  /** Høyde delt på bredde på skjermen. */
  aspect: number;
}
/** Nærmere enn dette er det ingenting mer å se. */
export const MIN_WIDTH_KM = 45;

/** Hele Norge, midt på. */
export function wholeMap({ width, height, aspect }: MapSize): View {
  const w = Math.max(width, height / aspect);
  return { x: (width - w) / 2, y: (height - w * aspect) / 2, w };
}
/** Man kan dra litt forbi kanten nederst, så kortet over kartet ikke dekker banene helt sør. */
const BELOW = 0.3;
/** Holder utsnittet innenfor kartet og innenfor grensene for zoom. */
export function clampView(v: View, size: MapSize): View {
  const whole = wholeMap(size);
  const w = Math.min(whole.w, Math.max(MIN_WIDTH_KM, v.w));
  const h = w * size.aspect;
  const fit = (at: number, length: number, full: number, extra: number) => (length >= full ? (full - length) / 2 : Math.min(full - length + extra, Math.max(0, at)));
  return { x: fit(v.x, w, size.width, 0), y: fit(v.y, h, size.height, h * BELOW), w };
}
/** `factor` over 1 går nærmere. Punktet på kartet blir stående der det er på skjermen. */
export function zoomAt(v: View, factor: number, px: number, py: number, size: MapSize): View {
  const w = Math.min(wholeMap(size).w, Math.max(MIN_WIDTH_KM, v.w / factor));
  const k = w / v.w;
  return clampView({ x: px - (px - v.x) * k, y: py - (py - v.y) * k, w }, size);
}
/** Utsnittet som viser alle disse, med litt luft. */
export function viewOf(courses: readonly NorwayCourse[], size: MapSize): View {
  if (courses.length === 0) return wholeMap(size);
  const xs = courses.map((c) => c.x), ys = courses.map((c) => c.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = Math.max(MIN_WIDTH_KM, (x1 - x0) * 1.2, ((y1 - y0) * 1.2) / size.aspect, courses.length === 1 ? 140 : 0);
  return clampView({ x: (x0 + x1 - w) / 2, y: (y0 + y1 - w * size.aspect) / 2, w }, size);
}
/** Banen man traff, eller ingen når det er langt til den nærmeste. */
export function courseAt(courses: readonly NorwayCourse[], x: number, y: number, withinKm: number): NorwayCourse | null {
  let best: NorwayCourse | null = null;
  let far = withinKm;
  for (const c of courses) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d <= far) [best, far] = [c, d];
  }
  return best;
}

/** Navnene det er plass til, uten at de ligger oppå hverandre. De første i listen går foran. `box` er plassen et navn tar, i kilometer. */
export function placeNames(list: readonly NorwayCourse[], box: (c: NorwayCourse) => { x: number; y: number; w: number; h: number }): NorwayCourse[] {
  const taken: { x: number; y: number; w: number; h: number }[] = [];
  return list.filter((c) => {
    const b = box(c);
    if (taken.some((t) => b.x < t.x + t.w && t.x < b.x + b.w && b.y < t.y + t.h && t.y < b.y + b.h)) return false;
    taken.push(b);
    return true;
  });
}

/** Hvor stort feltet som skrapes frem er: like stort på skjermen, men aldri så stort at det dekker nabobanene når man er nær. */
export const scratchRadius = (kmPerPx: number): number => Math.min(60, Math.max(3, kmPerPx * 21));

/** Strøkene frem og tilbake, som med en mynt. Fast for hver bane, så de ikke flytter seg. */
export function scratchPath(c: NorwayCourse, r: number): string {
  let seed = [...c.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const n = 6;
  const at = (i: number) => {
    const t = (i / n) * 2 - 1;
    const half = r * Math.sqrt(Math.max(0.12, 1 - t * t)) * (0.85 + rnd() * 0.35);
    const across = (i % 2 ? 1 : -1) * half;
    // Skrått, som når man skraper med høyre hånd.
    return `${(c.x + across * 0.82 + t * r * 0.5).toFixed(1)} ${(c.y - across * 0.57 + t * r * 0.82).toFixed(1)}`;
  };
  return `M${Array.from({ length: n + 1 }, (_, i) => at(i)).join("L")}`;
}
