import * as THREE from "three";
import { BACK_KEYS, DOWN_KEYS, THROUGH_KEYS } from "./swing-data";

type V = THREE.Vector3;
type Q = THREE.Quaternion;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
/** 0 før `a`, 1 etter `b`, mykt imellom. */
const ease = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const turn = (axis: V, angle: number): Q => new THREE.Quaternion().setFromAxisAngle(axis, angle);
/** Vridning gitt som akse ganger vinkel. */
const vector = (a: readonly number[], i: number): Q => {
  const v = v3(a[i], a[i + 1], a[i + 2]);
  const l = v.length();
  return l < 1e-6 ? new THREE.Quaternion() : turn(v.divideScalar(l), l);
};

/** Et øyeblikk i slaget. `k` går fra 0 til 1 gjennom hver del, og `size` er hvor stor svingen er. */
export interface Moment {
  part: "address" | "back" | "down" | "through";
  k: number;
  size: number;
  /** Små bevegelser mens man sikter, i radianer. */
  waggle: number;
  breath: number;
  putt: boolean;
  wood: boolean;
  ground: (x: number, z: number) => number;
}

/** Hvordan kroppen er stilt opp med en kølle: hoftenes plass, hvor mye mer ryggen er bøyd, og hendenes plass og avvik fra opptaket. */
interface Setup {
  x: number;
  y: number;
  bend: number;
  hands: V;
  /** Avviket ved ballen før svingen og ved treffet. */
  still: V;
  late: V;
}
/** Hvordan man står med hver kølle. Lengder i meter, vinkler i grader. */
interface Stance {
  /** Fra køllehodet til mellom hendene, og vinkelen mellom skaftet og bakken. */
  length: number;
  lie: number;
  /** Ekstra bøy framover i hoftene og ryggen. */
  hip: number;
  chest: number;
  /** Hvor langt foran skuldrene hendene henger. */
  out: number;
  /** Halve avstanden mellom føttene, og hvor mye tærne peker ut. */
  feet: number;
  /** Hvor køllehodet står: hælen av hodet, regnet fra ballen. */
  head: V;
  /** Hvor mye hendene er foran køllehodet, i grader. */
  ahead: number;
}
const STANCE: Record<"wood" | "iron" | "putt", Stance> = {
  wood: { length: 1.0, lie: 53, hip: 5, chest: 9, out: 0.22, feet: 0.27, head: v3(-0.045, 0.018, 0.045), ahead: 0 },
  iron: { length: 0.87, lie: 61, hip: 8, chest: 15, out: 0.11, feet: 0.21, head: v3(-0.04, 0.012, 0.034), ahead: 5 },
  putt: { length: 0.77, lie: 72, hip: 14, chest: 23, out: 0.09, feet: 0.15, head: v3(-0.03, 0.012, 0.036), ahead: 1 },
};

/** Tallene for ett tidspunkt, mykt mellom nøklene (Catmull-Rom). */
function at(keys: readonly (readonly number[])[], k: number): number[] {
  const n = keys.length - 1;
  const f = clamp(k, 0, 1) * n;
  const i = Math.min(Math.floor(f), n - 1);
  const t = f - i;
  const [a, b, c, d] = [keys[Math.max(i - 1, 0)]!, keys[i]!, keys[i + 1]!, keys[Math.min(i + 2, n)]!];
  return b.map((p, j) => p + 0.5 * t * (c[j]! - a[j]! + t * (2 * a[j]! - 5 * p + 4 * c[j]! - d[j]! + t * (3 * (p - c[j]!) + d[j]! - a[j]!))));
}
const blend = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => mix(v, b[i]!, t));

/** Vridningen som tar aksene (a, b) til (c, d). */
function between(a: V, b: V, c: V, d: V): Q {
  const basis = (p: V, q: V) => {
    const x = p.clone().normalize();
    const y = q.clone().addScaledVector(x, -q.dot(x)).normalize();
    return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y));
  };
  return new THREE.Quaternion().setFromRotationMatrix(basis(c, d).multiply(basis(a, b).transpose()));
}
/** Den delen av `q` som vrir rundt `axis`, ganget med `amount`. */
function twist(q: Q, axis: V, amount: number): Q {
  let angle = 2 * Math.atan2(v3(q.x, q.y, q.z).dot(axis), q.w);
  if (angle > Math.PI) angle -= 2 * Math.PI;
  if (angle < -Math.PI) angle += 2 * Math.PI;
  return turn(axis, angle * amount);
}

const PARENTS: Record<string, string> = { Spine: "Pelvis", Spine1: "Spine", Spine2: "Spine1", Neck: "Spine2", Head: "Neck", Hair: "Head" };
for (const s of ["L_", "R_"]) {
  Object.assign(PARENTS, { [`${s}Clavicle`]: "Spine2", [`${s}UpperArm`]: `${s}Clavicle`, [`${s}UpperTwist`]: `${s}UpperArm`, [`${s}Forearm`]: `${s}UpperArm`, [`${s}ForeTwist`]: `${s}Forearm`, [`${s}Hand`]: `${s}Forearm`, [`${s}Thigh`]: "Pelvis", [`${s}Calf`]: `${s}Thigh`, [`${s}Foot`]: `${s}Calf`, [`${s}Toe0`]: `${s}Foot` });
  for (const f of [0, 1, 2, 3, 4]) Object.assign(PARENTS, { [`${s}Finger${f}`]: `${s}Hand`, [`${s}Finger${f}1`]: `${s}Finger${f}`, [`${s}Finger${f}2`]: `${s}Finger${f}1` });
}
export const BONES: readonly string[] = ["Pelvis", ...Object.keys(PARENTS)];

/** Hvor mye hvert fingerledd er bøyd rundt grepet, i grader. Pekefinger til lillefinger. */
const CURL = [
  [48, 62, 42],
  [56, 72, 48],
  [60, 76, 50],
  [62, 74, 50],
] as const;
/** Vinkelen mellom håndflaten og skaftet, og hvor grepet ligger i hånden: ut fra håndleddet og ut fra flaten. */
/** Hvor strak en arm kan bli. */
const FULL = 0.99;
/** Hvor mye høyre skulder henger ved ballen. */
const TILT = 9 * RAD;
const HOLD = { angle: 50 * RAD, out: 0.088, off: 0.028, apart: 0.074 };

interface Hand {
  finger: V;
  index: V;
  palm: V;
  /** Fingrenes vridning rundt grepet, regnet i håndens egne retninger. */
  curl: Map<string, Q>;
}

/**
 * Stiller skjelettet i en golfsving. Kroppen følger opptaket i swing-data.ts. Hendene holder køllen, føttene står på bakken,
 * og armer og bein regnes ut så de passer. Ballen ligger i origo, målet er mot -z, og brystet vender mot +x.
 * Alle beina hviler uten vridning, så vridningene her er i spillerens egne retninger.
 */
export class Rig {
  readonly turns = new Map<string, Q>();
  readonly points = new Map<string, V>();
  /** Køllen: midt mellom hendene, enden av skaftet, og retningene langs skaftet, ut fra slagflaten og ut mot tåa. */
  readonly club = { grip: v3(), tip: v3(), along: v3(), face: v3(), toe: v3(), turn: new THREE.Quaternion() };
  private readonly leg: number;
  private readonly arm: number;
  private readonly hands: Record<string, Hand> = {};
  private readonly stances = new Map<Stance, Setup>();

  constructor(private readonly rest: ReadonlyMap<string, V>) {
    for (const b of BONES) {
      if (!rest.has(b)) throw new Error(`Mangler ${b}`);
      this.turns.set(b, new THREE.Quaternion());
      this.points.set(b, rest.get(b)!.clone());
    }
    const long = (a: string, b: string) => rest.get(a)!.distanceTo(rest.get(b)!);
    this.leg = long("L_Thigh", "L_Calf") + long("L_Calf", "L_Foot");
    this.arm = long("L_UpperArm", "L_Forearm") + long("L_Forearm", "L_Hand");
    for (const s of ["L_", "R_"]) this.hands[s] = this.hold(s);
  }

  /** Hoftenes plass. */
  get root(): V {
    return this.points.get("Pelvis")!;
  }
  /** Vridningen til et bein i forhold til beinet over. */
  local(bone: string, out: Q): Q {
    const p = PARENTS[bone];
    out.copy(this.turns.get(bone)!);
    return p ? out.premultiply(this.turns.get(p)!.clone().invert()) : out;
  }

  solve(m: Moment) {
    const s = STANCE[m.putt ? "putt" : m.wood ? "wood" : "iron"];
    const { x, y, bend, hands: near, still, late } = this.stance(s);
    const down = m.part === "down";
    const after = m.part === "through";
    const size = clamp(m.size, 0, 1);
    let a: number[];
    let swing = 0;
    // Hvor mye av stillingen ved ballen som gjelder nå, og hvor mye av den ved treffet.
    let before = 1;
    let strike = 0;
    if (m.putt) {
      a = at(BACK_KEYS, 0);
      const full = size * 46 * RAD;
      if (m.part === "back") swing = -full * ease(0, 1, m.k);
      else if (down) swing = -full * Math.cos((m.k * Math.PI) / 2);
      else if (after) swing = full * 1.15 * (1 - (1 - m.k) ** 2.6);
    } else if (m.part === "address") a = at(BACK_KEYS, 0);
    else if (m.part === "back") {
      a = at(BACK_KEYS, m.k * size);
      before = 1 - ease(0, 0.55, m.k * size);
    } else if (down) {
      // En kort sving snur før toppen, og går samme vei ned som en full.
      const left = size * (1 - m.k);
      a = blend(at(BACK_KEYS, left), at(DOWN_KEYS, 1 - left), ease(0, 0.4, m.k));
      strike = ease(0.35, 0.95, m.k);
      before = (1 - ease(0, 0.55, left)) * (1 - strike);
    } else {
      const k = m.k * (0.4 + 0.6 * size);
      a = at(THROUGH_KEYS, k);
      strike = 1 - ease(0, 0.4, k);
      before = 0;
    }
    const straight: [number, number] = m.putt ? [0, 0] : m.part === "back" ? [ease(0.05, 0.4, m.k * size), 0] : down ? [1 - ease(0.8, 1, m.k), 0] : after ? [0, ease(0.02, 0.12, m.k) * (1 - ease(0.2, 0.42, m.k))] : [0, 0];
    const upright = after && !m.putt ? 1 - 0.8 * ease(0.05, 0.5, m.k) : 1;

    // Hofter, rygg og hode.
    const hip = vector(a, 0).premultiply(turn(Z, -(s.hip + bend * 0.5) * RAD * upright));
    const chest = vector(a, 3).premultiply(turn(Z, (-(s.chest + bend) * upright + m.breath) * RAD));
    // Høyre skulder er lavest, for den hånden holder lengst nede.
    chest.premultiply(turn(X, TILT * (m.putt ? 0.5 : Math.max(before, strike))));
    const head = vector(a, 6);
    if (m.putt) {
      // Skuldrene vugger, resten står stille.
      const up = Y.clone().applyQuaternion(chest);
      const front = X.clone().applyQuaternion(chest);
      chest.premultiply(turn(front, swing * 0.35)).premultiply(turn(up, swing * 0.55));
      head.premultiply(turn(Z, -8 * RAD));
    }
    const pelvis = this.root.set(x + a[9]! * this.leg, y + a[10]! * this.leg, a[11]! * this.leg);
    const [ground, floor] = this.feet(m, s, x);
    pelvis.y += ground;
    this.spine(hip, chest, head);

    // Hendene og køllen.
    const mid = this.middle();
    const plane = v3(Math.cos(s.lie * RAD), -Math.sin(s.lie * RAD), 0);
    const normal = v3(Math.sin(s.lie * RAD), Math.cos(s.lie * RAD), 0);
    const c = this.club;
    const angle = a[15]! * RAD + swing + m.waggle + s.ahead * RAD * Math.max(before, strike);
    const roll = a[16]! * RAD + m.waggle * 0.5;
    // Slagplanet: `angle` er 0 ved ballen, øker i baksvingen og er negativ etter treffet.
    c.along.copy(plane).multiplyScalar(Math.cos(angle)).addScaledVector(Z, Math.sin(angle) * (m.putt ? -1 : 1));
    if (m.putt) c.along.copy(plane).applyQuaternion(turn(normal, swing - s.ahead * RAD));
    c.face.copy(plane).multiplyScalar(Math.sin(angle)).addScaledVector(Z, -Math.cos(angle));
    if (m.putt) c.face.copy(Z).negate().applyQuaternion(turn(normal, swing));
    else c.face.applyQuaternion(turn(c.along, roll));
    c.toe.crossVectors(c.along, c.face).normalize();
    c.grip.set(a[12]!, a[13]!, a[14]!).multiplyScalar(this.reach);
    if (m.putt) c.grip.copy(near).applyQuaternion(turn(normal, swing));
    else c.grip.addScaledVector(still, before);
    c.grip.add(mid);
    // Ved ballen skal køllehodet være ved ballen, også når føttene står høyere eller lavere.
    if (!m.putt) c.grip.addScaledVector(late, strike);
    c.grip.y -= ground * (m.putt ? 1 : Math.max(before, strike));
    this.arms(straight);
    c.tip.copy(c.grip).addScaledVector(c.along, s.length);
    c.turn.copy(between(plane, Z.clone().negate(), c.along, c.face));
    this.legs(m, s, x, floor);
  }

  private get reach(): number {
    return this.arm + 0.06;
  }

  /** Finner hvor kroppen må stå for at hendene skal nå køllen ved ballen. Når de ikke, bøyes ryggen litt mer. */
  private stance(s: Stance): Setup {
    let found = this.stances.get(s);
    for (let bend = 0; !found; bend += 1) {
      const o = this.lean(s, bend);
      if (o.fits || bend > 18) this.stances.set(s, (found = o));
    }
    return found;
  }
  private lean(s: Stance, bend: number): Setup & { fits: boolean } {
    const plane = v3(Math.cos(s.lie * RAD), -Math.sin(s.lie * RAD), 0);
    const along = plane.clone().multiplyScalar(Math.cos(s.ahead * RAD)).addScaledVector(Z, Math.sin(s.ahead * RAD));
    const grip = s.head.clone().addScaledVector(along, -s.length);
    const wrists = this.grab(along, along.clone().cross(Z.clone().negate()).normalize());
    const pose = (a: readonly number[], x: number, y: number) => {
      const hip = vector(a, 0).premultiply(turn(Z, -(s.hip + bend * 0.5) * RAD));
      const chest = vector(a, 3).premultiply(turn(Z, -(s.chest + bend) * RAD)).premultiply(turn(X, TILT * (s === STANCE.putt ? 0.5 : 1)));
      this.root.set(x + a[9]! * this.leg, y + a[10]! * this.leg, a[11]! * this.leg);
      this.spine(hip, chest, chest);
      const far = Math.max(...wrists.map(({ s: side, wrist }) => grip.clone().add(wrist).distanceTo(this.shoulder(side, grip.clone().add(wrist)))));
      return { mid: this.middle(), far, held: v3(a[12], a[13], a[14]).multiplyScalar(this.reach) };
    };
    const wide = s.feet - Math.abs(this.rest.get("L_Thigh")!.z);
    const y = this.rest.get("L_Foot")!.y + Math.sqrt((this.leg * (0.982 - bend * 0.0008)) ** 2 - wide * wide - 0.03 * 0.03);
    const first = pose(at(BACK_KEYS, 0), 0, y);
    const drop = first.mid.y - grip.y;
    const aside = grip.z - first.mid.z;
    const hands = v3(s.out, -drop, aside);
    const x = grip.x - s.out - first.mid.x;
    const ready = pose(at(BACK_KEYS, 0), x, y);
    // Hvor mye hendene i opptaket bommer med ved treffet.
    const hit = s === STANCE.putt ? ready : pose(at(DOWN_KEYS, 1), x, y);
    const max = this.arm * FULL;
    return { x, y, bend, hands, still: hands.clone().sub(first.held), late: grip.clone().sub(hit.mid).sub(hit.held), fits: ready.far < max && hit.far < max };
  }

  private place(bone: string): V {
    const p = PARENTS[bone]!;
    return this.points.get(bone)!.copy(this.rest.get(bone)!).sub(this.rest.get(p)!).applyQuaternion(this.turns.get(p)!).add(this.points.get(p)!);
  }
  private set(bone: string, q: Q) {
    this.turns.get(bone)!.copy(q);
  }

  private spine(hip: Q, chest: Q, head: Q) {
    this.set("Pelvis", hip);
    this.set("Spine", hip.clone().slerp(chest, 0.3));
    this.set("Spine1", hip.clone().slerp(chest, 0.68));
    this.set("Spine2", chest);
    this.set("Neck", chest.clone().slerp(head, 0.45));
    this.set("Head", head);
    // Håret henger mer med ryggen enn med hodet.
    this.set("Hair", head.clone().slerp(chest, 0.8));
    for (const b of ["Spine", "Spine1", "Spine2", "Neck", "Head"]) this.place(b);
    for (const s of ["L_", "R_"]) {
      this.set(`${s}Clavicle`, chest);
      this.place(`${s}Clavicle`);
      this.place(`${s}UpperArm`);
    }
  }
  /** Midt mellom skuldrene. */
  private middle(): V {
    return this.points.get("L_UpperArm")!.clone().add(this.points.get("R_UpperArm")!).multiplyScalar(0.5);
  }

  /** Håndens retninger i hvilestillingen, og fingrene lukket rundt grepet. */
  private hold(s: string): Hand {
    const p = (n: string) => this.rest.get(s + n)!;
    const left = s === "L_";
    const finger = p("Finger2").clone().sub(p("Hand")).normalize();
    const index = p("Finger1").clone().sub(p("Finger4"));
    index.addScaledVector(finger, -index.dot(finger)).normalize();
    const palm = finger.clone().cross(index).multiplyScalar(left ? 1 : -1);
    const curl = new Map<string, Q>();
    CURL.forEach((joints, i) => {
      const f = `Finger${i + 1}`;
      const dir = p(`${f}1`).clone().sub(p(f)).normalize();
      const axis = dir.clone().cross(palm).normalize();
      let sum = 0;
      joints.forEach((deg, j) => {
        sum += deg * RAD;
        curl.set(`${f}${j || ""}`, turn(axis, sum));
      });
    });
    // Tommelen ligger over grepet, med tuppen et stykke nede på skaftet.
    const shaft = finger.clone().multiplyScalar(Math.cos(HOLD.angle)).addScaledVector(index, Math.sin(HOLD.angle));
    const goal = p("Hand").clone().addScaledVector(finger, HOLD.out).addScaledVector(palm, HOLD.off + 0.024).addScaledVector(shaft, left ? 0.062 : 0.056);
    const joint = p("Finger0").clone();
    for (const [name, bend] of [["Finger0", 0.42], ["Finger01", 0.2], ["Finger02", 0]] as const) {
      const next = name === "Finger0" ? "Finger01" : "Finger02";
      const from = name === "Finger02" ? "Finger01" : name;
      const bone = p(next).clone().sub(p(from));
      const dir = goal.clone().sub(joint).normalize().addScaledVector(palm, bend).normalize();
      curl.set(name, new THREE.Quaternion().setFromUnitVectors(bone.clone().normalize(), dir));
      joint.addScaledVector(dir, bone.length());
    }
    return { finger, index, palm, curl };
  }

  /** To ledd som skal nå fra `from` til `to`, med leddet i midten mot `pole`. Gir vridningene og plassene. */
  private limb(upper: string, lower: string, end: string, to: V, pole: V, pole0: V) {
    const r = (n: string) => this.rest.get(n)!;
    const from = this.points.get(upper)!;
    const [a, b] = [r(upper).distanceTo(r(lower)), r(lower).distanceTo(r(end))];
    const line = to.clone().sub(from);
    const d = clamp(line.length(), Math.abs(a - b) + 0.01, (a + b) * 0.9995);
    line.normalize();
    const side = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    const joint = from.clone().addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(a * a - along * along, 0)));
    const stop = from.clone().addScaledVector(line, d);
    const hinge = side.clone().cross(line);
    const line0 = r(end).clone().sub(r(upper)).normalize();
    const hinge0 = pole0.clone().addScaledVector(line0, -pole0.dot(line0)).normalize().cross(line0);
    this.points.get(lower)!.copy(joint);
    this.points.get(end)!.copy(stop);
    return {
      upper: between(r(lower).clone().sub(r(upper)), hinge0, joint.clone().sub(from), hinge),
      lower: between(r(end).clone().sub(r(lower)), hinge0, stop.clone().sub(joint), hinge),
    };
  }

  /** Kragebeinet følger litt med når hånden er et stykke unna. */
  private shrug(s: string, to: V): Q {
    const collar = this.points.get(`${s}Clavicle`)!;
    const chest = this.turns.get("Spine2")!;
    const rest = this.rest.get(`${s}UpperArm`)!.clone().sub(this.rest.get(`${s}Clavicle`)!).applyQuaternion(chest).normalize();
    return new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(rest, to.clone().sub(collar).normalize()), 0.22);
  }
  /** Der skulderen er når hånden er i `to`. */
  private shoulder(s: string, to: V): V {
    const [a, b] = [this.rest.get(`${s}Clavicle`)!, this.rest.get(`${s}UpperArm`)!];
    return b.clone().sub(a).applyQuaternion(this.shrug(s, to).multiply(this.turns.get("Spine2")!)).add(this.points.get(`${s}Clavicle`)!);
  }

  /** Hendene rundt skaftet: vridningen, og veien fra midt i grepet til håndleddet. */
  private grab(along: V, toe: V) {
    const finger = along.clone().multiplyScalar(Math.cos(HOLD.angle)).addScaledVector(toe, -Math.sin(HOLD.angle));
    const index = along.clone().multiplyScalar(Math.sin(HOLD.angle)).addScaledVector(toe, Math.cos(HOLD.angle));
    return (["L_", "R_"] as const).map((s, i) => {
      const h = this.hands[s]!;
      const hand = between(h.finger, h.index, finger, index);
      const wrist = along.clone().multiplyScalar(i ? HOLD.apart / 2 : -HOLD.apart / 2).addScaledVector(finger, -HOLD.out).addScaledVector(h.palm.clone().applyQuaternion(hand), -HOLD.off);
      return { s, h, hand, wrist };
    });
  }

  private arms(straight: [number, number]) {
    const c = this.club;
    const chest = this.turns.get("Spine2")!;
    const grab = this.grab(c.along, c.toe);
    // Armen foran er nesten strak til treffet, og den andre like etterpå.
    grab.forEach(({ s, wrist }, i) => {
      const far = c.grip.clone().add(wrist).sub(this.shoulder(s, c.grip.clone().add(wrist)));
      const more = this.arm * 0.955 - far.length();
      if (more > 0) c.grip.addScaledVector(far.normalize(), more * straight[i]!);
    });
    // Begge armene må nå fram. Når de ikke gjør det, kommer hendene nærmere.
    for (let n = 0; n < 6; n++) {
      const { s, wrist } = grab[n % 2]!;
      const far = c.grip.clone().add(wrist).sub(this.shoulder(s, c.grip.clone().add(wrist)));
      const over = far.length() - this.arm * FULL;
      if (over > 0) c.grip.addScaledVector(far.normalize(), -over);
    }
    for (const { s, h, hand, wrist: offset } of grab) {
      const left = s === "L_";
      const wrist = c.grip.clone().add(offset);
      const clav = this.shrug(s, wrist).multiply(chest);
      this.set(`${s}Clavicle`, clav);
      const shoulder = this.place(`${s}UpperArm`);
      // Albuene peker ned og litt ut.
      const pole = v3(-0.35, -0.55, left ? -0.3 : 0.3).applyQuaternion(chest).add(v3(0, -0.6, 0));
      const u = this.rest.get(`${s}UpperArm`)!;
      const e = this.rest.get(`${s}Forearm`)!;
      const w = this.rest.get(`${s}Hand`)!;
      const pole0 = e.clone().sub(u.clone().lerp(w, 0.5));
      const q = this.limb(`${s}UpperArm`, `${s}Forearm`, `${s}Hand`, wrist, pole, pole0);
      const bone = e.clone().sub(u).normalize();
      const plain = clav.clone().premultiply(new THREE.Quaternion().setFromUnitVectors(bone.clone().applyQuaternion(clav), this.points.get(`${s}Forearm`)!.clone().sub(shoulder).normalize()));
      this.set(`${s}UpperArm`, plain.clone().multiply(twist(plain.clone().invert().multiply(q.upper), bone, 0.25)));
      this.set(`${s}UpperTwist`, plain.clone().multiply(twist(plain.clone().invert().multiply(q.upper), bone, 0.95)));
      this.set(`${s}Forearm`, q.lower);
      const fore = w.clone().sub(e).normalize();
      this.set(`${s}ForeTwist`, q.lower.clone().multiply(twist(q.lower.clone().invert().multiply(hand), fore, 0.9)));
      this.set(`${s}Hand`, hand);
      for (const [b, t] of h.curl) this.set(s + b, hand.clone().multiply(t));
    }
  }

  private feet(m: Moment, s: Stance, x: number): [number, [number, number]] {
    const at = (z: number) => clamp(m.ground(x + 0.05, z), -0.3, 0.3);
    const floor: [number, number] = [at(-s.feet), at(s.feet)];
    return [Math.min(floor[0], floor[1]) * 0.85 + Math.max(floor[0], floor[1]) * 0.15, floor];
  }

  private legs(m: Moment, s: Stance, x: number, floor: [number, number]) {
    const hips = this.turns.get("Pelvis")!;
    const front = X.clone().applyQuaternion(hips);
    front.y = 0;
    front.normalize();
    const free = m.putt ? 0 : m.part === "down" ? 0.16 * ease(0.55, 1, m.k) : m.part === "through" ? 0.16 + 0.84 * ease(0, 0.55, m.k * (0.4 + 0.6 * m.size)) : 0;
    for (const [i, side] of (["L_", "R_"] as const).entries()) {
      const left = i === 0;
      const r = (n: string) => this.rest.get(side + n)!;
      const flat = turn(Y, (left ? 20 : -10) * RAD);
      const ankle0 = v3(x + 0.03 + 0.03 * (s.chest / 15), r("Foot").y + floor[i]!, left ? -s.feet : s.feet);
      const foot = flat.clone();
      const toe = flat.clone();
      const ankle = ankle0.clone();
      if (!left && free > 0) {
        // Hælen slipper bakken, og foten ruller opp på tærne.
        const ball = r("Toe0").clone().sub(r("Foot")).applyQuaternion(flat);
        const pivot = ankle0.clone().add(ball);
        const yaw = turn(Y, 24 * RAD * free);
        toe.premultiply(yaw);
        const across = Z.clone().applyQuaternion(toe);
        foot.copy(toe).premultiply(turn(across, -62 * RAD * free));
        toe.premultiply(turn(across, -22 * RAD * free ** 2));
        ankle.copy(pivot).sub(r("Toe0").clone().sub(r("Foot")).applyQuaternion(foot));
      }
      this.place(`${side}Thigh`);
      const ahead = X.clone().applyQuaternion(foot);
      ahead.y = Math.max(ahead.y, 0);
      const pole = ahead.multiplyScalar(left ? 0.7 : 1 - 0.55 * free).addScaledVector(front, left ? 0.3 : 0.55 * free + 0.1);
      const q = this.limb(`${side}Thigh`, `${side}Calf`, `${side}Foot`, ankle, pole, X);
      this.set(`${side}Thigh`, q.upper);
      this.set(`${side}Calf`, q.lower);
      this.set(`${side}Foot`, foot);
      this.set(`${side}Toe0`, toe);
    }
  }
}
