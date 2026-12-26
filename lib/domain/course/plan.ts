import { alongLine, bearing, distance, lineLength, move, pointOn, type Course, type CourseHole, type Point, type Surface } from "./course";
import type { Conditions } from "./conditions";
import { playPutt, playShot, PUTT_MAX, spreadFor, type ClubId, type GameClub, type ShotResult } from "./shot";

/**
 * Hvordan hullet bør spilles: prøver køllene i sekken i noen retninger, og velger det slaget som i snitt gir færrest slag
 * videre, når vi regner med at slaget varierer. Tar hensyn til vann, bunkere, skog, vind og høydeforskjell.
 */
export interface Suggestion {
  club: ClubId;
  power: number;
  dir: number;
  result: ShotResult;
  /** Meter fra ballen til der den stopper. */
  meters: number;
}
export interface PlanStep extends Suggestion {
  from: Point;
  surface: Surface;
  /** Meter igjen til flagget når ballen ligger. */
  left: number;
}

/** Omtrent hvor mange slag som gjenstår fra et sted. */
export function strokesLeft(m: number, surface: Surface): number {
  if (surface === "green") return m < 1 ? 1.1 : Math.min(1.45 + m * 0.045, 2.6);
  const base = 2.25 + m / 145 + Math.min(m, 60) * 0.003;
  const extra: Record<Surface, number> = { green: 0, tee: 0, fairway: 0, semi: 0.08, road: 0.15, rough: 0.35, bunker: 0.55, forest: 0.85, water: 1.6 };
  return base + extra[surface];
}

const SPREAD: readonly (readonly [number, number, number])[] = [[0, 0, 0.3], [-1, 0, 0.16], [1, 0, 0.16], [0, -1, 0.12], [0, 1, 0.12], [-1.7, -0.5, 0.07], [1.7, -0.5, 0.07]];

function rate(course: Course, hole: CourseHole, from: Point, pin: Point, club: GameClub, result: ShotResult): number {
  if (result.end === "holed") return 0;
  const dir = bearing(from, result.rest);
  const m = distance(from, result.rest);
  const s = spreadFor(club.id, course.surfaceAt(from[0], from[1]));
  let sum = 0;
  for (const [side, len, weight] of SPREAD) {
    const p = move(result.rest, dir, len * s.length * m);
    const q = move(p, dir + Math.PI / 2, Math.tan((side * s.angle * Math.PI) / 180) * m);
    const surface = result.end === "stopped" && side === 0 && len === 0 ? result.surface : course.surfaceAt(q[0], q[1]);
    const direct = distance(q, pin);
    // Er greenen bak en sving, må man følge linjen.
    const left = direct < 60 ? direct : Math.max(direct, alongLine(hole.line, q).left * 0.97);
    sum += weight * (strokesLeft(left, surface) + (surface === "forest" ? 0.2 : 0));
  }
  if (result.end !== "stopped") sum += 1.2;
  return sum + (result.tree ? 0.7 : 0);
}

export function suggest(course: Course, hole: CourseHole, from: Point, pin: Point, clubs: readonly GameClub[], conditions: Conditions): Suggestion {
  const lie = course.surfaceAt(from[0], from[1]);
  const toPin = distance(from, pin);
  const here = alongLine(hole.line, from);
  const total = lineLength(hole.line);
  let best: Suggestion | null = null;
  let score = Infinity;
  const attempt = (club: GameClub, dir: number, power: number) => {
    const result = playShot(course, { from, dir, club, power, conditions });
    // Full sving er lettere å få til enn en avkortet, særlig med de lengste køllene.
    const r = rate(course, hole, from, pin, club, result) + (1 - power) * (club.carry > 160 ? 0.9 : 0.15);
    if (r < score) {
      score = r;
      best = { club: club.id, power, dir, result, meters: distance(from, result.rest) };
    }
    return result;
  };
  for (const club of clubs) {
    if (club.id === "D" && lie !== "tee") continue;
    if (club.carry * 0.35 > toPin && club !== clubs[clubs.length - 1]) continue;
    const reach = club.carry * 1.05;
    const near = toPin < reach * 1.15;
    const aim = near ? pin : pointOn(hole.line, Math.min(here.at + reach, total));
    const dir = bearing(from, aim);
    for (const turn of near ? [-6, -3, 0, 3, 6] : [-15, -10, -5, 0, 5, 10, 15]) attempt(club, dir + (turn * Math.PI) / 180, 1);
    if (near) {
      // Kortere sving når full sving går for langt: juster til den stopper ved flagget.
      let power = Math.min(toPin / reach, 1);
      for (let i = 0; i < 5; i++) {
        const r = attempt(club, dir, power);
        const got = distance(from, r.rest);
        power = Math.min(Math.max(power * (1 + (toPin / Math.max(got, 1) - 1) * 0.8), 0.12), 1);
      }
    }
  }
  return best ?? fallback(course, from, pin, clubs, conditions);
}

function fallback(course: Course, from: Point, pin: Point, clubs: readonly GameClub[], conditions: Conditions): Suggestion {
  const club = clubs[clubs.length - 1]!;
  const dir = bearing(from, pin);
  const result = playShot(course, { from, dir, club, power: 1, conditions });
  return { club: club.id, power: 1, dir, result, meters: distance(from, result.rest) };
}

/** Slagene fra utslaget til greenen, slik forslaget ser ut med snittslag. Gir ett og ett, så siden ikke stopper opp. */
export function* planHole(course: Course, hole: CourseHole, tee: Point, pin: Point, clubs: readonly GameClub[], conditions: Conditions): Generator<PlanStep> {
  let from = tee;
  for (let i = 0; i < hole.par + 2; i++) {
    const s = suggest(course, hole, from, pin, clubs, conditions);
    const surface = s.result.surface;
    const left = distance(s.result.rest, pin);
    yield { ...s, from, surface, left };
    if (surface === "green" || s.result.end !== "stopped" || left < 4) return;
    from = s.result.rest;
  }
}

/* ------------------------------------------------------------- det som er verdt å vite */

export type HoleShape = "straight" | "left" | "right";
export interface Hazard {
  kind: "bunker" | "water";
  side: "left" | "right" | "across" | "green";
  /** Meter fra utslaget langs linjen, der det begynner og slutter. */
  from: number;
  to: number;
}
export interface HoleFacts {
  meters: number;
  shape: HoleShape;
  /** Meter greenen ligger over (pluss) eller under utslaget. */
  rise: number;
  hazards: Hazard[];
}

export function holeFacts(course: Course, hole: CourseHole, tee: Point): HoleFacts {
  const at = alongLine(hole.line, tee).at;
  const total = lineLength(hole.line);
  const pin = hole.line[hole.line.length - 1]!;
  const a = hole.line[0]!;
  const b = hole.line[1]!;
  const y = hole.line[hole.line.length - 2]!;
  const turn = Math.atan2(Math.sin(bearing(y, pin) - bearing(a, b)), Math.cos(bearing(y, pin) - bearing(a, b)));
  const found: Hazard[] = [];
  const open = new Map<string, Hazard>();
  for (let m = at + 20; m <= total + 12; m += 4) {
    const p = m <= total ? pointOn(hole.line, m) : move(pin, bearing(y, pin), m - total);
    const dir = bearing(pointOn(hole.line, Math.min(m, total) - 6), pointOn(hole.line, Math.min(m + 6, total)));
    for (const kind of ["bunker", "water"] as const) {
      let left = 0;
      let right = 0;
      let mid = 0;
      for (let o = -27; o <= 27; o += 3) {
        const q = move(p, dir + Math.PI / 2, o);
        if (course.surfaceAt(q[0], q[1]) !== kind) continue;
        if (Math.abs(o) <= 6) mid++;
        else if (o < 0) left++;
        else right++;
      }
      const green = total - m < 24;
      for (const side of ["left", "right", "across"] as const) {
        const n = side === "left" ? left : side === "right" ? right : mid;
        if (!n) continue;
        const where: Hazard["side"] = green && kind === "bunker" ? "green" : side;
        const key = kind + where;
        const last = open.get(key);
        if (last && m - at - last.to <= 14) last.to = m - at;
        else {
          const h: Hazard = { kind, side: where, from: m - at, to: m - at };
          open.set(key, h);
          found.push(h);
        }
      }
    }
  }
  return {
    meters: Math.round(total - at),
    shape: Math.abs(turn) < 0.25 ? "straight" : turn < 0 ? "left" : "right",
    rise: Math.round(course.heightAt(pin[0], pin[1]) - course.heightAt(tee[0], tee[1])),
    hazards: found
      // Går vannet på tvers, er det nok å si det.
      .filter((h) => h.side === "across" || !found.some((o) => o.side === "across" && o.kind === h.kind && o.from <= h.to && h.from <= o.to))
      .map((h) => ({ ...h, from: Math.round(h.from / 5) * 5, to: Math.round(h.to / 5) * 5 })),
  };
}

/**
 * Det spilleren får satt opp på greenen: rett på hullet, med farten sånn omtrent. Skruen må man lese og sikte for selv,
 * ellers går alt i. Opp eller ned er med i farten, men avrundet.
 */
export function startingPutt(course: Course, from: Point, cup: Point): { dir: number; length: number } {
  const m = distance(from, cup);
  const rise = course.heightAt(cup[0], cup[1]) - course.heightAt(from[0], from[1]);
  const length = Math.max(m + rise * 10.7, m * 0.35) + 0.35;
  const round = length < 3 ? 0.2 : 0.5;
  return { dir: bearing(from, cup), length: Math.min(Math.max(Math.round(length / round) * round, 0.4), PUTT_MAX) };
}
/** En chip: kølle og omtrentlig lengde er satt, men man må selv sikte for helningen den ruller i. */
export function startingChip(course: Course, hole: CourseHole, from: Point, pin: Point, clubs: readonly GameClub[], conditions: Conditions): { club: ClubId; dir: number; power: number } {
  const s = suggest(course, hole, from, pin, clubs, conditions);
  return { club: s.club, dir: bearing(from, pin), power: Math.min(Math.max(Math.round(s.power * 20) / 20, 0.15), 1) };
}

/** Putten som går i hullet uten tilfeldigheter, ut fra helningen på greenen. */
export function suggestPutt(course: Course, from: Point, cup: Point, conditions: Conditions): { dir: number; length: number } {
  const m = distance(from, cup);
  const line = bearing(from, cup);
  const rise = course.heightAt(cup[0], cup[1]) - course.heightAt(from[0], from[1]);
  // Hver centimeter opp koster omtrent like mye som ti centimeter lenger putt.
  const base = Math.max(m + rise * 10.7, m * 0.35) + 0.35;
  let best = { dir: line, length: Math.min(base, PUTT_MAX), miss: Infinity };
  const search = (dir0: number, len0: number, turn: number, stretch: number) => {
    for (let i = -4; i <= 4; i++)
      for (let k = -3; k <= 3; k++) {
        const dir = dir0 + (i * turn * Math.PI) / 180;
        const length = Math.min(Math.max(len0 * (1 + k * stretch), 0.3), PUTT_MAX);
        const r = playPutt(course, { from, dir, length, cup, conditions });
        const miss = r.end === "holed" ? Math.abs(i) * 0.001 + Math.abs(k) * 0.001 : distance(r.rest, cup) + 0.1;
        if (miss < best.miss) best = { dir, length, miss };
      }
  };
  search(line, base, 3, 0.09);
  if (best.miss > 0.05) search(best.dir, best.length, 0.7, 0.025);
  return { dir: best.dir, length: best.length };
}
