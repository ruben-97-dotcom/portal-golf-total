/**
 * TrackMan-tallene per kølle (Meg → TrackMan). Slagsimuleringen og «kan du slå» i SafeGolf bruker dem.
 * Bare tall: aldri noe om hvem som eier dem. Carry er det eneste som må fylles ut.
 */
export interface ClubNumbers {
  carry: number;
  total?: number;
  /** Meter til høyre for siktet, negativ er til venstre. */
  side?: number;
  /** Ballfart i meter per sekund. */
  speed?: number;
  /** Utgangsvinkel i grader. */
  launch?: number;
  /** Spinn i omdreininger per minutt. */
  spin?: number;
}
export type NumberField = keyof ClubNumbers;
export type Bag = Record<string, ClubNumbers>;
/** `at` er når tallene sist ble endret. Den nyeste gjelder når telefonen og kontoen er ulike. */
export interface TrackmanData {
  bag: Bag;
  at: number;
}

/** Samme id-er som i SafeGolf (lib/simuler/koller.ts der). */
export const TRACKMAN_CLUBS = ["D", "3W", "5W", "4H", "5i", "6i", "7i", "8i", "9i", "PW", "52", "56"] as const;
/** Samme grenser som i SafeGolf. Et felt utenfor grensene hoppes over der, så vi stopper det her. */
export const LIMITS: Record<NumberField, readonly [number, number]> = { carry: [20, 350], total: [20, 420], side: [-80, 80], speed: [10, 100], launch: [1, 60], spin: [500, 15_000] };
export const FIELDS = Object.keys(LIMITS) as NumberField[];

export type SpeedUnit = "ms" | "kmh" | "mph";
export const SPEED_UNITS: SpeedUnit[] = ["mph", "kmh", "ms"];
const PER_MS: Record<SpeedUnit, number> = { ms: 1, kmh: 3.6, mph: 2.236936 };
export const fromMs = (v: number, u: SpeedUnit) => Math.round(v * PER_MS[u] * 10) / 10;

const inside = (f: NumberField, n: number) => n >= LIMITS[f][0] && n <= LIMITS[f][1];

export type Draft = Partial<Record<NumberField, string>>;
/** Det som er skrevet i feltene (komma eller punktum), som tall eller hvilke felt som er feil. */
export function readDraft(d: Draft, unit: SpeedUnit): { numbers: ClubNumbers } | { wrong: NumberField[] } {
  const out: Partial<ClubNumbers> = {};
  const wrong: NumberField[] = [];
  for (const f of FIELDS) {
    const raw = (d[f] ?? "").trim().replace(",", ".").replace("−", "-");
    if (raw === "") {
      if (f === "carry") wrong.push(f);
      continue;
    }
    const n = Number(raw) / (f === "speed" ? PER_MS[unit] : 1);
    if (Number.isFinite(n) && inside(f, n)) out[f] = f === "speed" ? Math.round(n * 1000) / 1000 : n;
    else wrong.push(f);
  }
  if (out.total !== undefined && out.carry !== undefined && out.total < out.carry) wrong.push("total");
  return wrong.length ? { wrong } : { numbers: out as ClubNumbers };
}

/** Leser lagrede tall forsiktig: bare kjente køller og gyldige felt slipper gjennom. */
export function parseBag(v: unknown): Bag {
  const src = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const bag: Bag = {};
  for (const id of TRACKMAN_CLUBS) {
    const c = src[id] as Record<string, unknown> | undefined;
    if (!c || typeof c !== "object") continue;
    const n: Partial<ClubNumbers> = {};
    for (const f of FIELDS) if (typeof c[f] === "number" && inside(f, c[f])) n[f] = c[f];
    if (n.carry !== undefined) bag[id] = n as ClubNumbers;
  }
  return bag;
}
export function parseTrackman(v: unknown): TrackmanData | null {
  const d = v as { bag?: unknown; at?: unknown } | null;
  return d && typeof d === "object" && typeof d.at === "number" && d.at > 0 ? { bag: parseBag(d.bag), at: d.at } : null;
}
export const newest = (a: TrackmanData | null, b: TrackmanData | null): TrackmanData | null => (!a ? b : !b ? a : b.at > a.at ? b : a);

/** Har køllen alt som trengs for å regne ut ballbanen, og ikke bare lengden? */
export const isFull = (n: ClubNumbers): boolean => n.speed !== undefined && n.launch !== undefined && n.spin !== undefined;
