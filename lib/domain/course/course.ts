/**
 * En golfbane i 3D for banespillet: høyder, underlag, hull, vann og trær. Filen lages av scripts/build-course.py.
 * Koordinater: x er øst, z er sør, y er opp, i meter fra midten av banen. Ingen 3D-bibliotek her.
 */
export type Point = readonly [x: number, z: number];
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const SURFACES = ["rough", "semi", "fairway", "green", "tee", "bunker", "water", "road", "forest"] as const;
export type Surface = (typeof SURFACES)[number];

export interface CourseHole {
  n: number;
  par: number;
  index: number;
  /** Lengden på scorekortet per utslagssted, i samme rekkefølge som `tees`. */
  length: number[];
  /** Spillelinjen fra det bakerste utslaget til midten av greenen. */
  line: Point[];
  tee: Point[];
  green: Point[];
}
export interface WaterArea {
  p: Point[];
  y: number;
  holes?: Point[][];
}
/** x, z, bredde, dybde, vinkel i grader og høyde. */
export type House = readonly [number, number, number, number, number, number];
export interface CourseHeader {
  w: number;
  h: number;
  gx: number;
  gy: number;
  /** Centimeter per trinn i høydetallene. */
  cm: number;
  sw: number;
  sh: number;
  trees: number;
  far: { n: number; r: number };
  sea: number;
  tees: string[];
  holes: CourseHole[];
  water: WaterArea[];
  houses: House[];
  blocks: { p: Point[]; h: number }[];
  clubhouse: Point;
}
export interface Trees {
  count: number;
  x: Float32Array;
  z: Float32Array;
  height: Float32Array;
  /** Art 0–7, som i treatlaset. */
  kind: Uint8Array;
  turn: Uint8Array;
  width: Float32Array;
}
export interface Tree {
  x: number;
  z: number;
  height: number;
  /** Halve bredden på kronen. */
  crown: number;
}

/** Høyde og bredde på treet slik det er tegnet, per art. */
export const TREE_ART: readonly (readonly [number, number])[] = [[12.67, 7.22], [9.79, 5.85], [14.32, 8.5], [11.19, 6.82], [11.72, 6.46], [10.15, 6.21], [10.44, 7.34], [3.29, 2.83]];

const CELL = 20;

export class Course {
  private readonly cells = new Map<number, number[]>();

  constructor(
    readonly head: CourseHeader,
    readonly heights: Float32Array,
    readonly surfaces: Uint8Array,
    readonly far: Float32Array,
    readonly trees: Trees,
  ) {
    for (let i = 0; i < trees.count; i++) {
      const x = trees.x[i]!;
      const z = trees.z[i]!;
      if (!this.inside(x, z)) continue;
      const k = this.cell(x, z);
      const list = this.cells.get(k);
      if (list) list.push(i);
      else this.cells.set(k, [i]);
    }
  }

  private cell(x: number, z: number) {
    return Math.floor((x + this.head.w / 2) / CELL) * 1000 + Math.floor((z + this.head.h / 2) / CELL);
  }

  /** Er punktet på kartet? `margin` meter fra kanten. */
  inside(x: number, z: number, margin = 0): boolean {
    return Math.abs(x) <= this.head.w / 2 - margin && Math.abs(z) <= this.head.h / 2 - margin;
  }

  /** Bakkens høyde. Utenfor kartet gjelder kanten. */
  heightAt(x: number, z: number): number {
    const { w, h, gx, gy } = this.head;
    const u = Math.min(Math.max((x / w + 0.5) * (gx - 1), 0), gx - 1.001);
    const v = Math.min(Math.max((z / h + 0.5) * (gy - 1), 0), gy - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const b = v - j;
    const k = j * gx + i;
    const H = this.heights;
    return (H[k]! * (1 - a) + H[k + 1]! * a) * (1 - b) + (H[k + gx]! * (1 - a) + H[k + gx + 1]! * a) * b;
  }

  /** Helningen: hvor mye bakken stiger per meter mot øst og mot sør. */
  slopeAt(x: number, z: number, step = 2): Point {
    return [(this.heightAt(x + step, z) - this.heightAt(x - step, z)) / (2 * step), (this.heightAt(x, z + step) - this.heightAt(x, z - step)) / (2 * step)];
  }

  surfaceAt(x: number, z: number): Surface {
    const { w, h, sw, sh } = this.head;
    const i = Math.floor((x / w + 0.5) * sw);
    const j = Math.floor((z / h + 0.5) * sh);
    if (i < 0 || j < 0 || i >= sw || j >= sh) return "rough";
    return SURFACES[this.surfaces[j * sw + i]!] ?? "rough";
  }

  /** Trærne som kan nå inn over punktet. */
  treesNear(x: number, z: number, reach = 6): Tree[] {
    const out: Tree[] = [];
    const t = this.trees;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const i of this.cells.get(this.cell(x + a * CELL, z + b * CELL)) ?? []) {
          const dx = t.x[i]! - x;
          const dz = t.z[i]! - z;
          if (dx * dx + dz * dz > reach * reach) continue;
          const art = TREE_ART[t.kind[i]!] ?? TREE_ART[4]!;
          const height = t.height[i]!;
          out.push({ x: t.x[i]!, z: t.z[i]!, height, crown: (art[1] / art[0]) * height * t.width[i]! * 0.42 });
        }
    return out;
  }

  hole(n: number): CourseHole {
    const hole = this.head.holes.find((h) => h.n === n);
    if (!hole) throw new Error(`Hull ${n} finnes ikke`);
    return hole;
  }
}

/** Leser banefilen (pakket ut). Se scripts/build-course.py for rekkefølgen. */
export function readCourse(buf: ArrayBuffer): Course {
  const size = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as CourseHeader;
  let at = 4 + size;
  const { gx, gy, cm, sw, sh, trees: n, far } = head;
  const d = new Int16Array(buf, at, gx * gy);
  at += d.byteLength;
  const heights = new Float32Array(gx * gy);
  let first = 0;
  for (let j = 0; j < gy; j++) {
    first += d[j * gx]!;
    let v = first;
    heights[j * gx] = (v * cm) / 100;
    for (let i = 1; i < gx; i++) {
      v += d[j * gx + i]!;
      heights[j * gx + i] = (v * cm) / 100;
    }
  }
  const surfaces = new Uint8Array(buf, at, sw * sh);
  at += surfaces.byteLength + (surfaces.byteLength % 2);
  const f = new Int16Array(buf, at, far.n * far.n);
  at += f.byteLength;
  const shorts = () => {
    const a = Float32Array.from(new Int16Array(buf, at, n), (v) => v / 10);
    at += n * 2;
    return a;
  };
  const bytes = () => {
    const a = new Uint8Array(buf, at, n);
    at += n;
    return a;
  };
  const x = shorts();
  const z = shorts();
  const height = Float32Array.from(bytes(), (v) => v / 8);
  const kind = bytes();
  const turn = bytes();
  const width = Float32Array.from(bytes(), (v) => v / 100);
  return new Course(head, heights, surfaces, Float32Array.from(f, (v) => v / 20), { count: n, x, z, height, kind, turn, width });
}

/* ------------------------------------------------------------- geometri */

export const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Retningen i radianer: 0 er nord, og den øker med klokka. */
export const bearing = (a: Point, b: Point): number => Math.atan2(b[0] - a[0], a[1] - b[1]);
export const move = (p: Point, dir: number, m: number): Point => [p[0] + Math.sin(dir) * m, p[1] - Math.cos(dir) * m];
/** Vinkelen mellom -π og π. */
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export function centroid(poly: readonly Point[]): Point {
  let area = 0;
  let x = 0;
  let z = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const c = p[0] * q[1] - q[0] * p[1];
    area += c;
    x += (p[0] + q[0]) * c;
    z += (p[1] + q[1]) * c;
  });
  if (Math.abs(area) < 1e-6) return poly[0] ?? [0, 0];
  return [x / (3 * area), z / (3 * area)];
}

/** Hvor langt ballen har å spille langs linjen, og hvor langt til siden for linjen den ligger. */
export function alongLine(line: readonly Point[], p: Point): { left: number; off: number; at: number } {
  let best = { left: 0, off: Infinity, at: 0 };
  let done = 0;
  const total = lineLength(line);
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const len = distance(a, b) || 1;
    const t = Math.min(Math.max(((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (len * len), 0), 1);
    const off = distance(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    if (off < best.off) best = { off, at: done + len * t, left: total - done - len * t };
    done += len;
  }
  return best;
}
export const lineLength = (line: readonly Point[]): number => line.slice(1).reduce((s, p, i) => s + distance(line[i]!, p), 0);
export function pointOn(line: readonly Point[], m: number): Point {
  let left = Math.max(m, 0);
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const len = distance(a, b);
    if (left <= len && len > 0) return [a[0] + ((b[0] - a[0]) * left) / len, a[1] + ((b[1] - a[1]) * left) / len];
    left -= len;
  }
  return line[line.length - 1]!;
}

/**
 * Flagget på greenen. Vi vet ikke hvor klubben har satt det i dag, så det står fast et stykke fra midten,
 * på den flateste av noen få plasser, ulikt fra hull til hull.
 */
export function pinPosition(course: Course, hole: CourseHole): Point {
  const c = centroid(hole.green);
  const reach = Math.min(...hole.green.map((p) => distance(p, c))) * 0.45;
  let best: Point = c;
  let flat = Infinity;
  for (let i = 0; i < 6; i++) {
    const p = move(c, ((i + hole.n) / 6) * Math.PI * 2, reach);
    const [a, b] = course.slopeAt(p[0], p[1]);
    if (Math.hypot(a, b) < flat && course.surfaceAt(p[0], p[1]) === "green") {
      flat = Math.hypot(a, b);
      best = p;
    }
  }
  return best;
}

/** Kanten av greenen rundt flagget, omtrent, så hele greenen kommer med i bildet. */
export const aroundPin = (pin: Point): Point[] => [0, 1, 2, 3].map((i) => move(pin, (i * Math.PI) / 2, 12));
