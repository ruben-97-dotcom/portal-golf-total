import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { Golfer, PlainBody } from "@/components/game/golfer";
import { Rig, type Moment } from "@/components/game/rig";
import { TEMPO } from "@/components/game/swing-data";
import { FIGURES, readFigure, type FigureId } from "./figure";

/** Skjelettet slik det står i filen. */
function skeleton(id: FigureId): Map<string, THREE.Vector3> {
  const raw = readFileSync(`public/bane3d/spiller/${id}.glb`);
  const g = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString()) as { nodes: { name: string; translation?: [number, number, number]; children?: number[] }[]; scenes: { nodes: number[] }[] };
  const found = new Map<string, THREE.Vector3>();
  const walk = (i: number, from: THREE.Vector3) => {
    const n = g.nodes[i]!;
    const at = from.clone().add(new THREE.Vector3(...(n.translation ?? [0, 0, 0])));
    found.set(n.name, at);
    n.children?.forEach((c) => walk(c, at));
  };
  walk(g.scenes[0]!.nodes[0]!, new THREE.Vector3());
  return found;
}
const still: Moment = { part: "address", k: 0, size: 1, waggle: 0, breath: 0, putt: false, wood: false, ground: () => 0 };
const CLUBS = [{}, { wood: true }, { putt: true, size: 0.4 }] as const;

describe("spilleren i banespillet", () => {
  it("husker et kjent valg, og velger den nøytrale ellers", () => {
    expect(FIGURES.map(readFigure)).toEqual(["man", "woman", "other"]);
    for (const v of [null, "", "x", 1]) expect(readFigure(v)).toBe("other");
  });

  it.each(FIGURES)("%s har køllehodet ved ballen før svingen og ved treffet, også i en bakke", (id) => {
    const rig = new Rig(skeleton(id));
    for (const club of CLUBS)
      for (const ground of [() => 0, (x: number) => x * 0.12, (_x: number, z: number) => z * 0.12]) {
        for (const [part, k] of [["address", 0], ["down", 1]] as const) {
          rig.solve({ ...still, ...club, ground, part, k });
          expect(Math.hypot(rig.club.tip.x, rig.club.tip.z)).toBeLessThan(0.1);
          expect(Math.abs(rig.club.tip.y)).toBeLessThan(0.09);
        }
      }
  });

  it.each(FIGURES)("%s holder i køllen og står på bakken hele svingen, uten hopp", (id) => {
    const rest = skeleton(id);
    const rig = new Rig(rest);
    const reach = (s: string) => rest.get(`${s}Hand`)!.distanceTo(rest.get(`${s}Finger2`)!) + 0.06;
    for (const club of CLUBS)
      for (const size of [0.45, 1]) {
        let before: THREE.Vector3 | null = null;
        for (const part of ["back", "down", "through"] as const)
          for (let i = 0; i <= 40; i++) {
            rig.solve({ ...still, ...club, ...("putt" in club ? {} : { size }), part, k: i / 40 });
            const { grip, tip } = rig.club;
            for (const s of ["L_", "R_"]) expect(rig.points.get(`${s}Hand`)!.distanceTo(grip)).toBeLessThan(reach(s) + 0.04);
            expect(rig.points.get("L_Foot")!.y).toBeCloseTo(rest.get("L_Foot")!.y, 1);
            expect(tip.y).toBeGreaterThan(-0.03);
            for (const q of rig.turns.values()) expect(q.length()).toBeCloseTo(1, 3);
            if (before) expect(before.distanceTo(grip)).toBeLessThan(0.21);
            before = grip.clone();
          }
      }
  });

  it.each(FIGURES)("%s har begge hendene rundt grepet hele svingen, venstre øverst", (id) => {
    const rig = new Rig(skeleton(id));
    for (const club of CLUBS)
      for (const part of ["address", "back", "down", "through"] as const)
        for (let k = 0; k <= 1; k += 0.1) {
          rig.solve({ ...still, ...club, part, k });
          const { grip, along } = rig.club;
          const along0 = (p: string) => rig.points.get(p)!.clone().sub(grip).dot(along);
          const away = (p: string) => rig.points.get(p)!.clone().sub(grip).cross(along).length();
          for (const s of ["L_", "R_"]) expect(away(`${s}Hand`)).toBeLessThan(0.085);
          expect(along0("R_Hand") - along0("L_Hand")).toBeGreaterThan(0.03);
          expect(along0("R_Hand") - along0("L_Hand")).toBeLessThan(0.1);
        }
  });

  it.each(FIGURES)("%s svinger som en proff: vridning på toppen, åpne hofter i treffet, og magen mot målet til slutt", (id) => {
    const rig = new Rig(skeleton(id));
    const arm = (s: string) => {
      const [a, b, c] = ["UpperArm", "Forearm", "Hand"].map((n) => rig.points.get(s + n)!);
      return a!.distanceTo(c!) / (a!.distanceTo(b!) + b!.distanceTo(c!));
    };
    // Grader bort fra målet er pluss, mot målet er minus.
    const yaw = (n: string) => {
      const d = rig.points.get(`L_${n}`)!.clone().sub(rig.points.get(`R_${n}`)!);
      return (Math.atan2(d.x, -d.z) * 180) / Math.PI;
    };
    for (const wood of [false, true]) {
      const at = (part: Moment["part"], k: number) => rig.solve({ ...still, wood, part, k });
      at("address", 0);
      const [hip, heel] = [rig.root.z, rig.points.get("R_Foot")!.y];
      at("back", 1);
      expect(yaw("UpperArm")).toBeGreaterThan(80);
      expect(yaw("UpperArm")).toBeLessThan(105);
      expect(yaw("Thigh")).toBeGreaterThan(35);
      expect(yaw("Thigh")).toBeLessThan(50);
      expect(arm("L_")).toBeGreaterThan(0.97);
      expect(rig.club.along.z).toBeLessThan(-0.9);
      expect(Math.abs(rig.root.z - hip)).toBeLessThan(0.05);
      at("down", 1);
      expect(yaw("Thigh")).toBeLessThan(-30);
      expect(yaw("UpperArm")).toBeGreaterThan(yaw("Thigh"));
      expect(arm("L_")).toBeGreaterThan(0.9);
      expect(rig.points.get("Head")!.z).toBeGreaterThan(0.03);
      expect(rig.root.z).toBeLessThan(hip - 0.05);
      expect(rig.club.grip.z).toBeLessThan(rig.club.tip.z);
      at("through", 1);
      expect(yaw("Thigh")).toBeLessThan(-85);
      expect(yaw("UpperArm")).toBeLessThan(-85);
      expect(rig.points.get("R_Foot")!.y).toBeGreaterThan(heel + 0.05);
      expect(rig.club.grip.y).toBeGreaterThan(rig.points.get("L_UpperArm")!.y);
    }
    expect(TEMPO.back / TEMPO.down).toBeGreaterThan(2.7);
    expect(TEMPO.back / TEMPO.down).toBeLessThan(3.3);
  });

  it("treffer ballen én gang per slag, og kan bytte spiller underveis", () => {
    const g = new Golfer();
    g.group.visible = true;
    const n = g.group.children.length;
    for (const putt of [false, true]) {
      let hits = 0;
      g.address({ putt, wood: false, ground: () => 0 });
      g.swing(1, () => hits++);
      for (let i = 0; i < 20; i++) {
        if (i === 5) g.setBody(new PlainBody());
        g.update(0.12);
        const box = new THREE.Box3().setFromObject(g.group, true);
        expect(Number.isFinite(box.min.length() + box.max.length())).toBe(true);
      }
      expect(hits).toBe(1);
    }
    expect(g.group.children.length).toBe(n);
  });
});
