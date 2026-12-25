import { centroid, distance, type Course, type CourseHole, type Point, type Surface } from "./course";

/** Golfbilen i banespillet: gass, ratt, bakker, og hva den ikke kommer gjennom. */
export interface CartState {
  x: number;
  z: number;
  /** Retningen i radianer, 0 er nord og med klokka. */
  dir: number;
  /** Meter per sekund, negativ er rygging. */
  speed: number;
  /** Hvor mye hjulene står på skrå, -1 til 1. */
  steer: number;
}
export interface CartInput {
  /** -1 (full brems og rygging) til 1 (full gass). */
  gas: number;
  /** -1 (venstre) til 1 (høyre). */
  steer: number;
}
export type CartStop = "water" | "tree" | "house" | "edge" | null;

/** Toppfart i m/s per underlag. Raskere enn en ekte golfbil, for banen er stor. */
const TOP: Record<Surface, number> = { road: 13, fairway: 11, tee: 7, semi: 9, rough: 7.5, forest: 6, green: 3, bunker: 2.5, water: 0 };
const RADIUS = 1.1;

export function cartBlocked(course: Course, x: number, z: number): CartStop {
  if (!course.inside(x, z, 6)) return "edge";
  if (course.surfaceAt(x, z) === "water") return "water";
  for (const t of course.treesNear(x, z, RADIUS + 1)) if (t.height > 2.6 && Math.hypot(t.x - x, t.z - z) < RADIUS * 0.75 + 0.012 * t.height) return "tree";
  for (const [hx, hz, w, d, ang] of course.head.houses) {
    const a = (-ang * Math.PI) / 180;
    const dx = x - hx;
    const dz = z - hz;
    if (Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < w / 2 + RADIUS && Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < d / 2 + RADIUS) return "house";
  }
  for (const b of course.head.blocks) if (insidePolygon(b.p, x, z)) return "house";
  return null;
}
export function insidePolygon(poly: readonly Point[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

export function driveCart(course: Course, s: CartState, input: CartInput, dt: number): { state: CartState; stop: CartStop } {
  const surface = course.surfaceAt(s.x, s.z);
  const [sx, sz] = course.slopeAt(s.x, s.z);
  const climb = sx * Math.sin(s.dir) - sz * Math.cos(s.dir);
  const top = Math.max(TOP[surface], 1.5) * (1 - Math.min(Math.max(climb, 0), 0.6));
  const want = input.gas >= 0 ? input.gas * top : input.gas * 3.2;
  const rate = Math.abs(want) < 0.05 ? 4.5 : Math.sign(want) !== Math.sign(s.speed) && Math.abs(s.speed) > 0.3 ? 9 : Math.abs(want) < Math.abs(s.speed) ? 5 : 3.6;
  const speed = s.speed + Math.min(Math.max(want - s.speed, -rate * dt), rate * dt);
  const steer = s.steer + Math.min(Math.max(input.steer - s.steer, -4.5 * dt), 4.5 * dt);
  // Skarpere sving i lav fart.
  const dir = s.dir + ((speed * Math.tan(steer * (0.62 / (1 + Math.abs(speed) * 0.11)))) / 1.7) * dt;
  const x = s.x + Math.sin(dir) * speed * dt;
  const z = s.z - Math.cos(dir) * speed * dt;
  const stop = cartBlocked(course, x, z);
  if (!stop) return { state: { x, z, dir, speed, steer }, stop: null };
  // Står bilen alt inntil noe, må den få komme seg vekk.
  if (cartBlocked(course, s.x, s.z)) return { state: { x, z, dir, speed: Math.min(Math.max(speed, -2), 2), steer }, stop };
  // Gli langs hindringen hvis det er plass på siden.
  for (const [a, b] of [[x, s.z], [s.x, z]] as const) if (!cartBlocked(course, a, b)) return { state: { x: a, z: b, dir, speed: speed * 0.9, steer }, stop };
  return { state: { ...s, dir: s.dir, speed: 0, steer }, stop };
}

/** Et sted golfbilen kan stå ved utslaget på et hull, med fronten mot greenen. */
export function cartStart(course: Course, hole: CourseHole, tee: Point): CartState {
  const next = hole.line[1] ?? centroid(hole.green);
  const dir = Math.atan2(next[0] - tee[0], tee[1] - next[1]);
  for (let r = 7; r < 60; r += 3)
    for (let i = 0; i < 12; i++) {
      const a = dir + Math.PI / 2 + (i * Math.PI) / 6;
      const x = tee[0] + Math.sin(a) * r;
      const z = tee[1] - Math.cos(a) * r;
      const sf = course.surfaceAt(x, z);
      const [u, v] = course.slopeAt(x, z);
      if (sf !== "green" && sf !== "bunker" && sf !== "forest" && Math.hypot(u, v) < 0.35 && !cartBlocked(course, x, z)) return { x, z, dir, speed: 0, steer: 0 };
    }
  return { x: tee[0], z: tee[1], dir, speed: 0, steer: 0 };
}

/** Hullet man er på eller nærmest: korteste vei til spillelinjen. */
export function holeAt(holes: readonly CourseHole[], p: Point, lineOff: (h: CourseHole, p: Point) => number): CourseHole {
  return holes.reduce((a, b) => (lineOff(b, p) < lineOff(a, p) ? b : a));
}
export const toGreen = (hole: CourseHole, p: Point): number => Math.round(distance(p, centroid(hole.green)));
