import * as THREE from "three";
import { Golfer } from "@/components/game/golfer";
import { COACH, PAINT } from "@/components/game/palette";
import { motionAt, motionLength, type MotionFrame, type Movement } from "@/lib/domain/movement";

export type StageView = "front" | "side";
const BEADS = 26;
const HOLE = -2.3;

/**
 * Treningsscenen: golfspilleren fra banespillet gjør én bevegelse om og om igjen, med hjelpelinjer for det man skal
 * tenke på. Ballen ligger i origo og målet er mot -z. Tegner bare når `running` er på.
 */
export class Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  private readonly golfer = new Golfer();
  private readonly ball: THREE.Mesh;
  private readonly beads: THREE.InstancedMesh;
  private readonly ring: THREE.Mesh;
  private readonly line: THREE.Mesh;
  private readonly spot: THREE.Mesh;
  private readonly guide = new THREE.MeshBasicMaterial({ color: COACH.good, transparent: true, opacity: 0.9, depthTest: false });
  private path: { at: number; p: THREE.Vector3 }[] = [];
  private t = 0;
  private last = 0;
  private frame = 0;
  private yaw = 0;
  private yawGoal = 0;
  private wrong = false;
  private headStart = new THREE.Vector3();
  slow = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly movement: Movement,
    private readonly onFrame: (f: MotionFrame) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    const sun = new THREE.DirectionalLight(COACH.sun, 2.3);
    sun.position.set(2.5, 5, 1.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 12 });
    sun.shadow.radius = 5;
    const fill = new THREE.DirectionalLight(COACH.sky, 0.9);
    fill.position.set(3, 2, -4);
    this.scene.add(new THREE.HemisphereLight(COACH.sky, COACH.ground, 1.5), sun, fill);

    const turf = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.95, 0.1, 72), [new THREE.MeshLambertMaterial({ color: COACH.turfEdge }), new THREE.MeshLambertMaterial({ color: COACH.turf }), new THREE.MeshLambertMaterial({ color: COACH.turfEdge })]);
    turf.position.set(-0.55, -0.05, this.putt ? -0.8 : 0);
    turf.receiveShadow = true;
    this.scene.add(turf);

    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.03, 18, 14), new THREE.MeshLambertMaterial({ color: PAINT.ball }));
    this.ball.castShadow = true;
    this.golfer.group.visible = true;
    this.golfer.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = !(o.material instanceof THREE.MeshBasicMaterial);
    });
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial(), BEADS);
    this.beads.frustumCulled = false;
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.011, 10, 56), this.guide);
    this.line = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 1.5), this.guide);
    this.spot = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.42, 56).rotateX(-Math.PI / 2), this.guide);
    this.ring.renderOrder = this.line.renderOrder = this.spot.renderOrder = 2;
    this.scene.add(this.golfer.group, this.ball, this.beads, this.ring, this.line, this.spot);
    if (this.putt) this.addHole();
    this.trace();
    this.draw(0);
  }

  private get putt(): boolean {
    return this.movement === "putt";
  }

  private addHole() {
    const cup = new THREE.Mesh(new THREE.CircleGeometry(0.075, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PAINT.cup }));
    cup.position.set(0, 0.004, HOLE);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.1, 8), new THREE.MeshLambertMaterial({ color: PAINT.pole }));
    pole.position.set(0, 0.55, HOLE);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), new THREE.MeshLambertMaterial({ color: PAINT.flag, side: THREE.DoubleSide }));
    flag.position.set(0, 0.98, HOLE - 0.17);
    flag.rotation.y = Math.PI / 2;
    this.scene.add(cup, pole, flag);
  }

  /** Veien hendene (køllehodet i putting) går, regnet ut på forhånd for bevegelsen som vises. */
  private trace() {
    const pose = (f: MotionFrame) => this.golfer.show({ putt: this.putt, ...f });
    pose(motionAt(this.movement, this.wrong, 0));
    this.headStart.copy(this.golfer.headAt);
    const length = motionLength(this.movement, this.wrong);
    const pts: { at: number; p: THREE.Vector3; d: number }[] = [];
    let d = 0;
    let moved = false;
    for (let t = 0; t < length; t += 0.01) {
      const f = motionAt(this.movement, this.wrong, t);
      if (f.cue === 2) break;
      if (f.arms === 0 && !moved) continue;
      moved = true;
      pose(f);
      const p = (this.putt ? this.golfer.tipAt : this.golfer.handsAt).clone();
      const prev = pts[pts.length - 1];
      if (prev) d += prev.p.distanceTo(p);
      pts.push({ at: t, p, d });
    }
    this.path = Array.from({ length: BEADS }, (_, i) => pts.find((q) => q.d >= (d * i) / (BEADS - 1)) ?? pts[pts.length - 1]!);
  }

  setWrong(wrong: boolean) {
    this.wrong = wrong;
    this.t = 0;
    this.trace();
    if (!this.frame) this.draw(0);
  }
  setView(v: StageView) {
    this.yawGoal = v === "side" ? 1.2 : 0;
    if (!this.frame) {
      this.yaw = this.yawGoal;
      this.draw(0);
    }
  }
  /** Fingeren snur scenen. */
  turn(radians: number) {
    this.yawGoal = this.yaw = Math.min(Math.max(this.yaw + radians, -1.4), 1.9);
    if (!this.frame) this.draw(0);
  }
  run(on: boolean) {
    if (on === this.frame > 0) return;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (!on) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const dt = Math.min((now - this.last) / 1000, 0.1);
      this.last = now;
      this.draw(dt);
    };
    this.frame = requestAnimationFrame(loop);
  }

  private draw(dt: number) {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) this.renderer.setSize(w, h, false);
    this.t += dt * (this.slow ? 0.35 : 1);
    this.yaw += (this.yawGoal - this.yaw) * Math.min(dt * 5, 1);
    const f = motionAt(this.movement, this.wrong, this.t);
    this.golfer.show({ putt: this.putt, ...f });
    this.guides(f);

    const aspect = w / h;
    this.camera.aspect = aspect;
    const target = new THREE.Vector3(this.putt ? -0.35 : -0.6, this.putt ? 0.8 : 1.02, this.putt ? -0.9 : 0);
    const need = this.putt ? { w: 3.7, h: 2 } : { w: 2.5, h: 2.35 };
    const away = Math.max(need.h, need.w / aspect) / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    this.camera.position.set(target.x + Math.cos(this.yaw) * away, target.y + 0.28 * away * 0.6, target.z + Math.sin(this.yaw) * away);
    this.camera.lookAt(target);
    this.camera.updateProjectionMatrix();
    this.ring.lookAt(this.camera.position);
    this.renderer.render(this.scene, this.camera);
    this.onFrame(f);
  }

  private guides(f: MotionFrame) {
    const head = this.golfer.headAt;
    const off = head.distanceTo(this.headStart);
    const watch = this.movement === "hoyde" || this.putt;
    // Rundt hodet: ringen står der hodet skal være, og blir rød når hodet forlater den.
    const bad = watch ? f.cue === 1 && off > 0.09 : this.wrong && f.cue > 0;
    this.guide.color.setHex(bad ? COACH.bad : COACH.good);
    this.ring.visible = watch && f.cue < 2;
    this.ring.position.copy(this.headStart).add(new THREE.Vector3(0, 0.02, 0));
    this.line.visible = this.movement === "hoyde" && f.cue < 2;
    this.line.position.set(this.headStart.x, this.headStart.y + 0.17, 0);
    // Avslutningen: sirkelen på bakken krymper mens man står stille.
    this.spot.visible = this.movement === "avslutning" && f.cue === 2 && f.hold > 0;
    this.spot.position.set(-0.98, 0.012, -0.15);
    this.spot.scale.setScalar(0.75 + 0.5 * Math.min(f.hold / 2, 1));

    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const s = this.t % motionLength(this.movement, this.wrong);
    this.path.forEach((b, i) => {
      const past = s >= b.at;
      const r = (this.putt ? 0.012 : 0.017) * (past ? 1.35 : 0.8);
      m.makeScale(r, r, r).setPosition(b.p);
      this.beads.setMatrixAt(i, m);
      this.beads.setColorAt(i, c.setHex(past ? (this.wrong ? COACH.bad : COACH.good) : COACH.path));
    });
    this.beads.instanceMatrix.needsUpdate = true;
    if (this.beads.instanceColor) this.beads.instanceColor.needsUpdate = true;

    // Ballen: i putting triller den til like bak hullet, ellers flyr den ut av bildet.
    this.ball.visible = this.putt ? f.cue < 2 || f.ball < 1 || f.arms > 0.02 : f.cue === 0 || f.ball === 0;
    this.ball.position.set(this.putt ? 0.13 * f.ball : 0, 0.03, this.putt ? (HOLE - (this.wrong ? -0.7 : 0.35)) * f.ball : 0);
  }

  dispose() {
    this.run(false);
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
