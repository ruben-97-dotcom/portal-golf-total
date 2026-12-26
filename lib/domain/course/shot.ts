import { isFull, TRACKMAN_CLUBS, type Bag } from "../trackman";
import { isWet, type Conditions } from "./conditions";
import type { Course, Point, Surface, Vec3 } from "./course";

/**
 * Slagene i banespillet: ballens vei gjennom lufta (luftmotstand, løft fra spinn, vind og temperatur), og så sprett og
 * rull på underlaget den lander på. Et anslag, ikke en fasit: målet er å vise cirka hvor man havner.
 */
export type ClubId = (typeof TRACKMAN_CLUBS)[number];

/** En kølle med tallene slaget regnes ut fra. */
export interface GameClub {
  id: ClubId;
  carry: number;
  /** Har spilleren lagt inn tall for køllen selv? */
  own: boolean;
  speed: number;
  launch: number;
  spin: number;
  drag: number;
  /** Meter til høyre i snitt. */
  side: number;
  /** Hvor lett ballen ruller på fairway. 1 er vanlig. */
  roll: number;
}

/** Vanlige lengder for en mannlig klubbspiller, brukt der spilleren ikke har egne tall. Carry, utgangsvinkel og spinn. */
const TYPICAL: Record<ClubId, readonly [carry: number, launch: number, spin: number]> = {
  D: [195, 13, 2800],
  "3W": [180, 13, 3600],
  "5W": [168, 14.5, 4200],
  "4H": [157, 15.5, 4500],
  "5i": [146, 16, 5200],
  "6i": [137, 17.5, 5800],
  "7i": [127, 19.5, 6500],
  "8i": [117, 21.5, 7200],
  "9i": [106, 24, 7900],
  PW: [95, 27, 8500],
  "52": [80, 30, 8800],
  "56": [66, 33, 9000],
};

const MASS = 0.0459;
const RADIUS = 0.02135;
const AREA = Math.PI * RADIUS * RADIUS;
const G = 9.81;
const STEP = 0.02;
const STANDARD: Conditions = { symbol: "sun", wind: 0, windFrom: 0, temperature: 20 };

export const airDensity = (temperature: number): number => 353 / (273.15 + temperature);
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Et steg i ballbanen. `spin` i radianer per sekund, `v` endres. */
function fly(v: Vec3, wind: Vec3, spin: number, rho: number, drag: number, dir: number, tilt: number) {
  const ax = v.x - wind.x;
  const ay = v.y;
  const az = v.z - wind.z;
  const speed = Math.hypot(ax, ay, az) || 1e-6;
  const ratio = (spin * RADIUS) / speed;
  const cd = (0.21 + 0.36 * Math.min(ratio, 0.6)) * drag;
  const cl = Math.min(0.36, 0.52 * Math.sqrt(ratio));
  const q = (rho * AREA * speed * speed) / (2 * MASS);
  // Spinnaksen ligger vannrett til høyre for slaget. En liten skråstilling gir draw eller fade.
  const rx = Math.cos(dir) * Math.cos(tilt);
  const ry = -Math.sin(tilt);
  const rz = Math.sin(dir) * Math.cos(tilt);
  const lx = ry * az - rz * ay;
  const ly = rz * ax - rx * az;
  const lz = rx * ay - ry * ax;
  const l = Math.hypot(lx, ly, lz) || 1;
  v.x += (-cd * q * (ax / speed) + (cl * q * lx) / l) * STEP;
  v.y += (-cd * q * (ay / speed) + (cl * q * ly) / l - G) * STEP;
  v.z += (-cd * q * (az / speed) + (cl * q * lz) / l) * STEP;
}

/** Carry på flat bakke, uten vind og ved 20 grader. */
function flatCarry(speed: number, launch: number, spin: number, drag: number): number {
  const v: Vec3 = { x: 0, y: Math.sin(rad(launch)) * speed, z: -Math.cos(rad(launch)) * speed };
  const calm = { x: 0, y: 0, z: 0 };
  let w = (spin * Math.PI) / 30;
  let y = 0;
  let z = 0;
  for (let i = 0; i < 700; i++) {
    const before = y;
    const at = z;
    y += v.y * STEP;
    z += v.z * STEP;
    fly(v, calm, w, airDensity(20), drag, 0, 0);
    w *= 0.9991;
    if (y <= 0 && i > 0) return -(at + ((z - at) * before) / (before - y || 1));
  }
  return -z;
}
/** Finner tallet mellom lo og hi som gir riktig carry, når carry øker (eller minker) jevnt. */
function solve(carry: number, lo: number, hi: number, f: (v: number) => number): number {
  const up = f(hi) > f(lo);
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < carry === up) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Køllene til spilleren: egne tall fra Meg → TrackMan der de finnes, ellers vanlige lengder. Har man lagt inn noen av
 * køllene, skaleres resten etter dem, så sekken henger sammen.
 */
export function gameBag(bag: Bag): GameClub[] {
  const own = TRACKMAN_CLUBS.filter((id) => bag[id]);
  const scale = own.length ? own.reduce((s, id) => s + bag[id]!.carry / TYPICAL[id][0], 0) / own.length : 1;
  return TRACKMAN_CLUBS.map((id) => {
    const n = bag[id];
    const [carry0, launch0, spin0] = TYPICAL[id];
    const carry = n?.carry ?? Math.round(carry0 * scale);
    let launch = n?.launch ?? launch0;
    let spin = n?.spin ?? spin0;
    let drag = 1;
    let speed = 0;
    if (n && isFull(n)) {
      drag = solve(carry, 0.55, 1.7, (d) => flatCarry(n.speed!, launch, spin, d));
      if (Math.abs(flatCarry(n.speed!, launch, spin, drag) - carry) < 3) speed = n.speed!;
      else drag = 1;
    }
    if (!speed) {
      speed = solve(carry, 12, 110, (s) => flatCarry(s, launch, spin, 1));
      if (Math.abs(flatCarry(speed, launch, spin, 1) - carry) > 3) {
        // Tallene henger ikke sammen. Da gjelder lengden, med vanlig utgangsvinkel og spinn.
        [launch, spin] = [launch0, spin0];
        speed = solve(carry, 12, 110, (s) => flatCarry(s, launch, spin, 1));
      }
    }
    const club: GameClub = { id, carry, own: Boolean(n), speed, launch, spin, drag, side: n?.side ?? 0, roll: 1 };
    if (n?.total !== undefined) club.roll = fitRoll(club, n.total);
    return club;
  });
}

/* ------------------------------------------------------------- underlaget */

/** `bounce`: hvor høyt den spretter, `keep`: farten den beholder i hvert sprett, `slow`: hvor fort rullen bremses (m/s²). */
const GROUND: Record<Surface, { bounce: number; keep: number; slow: number; carry: number; spread: number }> = {
  green: { bounce: 0.3, keep: 0.55, slow: 0.65, carry: 1, spread: 1 },
  tee: { bounce: 0.34, keep: 0.62, slow: 1.8, carry: 1, spread: 1 },
  fairway: { bounce: 0.34, keep: 0.62, slow: 1.8, carry: 1, spread: 1 },
  semi: { bounce: 0.27, keep: 0.52, slow: 3.2, carry: 0.96, spread: 1.15 },
  rough: { bounce: 0.16, keep: 0.38, slow: 6.5, carry: 0.87, spread: 1.4 },
  forest: { bounce: 0.14, keep: 0.34, slow: 7.5, carry: 0.78, spread: 1.7 },
  bunker: { bounce: 0.03, keep: 0.15, slow: 16, carry: 0.76, spread: 1.6 },
  road: { bounce: 0.55, keep: 0.8, slow: 1.1, carry: 1, spread: 1 },
  water: { bounce: 0, keep: 0, slow: 30, carry: 0.6, spread: 2 },
};
/** Hvor mye av lengden man får fra underlaget ballen ligger på. Woods er vanskeligere enn jern der det er langt gress. */
export function lieCarry(surface: Surface, club: ClubId): number {
  const g = GROUND[surface].carry;
  const wood = club === "D" || club === "3W" || club === "5W";
  if (club === "D" && surface !== "tee") return g * 0.9;
  return wood && g < 0.9 ? g * 0.88 : g;
}
/** Hvor mye et slag varierer (standardavvik): grader til siden og andel av lengden. */
export function spreadFor(club: ClubId, surface: Surface): { angle: number; length: number } {
  const i = TRACKMAN_CLUBS.indexOf(club);
  const k = GROUND[surface].spread;
  return { angle: (3 - i * 0.09) * k, length: 0.045 * k };
}

export type Ending = "stopped" | "water" | "out" | "holed";
export interface ShotResult {
  path: Vec3[];
  /** Sekundene mellom punktene i `path`. */
  step: number;
  landing: Point;
  /** Punktet i `path` der ballen tar bakken første gang. */
  landAt: number;
  carry: number;
  rest: Point;
  surface: Surface;
  end: Ending;
  /** Der ballen gikk ut i vannet eller ut av banen. */
  crossing: Point;
  tree: boolean;
}
export interface ShotInput {
  from: Point;
  /** Siktet i radianer, 0 er nord og med klokka. */
  dir: number;
  club: GameClub;
  /** 0–1. Lengden på svingen, i andel av full lengde. */
  power: number;
  conditions: Conditions;
  /** Utelates når vi regner ut snittslaget. Gir tall mellom 0 og 1. */
  random?: () => number;
  /** Fast avvik (grader, andel av lengden): brukes til å tegne området ballen kan havne i. */
  offset?: { angle: number; length: number };
  /** Hullet i greenen. Et innspill kan gå i. */
  cup?: Point;
  /** Treffer trær? Slås av for å se hvor slaget ville gått. */
  trees?: boolean;
}

/** Normalfordelt tall ut fra `random`. */
export function gauss(random: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}
const SAMPLE = 3;

export function playShot(course: Course, s: ShotInput): ShotResult {
  const { club, conditions: c, random } = s;
  const lie = course.surfaceAt(s.from[0], s.from[1]);
  const spread = spreadFor(club.id, lie);
  const angle = random ? gauss(random) * spread.angle : (s.offset?.angle ?? 0);
  const length = random ? gauss(random) * spread.length : (s.offset?.length ?? 0);
  const mean = Math.atan2(club.side, club.carry);
  const dir = s.dir + mean * 0.5 + rad(angle * 0.6);
  // Halvparten av avviket er retning, resten er skru i lufta.
  const tilt = mean * 1.1 + rad(angle * 1.3);
  const part = Math.min(Math.max(s.power, 0.1), 1) * lieCarry(lie, club.id) * (1 + length);
  // Kald ball går saktere. Lengden går omtrent som farten i 1,5 for det meste av sekken.
  const speed = club.speed * part ** 0.66 * (1 + (c.temperature - 20) * 0.0006);
  const launch = rad(club.launch + (lie === "bunker" ? 4 : 0) + (1 - Math.min(s.power, 1)) * 3);
  const spin0 = (club.spin * (lie === "rough" || lie === "forest" ? 0.6 : 1) * Math.min(s.power + 0.1, 1) * Math.PI) / 30;
  const v: Vec3 = { x: Math.sin(dir) * Math.cos(launch) * speed, y: Math.sin(launch) * speed, z: -Math.cos(dir) * Math.cos(launch) * speed };
  const p: Vec3 = { x: s.from[0], y: course.heightAt(s.from[0], s.from[1]) + 0.03, z: s.from[1] };
  const blow = rad(c.windFrom + 180);
  const rho = airDensity(c.temperature);
  const path: Vec3[] = [{ ...p }];
  const hit = new Set<string>();
  let spin = spin0;
  let tree = false;
  const wind: Vec3 = { x: 0, y: 0, z: 0 };
  for (let i = 1; i < 900; i++) {
    const over = Math.max(p.y - course.heightAt(p.x, p.z), 0);
    const w = c.wind * Math.min((Math.max(over, 0.5) / 10) ** 0.14, 1.25);
    wind.x = Math.sin(blow) * w;
    wind.z = -Math.cos(blow) * w;
    fly(v, wind, spin, rho, club.drag, dir, tilt);
    spin *= 0.9991;
    p.x += v.x * STEP;
    p.y += v.y * STEP;
    p.z += v.z * STEP;
    if (s.trees !== false && over < 30 && i > 4) {
      for (const t of course.treesNear(p.x, p.z)) {
        const key = `${t.x},${t.z}`;
        const up = p.y - course.heightAt(t.x, t.z);
        if (hit.has(key) || up > t.height || up < t.height * 0.12 || Math.hypot(p.x - t.x, p.z - t.z) > t.crown * (1 - (0.55 * up) / t.height)) continue;
        hit.add(key);
        // Halvparten av slagene går gjennom grenene. Snittslaget stopper, så man ser at treet står i veien.
        if (random && random() > 0.55) {
          v.x *= 0.85;
          v.z *= 0.85;
          continue;
        }
        tree = true;
        const turn = random ? (random() - 0.5) * 2 : 0;
        const keep = 0.16;
        const [vx, vz] = [v.x, v.z];
        v.x = (vx * Math.cos(turn) - vz * Math.sin(turn)) * keep;
        v.z = (vx * Math.sin(turn) + vz * Math.cos(turn)) * keep;
        v.y = Math.min(v.y, 0) * 0.3;
        spin *= 0.2;
      }
    }
    if (i % SAMPLE === 0) path.push({ ...p });
    if (!course.inside(p.x, p.z, 3)) return finish("out");
    if (p.y <= course.heightAt(p.x, p.z)) break;
  }
  p.y = course.heightAt(p.x, p.z);
  const landing: Point = [p.x, p.z];
  const carry = Math.hypot(p.x - s.from[0], p.z - s.from[1]);
  const landAt = path.length - 1;
  const end = settle(course, p, v, { path, wet: isWet(c), roll: club.roll, spin: (spin * 30) / Math.PI, cup: s.cup });
  return { ...finish(end), landing, landAt, carry };

  function finish(end: Ending): ShotResult {
    path.push({ ...p });
    const rest: Point = [p.x, p.z];
    return { path, step: STEP * SAMPLE, landing: rest, landAt: path.length - 1, carry: Math.hypot(p.x - s.from[0], p.z - s.from[1]), rest, surface: course.surfaceAt(p.x, p.z), end, crossing: rest, tree };
  }
}

/** Radiusen ballen går i hullet innenfor. Litt romsligere enn det ekte hullet (5,4 cm), for høydene er grove. */
export const CUP = 0.095;
/** Så fort kan ballen rulle midt over hullet og likevel falle i. Treffer den kanten, må den gå saktere. */
const CUP_SPEED = 1.7;

/** Sprett og rull til ballen ligger stille. Flytter `p`. */
function settle(course: Course, p: Vec3, v: Vec3, o: { path: Vec3[]; wet: boolean; roll: number; spin: number; cup?: Point }): Ending {
  const wetKeep = o.wet ? 0.8 : 1;
  const wetSlow = o.wet ? 1.45 : 1;
  let n = 0;
  const tick = () => {
    if (++n % SAMPLE === 0) o.path.push({ ...p });
  };
  for (let b = 0; b < 8; b++) {
    const surface = course.surfaceAt(p.x, p.z);
    if (surface === "water") return "water";
    const g = GROUND[surface];
    const [sx, sz] = course.slopeAt(p.x, p.z);
    const len = Math.hypot(sx, 1, sz);
    const [nx, ny, nz] = [-sx / len, 1 / len, -sz / len];
    const down = v.x * nx + v.y * ny + v.z * nz;
    const back = b === 0 ? 1 - Math.min(Math.max(o.spin - 2000, 0) / 13_000, 0.6) : 1;
    const keep = g.keep * wetKeep * back;
    const up = -down * g.bounce * (o.wet ? 0.7 : 1);
    v.x = (v.x - down * nx) * keep + up * nx;
    v.y = (v.y - down * ny) * keep + up * ny;
    v.z = (v.z - down * nz) * keep + up * nz;
    if (up < 0.7) break;
    for (let i = 0; i < 300; i++) {
      v.y -= G * STEP;
      p.x += v.x * STEP;
      p.y += v.y * STEP;
      p.z += v.z * STEP;
      tick();
      if (!course.inside(p.x, p.z, 3)) return "out";
      const y = course.heightAt(p.x, p.z);
      if (p.y <= y) {
        p.y = y;
        break;
      }
    }
  }
  return roll(course, p, v, { ...o, wetSlow, tick });
}

function roll(course: Course, p: Vec3, v: Vec3, o: { roll: number; wetSlow: number; cup?: Point; tick: () => void }): Ending {
  let speed = Math.hypot(v.x, v.z);
  for (let i = 0; i < 1500 && speed > 0.02; i++) {
    const surface = course.surfaceAt(p.x, p.z);
    if (surface === "water") return "water";
    if (!course.inside(p.x, p.z, 3)) return "out";
    const ease = surface === "green" ? 1 : o.roll;
    const slow = (GROUND[surface].slow * o.wetSlow) / ease;
    const [sx, sz] = course.slopeAt(p.x, p.z);
    // En ball i ro blir liggende når bakken ikke er for bratt.
    const pull = Math.hypot(sx, sz) * G * 0.71;
    const hold = speed < 0.12 && pull < slow * 1.5;
    if (hold) break;
    v.x += (-sx * G * 0.71 - (v.x / speed) * slow) * STEP;
    v.z += (-sz * G * 0.71 - (v.z / speed) * slow) * STEP;
    const next = Math.hypot(v.x, v.z);
    if (next > speed && pull <= slow) break;
    speed = next;
    p.x += v.x * STEP;
    p.z += v.z * STEP;
    p.y = course.heightAt(p.x, p.z);
    o.tick();
    const off = o.cup ? Math.hypot(p.x - o.cup[0], p.z - o.cup[1]) / (CUP + STEP * speed * 0.4) : 1;
    if (o.cup && off < 1 && speed < CUP_SPEED * (1 - 0.6 * off * off)) {
      p.x = o.cup[0];
      p.z = o.cup[1];
      return "holed";
    }
  }
  return course.surfaceAt(p.x, p.z) === "water" ? "water" : "stopped";
}

/** Rullen på en flat fairway skal bli det spilleren har målt (total minus carry). */
function fitRoll(club: GameClub, total: number): number {
  const flat = { inside: () => true, heightAt: () => 0, slopeAt: () => [0, 0], surfaceAt: () => "fairway", treesNear: () => [] } as unknown as Course;
  // Alle køllene måles fra et jevnt underlag: «7i» slår uten tillegg for vanskelig ballplass.
  const run = (k: number) => {
    const r = playShot(flat, { from: [0, 0], dir: 0, club: { ...club, id: "7i", roll: k, side: 0 }, power: 1, conditions: STANDARD });
    return Math.hypot(r.rest[0], r.rest[1]);
  };
  return solve(total, 0.25, 4, run);
}

/* ------------------------------------------------------------- putting */

export const PUTT_MAX = 25;
/** Et putt: `length` er hvor langt ballen ville rullet på flat green. */
export function playPutt(course: Course, s: { from: Point; dir: number; length: number; cup: Point; conditions: Conditions; random?: () => number }): ShotResult {
  const slow = GROUND.green.slow * (isWet(s.conditions) ? 1.45 : 1);
  const length = s.length * (s.random ? 1 + gauss(s.random) * 0.05 : 1);
  const dir = s.dir + (s.random ? rad(gauss(s.random) * 0.8) : 0);
  const speed = Math.sqrt(2 * slow * Math.max(length, 0.1));
  const v: Vec3 = { x: Math.sin(dir) * speed, y: 0, z: -Math.cos(dir) * speed };
  const p: Vec3 = { x: s.from[0], y: course.heightAt(s.from[0], s.from[1]), z: s.from[1] };
  const path: Vec3[] = [{ ...p }];
  let n = 0;
  const end = roll(course, p, v, {
    roll: 1,
    wetSlow: isWet(s.conditions) ? 1.45 : 1,
    cup: s.cup,
    tick: () => {
      if (++n % SAMPLE === 0) path.push({ ...p });
    },
  });
  path.push({ ...p });
  const rest: Point = [p.x, p.z];
  return { path, step: STEP * SAMPLE, landing: rest, landAt: 0, carry: 0, rest, surface: course.surfaceAt(p.x, p.z), end, crossing: rest, tree: false };
}

/** Der ballen kan legges etter et slag i vannet: siste tørre sted på veien, et par meter tilbake. Ellers der man slo fra. */
export function dropPoint(course: Course, from: Point, path: readonly Vec3[]): Point {
  for (let i = path.length - 1; i > 0; i--) {
    const p = path[i]!;
    if (course.surfaceAt(p.x, p.z) === "water") continue;
    const len = Math.hypot(from[0] - p.x, from[1] - p.z);
    if (len < 4) return from;
    const q: Point = [p.x + ((from[0] - p.x) / len) * 2.5, p.z + ((from[1] - p.z) / len) * 2.5];
    const [a, b] = course.slopeAt(q[0], q[1]);
    if (course.surfaceAt(q[0], q[1]) !== "water" && Math.hypot(a, b) < 0.6) return q;
  }
  return from;
}

const FLAT = { inside: () => true, heightAt: () => 0, slopeAt: () => [0, 0], surfaceAt: () => "tee", treesNear: () => [] } as unknown as Course;
/** Carry med køllen på flat bakke mot nord, i været som er valgt. */
export const flatDistance = (club: GameClub, conditions: Conditions): number => playShot(FLAT, { from: [0, 0], dir: 0, club, power: 1, conditions }).carry;
