import * as THREE from "three";
import type { FigureId } from "@/lib/domain/course/figure";
import type { Body, Joints } from "./golfer";
import { FIGURE } from "./palette";

/**
 * Spilleren i banespillet: jente, gutt eller annet. Kroppen er myke flater som bøyes etter leddene for hvert bilde (`Skin`),
 * så det aldri blir skjøter i knær, albuer og midje. Hodet, hendene, skoene og køllen er faste former som bare flyttes.
 */
/** Hodet er litt større enn i virkeligheten, så ansiktet synes på en telefon. */
const HEAD = 1.1;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);
const TAU = Math.PI * 2;
const ease = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Et tverrsnitt: halv bredde, dybde foran og bak. */
type Ring = readonly [wide: number, front: number, back?: number];

/** En myk slange gjennom en rekke tverrsnitt. */
class Skin {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  constructor(
    m: THREE.Material,
    private readonly rings: number,
    private readonly around = 24,
  ) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array((rings * around + 2) * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const index: number[] = [];
    for (let i = 0; i < rings - 1; i++)
      for (let j = 0; j < around; j++) {
        const [a, b] = [i * around + j, i * around + ((j + 1) % around)];
        index.push(a, b, a + around, b, b + around, a + around);
      }
    const [low, high, last] = [rings * around, rings * around + 1, (rings - 1) * around];
    for (let j = 0; j < around; j++) {
      const k = (j + 1) % around;
      index.push(low, k, j, high, last + j, last + k);
    }
    g.setAttribute("position", this.pos);
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
  }
  /** `side` peker mot kroppens venstre og `front` framover i hvert snitt. */
  shape(at: (i: number) => { p: THREE.Vector3; side: THREE.Vector3; front: THREE.Vector3; ring: Ring }) {
    const { pos, around, rings } = this;
    const list = Array.from({ length: rings }, (_, i) => at(i));
    for (let i = 0; i < rings; i++) {
      const { p, front, ring } = list[i]!;
      // Utsiden skal vende ut uansett hvilken vei lemmet peker. Snittene er like på begge sider, så siden kan snus.
      const axis = list[Math.min(i + 1, rings - 1)]!.p.clone().sub(list[Math.max(i - 1, 0)]!.p);
      const side = list[i]!.side.clone();
      if (side.clone().cross(front).dot(axis) < 0) side.negate();
      const [w, f, b = f] = ring;
      for (let j = 0; j < around; j++) {
        const [c, s] = [Math.cos((j / around) * TAU), Math.sin((j / around) * TAU)];
        // Litt firkantet, som en kropp, ikke et rør.
        const k = 1 / (Math.abs(c) ** 2.35 + Math.abs(s) ** 2.35) ** (1 / 2.35);
        const [x, y] = [c * k * w, s * k * (s > 0 ? f : b)];
        pos.setXYZ(i * around + j, p.x + side.x * x + front.x * y, p.y + side.y * x + front.y * y, p.z + side.z * x + front.z * y);
      }
      if (i === 0) pos.setXYZ(rings * around, p.x, p.y, p.z);
      if (i === rings - 1) pos.setXYZ(rings * around + 1, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/** Verdien ved `t` (0–1) i en liste med jevn avstand, mykt mellom punktene. */
function along(list: readonly Ring[], t: number): Ring {
  const x = Math.min(Math.max(t, 0), 1) * (list.length - 1);
  const i = Math.min(Math.floor(x), list.length - 2);
  const k = x - i;
  const s = k * k * (3 - 2 * k);
  const [a, b] = [list[i]!, list[i + 1]!];
  const m = (n: 0 | 1 | 2) => (a[n] ?? a[1]) + ((b[n] ?? b[1]) - (a[n] ?? a[1])) * s;
  return [m(0), m(1), m(2)];
}
/** Låret rundes av øverst, så det går inn i hoften. */
const thigh = ([w, f, b = f]: Ring, n: number): Ring => {
  const k = [0.62, 0.86, 0.97][n] ?? 1;
  return [w * k, f * k, b * k];
};
/** Et lem med ett ledd: myk bue gjennom kneet eller albuen. */
function bend(a: THREE.Vector3, joint: THREE.Vector3, b: THREE.Vector3, t: number, soft = 0.16): THREE.Vector3 {
  const near = (from: THREE.Vector3, k: number) => joint.clone().lerp(from, k);
  if (t < 0.5 - soft / 2) return a.clone().lerp(joint, t / 0.5);
  if (t > 0.5 + soft / 2) return joint.clone().lerp(b, (t - 0.5) / 0.5);
  const k = (t - 0.5 + soft / 2) / soft;
  const [p, q] = [near(a, soft), near(b, soft)];
  return p.multiplyScalar((1 - k) ** 2).addScaledVector(joint, 2 * k * (1 - k)).addScaledVector(q, k * k);
}

/** Flytter hvert punkt i en form. */
function mold(g: THREE.BufferGeometry, f: (p: THREE.Vector3) => void): THREE.BufferGeometry {
  const p = g.getAttribute("position");
  const v = v3(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    f(v.fromBufferAttribute(p, i));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
const ellipsoid = (x: number, y: number, z: number, w = 28, h = 20) => new THREE.SphereGeometry(1, w, h).scale(x, y, z);

interface Build {
  /** Halv skulderbredde i forhold til leddene i svingen, fra 0,85 til 1,05. */
  shoulders: number;
  shirt: readonly Ring[];
  hips: readonly Ring[];
  leg: readonly Ring[];
  sleeve: readonly Ring[];
  arm: readonly Ring[];
  skirt: boolean;
  hair: "long" | "short" | "bob";
  hat: "cap" | "bucket";
  jaw: number;
  brow: number;
  lash: boolean;
}
const TROUSERS: readonly Ring[] = [[0.094, 0.1], [0.086, 0.092], [0.075, 0.08], [0.069, 0.073], [0.064, 0.07], [0.06, 0.066], [0.056, 0.062]];
const BARE: readonly Ring[] = [[0.084, 0.09], [0.076, 0.082], [0.062, 0.067], [0.05, 0.053], [0.046, 0.044, 0.058], [0.036, 0.036, 0.042], [0.03, 0.032]];
const BUILD: Record<FigureId, Build> = {
  // Snittene går fra beltet og opp til halsen.
  woman: {
    shoulders: 0.84,
    shirt: [[0.142, 0.098, 0.1], [0.128, 0.09, 0.088], [0.132, 0.102, 0.092], [0.15, 0.13, 0.1], [0.158, 0.118, 0.1], [0.128, 0.076, 0.082], [0.054, 0.05, 0.054]],
    hips: [[0.1, 0.075, 0.09], [0.158, 0.106, 0.126], [0.158, 0.106, 0.118], [0.143, 0.1, 0.102]],
    leg: BARE,
    sleeve: [[0.05, 0.056], [0.054, 0.058], [0.053, 0.056]],
    arm: [[0.036, 0.037], [0.034, 0.035], [0.031, 0.032], [0.029, 0.03], [0.021, 0.022]],
    skirt: true,
    hair: "long",
    hat: "cap",
    jaw: 0.36,
    brow: 0.0032,
    lash: true,
  },
  man: {
    shoulders: 1.03,
    shirt: [[0.154, 0.112, 0.106], [0.154, 0.11, 0.1], [0.162, 0.114, 0.104], [0.18, 0.126, 0.114], [0.194, 0.122, 0.116], [0.158, 0.084, 0.094], [0.066, 0.062, 0.066]],
    hips: [[0.1, 0.08, 0.09], [0.158, 0.108, 0.122], [0.158, 0.11, 0.116], [0.155, 0.112, 0.107]],
    leg: TROUSERS,
    sleeve: [[0.062, 0.067], [0.066, 0.069], [0.063, 0.066]],
    arm: [[0.046, 0.047], [0.045, 0.046], [0.04, 0.041], [0.038, 0.038], [0.027, 0.028]],
    skirt: false,
    hair: "short",
    hat: "cap",
    jaw: 0.2,
    brow: 0.0056,
    lash: false,
  },
  other: {
    shoulders: 0.94,
    // Løs genser: rett ned, uten midje.
    shirt: [[0.166, 0.12, 0.118], [0.166, 0.122, 0.116], [0.167, 0.122, 0.114], [0.172, 0.122, 0.114], [0.176, 0.118, 0.112], [0.146, 0.082, 0.09], [0.062, 0.058, 0.062]],
    hips: [[0.1, 0.078, 0.09], [0.158, 0.107, 0.122], [0.158, 0.108, 0.116], [0.154, 0.108, 0.108]],
    leg: TROUSERS,
    sleeve: [[0.058, 0.063], [0.06, 0.064], [0.056, 0.06], [0.05, 0.053], [0.041, 0.044]],
    arm: [[0.04, 0.041], [0.038, 0.039], [0.034, 0.035], [0.032, 0.032], [0.024, 0.025]],
    skirt: false,
    hair: "bob",
    hat: "bucket",
    jaw: 0.28,
    brow: 0.0044,
    lash: false,
  },
};

export class Figure implements Body {
  readonly group = new THREE.Group();
  private readonly build: Build;
  private readonly shirt: Skin;
  private readonly hips: Skin;
  private readonly belt: Skin;
  private readonly neck: Skin;
  private readonly collar: Skin;
  private readonly skirt: Skin | null;
  private readonly legs: Skin[] = [];
  private readonly socks: Skin[] = [];
  private readonly arms: Skin[] = [];
  private readonly sleeves: Skin[] = [];
  private readonly shoes: THREE.Object3D[] = [];
  private readonly fists: THREE.Object3D[] = [];
  private readonly head: THREE.Group;
  private readonly tail: Skin | null;
  private readonly shaft: THREE.Mesh;
  private readonly grip: THREE.Mesh;
  private readonly clubs: Record<"iron" | "wood" | "putter", THREE.Object3D>;

  constructor(id: FigureId) {
    const b = (this.build = BUILD[id]);
    const c = FIGURE[id];
    const mat = (color: number, more: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color, ...more });
    const [shirt, trim, lower, skin, hair, belt, shoe, sole, glove, dark, steel] = [mat(c.shirt), mat(c.trim), mat(c.lower), mat(c.skin), mat(c.hair), mat(c.belt), mat(c.shoe), mat(c.sole), mat(0xf6f6f2), mat(0x1d2123), mat(0xc9ced1)];
    const add = <T extends { mesh: THREE.Mesh }>(s: T): T => (this.group.add(s.mesh), s);

    this.hips = add(new Skin(lower, 10, 28));
    this.shirt = add(new Skin(shirt, 26, 32));
    this.belt = add(new Skin(b.hat === "bucket" ? shirt : belt, 3, 28));
    this.neck = add(new Skin(skin, 6));
    this.collar = add(new Skin(trim, 4));
    this.skirt = b.skirt ? add(new Skin(lower, 10, 36)) : null;
    for (const i of [0, 1] as const) {
      this.legs.push(add(new Skin(b.skirt ? skin : lower, 22, 20)));
      this.socks.push(add(new Skin(glove, 4, 16)));
      this.arms.push(add(new Skin(skin, 18, 16)));
      this.sleeves.push(add(new Skin(shirt, b.sleeve.length > 3 ? 18 : 9, 18)));
      const s = shoeShape(shoe, sole, c.trim);
      this.shoes.push(s);
      // Hanske på venstre hånd, som høyrehendte golfere.
      const f = fist(i === 0 ? glove : skin, i === 0 ? 1 : -1);
      if (id === "woman") f.scale.setScalar(0.92);
      this.fists.push(f);
      this.group.add(s, f);
    }
    this.head = headShape(b, skin, hair, c);
    this.group.add(this.head);
    this.tail = b.hair === "long" ? add(new Skin(hair, 12, 14)) : null;

    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0055, 1, 10), steel);
    this.grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.011, 1, 12), dark);
    this.clubs = clubHeads(steel, dark, c.trim);
    this.group.add(this.shaft, this.grip, ...Object.values(this.clubs));
  }

  dispose() {
    const seen = new Set<THREE.Material>();
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      seen.add(o.material as THREE.Material);
    });
    seen.forEach((m) => m.dispose());
  }

  draw(j: Joints) {
    const b = this.build;
    const spine = j.chest.clone().sub(j.hip);
    const tall = spine.length();
    const up = spine.divideScalar(tall);
    /** Kroppens sideretning og framover, vridd fra hoftene til skuldrene. */
    const frame = (k: number) => {
      const r = j.hipTurn + (j.turn - j.hipTurn) * ease(0.1, 0.95, k);
      const side = v3(-Math.sin(r), 0, -Math.cos(r));
      side.addScaledVector(up, -side.dot(up)).normalize();
      return { side, front: side.clone().cross(up).negate() };
    };
    // Framover er alltid den veien brystet vender (mot ballen ved adressering).
    const forward = (k: number) => {
      const f = frame(k);
      const r = j.hipTurn + (j.turn - j.hipTurn) * k;
      if (f.front.x * Math.cos(r) - f.front.z * Math.sin(r) < 0) f.front.negate();
      return f;
    };
    // Ryggen er litt krum: skuldrene faller fram.
    const at = (k: number) => {
      const p = j.hip.clone().addScaledVector(up, k * tall);
      return p.addScaledVector(forward(k).front, -0.035 * Math.sin(Math.min(Math.max(k, 0), 1) * Math.PI));
    };
    this.hips.shape((i) => {
      const t = i / 9;
      const k = -0.27 + t * 0.44;
      return { p: at(k), ...forward(Math.max(k, 0)), ring: along(b.hips, t) };
    });
    const hem = b.hat === "bucket" ? 0.0 : 0.14;
    this.shirt.shape((i) => {
      const t = i / 25;
      const k = hem + t * (1.16 - hem);
      return { p: at(k), ...forward(Math.min(k, 1)), ring: along(b.shirt, t) };
    });
    this.belt.shape((i) => {
      const [w, f, r] = along(b.hips, 0.9);
      return { p: at(hem - 0.035 + i * 0.03), ...forward(0.1), ring: b.hat === "bucket" ? [0.164, 0.118, 0.116] : [w + 0.016, f + 0.016, (r ?? f) + 0.016] };
    });
    // Skjørtet henger rett ned fra hoftene og følger lårene.
    this.skirt?.shape((i) => {
      const t = i / 9;
      const down = ease(0, 1, t);
      const mid = j.knee[0].clone().add(j.knee[1]).multiplyScalar(0.5);
      const p = at(0.12).lerp(j.hip.clone().lerp(mid, 0.62), down);
      const f = forward(0);
      const spread = Math.abs(j.knee[0].z - j.knee[1].z) * 0.5;
      const front = f.front.clone().lerp(v3(f.front.x, 0, f.front.z).normalize(), down).normalize();
      return { p, side: f.side, front, ring: [0.147 + 0.05 * ease(0, 0.6, t) + spread * 0.3 * t, 0.106 + 0.045 * t, 0.112 + 0.062 * ease(0, 0.55, t)] };
    });

    const head = j.head.clone().addScaledVector(up, -0.045);
    const neckTop = head.clone().add(v3(-0.012, -0.055, 0));
    const neckLow = at(1.06);
    const nk = b.jaw > 0.3 ? 0.046 : b.jaw < 0.25 ? 0.058 : 0.051;
    this.neck.shape((i) => ({ p: neckLow.clone().lerp(neckTop, i / 5), ...forward(1), ring: [nk + 0.012 * (1 - i / 5) ** 2, nk + 0.012 * (1 - i / 5) ** 2] }));
    this.collar.shape((i) => ({ p: at(1.15).lerp(neckTop, i * 0.075), ...forward(1), ring: [nk + 0.02 - i * 0.003, nk + 0.02 - i * 0.003] }));

    for (const i of [0, 1] as const) {
      const ankle = j.foot[i].clone().add(v3(-0.012, 0.035, 0));
      const hip = j.hipJoint[i].clone().lerp(j.hip, 0.22).addScaledVector(up, 0.01);
      const shin = ankle.clone().sub(hip).normalize();
      const legSide = v3(0, 0, -1).addScaledVector(shin, shin.z).normalize();
      const legFront = legSide.clone().cross(shin).normalize();
      if (legFront.x < 0) legFront.negate();
      const end = b.skirt ? 1 : 0.985;
      this.legs[i]!.shape((n) => ({ p: bend(hip, j.knee[i], ankle, (n / 21) * end), side: legSide, front: legFront, ring: thigh(along(b.leg, n / 21), n) }));
      this.socks[i]!.shape((n) => ({ p: ankle.clone().add(v3(0.004, -0.02, 0)).lerp(j.knee[i], (n / 3) * (b.skirt ? 0.16 : 0.05)), side: legSide, front: legFront, ring: [0.036, 0.038] }));
      const s = this.shoes[i]!;
      const lift = i === 1 ? j.heel : 0;
      s.position.copy(j.foot[i]).add(v3(0, -0.05, 0));
      s.rotation.set(0, i === 0 ? 0.25 : -0.1 + lift * 0.9, -lift * 0.75, "YXZ");

      const chestFrame = forward(1);
      const sh = j.chest.clone().addScaledVector(j.shoulder[i].clone().sub(j.chest), b.shoulders).addScaledVector(up, 0.012);
      const wrist = j.hands.clone().addScaledVector(j.club, i === 0 ? -0.055 : 0.03).lerp(j.elbow[i], 0.13);
      const line = wrist.clone().sub(sh).normalize();
      const start = b.sleeve.length > 3 ? 0.8 : 0.2;
      const armSide = chestFrame.front.clone().addScaledVector(line, -chestFrame.front.dot(line)).normalize();
      const armFront = armSide.clone().cross(line).normalize();
      this.arms[i]!.shape((n) => ({ p: bend(sh, j.elbow[i], wrist, start + (n / 17) * (1 - start), 0.2), side: armSide, front: armFront, ring: along(b.arm, start + (n / 17) * (1 - start)) }));
      const long = b.sleeve.length > 3;
      const rows = long ? 17 : 8;
      // Ermet begynner inne i skulderen, så overgangen blir myk.
      const root = sh.clone().lerp(j.chest, 0.24);
      this.sleeves[i]!.shape((n) => {
        const t = n / rows;
        const p = bend(sh, j.elbow[i], wrist, Math.max(t * (long ? 1.0 : 0.36) - 0.03, 0), 0.2);
        const [w, f] = along(b.sleeve, t);
        const round = 0.55 + 0.45 * ease(-0.05, 0.2, t);
        return { p: n === 0 ? root : p, side: armSide, front: armFront, ring: [w * round, f * round] };
      });
      const fst = this.fists[i]!;
      fst.position.copy(j.hands).addScaledVector(j.club, i === 0 ? -0.045 : 0.035);
      // Hånden sitter rundt grepet med håndbaken mot armen.
      const y = j.club.clone().negate();
      const x = j.elbow[i].clone().sub(j.hands);
      x.addScaledVector(y, -x.dot(y)).normalize();
      fst.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
    }

    this.head.position.copy(head);
    this.head.scale.setScalar(HEAD);
    this.head.rotation.set(0, j.headYaw, j.headPitch, "YXZ");
    if (this.tail) {
      this.head.updateMatrix();
      const from = v3(-0.108, 0.012, 0).applyMatrix4(this.head.matrix);
      const out = v3(-0.075, 0.012, 0).applyMatrix4(this.head.matrix);
      const dir = from.clone().sub(out).normalize();
      // Hestehalen henger, og legger seg over ryggen.
      const back = forward(1).front.clone().negate();
      const p1 = from.clone().addScaledVector(dir, 0.075);
      const p2 = p1.clone().add(v3(0, -0.13, 0)).addScaledVector(back, 0.055);
      const p3 = p2.clone().add(v3(0, -0.13, 0)).addScaledVector(back, 0.008);
      const curve = new THREE.CatmullRomCurve3([out, from, p1, p2, p3]);
      const rings: readonly Ring[] = [[0.018, 0.018], [0.022, 0.022], [0.036, 0.034], [0.037, 0.033], [0.028, 0.025], [0.006, 0.006]];
      const side = v3(0, 0, 1).applyAxisAngle(UP, j.headYaw);
      this.tail.shape((i) => {
        const t = i / 11;
        const tan = curve.getTangent(t);
        const s = side.clone().addScaledVector(tan, -side.dot(tan)).normalize();
        return { p: curve.getPoint(t), side: s, front: s.clone().cross(tan), ring: along(rings, t) };
      });
    }

    this.stick(this.shaft, j.hands, j.tip);
    this.stick(this.grip, j.hands.clone().addScaledVector(j.club, -0.125), j.hands.clone().addScaledVector(j.club, 0.13));
    const kind = j.putt ? "putter" : j.wood ? "wood" : "iron";
    for (const [k, o] of Object.entries(this.clubs)) o.visible = k === kind;
    const h = this.clubs[kind];
    h.position.copy(j.tip);
    h.rotation.set(j.clubAngle, 0, 0);
  }

  private stick(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
    const d = a.clone().sub(b);
    const len = d.length() || 1e-4;
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.scale.set(1, len, 1);
    m.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
  }
}

/** Skoen: tåa mot +x, bakken i y = 0. */
function shoeShape(upper: THREE.Material, sole: THREE.Material, stripe: number): THREE.Object3D {
  const g = new THREE.Group();
  const foot = (p: THREE.Vector3) => {
    // Smalere hæl, rund tå.
    p.z *= 0.86 + 0.2 * ease(-0.1, 0.09, p.x);
  };
  const top = mold(ellipsoid(0.142, 0.075, 0.05), (p) => {
    foot(p);
    if (p.y < 0) p.y *= 0.25;
    // Høyest ved vristen, lav over tærne.
    p.y *= 1 - 0.42 * ease(-0.02, 0.13, p.x);
  });
  const up = new THREE.Mesh(top, upper);
  up.position.set(0.045, 0.024, 0);
  const s = new THREE.Mesh(mold(new THREE.CylinderGeometry(1, 1, 0.022, 32).scale(0.146, 1, 0.052), foot), sole);
  s.position.set(0.045, 0.012, 0);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.006, 8, 20, Math.PI).scale(1, 1.02, 1.5).rotateY(Math.PI / 2), new THREE.MeshLambertMaterial({ color: stripe }));
  band.position.set(0.075, 0.03, 0);
  g.add(up, s, band);
  return g;
}

/** En hånd rundt grepet. Grepet går langs y, og håndbaken vender mot +x. */
function fist(m: THREE.Material, turn: 1 | -1): THREE.Object3D {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(ellipsoid(0.027, 0.045, 0.033, 18, 14), m);
  palm.position.set(0.022, 0, 0);
  g.add(palm);
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.TorusGeometry(0.0245, 0.0108, 8, 16, Math.PI * 1.35), m);
    finger.rotation.set(Math.PI / 2, 0, 0.7 * turn);
    finger.scale.setScalar(i === 3 ? 0.9 : 1);
    finger.position.set(0, 0.031 - i * 0.0205, 0);
    g.add(finger);
  }
  const thumb = new THREE.Mesh(ellipsoid(0.0115, 0.032, 0.0125, 12, 10), m);
  thumb.position.set(-0.005, -0.02, 0.026 * turn);
  thumb.rotation.x = 0.25 * turn;
  g.add(thumb);
  return g;
}

/** Hodet med ansikt, hår og lue. Ansiktet vender mot +x. */
function headShape(b: Build, skin: THREE.Material, hair: THREE.Material, c: (typeof FIGURE)[FigureId]): THREE.Group {
  const g = new THREE.Group();
  const paint = (color: number) => new THREE.MeshLambertMaterial({ color });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  /** Formen på hodet: smalere mot haken, flatere ansikt. `y` går fra -1 til 1. */
  const skull = (p: THREE.Vector3) => {
    const low = ease(0.15, -1, p.y);
    p.z *= 1 - b.jaw * 1.35 * low * (0.55 + 0.45 * low);
    if (p.x > 0) p.x *= 0.96 + 0.05 * low;
    else p.x *= 1 - 0.34 * low;
    p.x += 0.1 * low;
  };
  const size = v3(0.1, 0.128, 0.084);
  add(mold(new THREE.SphereGeometry(1, 40, 30), (p) => (skull(p), p.multiply(size))), skin);

  // Nese, ører, øyne, bryn og munn.
  const nose = add(mold(ellipsoid(0.017, 0.022, 0.0115, 16, 12), (p) => void (p.x *= 1 - 0.7 * ease(-0.01, 0.022, p.y))), skin, 0.103, -0.022, 0);
  nose.rotation.z = 0.12;
  const white = paint(0xffffff);
  const iris = paint(c.eyes);
  const black = paint(0x14100e);
    const lip = paint(c.lip);
  for (const s of [-1, 1]) {
    add(mold(ellipsoid(0.016, 0.027, 0.009, 14, 12), () => {}), skin, -0.004, -0.012, s * 0.084).rotation.y = s * 0.35;
    const eye = new THREE.Group();
    eye.position.set(0.0885, 0.006, s * 0.034);
    eye.rotation.y = -s * 0.32;
    const e = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      eye.add(o);
      return o;
    };
    e(ellipsoid(0.008, 0.0108, 0.0142, 16, 12), white, 0, 0);
    e(ellipsoid(0.0035, 0.0082, 0.0076, 14, 10), iris, 0.0062, -0.0004);
    e(ellipsoid(0.003, 0.0046, 0.0043, 12, 8), black, 0.0076, -0.0004);
    e(ellipsoid(0.002, 0.0018, 0.0018, 8, 6), white, 0.0102, 0.0026, 0.0024);
    // Øvre øyelokk.
    e(new THREE.TorusGeometry(0.0143, b.lash ? 0.0024 : 0.0015, 6, 16, Math.PI).scale(1, 0.78, 1).rotateY(Math.PI / 2), black, 0.0035, 0.0006);
    const br = e(new THREE.CapsuleGeometry(b.brow, 0.019, 4, 8).rotateX(Math.PI / 2), hair, 0.0042, 0.0215);
    br.rotation.x = s * 0.14;
    g.add(eye);
  }
  const mouth = add(new THREE.TorusGeometry(0.021, 0.0029, 8, 18, Math.PI * 0.62).rotateZ(Math.PI * 1.19).rotateY(Math.PI / 2), lip, 0.0935, -0.041, 0);
  mouth.rotation.z = -0.1;

  // Håret ligger tett på hodet, og trekkes inn der ansiktet er.
  const deep = b.hair === "bob" ? 1.0 : b.hair === "long" ? 0.42 : 0.3;
  add(
    mold(new THREE.SphereGeometry(1, 40, 30), (p) => {
      const [y, x, side] = [p.y, p.x, Math.abs(p.z)];
      skull(p);
      p.multiply(size);
      const edge = b.hair === "bob" ? 0.42 - 0.35 * ease(0.62, 0.95, side) : 0.12;
      const face = ease(edge - 0.1, edge + 0.08, x) * ease(0.62, 0.5, y);
      const under = ease(-deep + 0.08, -deep - 0.1, y);
      const thick = b.hair === "bob" ? 0.13 : b.hair === "long" ? 0.075 : 0.05;
      p.multiplyScalar(1 + thick - (thick + 0.09) * Math.max(face, under));
      // Pagen faller rett ned forbi ørene.
      if (b.hair === "bob" && y < 0.1 && face < 0.5) {
        p.z *= 1 + 0.42 * ease(0.1, -0.8, y);
        p.x -= 0.012 * ease(0.1, -0.8, y);
        p.y *= 0.92;
      }
    }),
    hair,
  );
  if (b.hair === "bob") {
    // Luggen under hatten.
    for (const [z, r] of [[-0.05, 0.5], [-0.026, 0.25], [0.002, 0], [0.03, -0.25], [0.052, -0.5]] as const) {
      const f = add(ellipsoid(0.012, 0.024, 0.02, 12, 10), hair, 0.092 - Math.abs(z) * 0.34, 0.046, z);
      f.rotation.x = r * 0.5;
    }
  }

  const hat = paint(c.hat);
  const trim = paint(c.hatTrim);
  if (b.hat === "bucket") {
    const p = (x: number, y: number) => new THREE.Vector2(x, y);
    const crown = add(new THREE.LatheGeometry([p(0.0001, 0.108), p(0.06, 0.106), p(0.088, 0.096), p(0.1, 0.07), p(0.106, 0.036), p(0.109, 0.022)], 36).scale(1.06, 1, 0.94), hat, -0.002, 0.042, 0);
    const brim = add(new THREE.LatheGeometry([p(0.108, 0.026), p(0.128, 0.008), p(0.15, -0.012), p(0.148, -0.017), p(0.126, 0.002), p(0.107, 0.018)], 36).scale(1.06, 1, 0.94), hat, -0.002, 0.042, 0);
    const band = add(new THREE.CylinderGeometry(0.1075, 0.1105, 0.02, 36, 1, true).scale(1.06, 1, 0.94), trim, -0.002, 0.076, 0);
    for (const o of [crown, brim, band]) o.rotation.z = -0.05;
    (hat as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
    return g;
  }
  const dome = add(
    mold(new THREE.SphereGeometry(1, 36, 18, 0, TAU, 0, Math.PI * 0.5), (p) => p.multiply(v3(0.112, 0.102, 0.097))),
    hat,
    -0.003,
    0.04,
    0,
  );
  dome.rotation.z = 0.06;
  add(ellipsoid(0.008, 0.005, 0.008, 12, 8), trim, -0.009, 0.142, 0);
  // Skyggen: bøyd ned på sidene.
  const brim = new THREE.PlaneGeometry(1, 1, 20, 8);
  mold(brim, (p) => {
    const a = p.x * 2 * 1.13;
    const out = p.y + 0.5;
    const r = 1 + 0.72 * out * Math.cos(a * 1.35);
    p.set(Math.cos(a) * 0.108 * r, -0.012 * out - 0.03 * Math.sin(a) ** 2 * (0.5 + out * 0.5), Math.sin(a) * 0.095 * (1 + 0.1 * out));
  });
  const under = add(brim, hat, 0, 0.056, 0);
  (hat as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
  under.rotation.z = 0.04;
  add(new THREE.CylinderGeometry(0.113, 0.1135, 0.008, 36, 1, true).scale(1, 1, 0.862), trim, -0.003, 0.043, 0).rotation.z = 0.06;
  return g;
}

/** Køllehodene. Skaftet kommer inn i origo ovenfra, og slagflaten vender mot -z. */
function clubHeads(steel: THREE.Material, dark: THREE.Material, color: number): Record<"iron" | "wood" | "putter", THREE.Object3D> {
  const group = (...m: THREE.Mesh[]) => {
    const g = new THREE.Group();
    g.add(...m);
    return g;
  };
  const blade = new THREE.Shape();
  blade.moveTo(-0.008, 0.02);
  blade.lineTo(0.012, 0.026);
  blade.quadraticCurveTo(0.082, 0.056, 0.086, 0.03);
  blade.quadraticCurveTo(0.09, -0.004, 0.066, -0.008);
  blade.lineTo(0.004, -0.008);
  blade.quadraticCurveTo(-0.01, -0.006, -0.008, 0.02);
  const iron = new THREE.Mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.009, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 10 }), steel);
  iron.rotation.x = 0.42;
  const wood = new THREE.Mesh(
    mold(ellipsoid(0.062, 0.034, 0.056), (p) => {
      if (p.y < 0) p.y *= 0.62;
      if (p.z < -0.03) p.z = -0.03;
    }),
    dark,
  );
  wood.position.set(0.045, 0.014, 0.024);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.004), new THREE.MeshLambertMaterial({ color }));
  face.position.set(0.045, 0.014, -0.007);
  const putter = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.022, 0.026), steel);
  putter.position.set(0.03, 0.004, 0.006);
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.003, 0.027), dark);
  line.position.set(0.03, 0.016, 0.006);
  return { iron: group(iron), wood: group(wood, face), putter: group(putter, line) };
}
