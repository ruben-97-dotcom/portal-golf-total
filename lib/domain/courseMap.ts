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
export const MIN_WIDTH_KM = 22;

/** Hele Norge, midt på, med litt luft på sidene. */
export function wholeMap({ width, height, aspect }: MapSize): View {
  const w = Math.max(width * 1.1, height / aspect);
  return { x: (width - w) / 2, y: (height - w * aspect) / 2, w };
}
/** Kartet ligger bak feltene øverst og nederst. Jo nærmere man er, jo lenger forbi kanten kan man dra, så ingen bane blir dekket. */
const BEYOND = 0.35;
/** Holder utsnittet innenfor kartet og innenfor grensene for zoom. */
export function clampView(v: View, size: MapSize): View {
  const whole = wholeMap(size);
  const w = Math.min(whole.w, Math.max(MIN_WIDTH_KM, v.w));
  const beyond = BEYOND * Math.min(1, (1 - w / whole.w) * 3);
  const fit = (at: number, length: number, full: number) => {
    const [from, to] = [0 - length * beyond, full - length + length * beyond];
    return to < from ? (full - length) / 2 : Math.min(to, Math.max(from, at));
  };
  return { x: fit(v.x, w, size.width), y: fit(v.y, w * size.aspect, size.height), w };
}
/** `factor` over 1 går nærmere. Punktet på kartet blir stående der det er på skjermen. */
export function zoomAt(v: View, factor: number, px: number, py: number, size: MapSize): View {
  const w = Math.min(wholeMap(size).w, Math.max(MIN_WIDTH_KM, v.w / factor));
  const k = w / v.w;
  return clampView({ x: px - (px - v.x) * k, y: py - (py - v.y) * k, w }, size);
}
/** Utsnittet som viser alle disse, med litt luft. `cover` er hvor stor del av høyden feltene øverst og nederst dekker. */
export function viewOf(courses: readonly NorwayCourse[], size: MapSize, cover = { top: 0, bottom: 0 }): View {
  if (courses.length === 0) return wholeMap(size);
  const xs = courses.map((c) => c.x), ys = courses.map((c) => c.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const free = 1 - cover.top - cover.bottom;
  const w = Math.max(MIN_WIDTH_KM, (x1 - x0) * 1.2, ((y1 - y0) * 1.2) / (size.aspect * free), courses.length === 1 ? 140 : 0);
  return clampView({ x: (x0 + x1 - w) / 2, y: (y0 + y1) / 2 - w * size.aspect * (cover.top + free / 2), w }, size);
}
/** Banen man traff, eller ingen når det er langt til den nærmeste. */
export function courseAt<T extends { x: number; y: number }>(courses: readonly T[], x: number, y: number, withinKm: number): T | null {
  let best: T | null = null;
  let far = withinKm;
  for (const c of courses) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d <= far) [best, far] = [c, d];
  }
  return best;
}

/** Et merke på kartet: én bane, eller flere som ligger for tett til å trykkes på hver for seg. */
export interface Marker {
  id: string;
  x: number;
  y: number;
  courses: readonly NorwayCourse[];
}
/** Samler banene som ligger nærmere hverandre enn `radius` kilometer. Den tetteste gjengen får velge først. */
export function groupCourses(courses: readonly NorwayCourse[], radius: number): Marker[] {
  const near = (a: NorwayCourse) => courses.filter((b) => Math.hypot(a.x - b.x, a.y - b.y) <= radius);
  const order = courses.map((c) => ({ c, near: near(c) })).sort((a, b) => b.near.length - a.near.length);
  const taken = new Set<string>();
  const marker = (id: string, list: readonly NorwayCourse[]): Marker => {
    const mean = (k: "x" | "y") => list.reduce((s, n) => s + n[k], 0) / list.length;
    return { id, x: mean("x"), y: mean("y"), courses: list };
  };
  const out = order.flatMap(({ c, near }) => {
    if (taken.has(c.id)) return [];
    const list = near.filter((n) => !taken.has(n.id));
    list.forEach((n) => taken.add(n.id));
    return [marker(c.id, list)];
  });
  // Merket står midt i gjengen sin, så to av dem kan ha havnet oppå hverandre. Da blir de én.
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++) {
      const [a, b] = [out[i]!, out[j]!];
      if (Math.hypot(a.x - b.x, a.y - b.y) >= radius * 0.9) continue;
      out[i] = marker(a.id, [...a.courses, ...b.courses]);
      out.splice(j, 1);
      [i, j] = [-1, Infinity];
    }
  return out;
}

/** Navnene det er plass til, uten at de ligger oppå hverandre. De første i listen går foran. `box` er plassen et navn tar, og `used` er plass som alt er brukt, i kilometer. */
export function placeNames(list: readonly NorwayCourse[], box: (c: NorwayCourse) => { x: number; y: number; w: number; h: number }, used: readonly { x: number; y: number; w: number; h: number }[] = []): NorwayCourse[] {
  const taken = [...used];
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
export function scratchStrokes(c: NorwayCourse, r: number): { x: number; y: number }[] {
  let seed = [...c.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const n = 6;
  const at = (i: number) => {
    const t = (i / n) * 2 - 1;
    const half = r * Math.sqrt(Math.max(0.12, 1 - t * t)) * (0.85 + rnd() * 0.35);
    const across = (i % 2 ? 1 : -1) * half;
    // Skrått, som når man skraper med høyre hånd.
    return { x: c.x + across * 0.82 + t * r * 0.5, y: c.y - across * 0.57 + t * r * 0.82 };
  };
  return Array.from({ length: n + 1 }, (_, i) => at(i));
}
