import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { Golfer, PlainBody } from "@/components/game/golfer";
import { Rig, type Moment } from "@/components/game/rig";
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
    expect(FIGURES.map(readFigure)).toEqual(["woman", "man", "other"]);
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
            if (before) expect(before.distanceTo(grip)).toBeLessThan(0.14);
            before = grip.clone();
          }
      }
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
