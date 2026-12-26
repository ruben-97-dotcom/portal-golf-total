import * as THREE from "three";
import { GOLFER } from "./palette";

/**
 * Golfspilleren: en enkel figur uten ansikt, satt sammen av runde ledd som flyttes for hvert bilde. Ballen ligger i
 * origo og målet er mot -z. Spilleren står til venstre for ballen med brystet mot den (høyrehendt).
 */
const BACK = 0.85;
const HOLD = 0.08;
const DOWN = 0.27;
const THROUGH = 0.75;
/** Sekunder fra svingen starter til ballen treffes. */
export const IMPACT = BACK + HOLD + DOWN;

type Limb = { mesh: THREE.Mesh; r: number };
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

export class Golfer {
  readonly group = new THREE.Group();
  private readonly limbs: Record<string, Limb> = {};
  private readonly head = new THREE.Group();
  private readonly blade: THREE.Mesh;
  private readonly shade: THREE.Mesh;
  private t = -1;
  private idle = 0;
  private size = 1;
  private putt = false;
  private wood = false;
  /** Høydene under føttene, regnet fra ballen. */
  private feet: [number, number] = [0, 0];
  private hit: (() => void) | null = null;
  /** Feilen som vises på treningssiden: hvor mye kroppen løfter og flytter seg, i meter. */
  private lift = 0;
  private sway = 0;
  /** Der hodet, hendene og køllehodet er nå. */
  readonly headAt = v3(0, 0, 0);
  readonly handsAt = v3(0, 0, 0);
  readonly tipAt = v3(0, 0, 0);

  constructor() {
    const mat = (color: number) => new THREE.MeshLambertMaterial({ color });
    const [shirt, trousers, skin, shoe, cap, steel, dark, glove] = [mat(GOLFER.shirt), mat(GOLFER.trousers), mat(GOLFER.skin), mat(GOLFER.shoe), mat(GOLFER.cap), mat(GOLFER.steel), mat(GOLFER.dark), mat(GOLFER.glove)];
    const limb = (name: string, m: THREE.Material, r: number, end = r) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(end, r, 1, 28, 1), m);
      this.limbs[name] = { mesh, r };
      this.group.add(mesh);
    };
    const ball = (name: string, m: THREE.Material, r: number, y = 1) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20).scale(1, y, 1), m);
      this.limbs[name] = { mesh, r };
      this.group.add(mesh);
    };
    limb("chest", shirt, 0.155, 0.19);
    limb("waist", shirt, 0.15, 0.155);
    ball("top", shirt, 0.19, 0.62);
    ball("hips", trousers, 0.168, 0.8);
    limb("belt", dark, 0.172, 0.166);
    limb("neck", skin, 0.055);
    for (const s of ["L", "R"]) {
      limb(`thigh${s}`, trousers, 0.07, 0.092);
      limb(`shin${s}`, trousers, 0.052, 0.07);
      ball(`knee${s}`, trousers, 0.071);
      limb(`sleeve${s}`, shirt, 0.05, 0.062);
      limb(`arm${s}`, skin, 0.032, 0.042);
      ball(`shoulder${s}`, shirt, 0.066);
      ball(`elbow${s}`, s === "L" ? skin : skin, 0.041);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.145, 0.05, 0.055), shoe);
      this.limbs[`foot${s}`] = { mesh: foot, r: 0.05 };
      this.group.add(foot);
    }
    ball("hands", glove, 0.055);
    limb("shaft", steel, 0.007, 0.009);
    limb("grip", dark, 0.013);
    this.blade = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), dark);
    this.group.add(this.blade);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.108, 18, 14).scale(0.95, 1.15, 0.86), skin);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.46).scale(0.98, 1.05, 0.92), cap);
    crown.position.y = 0.018;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 18, 1, false, 0, Math.PI), cap);
    brim.position.set(0.075, 0.032, 0);
    this.head.add(skull, crown, brim);
    this.group.add(this.head);
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2).scale(0.52, 1, 0.34), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.group.add(this.shade);
    this.group.visible = false;
    this.pose(0, 0);
  }

  get swinging(): boolean {
    return this.t >= 0 && this.hit !== null;
  }

  /** Stiller opp ved ballen. `ground` gir høyden på bakken i forhold til ballen. */
  address(o: { putt: boolean; wood: boolean; ground: (x: number, z: number) => number }) {
    this.putt = o.putt;
    this.wood = o.wood;
    const x = this.stand().hip.x + 0.02;
    this.feet = [clamp(o.ground(x, -0.2), -0.4, 0.4), clamp(o.ground(x, 0.2), -0.4, 0.4)];
    this.shade.position.set(x - 0.05, (this.feet[0] + this.feet[1]) / 2 + 0.03, -0.12);
    if (!this.swinging) this.t = -1;
  }
  /** Svinger. `hit` kalles når ballen treffes. */
  swing(power: number, hit: () => void) {
    this.size = this.putt ? 0.14 + 0.2 * power : 0.45 + 0.55 * power;
    this.hit = hit;
    this.t = 0;
  }
  /** Hopper over resten av svingen. */
  finish() {
    if (this.t >= 0 && this.t < IMPACT) this.t = IMPACT;
  }

  /** Stiller figuren i ett bestemt øyeblikk av svingen (treningssiden). Vinkelen er den samme som i `pose`. */
  show(o: { putt: boolean; arms: number; down: number; lift: number; sway: number }) {
    this.putt = o.putt;
    this.lift = o.lift;
    this.sway = o.sway;
    this.shade.position.set(this.stand().hip.x - 0.03, 0.03, -0.12);
    this.pose(o.arms, o.down);
  }

  update(dt: number) {
    if (!this.group.visible && !this.hit) return;
    if (this.t < 0) {
      this.idle += dt;
      // Rolig vipping med køllen mens man sikter.
      this.pose(this.putt ? 0 : Math.max(0, Math.sin(this.idle * 0.9)) ** 6 * -0.16, 0);
      return;
    }
    this.t += dt;
    if (this.t >= IMPACT && this.hit) {
      const hit = this.hit;
      this.hit = null;
      hit();
    }
    const full = 2.5 * this.size;
    const t = this.t;
    if (t < BACK) this.pose(-full * smooth(t / BACK), 0);
    else if (t < BACK + HOLD) this.pose(-full, 0);
    else if (t < IMPACT) {
      const k = (t - BACK - HOLD) / DOWN;
      this.pose(-full * (1 - k * k), k);
    } else {
      const k = Math.min((t - IMPACT) / THROUGH, 1);
      this.pose(full * (1 - (1 - k) ** 2.4), 1);
    }
  }

  private stand() {
    // Med driveren står man lengst fra ballen, med putteren nærmest.
    const away = this.putt ? 0.36 : this.wood ? 0.92 : 0.7;
    return { hip: v3(-away - (this.putt ? 0.3 : 0.32), 0.92, 0), chest: v3(-away + (this.putt ? 0.02 : 0.0), this.putt ? 1.3 : 1.36, 0) };
  }

  /** `a` er armenes vinkel i svingplanet: 0 ved ballen, negativ i baksvingen, positiv etter treffet. */
  private pose(a: number, down: number) {
    const { hip, chest } = this.stand();
    const after = clamp(a / 2.5, 0, 1);
    const before = clamp(-a / 2.5, 0, 1);
    // Vekten går mot målet i nedsvingen, og ryggen reiser seg etter treffet.
    hip.z += -0.1 * Math.max(after, down * 0.5) + 0.05 * before;
    hip.x += 0.1 * after;
    chest.z += -0.12 * after + 0.04 * before;
    chest.x += -0.16 * after;
    chest.y += 0.1 * after + this.lift;
    hip.y += this.lift * 0.35;
    chest.z += this.sway;
    hip.z += this.sway * 0.55;
    const turn = clamp(a * 0.62, -1.5, 1.75);
    const hipTurn = turn * (a < 0 ? 0.42 : 0.85) + (a < 0 ? down * 0.35 : 0);
    const side = (r: number, w: number) => v3(-Math.sin(r) * w, 0, -Math.cos(r) * w);

    // Hendene følger en sirkel om brystet, i planet gjennom ballen.
    const drop = this.putt ? 0.56 : 0.62;
    const in0 = v3(chest.x + (this.putt ? 0.16 : 0.27), chest.y - drop, 0);
    const reach = in0.distanceTo(chest);
    const e1 = in0.clone().sub(chest).normalize();
    const hands = chest.clone().addScaledVector(e1, Math.cos(a) * reach).add(v3(0, 0, -Math.sin(a) * reach));
    if (!this.putt) hands.x += 0.16 * before + 0.14 * after;
    const start = this.stand();
    const grip0 = v3(start.chest.x + (this.putt ? 0.16 : 0.27), start.chest.y - drop, 0);
    const length = grip0.length();
    const c1 = grip0.clone().negate().normalize();
    const cock = this.putt ? 0 : a < 0 ? -1.55 * smooth(before) * (1 - down * 0.25) : 1.35 * smooth(clamp(after * 1.3, 0, 1));
    const b = a + cock;
    const club = c1.clone().multiplyScalar(Math.cos(b)).add(v3(0, 0, -Math.sin(b))).normalize();
    const tip = hands.clone().addScaledVector(club, length);
    // Køllehodet går aldri ned i bakken.
    if (tip.y < 0.02) tip.y = 0.02;

    const sL = chest.clone().add(side(turn, 0.2));
    const sR = chest.clone().add(side(turn, -0.2));
    const hL = hip.clone().add(side(hipTurn, 0.1));
    const hR = hip.clone().add(side(hipTurn, -0.1));
    const footX = start.hip.x + 0.04;
    const fL = v3(footX, this.feet[0] + 0.05, -0.2);
    const heel = smooth(clamp(after * 1.4, 0, 1));
    const fR = v3(footX + 0.02 * heel, this.feet[1] + 0.05 + 0.1 * heel, 0.2 - 0.05 * heel);
    const knee = (h: THREE.Vector3, f: THREE.Vector3, z: number) => h.clone().add(f).multiplyScalar(0.5).add(v3(0.09, 0.02, z));

    this.limb("waist", hip, hip.clone().lerp(chest, 0.45));
    this.limb("chest", hip.clone().lerp(chest, 0.4), chest);
    this.at("top", chest);
    this.limbs.top!.mesh.rotation.set(0, turn, 0);
    this.at("hips", hip);
    this.limb("belt", hip.clone().lerp(chest, 0.05), hip.clone().lerp(chest, 0.15));
    const up = chest.clone().sub(hip).normalize();
    const headAt = chest.clone().addScaledVector(up, 0.17).add(v3(0.05, 0.13, 0));
    this.limb("neck", chest, headAt);
    this.head.position.copy(headAt);
    this.headAt.copy(headAt);
    this.handsAt.copy(hands);
    this.tipAt.copy(tip);
    // Blikket er på ballen til den er på vei, så følger det etter.
    this.head.rotation.set(0, 0, 0);
    this.head.rotation.order = "YXZ";
    this.head.rotation.y = 1.35 * smooth(clamp((after - 0.35) * 2, 0, 1));
    this.head.rotation.z = mix(-0.75, -0.02, smooth(clamp((after - 0.3) * 2, 0, 1)));
    const kL = knee(hL, fL, 0);
    const kR = knee(hR, fR, -0.1 * after);
    this.limb("thighL", kL, hL);
    this.limb("thighR", kR, hR);
    this.limb("shinL", fL, kL);
    this.limb("shinR", fR, kR);
    this.at("kneeL", kL);
    this.at("kneeR", kR);
    for (const [s, f, tilt] of [["L", fL, 0], ["R", fR, heel]] as const) {
      const m = this.limbs[`foot${s}`]!.mesh;
      m.position.copy(f).add(v3(0.05, -0.01, 0));
      m.rotation.set(0, s === "L" ? 0.25 : -0.1 + tilt * 0.9, -tilt * 0.8);
    }
    const elbow = (s: THREE.Vector3, bend: number) => {
      const m = s.clone().add(hands).multiplyScalar(0.5);
      const d = Math.min(s.distanceTo(hands) / 2, 0.31);
      return m.add(v3(-0.1, -1, 0).normalize().multiplyScalar(Math.sqrt(Math.max(0.31 * 0.31 - d * d, 0)) * bend));
    };
    const eL = elbow(sL, after > 0.2 ? 1 : 0.5);
    const eR = elbow(sR, before > 0.2 ? 1 : 0.6);
    for (const [s, sh, el] of [["L", sL, eL], ["R", sR, eR]] as const) {
      this.at(`shoulder${s}`, sh);
      this.limb(`sleeve${s}`, el, sh);
      this.at(`elbow${s}`, el);
      this.limb(`arm${s}`, hands, el);
    }
    this.at("hands", hands);
    const dir = tip.clone().sub(hands).normalize();
    this.limb("shaft", tip, hands);
    this.limb("grip", hands.clone().addScaledVector(dir, 0.1), hands.clone().addScaledVector(dir, -0.12));
    const head = this.putt ? v3(0.1, 0.025, 0.035) : this.wood ? v3(0.12, 0.062, 0.1) : v3(0.085, 0.05, 0.022);
    this.blade.scale.copy(head);
    this.blade.position.copy(tip).addScaledVector(dir, -0.01).add(v3(0.03, head.y * 0.3, 0.02));
    this.blade.rotation.set(b, 0, 0);
  }

  private at(name: string, p: THREE.Vector3) {
    this.limbs[name]!.mesh.position.copy(p);
  }
  private limb(name: string, a: THREE.Vector3, b: THREE.Vector3) {
    const m = this.limbs[name]!.mesh;
    const d = b.clone().sub(a);
    const len = d.length() || 1e-4;
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.set(1, len, 1);
    m.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
  }
}
