import * as THREE from "three";
import { ARM, BODY, CLUB_ANGLE, RELEASE, ROLL, TEMPO } from "./swing-data";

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

/** Hvordan kroppen er stilt opp med en kølle: hoftenes plass, hvor mye mer ryggen er bøyd, og hendenes avvik ved ballen, ved treffet og rett etter. */
interface Setup {
  s: Stance;
  x: number;
  y: number;
  bend: number;
  still: V;
  late: V;
  after: V;
}
/** Hvordan man står med hver kølle. Lengder i meter, vinkler i grader. */
interface Stance {
  /** Fra køllehodet til mellom hendene, og vinkelen mellom skaftet og bakken. */
  length: number;
  lie: number;
  /** Bøyen framover i hoftene og i brystet, og hvor mye ryggen er lent bort fra målet. */
  hip: number;
  chest: number;
  tilt: number;
  /** Hvor langt foran skuldrene hendene henger. */
  out: number;
  /** Halve avstanden mellom føttene, og hvor langt bak ballen midten av dem er. */
  feet: number;
  behind: number;
  /** Hvor køllehodet står: hælen av hodet, regnet fra ballen. */
  head: V;
  /** Hvor mye hendene er foran køllehodet ved ballen og ved treffet, i grader. */
  ahead: number;
  lean: number;
}
type Club = "wood" | "iron" | "putt";
const STANCE: Record<Club, Stance> = {
  wood: { length: 1.0, lie: 50, hip: 19, chest: 25, tilt: 15, out: 0.21, feet: 0.26, behind: 0.2, head: v3(-0.045, 0.018, 0.045), ahead: 0, lean: 2 },
  iron: { length: 0.84, lie: 58, hip: 23, chest: 32, tilt: 12, out: 0.12, feet: 0.2, behind: 0.06, head: v3(-0.04, 0.012, 0.034), ahead: 4, lean: 9 },
  putt: { length: 0.76, lie: 70, hip: 24, chest: 34, tilt: 6, out: 0.05, feet: 0.15, behind: 0.05, head: v3(-0.03, 0.012, 0.036), ahead: 1, lean: 1 },
};

/** Tallene for ett tidspunkt, mykt mellom nøklene og aldri forbi dem (monoton kubisk). Første tall i hver rad er tiden. */
function at(keys: readonly (readonly number[])[], t: number): number[] {
  const n = keys.length - 1;
  const i = clamp(keys.findIndex((r) => r[0]! >= t) - 1, 0, n - 1);
  const slope = (a: number, j: number) => (keys[a + 1]![j]! - keys[a]![j]!) / (keys[a + 1]![0]! - keys[a]![0]!);
  const speed = (a: number, j: number) => {
    if (a === 0 || a === n) return 0;
    const [p, q] = [slope(a - 1, j), slope(a, j)];
    return p * q <= 0 ? 0 : (2 * p * q) / (p + q);
  };
  const [a, b] = [keys[i]!, keys[i + 1]!];
  const h = b[0]! - a[0]!;
  const u = clamp((t - a[0]!) / h, 0, 1);
  return a.map((p, j) => (j ? p + (b[j]! - p) * u * u * (3 - 2 * u) + h * u * (1 - u) * ((1 - u) * speed(i, j) - u * speed(i + 1, j)) : t));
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
/** Hvor strak en arm kan bli. */
const FULL = 0.995;
/** Hvor grepet ligger i hånden (ut fra håndleddet og ut fra flaten), og avstanden mellom hendene. */
const HOLD = { out: 0.088, off: 0.028, apart: 0.062 };
/** Vinkelen mellom hånden og skaftet, og hvor mye hånden er vridd mot høyre skulder. */
const GRIP = { L_: [42 * RAD, 32 * RAD], R_: [60 * RAD, 32 * RAD] } as const;

interface Hand {
  finger: V;
  index: V;
  palm: V;
  /** Fingrenes vridning rundt grepet, regnet i håndens egne retninger. */
  curl: Map<string, Q>;
}

/**
 * Stiller skjelettet i en golfsving. Kroppen følger stillingene i swing-data.ts. Hendene holder køllen, føttene står på bakken,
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
  private readonly stances = new Map<Club, Setup>();

  constructor(private readonly rest: ReadonlyMap<string, V>) {
    for (const b of BONES) {
      if (!rest.has(b)) throw new Error(`Mangler ${b}`);
      this.turns.set(b, new THREE.Quaternion());
      this.points.set(b, rest.get(b)!.clone());
    }
    const long = (a: string, b: string) => rest.get(a)!.distanceTo(rest.get(b)!);
    this.leg = long("L_Thigh", "L_Calf") + long("L_Calf", "L_Foot");
    this.arm = long("L_UpperArm", "L_Forearm") + long("L_Forearm", "L_Hand");
    for (const s of ["L_", "R_"] as const) this.hands[s] = this.hold(s);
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
    const setup = this.stance(m.putt ? "putt" : m.wood ? "wood" : "iron");
    const { s } = setup;
    const { back, down, through } = TEMPO;
    const size = clamp(m.size, 0.1, 1);
    let read = (keys: readonly (readonly number[])[]) => at(keys, -down - back);
    let swing = 0;
    // Hvor mye av stillingen ved ballen som gjelder nå, og hvor mye av den ved treffet.
    let before = 1;
    let strike = 0;
    const after = m.part === "through" && !m.putt;
    if (m.putt) {
      const full = size * 46 * RAD;
      if (m.part === "back") swing = -full * ease(0, 1, m.k);
      else if (m.part === "down") swing = -full * Math.cos((m.k * Math.PI) / 2);
      else if (m.part === "through") swing = full * 1.15 * (1 - (1 - m.k) ** 2.6);
    } else if (m.part === "back") {
      // En kort sving stopper mykt før toppen.
      const k = size * (1 - (1 - m.k) ** (1 / Math.sqrt(size)));
      read = (keys) => at(keys, back * (k - 1) - down);
      before = 1 - ease(0, 0.5, k);
    } else if (m.part === "down") {
      // En kort sving går nesten samme vei ned igjen. I en full henger køllen etter.
      const left = size * (1 - m.k ** (1 / Math.sqrt(size)));
      const own = mix(ease(0.2, 1, m.k), 1, ease(0.5, 1, size));
      read = (keys) => blend(at(keys, back * (left - 1) - down), at(keys, -down * left), own);
      const near = 1 - ease(0, 0.5, left);
      [before, strike] = [near * (1 - own), near * own];
    } else if (after) {
      // Like fort rett etter treffet som rett før, og så rolig ut.
      const t = through * size ** 3 * (1 - (1 - m.k) ** (1.6 / size ** 2));
      read = (keys) => at(keys, t);
      [before, strike] = [0, 1 - ease(0, 0.3, t)];
    }
    const b = read(BODY);
    this.body(s, setup, b, m, swing);
    const [ground, floor] = this.feet(m, s, setup.x);
    const angle = (read(CLUB_ANGLE)[1]! + s.ahead * before + s.lean * strike) * RAD + m.waggle;
    this.aim(s, angle, m.putt ? swing : null, m.waggle * 0.5);

    // Hendene.
    const c = this.club;
    if (m.putt) {
      const mid = this.middle();
      c.grip.copy(this.ball(s, s.ahead)).sub(mid).applyQuaternion(turn(v3(Math.sin(s.lie * RAD), Math.cos(s.lie * RAD), 0), swing)).add(mid);
    } else if (after) c.grip.copy(this.release(read(RELEASE))).addScaledVector(setup.after, strike);
    else c.grip.copy(this.lead(read(ARM))).addScaledVector(setup.still, before).addScaledVector(setup.late, strike);
    // Ved ballen skal køllehodet være ved ballen, også når føttene står høyere eller lavere.
    this.root.y += ground;
    for (const p of BONES) if (p !== "Pelvis") this.points.get(p)!.y += ground;
    c.grip.y += ground * (m.putt ? 0 : 1 - Math.max(before, strike));
    this.arms();
    c.tip.copy(c.grip).addScaledVector(c.along, s.length);
    this.legs(s, setup.x, floor, m.putt ? 0 : b[10]!);
  }

  private get reach(): number {
    return this.arm + 0.06;
  }

  /** Hofter, rygg og hode for en rad i BODY. */
  private body(s: Stance, { x, y, bend }: Pick<Setup, "x" | "y" | "bend">, b: readonly number[], m: { putt: boolean; breath: number }, swing = 0) {
    const pose = (yaw: number, lean: number, side: number) => turn(X, side * RAD).multiply(turn(Z, -lean * RAD)).multiply(turn(Y, yaw * RAD));
    const hip = pose(b[1]!, (s.hip + bend * 0.5) * b[3]!, 0);
    const chest = pose(b[5]!, (s.chest + bend) * b[6]! - m.breath, s.tilt * Math.max(b[6]!, 0) + b[7]!);
    const head = pose(b[8]!, m.putt ? 72 : 60 * b[9]!, m.putt ? 0 : (s.tilt + b[7]!) * 0.6 * b[9]!);
    // I en putt vugger skuldrene rundt ryggraden, og resten står stille.
    chest.multiply(turn(Y, swing * 0.8));
    // Knærne er bøyd ved ballen, og beina strekkes etter treffet.
    this.root.set(x, y - bend * 0.0028 * b[3]! + (b[4]! + 0.022 * (1 - b[3]!)) * this.leg, s.behind - b[2]! * s.feet);
    this.spine(hip, chest, head);
  }

  /** Køllens retninger. `angle` er 0 ved ballen, øker i baksvingen og er negativ etter treffet. */
  private aim(s: Stance, angle: number, putt: number | null, roll = 0) {
    const plane = v3(Math.cos(s.lie * RAD), -Math.sin(s.lie * RAD), 0);
    const c = this.club;
    c.along.copy(plane).multiplyScalar(Math.cos(angle)).addScaledVector(Z, Math.sin(angle));
    c.face.copy(plane).multiplyScalar(Math.sin(angle)).addScaledVector(Z, -Math.cos(angle));
    if (putt !== null) {
      const q = turn(v3(Math.sin(s.lie * RAD), Math.cos(s.lie * RAD), 0), putt);
      c.along.applyQuaternion(q);
      c.face.applyQuaternion(q);
    }
    const deg = angle / RAD;
    c.face.applyQuaternion(turn(c.along, at(ROLL, deg)[1]! * RAD + roll));
    c.toe.crossVectors(c.along, c.face).normalize();
    c.turn.copy(between(plane, Z.clone().negate(), c.along, c.face));
  }

  /** Midt mellom hendene når køllehodet er ved ballen og hendene er `ahead` grader foran. */
  private ball(s: Stance, ahead: number): V {
    const [cos, sin] = [Math.cos(ahead * RAD), Math.sin(ahead * RAD)];
    return s.head.clone().add(v3(-Math.cos(s.lie * RAD) * cos, Math.sin(s.lie * RAD) * cos, -sin).multiplyScalar(s.length));
  }
  /** Midt mellom hendene når venstre arm er strak i vinkelen fra ARM. */
  private lead([, angle, steep]: readonly number[]): V {
    const [a, p] = [angle! * RAD, steep! * RAD];
    const dir = v3(Math.cos(p) * Math.cos(a), -Math.sin(p) * Math.cos(a), Math.sin(a));
    const { wrist } = this.grab()[0]!;
    const hand = this.shoulder("L_", this.points.get("L_UpperArm")!.clone().add(dir));
    return hand.addScaledVector(dir, this.arm * 0.985).sub(wrist);
  }
  /** Midt mellom hendene etter treffet, sett fra brystet. */
  private release([, ahead, up, left]: readonly number[]): V {
    return v3(ahead, up, -left!).multiplyScalar(this.reach).applyQuaternion(this.turns.get("Spine2")!).add(this.middle());
  }

  /** Finner hvor kroppen må stå for at hendene skal nå køllen ved ballen. Når armene er for korte, holdes hendene høyere og ryggen bøyes litt mer. */
  private stance(club: Club): Setup {
    let found = this.stances.get(club);
    for (let more = 0; !found; more += 0.5) {
      const o = this.lean(club, { ...STANCE[club], lie: STANCE[club].lie + more }, more);
      if (o.fits || more > 12) this.stances.set(club, (found = o));
    }
    return found;
  }
  private lean(club: Club, s: Stance, bend: number): Setup & { fits: boolean } {
    const m = { putt: club === "putt", breath: 0 };
    const start = at(BODY, -TEMPO.down - TEMPO.back);
    const wide = s.feet - Math.abs(this.rest.get("L_Thigh")!.z);
    const o = { x: 0, y: this.rest.get("L_Foot")!.y + Math.sqrt((this.leg * 0.965) ** 2 - wide * wide - 0.03 * 0.03), bend };
    const far = (grip: V) => Math.max(...this.grab().map(({ s: side, wrist }) => grip.clone().add(wrist).distanceTo(this.shoulder(side, grip.clone().add(wrist)))));
    const [near, hit] = [this.ball(s, s.ahead), this.ball(s, s.lean)];
    this.body(s, o, start, m);
    this.aim(s, s.ahead * RAD, null);
    o.x = near.x - s.out - this.middle().x;
    this.body(s, o, start, m);
    const ready = far(near);
    const still = near.clone().sub(this.lead(at(ARM, -TEMPO.down - TEMPO.back)));
    if (!m.putt) this.body(s, o, at(BODY, 0), m);
    this.aim(s, s.lean * RAD, null);
    const late = hit.clone().sub(this.lead(at(ARM, 0)));
    const after = hit.clone().sub(this.release(at(RELEASE, 0)));
    const max = this.arm * FULL;
    return { ...o, s, still, late, after, fits: ready < max && far(hit) < max };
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
  private hold(s: "L_" | "R_"): Hand {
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
    const shaft = finger.clone().multiplyScalar(Math.cos(GRIP[s][0])).addScaledVector(index, Math.sin(GRIP[s][0]));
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
    return new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(rest, to.clone().sub(collar).normalize()), 0.3);
  }
  /** Der skulderen er når hånden er i `to`. */
  private shoulder(s: string, to: V): V {
    const [a, b] = [this.rest.get(`${s}Clavicle`)!, this.rest.get(`${s}UpperArm`)!];
    return b.clone().sub(a).applyQuaternion(this.shrug(s, to).multiply(this.turns.get("Spine2")!)).add(this.points.get(`${s}Clavicle`)!);
  }

  /** Hendene rundt skaftet: vridningen, og veien fra midt i grepet til håndleddet. */
  private grab() {
    const { along, face } = this.club;
    return (["L_", "R_"] as const).map((s, i) => {
      const h = this.hands[s]!;
      const [angle, strong] = GRIP[s];
      const toe = this.club.toe.clone().multiplyScalar(Math.cos(strong)).addScaledVector(face, -Math.sin(strong));
      const finger = along.clone().multiplyScalar(Math.cos(angle)).addScaledVector(toe, -Math.sin(angle));
      const index = along.clone().multiplyScalar(Math.sin(angle)).addScaledVector(toe, Math.cos(angle));
      const hand = between(h.finger, h.index, finger, index);
      const wrist = along.clone().multiplyScalar(i ? HOLD.apart / 2 : -HOLD.apart / 2).addScaledVector(finger, -HOLD.out).addScaledVector(h.palm.clone().applyQuaternion(hand), -HOLD.off);
      return { s, h, hand, wrist };
    });
  }

  private arms() {
    const c = this.club;
    const chest = this.turns.get("Spine2")!;
    const grab = this.grab();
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
    const height = (z: number) => clamp(m.ground(x + 0.05, z), -0.3, 0.3);
    const floor: [number, number] = [height(s.behind - s.feet), height(s.behind + s.feet)];
    return [Math.min(floor[0], floor[1]) * 0.85 + Math.max(floor[0], floor[1]) * 0.15, floor];
  }

  private legs(s: Stance, x: number, floor: [number, number], free: number) {
    const hips = this.turns.get("Pelvis")!;
    const front = X.clone().applyQuaternion(hips);
    front.y = 0;
    front.normalize();
    for (const [i, side] of (["L_", "R_"] as const).entries()) {
      const left = i === 0;
      const r = (n: string) => this.rest.get(side + n)!;
      const flat = turn(Y, (left ? 20 : -10) * RAD);
      const ankle0 = v3(x + 0.07, r("Foot").y + floor[i]!, s.behind + (left ? -s.feet : s.feet));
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
        foot.copy(toe).premultiply(turn(across, -72 * RAD * free));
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
