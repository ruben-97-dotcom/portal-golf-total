import { bearing, centroid, distance, type Course, type CourseHole, type Point } from "./course";

/** Innspill så nær flagget regnes som chip: da er det rullen på greenen det handler om. */
export const CHIP_FROM = 40;

/** Én strek i rutenettet på greenen. Går alltid nedover fra `a` til `b`. */
export interface GridLine {
  a: Point;
  b: Point;
  /** Fallet langs streken, i meter per meter. 0 er flatt. */
  fall: number;
  /** Hvor bratt det er der, uansett retning. */
  steep: number;
}

/** Rutenettet som viser helningen, lagt i retningen fra ballen til hullet, så strekene på tvers viser skruen. */
export function greenGrid(course: Course, hole: CourseHole, from: Point, pin: Point, step = 1): GridLine[] {
  const dir = distance(from, pin) > 0.2 ? bearing(from, pin) : 0;
  const [s, c] = [Math.sin(dir), Math.cos(dir)];
  const at = (i: number, j: number): Point => [pin[0] + (i * c + j * s) * step, pin[1] + (i * s - j * c) * step];
  const middle = centroid(hole.green);
  const reach = Math.ceil((Math.max(...hole.green.map((p) => distance(p, middle))) + distance(middle, pin)) / step);
  const on = (p: Point) => course.surfaceAt(p[0], p[1]) === "green";
  const out: GridLine[] = [];
  for (let i = -reach; i <= reach; i++)
    for (let j = -reach; j <= reach; j++) {
      const a = at(i, j);
      if (!on(a)) continue;
      for (const b of [at(i + 1, j), at(i, j + 1)]) {
        if (!on(b)) continue;
        // Samme helning som ballen ruller etter (shot.ts), så kulene aldri viser noe annet enn det som skjer.
        const [x, z] = course.slopeAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        const up = (x * (b[0] - a[0]) + z * (b[1] - a[1])) / step;
        out.push({ a: up > 0 ? b : a, b: up > 0 ? a : b, fall: Math.abs(up), steep: Math.hypot(x, z) });
      }
    }
  return out;
}

/** Hvor langt fra hullet man sikter, i meter. Pluss er til høyre. */
export function aimOffset(from: Point, pin: Point, dir: number): number {
  return Math.tan(Math.atan2(Math.sin(dir - bearing(from, pin)), Math.cos(dir - bearing(from, pin)))) * distance(from, pin);
}
