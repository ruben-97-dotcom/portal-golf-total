import { distance, pinPosition, type Course, type CourseHole, type Point, type Surface } from "./course";
import { dropPoint, type ShotResult } from "./shot";

/** Runden i banespillet: hvor ballen ligger, slagene på hullet og scorekortet. */
export interface HoleState {
  hole: number;
  tee: Point;
  pin: Point;
  ball: Point;
  /** Slag på hullet, med straffeslag. */
  strokes: number;
  penalties: number;
  done: boolean;
}
export type ShotEvent = "water" | "out" | "holed" | "gimme" | "tree" | null;

/** Så nær hullet regnes putten som i hullet. */
export const GIMME = 0.45;
/** Høyst så mange slag på et hull før man går videre. */
export const MAX_STROKES = 12;

export function startHole(course: Course, hole: CourseHole, teeIndex: number): HoleState {
  const tee = hole.tee[teeIndex] ?? hole.tee[0] ?? hole.line[0]!;
  return { hole: hole.n, tee, pin: pinPosition(course, hole), ball: tee, strokes: 0, penalties: 0, done: false };
}

/** Etter et slag: ballen flyttes, vann og utenfor banen gir ett straffeslag. */
export function afterShot(course: Course, s: HoleState, r: ShotResult): { state: HoleState; event: ShotEvent } {
  let { strokes, penalties } = s;
  let ball = r.rest;
  let event: ShotEvent = r.tree ? "tree" : null;
  strokes++;
  if (r.end === "holed") event = "holed";
  else if (r.end === "out") {
    strokes++;
    penalties++;
    ball = s.ball;
    event = "out";
  } else if (r.end === "water") {
    strokes++;
    penalties++;
    ball = dropPoint(course, s.ball, r.path);
    event = "water";
  } else if (r.surface === "green" && distance(ball, s.pin) < GIMME) {
    strokes++;
    event = "gimme";
  }
  const done = event === "holed" || event === "gimme" || strokes >= MAX_STROKES;
  return { state: { ...s, ball, strokes: Math.min(strokes, MAX_STROKES), penalties, done }, event };
}

export type Scores = Record<number, number>;
export interface SavedRound {
  tee: number;
  hole: number;
  scores: Scores;
}
export function totalScore(holes: readonly CourseHole[], scores: Scores): { strokes: number; toPar: number; played: number } {
  let strokes = 0;
  let par = 0;
  let played = 0;
  for (const h of holes) {
    const s = scores[h.n];
    if (s === undefined) continue;
    strokes += s;
    par += h.par;
    played++;
  }
  return { strokes, toPar: strokes - par, played };
}
/** Leser en lagret runde forsiktig. */
export function parseRound(v: unknown, holes: number, tees: number): SavedRound | null {
  const o = v as Partial<SavedRound> | null;
  if (!o || typeof o !== "object" || !o.scores || typeof o.scores !== "object") return null;
  const whole = (n: unknown, lo: number, hi: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= lo && n <= hi;
  if (!whole(o.hole, 1, holes) || !whole(o.tee, 0, tees - 1)) return null;
  const scores: Scores = {};
  for (const [k, s] of Object.entries(o.scores)) if (whole(Number(k), 1, holes) && whole(s, 1, MAX_STROKES)) scores[Number(k)] = s;
  return Object.keys(scores).length ? { tee: o.tee, hole: o.hole, scores } : null;
}

export type ScoreName = "ace" | "albatross" | "eagle" | "birdie" | "par" | "bogey" | "double" | "more";
export function scoreName(strokes: number, par: number): ScoreName {
  if (strokes === 1) return "ace";
  const d = strokes - par;
  return d <= -3 ? "albatross" : d === -2 ? "eagle" : d === -1 ? "birdie" : d === 0 ? "par" : d === 1 ? "bogey" : d === 2 ? "double" : "more";
}
export const onGreen = (s: Surface): boolean => s === "green";
