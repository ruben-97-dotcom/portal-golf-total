import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { assetUrl } from "@/lib/assetUrl";
import type { FigureId } from "@/lib/domain/course/figure";
import type { Body, Joints } from "./golfer";
import { CLUB, FIGURE } from "./palette";
import { BONES, Rig, type Moment } from "./rig";
import type { SwingClub } from "./swing-data";

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Spilleren man velger i banespillet: en modell med ordentlig kropp, ansikt og klær (public/bane3d/spiller, se KILDER.md der).
 * Bare den valgte hentes. Til den er klar, vises ingen, og slagene virker som vanlig.
 */
export class Avatar implements Body {
  readonly group = new THREE.Group();
  readonly shadow = true;
  private rig: Rig | null = null;
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly clubs = new THREE.Group();
  private readonly heads: Record<Head, THREE.Object3D>;
  private readonly shafts: Record<Shaft, THREE.Object3D>;
  private last: Moment | null = null;
  private gone = false;

  constructor(id: FigureId, onReady?: () => void) {
    [this.heads, this.shafts] = buildClubs(FIGURE[id].shirt);
    this.clubs.add(...Object.values(this.heads), ...Object.values(this.shafts));
    this.group.visible = false;
    void this.load(id).then(onReady, () => {});
  }

  private async load(id: FigureId) {
    const { scene } = await new GLTFLoader().loadAsync(assetUrl(`/bane3d/spiller/${id}.glb`));
    if (this.gone) return void free(scene);
    const look: Record<string, number> = { skjorte: FIGURE[id].shirt, kant: FIGURE[id].trim, bukse: FIGURE[id].lower, lue: FIGURE[id].hat, luekant: FIGURE[id].hatTrim };
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (BONES.includes(o.name)) this.bones.set(o.name, o);
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      if (m.map) m.map.anisotropy = 4;
      const hair = m.name === "haar";
      o.material = new THREE.MeshLambertMaterial({ name: m.name, map: m.map, normalMap: hair ? null : m.normalMap, normalScale: new THREE.Vector2(1.3, 1.3), color: look[m.name] ?? 0xffffff, alphaTest: m.alphaTest, side: m.side });
      m.dispose();
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
    });
    this.rig = new Rig(new Map([...this.bones].map(([n, b]) => [n, b.getWorldPosition(v3(0, 0, 0))])), id === "woman" ? "woman" : "man");
    this.group.add(scene, this.clubs);
    this.group.visible = true;
    if (this.last) this.move(this.last);
  }

  draw({ moment }: Joints) {
    this.last = moment;
    this.move(moment);
  }

  private move(m: Moment) {
    if (!this.rig) return;
    this.rig.solve(m);
    for (const [n, b] of this.bones) this.rig.local(n, b.quaternion);
    this.bones.get("Pelvis")!.position.copy(this.rig.root);
    const { tip, turn, along } = this.rig.club;
    const club = m.putt ? "putter" : m.club;
    for (const [k, o] of Object.entries(this.heads)) o.visible = k === HEAD[club];
    for (const [k, o] of Object.entries(this.shafts)) o.visible = k === club;
    this.heads[HEAD[club]].position.copy(tip);
    this.heads[HEAD[club]].quaternion.copy(turn);
    this.shafts[club].position.copy(tip);
    // Bak nakken ville skyggen av skaftet sett ut som en sprekk nedover ryggen.
    for (const o of this.shafts[club].children) o.castShadow = this.rig.folded < 0.9;
    this.shafts[club].quaternion.setFromUnitVectors(v3(0, -1, 0), along);
  }

  dispose() {
    this.gone = true;
    free(this.group);
  }
}

/** Frigjør alt som ligger på grafikkbrikken. */
function free(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
    for (const m of [o.material].flat() as THREE.MeshLambertMaterial[]) {
      m.map?.dispose();
      m.normalMap?.dispose();
      m.dispose();
    }
  });
}

/* --------------------------------------------------------------- køllene */

type Head = "driver" | "wood" | "iron" | "putter";
type Shaft = SwingClub | "putter";
const HEAD: Record<Shaft, Head> = { driver: "driver", wood: "wood", long: "iron", short: "iron", wedge: "iron", putter: "putter" };

/** Køllehodene står slik de gjør ved ballen: tåa mot +x, slagflaten mot -z, skaftet i origo. Skaftene peker rett opp. */
function buildClubs(color: number): [Record<Head, THREE.Object3D>, Record<Shaft, THREE.Object3D>] {
  const mat = (c: number, emissive = 0) => new THREE.MeshLambertMaterial({ color: c, emissive });
  const steel = mat(CLUB.steel, CLUB.shine);
  const dark = mat(CLUB.crown);
  const accent = mat(color);
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = true;
    return o;
  };
  const group = (...m: THREE.Object3D[]) => new THREE.Group().add(...m);

  const shape = new THREE.Shape();
  shape.moveTo(-0.007, 0.022);
  shape.lineTo(0.006, 0.026);
  shape.quadraticCurveTo(0.056, 0.052, 0.074, 0.044);
  shape.quadraticCurveTo(0.088, 0.03, 0.07, -0.006);
  shape.quadraticCurveTo(0.034, -0.014, 0.004, -0.009);
  shape.quadraticCurveTo(-0.009, -0.004, -0.007, 0.022);
  const plate = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.007, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -0.004), steel);
  const back = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: false, curveSegments: 12 }).scale(0.8, 0.42, 1).translate(0.008, -0.004, 0.005), dark);
  const blade = group(plate, back);
  blade.rotation.x = 0.5;

  const crown = new THREE.SphereGeometry(1, 28, 18);
  const p = crown.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    let [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    // Flat under, avrundet bak, og avkuttet foran der slagflaten er.
    y = y > 0 ? y * 0.036 : Math.max(y * 0.03, -0.02);
    x *= 0.06 * (z > 0 ? 1 - 0.12 * z : 1);
    z = Math.max(z * 0.056, -0.03);
    p.setXYZ(i, x, y, z);
  }
  crown.computeVertexNormals();
  const wood = mesh(crown, dark);
  wood.position.set(0.045, 0.012, 0.012);
  const face = mesh(new THREE.CylinderGeometry(1, 1, 1, 28).rotateX(Math.PI / 2).scale(0.046, 0.024, 0.004), steel);
  face.position.set(0.045, 0.013, -0.019);
  const stripe = mesh(new THREE.BoxGeometry(0.004, 0.002, 0.03), accent);
  stripe.position.set(0.045, 0.0475, 0.006);

  const bar = mesh(new THREE.BoxGeometry(0.1, 0.024, 0.014), steel);
  bar.position.set(0.032, 0.003, -0.004);
  const wing = mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.016, 28, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.15), dark);
  wing.position.set(0.032, 0, 0.002);
  const line = mesh(new THREE.BoxGeometry(0.003, 0.002, 0.05), mat(0xffffff));
  line.position.set(0.032, 0.0095, 0.028);

  const shaft = (length: number, thick: number) => {
    const s = mesh(new THREE.CylinderGeometry(0.0062, 0.0042, length, 10).translate(0, length / 2, 0), steel);
    const neck = mesh(new THREE.CylinderGeometry(0.0066, 0.0075, 0.05, 12).translate(0, 0.025, 0), thick ? dark : steel);
    const grip = mesh(new THREE.CylinderGeometry(0.0135, 0.0105, 0.27, 12).translate(0, length - 0.13, 0), dark);
    return group(s, neck, grip);
  };
  const driver = group(wood, face, stripe);
  const small = driver.clone();
  small.scale.set(0.8, 0.78, 0.8);
  return [
    { driver, wood: small, iron: group(blade), putter: group(bar, wing, line) },
    { driver: shaft(1.12, 1), wood: shaft(1.06, 1), long: shaft(0.97, 0), short: shaft(0.93, 0), wedge: shaft(0.89, 0), putter: shaft(0.86, 0) },
  ];
}
