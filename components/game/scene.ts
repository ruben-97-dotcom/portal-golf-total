import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import type { CartState } from "@/lib/domain/course/cart";
import { isWet, type Conditions } from "@/lib/domain/course/conditions";
import { alongLine, bearing, distance, lineLength, move, pointOn, TREE_ART, wrapAngle, type Course, type Point, type Vec3 } from "@/lib/domain/course/course";
import type { GridLine } from "@/lib/domain/course/green";
import type { FigureId } from "@/lib/domain/course/figure";
import { Avatar } from "./avatar";
import { Golfer } from "./golfer";
import type { SwingClub } from "./swing-data";
import { liftFor } from "@/lib/domain/course/frame";
import { BURST, PAINT, SKY, TEE_PAINT } from "./palette";
import { BEAD_F, BEAD_V, FALL_F, FALL_V, FAR_F, FAR_V, GRID_F, GRID_V, SKY_F, SKY_V, TERRAIN_F, TERRAIN_V, TREE_F, TREE_V, WATER_F } from "./shaders";

/**
 * 3D-verdenen i banespillet: tegner banen, været, ballen, flagget og golfbilen, og flytter kameraet. Kjenner ingen
 * regler: siden (GamePage) regner ut slagene med lib/domain/course og ber scenen vise dem.
 */
export type View =
  | { kind: "tour" }
  | { kind: "player"; from: Point; dir: number; putt: boolean; /** Det som må synes mellom linja øverst og panelet nederst. */ show?: readonly Point[]; /** Høyere kamera, så man ser hvor ballen lander. */ high?: boolean }
  | { kind: "above"; from: Point; to: Point; /** Nær greenen: lavere, så man ser helningen. */ low?: boolean; show?: readonly Point[] }
  | { kind: "hole"; line: readonly Point[] }
  | { kind: "cart" };

export interface CourseImages {
  ground: HTMLImageElement;
  mask: HTMLImageElement;
  around: HTMLImageElement;
  trees: HTMLImageElement;
}
const TILE = 32;
const STEPS = [1, 2, 4, 8] as const;
const REACH = [150, 380, 850, Infinity] as const;
/** Sola står i sørvest, som skyggene tegnet inn i bakken. */
const SUN = new THREE.Vector3(-0.52, 0.66, 0.54).normalize();

export interface FlightInput {
  path: readonly Vec3[];
  step: number;
  /** Punktet i banen der ballen tar bakken. */
  landAt: number;
  dir: number;
  putt: boolean;
  power: number;
  /** Hva ballen lander i: bestemmer hva som spruter opp. */
  splash: keyof typeof BURST | null;
}
interface Flight extends FlightInput {
  t: number;
  /** Sekunder siden ballen la seg til ro. */
  rest: number;
  landed: boolean;
  done: () => void;
}
/** Når man putter, står kameraet så langt til høyre for ballen at spilleren aldri dekker ballen, hullet eller siktelinja. */
const PUTT_SIDE = 0.45;
/** Så lenge ser man ballen ligge før spillet går videre. */
const LINGER = 1.3;

/** Feltet rundt spilleren som kan få skygge: bredden i meter, og hvor mange ruter det deles i for å følge bakken. */
const SHADE = { size: 5.6, cells: 22 };

/** Så ofte leses fargen øverst i bildet. */
const EDGE_S = 0.6;

export class CourseScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.3, 9000);
  private readonly shared: Record<string, THREE.IUniform>;
  private readonly tiles: { x: number; z: number; low: number; high: number }[] = [];
  private readonly lods: THREE.Mesh<THREE.InstancedBufferGeometry>[] = [];
  private readonly groves: { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; at: THREE.Vector3; n: number }[] = [];
  private readonly ball: THREE.Mesh;
  private readonly flag = new THREE.Group();
  private readonly cloth: THREE.Mesh;
  private readonly cart: THREE.Group;
  private readonly wheels: THREE.Object3D[] = [];
  private readonly markers = new THREE.Group();
  private readonly aim = line(PAINT.aim, 3, true);
  private readonly trail = line(PAINT.trail, 3.5, false);
  private readonly plan = line(PAINT.plan, 3.5, true);
  private readonly zone: THREE.Mesh;
  private readonly grid: THREE.Mesh;
  private readonly beads: THREE.Points;
  private readonly rain: THREE.LineSegments;
  private readonly snow: THREE.Points;
  private readonly sunLight = new THREE.DirectionalLight();
  private readonly skyLight = new THREE.HemisphereLight();
  private readonly fog = new THREE.FogExp2(0xffffff, 0.0004);
  private readonly trash: { dispose(): void }[] = [];
  private view: View = { kind: "tour" };
  private want = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  private look = new THREE.Vector3();
  private snap = true;
  private readonly golfer = new Golfer();
  private figure: FigureId | null = null;
  /** Bakken rundt spilleren, som bare viser skyggen. */
  private readonly shadow = new THREE.Mesh(new THREE.PlaneGeometry(SHADE.size, SHADE.size, SHADE.cells, SHADE.cells).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  private shadowAt: Point | null = null;
  private readonly burst: THREE.Points;
  private burstAge = 9;
  private flight: Flight | null = null;
  private since = 0;
  private cartState: CartState | null = null;
  private cartYaw = 0;
  private cartLook = 0;
  private frame = 0;
  private last = 0;
  private time = 0;
  private slow = 0;
  private ratio: number;
  private size = { w: 1, h: 1 };
  private readonly gridSize = new THREE.Vector2(1, 1);
  /** Kjøres før hvert bilde: siden flytter golfbilen og merkelappene her. */
  onFrame: ((dt: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, private readonly course: Course, images: CourseImages) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.ratio);
    // Bare spilleren kaster skygge. Resten av skyggene er tegnet inn i bakken.
    this.renderer.shadowMap.enabled = true;
    const noise = noiseTexture();
    this.trash.push(noise);
    this.shared = {
      uSun: { value: SUN },
      uSunColor: { value: new THREE.Color() },
      uAmbient: { value: new THREE.Color() },
      uFog: { value: new THREE.Color() },
      uTop: { value: new THREE.Color() },
      uCloud: { value: new THREE.Color() },
      uSight: { value: 4000 },
      uWet: { value: 0 },
      uSnow: { value: 0 },
      uTime: { value: 0 },
      uCover: { value: 0.3 },
      uWind: { value: 3 },
      uNoise: { value: noise },
      uFocus: { value: new THREE.Vector3() },
      uBlow: { value: new THREE.Vector3() },
    };
    this.scene.fog = this.fog;
    this.sunLight.position.copy(SUN);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.normalBias = 0.012;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.radius = 2.5;
    Object.assign(this.sunLight.shadow.camera, { left: -1.8, right: 1.8, top: 2, bottom: -1.8, near: 1, far: 13 });
    this.shadow.receiveShadow = true;
    this.shadow.visible = false;
    this.shadow.renderOrder = 5;
    this.shadow.frustumCulled = false;
    this.scene.add(this.sunLight, this.sunLight.target, this.skyLight, this.shadow);
    this.addSky();
    this.addGround(images);
    this.addAround(images);
    this.addWater();
    this.addTrees(images);
    this.addHouses();

    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshLambertMaterial({ color: PAINT.ball, emissive: 0x555555 }));
    this.ball.visible = false;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 8), new THREE.MeshLambertMaterial({ color: PAINT.pole, emissive: 0x444444 }));
    pole.position.y = 1.1;
    this.cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42, 6, 1).translate(0.31, 0, 0), new THREE.MeshLambertMaterial({ color: PAINT.flag, emissive: 0x4a0d08, side: THREE.DoubleSide }));
    this.cloth.position.y = 1.96;
    const cup = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PAINT.cup, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    cup.position.y = 0.02;
    cup.name = "cup";
    this.flag.add(pole, this.cloth, cup);
    this.flag.visible = false;
    this.zone = new THREE.Mesh(zoneGeometry(), new THREE.MeshBasicMaterial({ color: PAINT.zone, transparent: true, opacity: 0.42, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.zone.renderOrder = 8;
    this.zone.visible = false;
    this.zone.frustumCulled = false;
    const seeThrough = { transparent: true, depthWrite: false };
    this.grid = new THREE.Mesh(new THREE.BufferGeometry(), this.material(GRID_V, GRID_F, { uSize: { value: this.gridSize } }, { ...seeThrough, side: THREE.DoubleSide }));
    this.beads = new THREE.Points(new THREE.BufferGeometry(), this.material(BEAD_V, BEAD_F, { uPx: { value: this.ratio } }, seeThrough));
    for (const o of [this.grid, this.beads]) {
      o.visible = false;
      o.frustumCulled = false;
      o.renderOrder = 6;
    }
    this.cart = this.buildCart();
    this.cart.visible = false;
    this.scene.add(this.ball, this.flag, this.markers, this.aim, this.trail, this.plan, this.zone, this.grid, this.beads, this.cart, this.golfer.group);
    this.burst = this.addBurst();
    [this.rain, this.snow] = this.addFall();
  }

  /* ----------------------------------------------------------- oppbygging */

  private material(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}, extra: THREE.ShaderMaterialParameters = {}) {
    const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...this.shared, ...uniforms }, ...extra });
    this.trash.push(m);
    return m;
  }

  private addSky() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), this.material(SKY_V, SKY_F, {}, { side: THREE.BackSide, depthWrite: false }));
    m.frustumCulled = false;
    m.renderOrder = -10;
    this.scene.add(m);
  }

  private addGround(images: CourseImages) {
    const { gx, gy, w, h } = this.course.head;
    const H = this.course.heights;
    const height = new THREE.DataTexture(H, gx, gy, THREE.RedFormat, THREE.FloatType);
    height.needsUpdate = true;
    const slopes = new Uint8Array(gx * gy * 4);
    const cx = w / (gx - 1);
    const cz = h / (gy - 1);
    const code = (v: number) => Math.min(Math.max(Math.round((v / 2.54 + 0.5) * 255), 0), 255);
    for (let j = 0; j < gy; j++)
      for (let i = 0; i < gx; i++) {
        const k = j * gx + i;
        const [l, r] = [Math.max(i - 1, 0), Math.min(i + 1, gx - 1)];
        const [u, d] = [Math.max(j - 1, 0), Math.min(j + 1, gy - 1)];
        slopes[k * 4] = code((H[j * gx + r]! - H[j * gx + l]!) / ((r - l) * cx));
        slopes[k * 4 + 1] = code((H[d * gx + i]! - H[u * gx + i]!) / ((d - u) * cz));
        slopes[k * 4 + 3] = 255;
      }
    const normal = new THREE.DataTexture(slopes, gx, gy, THREE.RGBAFormat);
    normal.minFilter = normal.magFilter = THREE.LinearFilter;
    normal.needsUpdate = true;
    const material = this.material(TERRAIN_V, TERRAIN_F, {
      uHeight: { value: height },
      uNormal: { value: normal },
      uMap: { value: this.texture(images.ground, true) },
      uMask: { value: this.texture(images.mask, false) },
      uGrid: { value: new THREE.Vector2(gx, gy) },
      uSize: { value: new THREE.Vector2(w, h) },
    });
    this.trash.push(height, normal);
    for (let j = 0; j < gy - 1; j += TILE)
      for (let i = 0; i < gx - 1; i += TILE) {
        let low = Infinity;
        let high = -Infinity;
        for (let b = 0; b <= TILE; b += 4)
          for (let a = 0; a <= TILE; a += 4) {
            const v = H[Math.min(j + b, gy - 1) * gx + Math.min(i + a, gx - 1)]!;
            low = Math.min(low, v);
            high = Math.max(high, v);
          }
        this.tiles.push({ x: i, z: j, low, high });
      }
    for (const step of STEPS) {
      const g = tileGeometry(step);
      g.setAttribute("tile", new THREE.InstancedBufferAttribute(new Float32Array(this.tiles.length * 2), 2).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false;
      this.lods.push(m);
      this.trash.push(g);
      this.scene.add(m);
    }
  }

  private texture(img: HTMLImageElement, color: boolean) {
    const t = new THREE.Texture(img);
    t.flipY = false;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8);
    t.needsUpdate = true;
    this.trash.push(t);
    return t;
  }

  /** Landskapet utenfor kartet. */
  private farAt(x: number, z: number): number {
    const { n, r } = this.course.head.far;
    const u = Math.min(Math.max(((x + r) / (2 * r)) * (n - 1), 0), n - 1.001);
    const v = Math.min(Math.max(((z + r) / (2 * r)) * (n - 1), 0), n - 1.001);
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j];
    const F = this.course.far;
    const k = j * n + i;
    return (F[k]! * (1 - a) + F[k + 1]! * a) * (1 - b) + (F[k + n]! * (1 - a) + F[k + n + 1]! * a) * b;
  }

  private addAround(images: CourseImages) {
    const { far, w, h, sea } = this.course.head;
    const { n, r } = far;
    const pos = new Float32Array(n * n * 3);
    const at = (i: number) => (i / (n - 1)) * 2 * r - r;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const [x, z] = [at(i), at(j)];
        const near = this.course.inside(x, z, -40);
        pos.set([x, this.course.far[j * n + i]! - (near ? 1.5 : 0), z], (j * n + i) * 3);
      }
    const ix: number[] = [];
    const [hw, hh] = [w / 2 - 34, h / 2 - 34];
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        if (at(i) > -hw && at(i + 1) < hw && at(j) > -hh && at(j + 1) < hh) continue;
        const k = j * n + i;
        ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    const land = new THREE.Mesh(g, this.material(FAR_V, FAR_F, { uMap: { value: this.texture(images.around, true) }, uReach: { value: r } }));
    land.frustumCulled = false;
    this.scene.add(land);
    // Havet rundt, uten hull under banen: den ligger mye høyere.
    const s = new THREE.RingGeometry(0, 8000, 48, 1).rotateX(-Math.PI / 2).translate(0, sea, 0);
    const water = new THREE.Mesh(s, this.material(FAR_V, WATER_F, { uDeep: { value: new THREE.Color(PAINT.sea) } }));
    water.frustumCulled = false;
    this.scene.add(water);
    this.trash.push(g, s);
  }

  private addWater() {
    const parts: number[] = [];
    for (const q of this.course.head.water) {
      const ring = (p: readonly Point[]) => p.map(([x, z]) => new THREE.Vector2(x, -z));
      const shape = new THREE.Shape(ring(q.p));
      shape.holes.push(...(q.holes ?? []).map((h) => new THREE.Path(ring(h))));
      const g = new THREE.ShapeGeometry(shape);
      const p = g.getAttribute("position");
      const ix = g.getIndex()!;
      for (let i = 0; i < ix.count; i++) {
        const k = ix.getX(i);
        parts.push(p.getX(k), q.y, -p.getY(k));
      }
      g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(parts, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(parts.length), 3));
    const m = new THREE.Mesh(g, this.material(FAR_V, WATER_F, { uDeep: { value: new THREE.Color(PAINT.water) } }, { side: THREE.DoubleSide }));
    this.trash.push(g);
    this.scene.add(m);
  }

  private addTrees(images: CourseImages) {
    const t = this.course.trees;
    const cell = 220;
    const cells = new Map<string, number[]>();
    for (let i = 0; i < t.count; i++) {
      const k = `${Math.floor(t.x[i]! / cell)},${Math.floor(t.z[i]! / cell)}`;
      const list = cells.get(k);
      if (list) list.push(i);
      else cells.set(k, [i]);
    }
    const material = this.material(
      TREE_V,
      TREE_F,
      { uAtlas: { value: this.texture(images.trees, true) }, uArt: { value: TREE_ART.map(([a, b]) => new THREE.Vector2(a, b)) } },
      { side: THREE.DoubleSide, alphaToCoverage: true },
    );
    for (const list of cells.values()) {
      // Høyest først: langt unna tegnes bare de første.
      list.sort((a, b) => t.height[b]! - t.height[a]!);
      const pos = new Float32Array(list.length * 3);
      const data = new Float32Array(list.length * 4);
      const box = new THREE.Box3();
      const p = new THREE.Vector3();
      list.forEach((i, k) => {
        const [x, z] = [t.x[i]!, t.z[i]!];
        const y = (this.course.inside(x, z) ? this.course.heightAt(x, z) : this.farAt(x, z)) - 0.15;
        const kind = t.kind[i]!;
        pos.set([x, y, z], k * 3);
        data.set([t.height[i]! / TREE_ART[kind]![0], kind, (t.turn[i]! / 256) * Math.PI * 2, t.width[i]!], k * 4);
        box.expandByPoint(p.set(x, y, z));
        box.expandByPoint(p.set(x, y + t.height[i]!, z));
      });
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute("iPos", new THREE.InstancedBufferAttribute(pos, 3));
      g.setAttribute("iTree", new THREE.InstancedBufferAttribute(data, 4));
      g.instanceCount = list.length;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      g.boundingSphere.radius += 8;
      const mesh = new THREE.Mesh(g, material);
      this.groves.push({ mesh, at: g.boundingSphere.center, n: list.length });
      this.trash.push(g);
      this.scene.add(mesh);
    }
  }

  private addHouses() {
    const pos: number[] = [];
    const col: number[] = [];
    const c = new THREE.Color();
    const tri = (color: number, ...p: THREE.Vector3[]) => {
      c.set(color);
      for (const v of p) {
        pos.push(v.x, v.y, v.z);
        col.push(c.r, c.g, c.b);
      }
    };
    const quad = (color: number, a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3) => tri(color, a, b, d, a, d, e);
    this.course.head.houses.forEach(([x, z, w, d, ang, h], n) => {
      const y = this.course.heightAt(x, z) - 0.6;
      const m = new THREE.Matrix4().makeRotationY((-ang * Math.PI) / 180).setPosition(x, y, z);
      const v = (a: number, b: number, e: number) => new THREE.Vector3(a, b, e).applyMatrix4(m);
      const [hw, hd, top, ridge] = [w / 2, d / 2, h * 0.68 + 0.6, h + 0.6];
      const wall = PAINT.walls[n % PAINT.walls.length]!;
      const roof = PAINT.roofs[n % PAINT.roofs.length]!;
      const corners: [number, number][] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
      corners.forEach(([a, b], i) => {
        const [e, f] = corners[(i + 1) % 4]!;
        quad(wall, v(a, 0, b), v(a, top, b), v(e, top, f), v(e, 0, f));
      });
      for (const s of [-1, 1]) tri(wall, v(s * hw, top, -hd), v(s * hw, ridge, 0), v(s * hw, top, hd));
      const o = 0.5;
      for (const s of [-1, 1]) quad(roof, v(-hw - o, top - 0.2, s * (hd + o)), v(-hw - o, ridge + 0.1, 0), v(hw + o, ridge + 0.1, 0), v(hw + o, top - 0.2, s * (hd + o)));
    });
    this.course.head.blocks.forEach((b, n) => {
      const y = Math.min(...b.p.map((p) => this.course.heightAt(p[0], p[1]))) - 0.4;
      const wall = PAINT.walls[n % PAINT.walls.length]!;
      b.p.forEach((p, i) => {
        const q = b.p[(i + 1) % b.p.length]!;
        const v = (r: Point, up: number) => new THREE.Vector3(r[0], y + up, r[1]);
        quad(wall, v(p, 0), v(p, b.h), v(q, b.h), v(q, 0));
      });
      const flat = b.p.map(([x, z]) => new THREE.Vector2(x, z));
      for (const t of THREE.ShapeUtils.triangulateShape(flat, [])) tri(PAINT.roofs[0], ...t.map((k) => new THREE.Vector3(flat[k]!.x, y + b.h, flat[k]!.y)));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
    this.trash.push(g, m);
    this.scene.add(new THREE.Mesh(g, m));
  }

  private buildCart(): THREE.Group {
    const g = new THREE.Group();
    const mat = (color: number) => new THREE.MeshLambertMaterial({ color });
    const [body, trim, dark, seat, bag] = [mat(PAINT.cartBody), mat(PAINT.cartTrim), mat(PAINT.cartDark), mat(PAINT.cartSeat), mat(PAINT.bag)];
    const box = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      o.rotation.x = rx;
      g.add(o);
      return o;
    };
    // Fronten peker mot -z.
    box(dark, 1.16, 0.12, 2.3, 0, 0.36, 0);
    box(body, 1.2, 0.42, 0.72, 0, 0.6, -0.95, 0.12);
    box(trim, 1.21, 0.07, 0.74, 0, 0.46, -0.95);
    box(body, 1.2, 0.36, 0.95, 0, 0.6, 0.72);
    box(seat, 1.08, 0.16, 0.5, 0, 0.84, 0.35);
    box(seat, 1.08, 0.5, 0.12, 0, 1.12, 0.64, 0.14);
    for (const x of [-0.54, 0.54]) {
      box(dark, 0.05, 1.05, 0.05, x, 1.35, -0.66, 0.12);
      box(dark, 0.05, 1.05, 0.05, x, 1.35, 0.86);
      box(trim, 0.07, 0.09, 0.05, x * 0.78, 0.64, -1.33);
    }
    box(body, 1.32, 0.08, 1.95, 0, 1.92, 0.1);
    box(trim, 1.34, 0.05, 1.97, 0, 1.87, 0.1);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 20), dark);
    wheel.position.set(-0.26, 1.06, -0.32);
    wheel.rotation.x = -0.9;
    g.add(wheel);
    for (const [i, x] of [-0.24, 0.24].entries()) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.85, 12), i ? dark : bag);
      b.position.set(x, 1.1, 1.12);
      b.rotation.x = 0.14;
      g.add(b);
      for (let k = 0; k < 4; k++) box(k === 0 ? dark : body, 0.035, 0.3, 0.035, x + (k - 1.5) * 0.06, 1.62, 1.15 + (k % 2) * 0.06);
    }
    for (const [x, z] of [[-0.56, -0.86], [0.56, -0.86], [-0.56, 0.76], [0.56, 0.76]] as const) {
      const hub = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.2, 18).rotateZ(Math.PI / 2), dark);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.215, 6).rotateZ(Math.PI / 2), body);
      const spin = new THREE.Group();
      spin.add(tyre, rim);
      hub.add(spin);
      hub.position.set(x, 0.24, z);
      g.add(hub);
      this.wheels.push(hub);
    }
    const shade = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2).scale(0.95, 1, 1.6), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    shade.position.set(0.12, 0.06, -0.12);
    g.add(shade);
    return g;
  }

  private addFall(): [THREE.LineSegments, THREE.Points] {
    const make = (n: number, ends: number) => {
      const seed: number[] = [];
      const tail: number[] = [];
      for (let i = 0; i < n; i++) {
        const s = [Math.random(), Math.random(), Math.random()];
        for (let e = 0; e < ends; e++) {
          seed.push(...s);
          tail.push(e);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * ends * 3), 3));
      g.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 3));
      g.setAttribute("tail", new THREE.Float32BufferAttribute(tail, 1));
      this.trash.push(g);
      return g;
    };
    const m = (snowy: number, speed: number, length: number) => this.material(FALL_V, FALL_F, { uSpeed: { value: speed }, uLength: { value: length }, uSnowy: { value: snowy } }, { transparent: true, depthWrite: false });
    const rain = new THREE.LineSegments(make(1100, 2), m(0, 11, 0.55));
    const snow = new THREE.Points(make(1400, 1), m(1, 1.6, 0));
    for (const o of [rain, snow]) {
      o.frustumCulled = false;
      o.visible = false;
      o.renderOrder = 9;
      this.scene.add(o);
    }
    return [rain, snow];
  }

  /* ----------------------------------------------------------- det siden styrer */

  setConditions(c: Conditions) {
    const s = SKY[c.symbol];
    const u = this.shared;
    (u.uSunColor!.value as THREE.Color).set(s.sun).multiplyScalar(s.sunPower);
    (u.uAmbient!.value as THREE.Color).set(s.ambient).multiplyScalar(s.ambientPower);
    (u.uFog!.value as THREE.Color).set(s.horizon);
    (u.uTop!.value as THREE.Color).set(s.top);
    (u.uCloud!.value as THREE.Color).set(s.cloud);
    u.uSight!.value = s.sight;
    u.uCover!.value = s.cover;
    u.uWet!.value = c.symbol === "rain" ? 1 : isWet(c) ? 0.3 : 0;
    u.uSnow!.value = c.symbol === "snow" ? 1 : 0;
    u.uWind!.value = c.wind;
    const to = ((c.windFrom + 180) * Math.PI) / 180;
    (u.uBlow!.value as THREE.Vector3).set(Math.sin(to) * c.wind * 0.7, 0, -Math.cos(to) * c.wind * 0.7);
    this.cloth.rotation.y = Math.PI / 2 - to;
    this.rain.visible = c.symbol === "rain";
    this.snow.visible = c.symbol === "snow";
    this.sunLight.color.set(s.sun);
    this.sunLight.intensity = s.sunPower * Math.PI * 0.9;
    (this.shadow.material as THREE.ShadowMaterial).opacity = Math.min(0.22 + s.sunPower * 0.3, 0.55);
    this.skyLight.color.set(s.ambient);
    this.skyLight.groundColor.set(s.ambient).multiplyScalar(0.55);
    this.skyLight.intensity = s.ambientPower * Math.PI * 0.9;
    this.fog.color.set(s.horizon);
    this.fog.density = 1.6 / s.sight;
  }

  setHole(o: { tees: readonly Point[]; tee: number; pin: Point } | null) {
    this.markers.clear();
    this.flag.visible = Boolean(o);
    if (!o) return;
    this.flag.position.set(o.pin[0], this.course.heightAt(o.pin[0], o.pin[1]), o.pin[1]);
    o.tees.forEach((t, i) => {
      if (o.tees.findIndex((q) => q[0] === t[0] && q[1] === t[1]) !== i && i !== o.tee) return;
      const dir = bearing(t, o.pin) + Math.PI / 2;
      for (const s of [-2.6, 2.6]) {
        const p = move(t, dir, s);
        const m = new THREE.Mesh(new THREE.SphereGeometry(i === o.tee ? 0.13 : 0.09, 12, 8), new THREE.MeshLambertMaterial({ color: TEE_PAINT[i] ?? 0xffffff }));
        m.position.set(p[0], this.course.heightAt(p[0], p[1]) + 0.08, p[1]);
        this.markers.add(m);
      }
    });
  }

  setBall(p: Point | null) {
    this.ball.visible = Boolean(p);
    if (p) this.ball.position.set(p[0], this.course.heightAt(p[0], p[1]) + 0.021, p[1]);
  }

  /** Siktet: ballbanen for snittslaget, og området ballen som regel havner i. */
  setAim(a: { path: readonly Vec3[]; zone: readonly Point[] | null; /** Putt: tett på bakken. */ flat?: boolean } | null) {
    this.aim.visible = Boolean(a);
    this.zone.visible = Boolean(a?.zone);
    if (!a) return;
    setLine(this.aim, a.path, a.flat ? 0.025 : 0.08);
    if (!a.zone) return;
    const g = this.zone.geometry;
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const n = a.zone.length;
    const c = a.zone.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n] as const, [0, 0] as readonly [number, number]);
    const put = (k: number, x: number, z: number) => p.setXYZ(k, x, this.course.heightAt(x, z) + (a.flat ? 0.025 : 0.15), z);
    let k = 0;
    for (let ring = 0; ring <= ZONE_RINGS; ring++)
      for (let i = 0; i < ZONE; i++) {
        const q = a.zone[Math.floor((i / ZONE) * n)]!;
        const r = ring / ZONE_RINGS;
        put(k++, c[0] + (q[0] - c[0]) * r, c[1] + (q[1] - c[1]) * r);
      }
    p.needsUpdate = true;
  }

  /** Helningen på greenen: et rutenett der kulene ruller nedover. null tar det bort. */
  setGrid(lines: readonly GridLine[] | null) {
    this.grid.visible = this.beads.visible = Boolean(lines?.length);
    if (!lines?.length) return;
    const n = lines.length;
    // Fire hjørner per strek, så den får en tykkelse som synes på en telefon.
    const [ends, others, tints, sides] = [new Float32Array(n * 12), new Float32Array(n * 12), new Float32Array(n * 12), new Float32Array(n * 4)];
    const index: number[] = [];
    const [from, to, tint, run] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 2)];
    const steps = PAINT.slope.map((c) => new THREE.Color(c).convertLinearToSRGB());
    const color = new THREE.Color();
    lines.forEach((l, i) => {
      // Fargen skifter jevnt: flatt ved 0 %, bratt fra 7 %.
      const k = Math.min(l.steep / 0.07, 1) * (steps.length - 1);
      const j = Math.min(Math.floor(k), steps.length - 2);
      color.copy(steps[j]!).lerp(steps[j + 1]!, k - j);
      const a = [l.a[0], this.course.heightAt(l.a[0], l.a[1]) + 0.03, l.a[1]];
      const b = [l.b[0], this.course.heightAt(l.b[0], l.b[1]) + 0.03, l.b[1]];
      ends.set([...a, ...a, ...b, ...b], i * 12);
      others.set([...b, ...b, ...a, ...a], i * 12);
      sides.set([1, -1, -1, 1], i * 4);
      for (let k = 0; k < 4; k++) color.toArray(tints, (i * 4 + k) * 3);
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
      from.set(a, i * 3);
      to.set(b, i * 3);
      color.toArray(tint, i * 3);
      // Nesten flatt gir ingen kule. Ellers går den så fort som det heller.
      run.set([(i * 0.618) % 1, l.fall < 0.004 ? 0 : Math.min(0.12 + l.fall * 14, 1.3)], i * 2);
    });
    const set = (g: THREE.BufferGeometry, name: string, v: Float32Array, size: number) => g.setAttribute(name, new THREE.BufferAttribute(v, size));
    this.grid.geometry.dispose();
    this.beads.geometry.dispose();
    this.grid.geometry = new THREE.BufferGeometry();
    this.beads.geometry = new THREE.BufferGeometry();
    set(this.grid.geometry, "position", ends, 3);
    set(this.grid.geometry, "other", others, 3);
    set(this.grid.geometry, "tint", tints, 3);
    set(this.grid.geometry, "side", sides, 1);
    this.grid.geometry.setIndex(index);
    set(this.beads.geometry, "position", from, 3);
    set(this.beads.geometry, "to", to, 3);
    set(this.beads.geometry, "tint", tint, 3);
    set(this.beads.geometry, "run", run, 2);
  }

  setPlan(paths: readonly (readonly Vec3[])[] | null) {
    this.plan.visible = Boolean(paths?.length);
    if (paths?.length) setLine(this.plan, paths.flat(), 0.1);
  }

  setView(v: View, snap = false) {
    if (v.kind !== this.view.kind) this.since = 0;
    if (v.kind === "cart" && this.view.kind !== "cart") snap = true;
    this.view = v;
    this.snap ||= snap;
  }

  /** Hvem som spiller: mann, kvinne eller annet. */
  setFigure(id: FigureId) {
    if (id === this.figure) return;
    this.figure = id;
    this.golfer.setBody(new Avatar(id));
  }

  /** Spilleren stiller opp ved ballen, med målet i retningen `dir`. null tar spilleren bort. */
  setGolfer(o: { at: Point; dir: number; putt: boolean; club: SwingClub } | null) {
    const g = this.golfer.group;
    g.visible = this.shadow.visible = Boolean(o);
    if (!o) return;
    const y = this.course.heightAt(o.at[0], o.at[1]);
    g.position.set(o.at[0], y, o.at[1]);
    g.rotation.y = -o.dir;
    this.layShadow(o.at);
    const [s, c] = [Math.sin(o.dir), Math.cos(o.dir)];
    this.golfer.address({ putt: o.putt, club: o.club, ground: (x, z) => this.course.heightAt(o.at[0] + x * c - z * s, o.at[1] + x * s + z * c) - y });
  }

  /** Legger skyggefeltet på bakken rundt ballen, og retter sola mot spilleren. */
  private layShadow(at: Point) {
    if (this.shadowAt?.[0] === at[0] && this.shadowAt[1] === at[1]) return;
    this.shadowAt = at;
    const y = this.course.heightAt(at[0], at[1]);
    const p = this.shadow.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setY(i, this.course.heightAt(at[0] + p.getX(i), at[1] + p.getZ(i)) - y + 0.012);
    p.needsUpdate = true;
    this.shadow.position.set(at[0], y, at[1]);
    this.sunLight.target.position.set(at[0], y + 0.8, at[1]);
    this.sunLight.position.copy(this.sunLight.target.position).addScaledVector(SUN, 6);
  }

  /** Spilleren svinger, og kameraet følger ballen til den ligger stille. Da kalles `done`. */
  hit(f: FlightInput, done: () => void) {
    this.setAim(null);
    this.since = 0;
    this.golfer.swing(f.power, () => {
      this.trail.visible = false;
      this.flight = { ...f, t: 0, rest: 0, landed: false, done };
      this.since = 0;
    });
  }
  /** Hopper til slutten av slaget. */
  skip() {
    this.golfer.finish();
    if (this.flight) {
      this.flight.t = Infinity;
      this.flight.rest = LINGER;
    }
  }
  clearTrail() {
    this.trail.visible = false;
  }

  setCart(s: CartState | null) {
    this.cart.visible = Boolean(s);
    if (s && !this.cartState) this.cartYaw = s.dir;
    this.cartState = s;
  }
  /** Se rundt fra golfbilen, i radianer. */
  lookAround(d: number) {
    this.cartLook = wrapAngle(this.cartLook + d);
  }
  jumpCart(s: CartState) {
    this.cartState = s;
    this.cartYaw = s.dir;
    this.cartLook = 0;
    this.snap = true;
  }

  /** Hvor punktet er på skjermen, i CSS-piksler. null når det er bak kameraet eller utenfor. */
  toScreen(p: Point, up: number): { x: number; y: number; m: number } | null {
    const v = new THREE.Vector3(p[0], this.course.heightAt(p[0], p[1]) + up, p[1]);
    const m = v.distanceTo(this.camera.position);
    v.project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
    return { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h, m };
  }
  get heading(): number {
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    return Math.atan2(d.x, -d.z);
  }

  /* ----------------------------------------------------------- hvert bilde */

  resize(w: number, h: number) {
    this.gridSize.set(Math.max(w, 1), Math.max(h, 1));
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w > h ? 45 : 58;
    this.camera.updateProjectionMatrix();
    for (const l of [this.aim, this.trail, this.plan]) l.material.resolution.set(w, h);
  }
  start() {
    if (this.frame) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const real = (now - this.last) / 1000;
      this.last = now;
      this.adapt(real);
      this.tick(Math.min(real, 0.1));
    };
    this.frame = requestAnimationFrame(loop);
  }
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
  dispose() {
    this.stop();
    this.golfer.dispose();
    this.sunLight.dispose();
    this.scene.traverse((o) => {
      const m = o as Partial<THREE.Mesh>;
      m.geometry?.dispose();
      for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) x.dispose();
    });
    this.trash.forEach((t) => t.dispose());
    this.renderer.dispose();
  }

  /** Blir telefonen treg, tegnes bildet i lavere oppløsning. */
  private adapt(dt: number) {
    if (dt > 0.5) return;
    this.slow = this.slow * 0.97 + dt * 0.03;
    if (this.slow > 0.03 && this.ratio > 1 && this.time > 2) {
      this.ratio = Math.max(1, this.ratio - 0.35);
      this.renderer.setPixelRatio(this.ratio);
      this.renderer.setSize(this.size.w, this.size.h, false);
      this.slow = 0.016;
    }
  }

  private tick(dt: number) {
    this.time += dt;
    this.since += dt;
    this.shared.uTime!.value = this.time;
    this.onFrame?.(dt);
    this.golfer.update(dt);
    this.moveBall(dt);
    this.moveBurst(dt);
    this.moveCart(dt);
    this.moveCamera(dt);
    const cam = this.camera;
    const near = cam.position.distanceTo(this.ball.position);
    this.ball.scale.setScalar(Math.max(0.0214, near * (this.flight ? 0.0042 : 0.0034)));
    const f = this.flag.position.distanceTo(cam.position);
    for (const o of this.flag.children) if (o.name !== "cup") o.scale.setScalar(Math.max(1, f / 75));
    this.cloth.position.y = 1.96 * Math.max(1, f / 75);
    this.flag.children[0]!.position.y = 1.1 * Math.max(1, f / 75);
    this.pickTiles();
    for (const g of this.groves) {
      const d = g.at.distanceTo(cam.position);
      g.mesh.geometry.instanceCount = d < 700 ? g.n : Math.ceil(g.n * Math.max(0.3, 1 - (d - 700) / 1400));
      g.mesh.visible = d < (this.shared.uSight!.value as number) * 1.4;
    }
    this.renderer.render(this.scene, cam);
    if (this.onEdge && this.time - this.edgeAt > EDGE_S) {
      this.edgeAt = this.time;
      this.onEdge(this.topColor());
    }
  }

  /** Fargen øverst i bildet, så feltet bak klokka på telefonen ser ut som bildet fortsetter. Må leses rett etter at bildet er tegnet. */
  onEdge: ((color: string) => void) | null = null;
  private edgeAt = 0;
  private dot: CanvasRenderingContext2D | null = null;
  private topColor(): string {
    if (!this.dot) {
      const el = document.createElement("canvas");
      el.width = el.height = 1;
      this.dot = el.getContext("2d", { willReadFrequently: true })!;
    }
    const from = this.renderer.domElement;
    this.dot.drawImage(from, 0, 0, from.width, Math.max(1, from.height >> 7), 0, 0, 1, 1);
    const [r, g, b] = this.dot.getImageData(0, 0, 1, 1).data;
    return `#${[r!, g!, b!].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }

  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly box = new THREE.Box3();
  private pickTiles() {
    const cam = this.camera;
    cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const { w, h, gx, gy } = this.course.head;
    const [cx, cz] = [w / (gx - 1), h / (gy - 1)];
    const n = [0, 0, 0, 0];
    for (const t of this.tiles) {
      const [x, z] = [t.x * cx - w / 2, t.z * cz - h / 2];
      this.box.min.set(x, t.low - 12, z);
      this.box.max.set(x + TILE * cx, t.high, z + TILE * cz);
      if (!this.frustum.intersectsBox(this.box)) continue;
      const d = this.box.distanceToPoint(cam.position);
      const l = REACH.findIndex((r) => d < r);
      (this.lods[l]!.geometry.getAttribute("tile") as THREE.InstancedBufferAttribute).setXY(n[l]!++, t.x, t.z);
    }
    this.lods.forEach((m, l) => {
      m.geometry.instanceCount = n[l]!;
      m.visible = n[l]! > 0;
      m.geometry.getAttribute("tile").needsUpdate = true;
    });
  }

  private moveBall(dt: number) {
    const f = this.flight;
    if (!f) return;
    // Lange slag går litt fortere enn i virkeligheten, så man slipper å vente. Landingen går i vanlig fart.
    const land = f.landAt * f.step;
    const slow = f.putt || (f.t > land - 0.7 && f.t < land + 1.2);
    f.t += dt * (f.putt ? 1.2 : slow ? 1 : 1.5);
    const last = f.path.length - 1;
    const at = Math.min(f.t / f.step, last);
    const i = Math.min(Math.floor(at), last);
    const [a, b] = [f.path[i]!, f.path[Math.min(i + 1, last)]!];
    const k = at - i;
    this.ball.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + 0.021, a.z + (b.z - a.z) * k);
    if (!f.putt && i > 1) {
      this.trail.visible = true;
      setLine(this.trail, f.path.slice(0, i + 1), 0.03);
    }
    if (!f.landed && i >= f.landAt) {
      f.landed = true;
      const p = f.path[Math.min(f.landAt, last)]!;
      if (f.splash) this.splash(p, f.splash);
    }
    if (i < last) return;
    f.rest += dt;
    if (f.rest < (f.putt ? 0.6 : LINGER)) return;
    this.flight = null;
    f.done();
  }

  private addBurst(): THREE.Points {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(36 * 3), 3));
    g.setAttribute("speed", new THREE.BufferAttribute(new Float32Array(36 * 3), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, transparent: true, depthWrite: false }));
    p.visible = false;
    p.frustumCulled = false;
    this.scene.add(p);
    return p;
  }
  /** Gress, sand eller vann spruter opp der ballen lander. */
  private splash(at: Vec3, kind: keyof typeof BURST) {
    const [pos, speed] = [this.burst.geometry.getAttribute("position"), this.burst.geometry.getAttribute("speed")];
    const high = kind === "water" ? 5.5 : kind === "sand" ? 3.2 : 1.9;
    for (let i = 0; i < pos.count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * (kind === "grass" ? 0.9 : 1.6);
      pos.setXYZ(i, at.x, at.y + 0.05, at.z);
      speed.setXYZ(i, Math.sin(a) * r, high * (0.4 + Math.random() * 0.6), Math.cos(a) * r);
    }
    const m = this.burst.material as THREE.PointsMaterial;
    m.color.set(BURST[kind]);
    m.size = kind === "water" ? 0.3 : kind === "sand" ? 0.22 : 0.14;
    this.burst.visible = true;
    this.burstAge = 0;
  }
  private moveBurst(dt: number) {
    if (!this.burst.visible) return;
    this.burstAge += dt;
    const [pos, speed] = [this.burst.geometry.getAttribute("position"), this.burst.geometry.getAttribute("speed")];
    for (let i = 0; i < pos.count; i++) {
      speed.setY(i, speed.getY(i) - 9.81 * dt);
      pos.setXYZ(i, pos.getX(i) + speed.getX(i) * dt, pos.getY(i) + speed.getY(i) * dt, pos.getZ(i) + speed.getZ(i) * dt);
    }
    pos.needsUpdate = true;
    (this.burst.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - this.burstAge / 0.9);
    if (this.burstAge > 0.9) this.burst.visible = false;
  }

  private moveCart(dt: number) {
    const s = this.cartState;
    if (!s) return;
    const c = this.course;
    const o = this.cart;
    const f = move([s.x, s.z], s.dir, 0.85);
    const b = move([s.x, s.z], s.dir, -0.85);
    const l = move([s.x, s.z], s.dir - Math.PI / 2, 0.55);
    const r = move([s.x, s.z], s.dir + Math.PI / 2, 0.55);
    const hf = c.heightAt(...(f as [number, number]));
    const hb = c.heightAt(...(b as [number, number]));
    const hl = c.heightAt(...(l as [number, number]));
    const hr = c.heightAt(...(r as [number, number]));
    o.position.set(s.x, Math.max((hf + hb) / 2, (hl + hr) / 2), s.z);
    const pitch = Math.atan2(hf - hb, 1.7);
    const roll = Math.atan2(hr - hl, 1.1);
    const ease = 1 - Math.exp(-dt * 10);
    o.rotation.order = "YXZ";
    o.rotation.y = -s.dir;
    o.rotation.x += (pitch - o.rotation.x) * ease;
    o.rotation.z += (roll - o.rotation.z) * ease;
    this.wheels.forEach((w, i) => {
      if (i < 2) w.rotation.y = -s.steer * 0.45;
      w.children[0]!.rotation.x -= (s.speed / 0.24) * dt;
    });
  }

  /** Hvor mange piksler av bildet linja øverst og panelet nederst dekker. */
  setCover(cover: { top?: number; bottom?: number }) {
    Object.assign(this.cover, cover);
  }
  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }
  private cover = { top: 0, bottom: 0 };
  private lift = { now: 0, to: 0 };
  private readonly probe = new THREE.PerspectiveCamera();
  private readonly spot = new THREE.Vector3();

  /** Flytter kameraet unna, og bildet opp eller ned, til punktene i `show` ligger i den delen av bildet som synes. */
  private frameShot(show: readonly Point[], sides: boolean, stand: (scale: number) => void) {
    const { w, h } = this.size;
    const c = this.course;
    const free = { top: this.cover.top + 46, bottom: h - this.cover.bottom - 18, width: w - 48 };
    const wish = (this.cover.bottom - this.cover.top) / 2;
    const cam = this.probe;
    cam.fov = this.camera.fov;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    let low = wish;
    for (let scale = 1; scale < 4; scale *= 1.08) {
      stand(scale);
      cam.position.copy(this.want.pos);
      cam.lookAt(this.want.look);
      cam.updateMatrixWorld();
      const box = { top: Infinity, bottom: -Infinity, side: 0 };
      for (const p of show) {
        const v = this.spot.set(p[0], c.heightAt(p[0], p[1]), p[1]).project(cam);
        const y = ((1 - v.y) / 2) * h;
        box.top = Math.min(box.top, y);
        box.bottom = Math.max(box.bottom, y);
        box.side = Math.max(box.side, Math.abs(v.x) * (w / 2));
      }
      const lift = liftFor(box, free, wish, sides);
      if (lift !== null) return void (this.lift.to = lift);
      low = box.bottom - free.bottom;
    }
    // Får det aldri plass (liggende telefon), er ballen viktigst.
    this.lift.to = low;
  }

  private moveCamera(dt: number) {
    const v = this.view;
    this.lift.to = 0;
    const { pos, look } = this.want;
    const c = this.course;
    let ease = 3.2;
    const place = (p: Point, up: number, t: Point, tUp: number) => {
      pos.set(p[0], c.heightAt(p[0], p[1]) + up, p[1]);
      look.set(t[0], c.heightAt(t[0], t[1]) + tUp, t[1]);
    };
    const focus = this.shared.uFocus!.value as THREE.Vector3;
    if (this.flight) {
      const b = this.ball.position;
      const f = this.flight;
      const p: Point = [b.x, b.z];
      const land = f.landAt * f.step;
      const end = f.path[f.path.length - 1]!;
      if (f.putt) {
        const back = move(move(p, f.dir, -3.6), f.dir + Math.PI / 2, PUTT_SIDE);
        place(back, 1.6, p, 0);
      } else if (f.t < Math.min(1.7, Math.max(0.75, land * 0.6))) {
        // Bak spilleren: ser hele svingen, også avslutningen, og ballen stige. Blikket løftes ikke så høyt at spilleren forsvinner.
        const { x, y, z } = this.camera.position;
        const high = y + distance([x, z], p) * 0.17;
        look.lerp(b.y > high ? new THREE.Vector3(b.x, high, b.z) : b, 1 - Math.exp(-dt * 5));
        ease = 5;
      } else if (f.t < land - 1.5 || land < 1.4) {
        // Etter ballen, litt over og bak.
        const back = move(p, f.dir, -16);
        pos.set(back[0], Math.max(b.y + 3.5, c.heightAt(back[0], back[1]) + 3), back[1]);
        look.copy(b);
        ease = 2.8;
      } else {
        // Venter kort foran landingen, så man ser nedslaget, spretten og rullen.
        const l = f.path[Math.min(f.landAt, f.path.length - 1)]!;
        const run = Math.min(distance([l.x, l.z], [end.x, end.z]), 30);
        const back = move(move([l.x, l.z], f.dir, -13 - run * 0.25), f.dir + Math.PI / 2, 5);
        pos.set(back[0], Math.max(c.heightAt(back[0], back[1]), l.y) + 4.2 + run * 0.08, back[1]);
        // Før nedslaget ser kameraet mot stedet, aldri rett opp: ballen kommer inn ovenfra med bakken i bildet.
        if (f.landed) look.copy(b);
        else look.set(l.x, Math.min(b.y, pos.y + distance(back, [l.x, l.z]) * 0.2), l.z);
        ease = f.landed ? 2.2 : 3.4;
      }
      focus.copy(b);
    } else if (v.kind === "tour") {
      const a = this.time * 0.035 + 2.4;
      const { w, h } = c.head;
      pos.set(Math.sin(a) * w * 0.62, 250, Math.cos(a) * h * 0.5);
      look.set(0, -20, 60);
      focus.copy(pos);
    } else if (v.kind === "player") {
      const stand = (scale: number) => {
        const back = move(move(v.from, v.dir, (v.putt ? -4.4 : v.high ? -9.5 : -7.4) * scale), v.dir + Math.PI / 2, v.putt ? PUTT_SIDE : -0.35);
        const ahead = move(v.from, v.dir, v.putt ? 5 : 60);
        const up = (v.putt ? 1.9 : v.high ? 4.2 : 2.5) * Math.sqrt(scale);
        place(back, up, ahead, v.putt ? 0 : 1);
        pos.y = Math.max(pos.y, c.heightAt(v.from[0], v.from[1]) + up - (v.putt ? 0.3 : 0.2));
        // Ser man opp i en bakke, løftes blikket. Ned en bakke holdes ballen i bildet.
        look.y = Math.min(Math.max(look.y, pos.y - 16), pos.y + 10);
      };
      if (v.show) this.frameShot([v.from, ...v.show], false, stand);
      else stand(1);
      focus.set(v.from[0], 0, v.from[1]);
      ease = 5;
    } else if (v.kind === "above") {
      const dir = bearing(v.from, v.to);
      const m = Math.max(distance(v.from, v.to), v.low ? 5 : 25);
      const mid = move(v.from, dir, m * 0.56);
      const stand = (scale: number) => {
        const p = move(v.from, dir, (-m * 0.22 - (v.low ? 2 : 8)) * scale);
        pos.set(p[0], c.heightAt(v.from[0], v.from[1]) + (m * 0.82 + (v.low ? 4 : 14)) * scale, p[1]);
        look.set(mid[0], c.heightAt(mid[0], mid[1]), mid[1]);
      };
      if (v.show) this.frameShot([v.from, ...v.show], true, stand);
      else stand(1);
      focus.copy(pos);
      ease = 4;
    } else if (v.kind === "hole") {
      const total = lineLength(v.line);
      const m = Math.min(this.since * Math.max(total / 11, 14), total);
      const at = pointOn(v.line, Math.max(m - 40, 0));
      const next = pointOn(v.line, Math.min(m + 60, total));
      const p = move(at, bearing(at, distance(at, next) > 1 ? next : v.line[v.line.length - 1]!), -20);
      pos.set(p[0], Math.max(c.heightAt(at[0], at[1]), c.heightAt(next[0], next[1])) + 26, p[1]);
      look.set(next[0], c.heightAt(next[0], next[1]), next[1]);
      focus.copy(pos);
      ease = 2.2;
    } else if (this.cartState) {
      const s = this.cartState;
      this.cartYaw += wrapAngle(s.dir - this.cartYaw) * (1 - Math.exp(-dt * 3.2));
      if (Math.abs(s.speed) > 1.5) this.cartLook *= Math.exp(-dt * 0.9);
      const dir = this.cartYaw + this.cartLook;
      const p = move([s.x, s.z], dir, -6.6);
      const ahead = move([s.x, s.z], dir, 5);
      place(p, 2.9, ahead, 0.9);
      pos.y = Math.max(pos.y, c.heightAt(s.x, s.z) + 2.6);
      look.y = Math.min(Math.max(look.y, pos.y - 4), pos.y + 1.5);
      focus.set(s.x, 0, s.z);
      ease = 9;
    }
    const k = this.snap ? 1 : 1 - Math.exp(-dt * ease);
    this.camera.position.lerp(pos, k);
    this.look.lerp(look, k);
    this.lift.now += (this.lift.to - this.lift.now) * k;
    if (Math.abs(this.lift.now - this.lift.to) < 0.5) this.lift.now = this.lift.to;
    if (this.lift.now) this.camera.setViewOffset(this.size.w, this.size.h, 0, this.lift.now, this.size.w, this.size.h);
    else if (this.camera.view) this.camera.clearViewOffset();
    this.snap = false;
    const p = this.camera.position;
    const ground = c.inside(p.x, p.z) ? c.heightAt(p.x, p.z) : this.farAt(p.x, p.z);
    p.y = Math.max(p.y, ground + 1);
    this.camera.lookAt(this.look);
  }

  /** Er flyturen over hullet ferdig? */
  get tourDone(): boolean {
    return this.view.kind === "hole" && this.since > Math.min(11, lineLength(this.view.line) / 14) + 1.4;
  }
  /** Hvor langt fra utslaget kameraet er på flyturen, i meter langs linjen. */
  get tourAt(): number {
    return this.view.kind === "hole" ? alongLine(this.view.line, [this.look.x, this.look.z]).at : 0;
  }
}

/* ------------------------------------------------------------- byggeklosser */

const ZONE = 48;
const ZONE_RINGS = 4;
function zoneGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((ZONE_RINGS + 1) * ZONE * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const ix: number[] = [];
  for (let r = 0; r < ZONE_RINGS; r++)
    for (let i = 0; i < ZONE; i++) {
      const [a, b] = [r * ZONE + i, r * ZONE + ((i + 1) % ZONE)];
      ix.push(a, b, a + ZONE, b, b + ZONE, a + ZONE);
    }
  g.setIndex(ix);
  return g;
}

/** En rute i bakken med et skjørt rundt, så det ikke blir glipper mellom ruter med ulik oppløsning. */
function tileGeometry(step: number): THREE.InstancedBufferGeometry {
  const n = TILE / step + 3;
  const pos: number[] = [];
  const drop: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const c = (k: number) => Math.min(Math.max(k - 1, 0), n - 3) * step;
      pos.push(c(i), c(j), 0);
      drop.push(i === 0 || j === 0 || i === n - 1 || j === n - 1 ? 1 : 0);
    }
  const ix: number[] = [];
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const k = j * n + i;
      ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
    }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("drop", new THREE.Float32BufferAttribute(drop, 1));
  g.setIndex(ix);
  return g;
}

function line(color: number, width: number, over: boolean): Line2 {
  const m = new LineMaterial({ color, linewidth: width, transparent: true, opacity: over ? 0.9 : 0.8, depthTest: !over, fog: false });
  const l = new Line2(new LineGeometry(), m);
  l.visible = false;
  l.frustumCulled = false;
  l.renderOrder = 7;
  return l;
}
function setLine(l: Line2, path: readonly Vec3[], up: number) {
  const step = Math.max(1, Math.floor(path.length / 160));
  const out: number[] = [];
  path.forEach((p, i) => {
    if (i % step === 0 || i === path.length - 1) out.push(p.x, p.y + up, p.z);
  });
  if (out.length < 6) return;
  l.geometry.dispose();
  l.geometry = new LineGeometry();
  l.geometry.setPositions(out);
}

/** Støy som gjentar seg uten skjøter: rød er finkornet, grønn er myke flekker (skyer, bølger). */
function noiseTexture(): THREE.DataTexture {
  const n = 256;
  const layer = (cells: number, seed: number) => {
    const v = new Float32Array(cells * cells);
    let s = seed;
    for (let i = 0; i < v.length; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      v[i] = s / 4294967296;
    }
    return (x: number, y: number) => {
      const [u, w] = [(x / n) * cells, (y / n) * cells];
      const [i, j] = [Math.floor(u), Math.floor(w)];
      const sm = (t: number) => t * t * (3 - 2 * t);
      const [a, b] = [sm(u - i), sm(w - j)];
      const at = (p: number, q: number) => v[(q % cells) * cells + (p % cells)]!;
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const soft = [4, 8, 16, 32, 64].map((c, i) => layer(c, 11 + i * 7));
  const hard = [32, 64, 128].map((c, i) => layer(c, 101 + i * 13));
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4;
      const r = hard.reduce((s, f, i) => s + f(x, y) * [0.25, 0.35, 0.4][i]!, 0);
      const g = soft.reduce((s, f, i) => s + f(x, y) * [0.5, 0.25, 0.13, 0.08, 0.04][i]!, 0);
      d[k] = Math.min(255, Math.max(0, ((r - 0.5) * 1.5 + 0.5) * 255));
      d[k + 1] = Math.min(255, Math.max(0, ((g - 0.5) * 1.5 + 0.5) * 255));
      d[k + 3] = 255;
    }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
