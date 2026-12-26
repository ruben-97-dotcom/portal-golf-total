import type { LatLng } from "../types";
import { alongLine, distance, type Course, type CourseHole, type Point } from "./course";

/** Midten av 3D-modellen på kartet, og meter per 0,00001 lengdegrad der. Skrives ut av scripts/build-course.py. */
const ORIGIN: Record<string, LatLng & { kx: number }> = { haugaland: { lat: 59.55969976, lng: 5.37190056, kx: 0.56534 } };
const KY = 1.1132;

/** Fra kartet til meter i 3D-modellen. null når vi ikke vet hvor modellen ligger. */
export function toCourse(id: string, p: LatLng): Point | null {
  const o = ORIGIN[id];
  return o ? [(p.lng - o.lng) * 1e5 * o.kx, -(p.lat - o.lat) * 1e5 * KY] : null;
}

/** Så langt til siden for hullet kan man stå og fortsatt spille det. */
const OFF_LINE_M = 90;
/** Kortere enn dette slår man ikke: da er man på greenen. */
const TOO_NEAR_M = 12;

/** Kan man slå på dette hullet fra der man står? */
export function canHitFrom(course: Course, hole: CourseHole, pin: Point, p: Point): boolean {
  if (!course.inside(p[0], p[1]) || distance(p, pin) < TOO_NEAR_M) return false;
  const s = course.surfaceAt(p[0], p[1]);
  return s !== "green" && s !== "water" && alongLine(hole.line, p).off <= OFF_LINE_M;
}

/** Flagget fra portalen, men bare når det står på greenen til hullet. */
export function realPin(id: string, course: Course, hole: CourseHole, flag: LatLng | null): Point | null {
  const p = flag && toCourse(id, flag);
  return p && course.surfaceAt(p[0], p[1]) === "green" && distance(p, hole.line[hole.line.length - 1]!) < 40 ? p : null;
}
