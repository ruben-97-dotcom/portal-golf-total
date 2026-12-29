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
const player = (id: FigureId) => (id === "woman" ? "woman" : "man");
const still: Moment = { part: "address", k: 0, size: 1, waggle: 0, breath: 0, putt: false, club: "short", ground: () => 0 };
const SWINGS = ["driver", "wood", "long", "short", "wedge"] as const;
const CLUBS = [...SWINGS.map((club) => ({ club })), { putt: true, size: 0.4 }] as const;

describe("spilleren i banespillet", () => {
  it("husker et kjent valg, og velger den nøytrale ellers", () => {
    expect(FIGURES.map(readFigure)).toEqual(["man", "woman", "other"]);
    for (const v of [null, "", "x", 1]) expect(readFigure(v)).toBe("other");
  });

  it.each(FIGURES)("%s har køllehodet ved ballen før svingen og ved treffet, også i en bakke", (id) => {
    const rig = new Rig(skeleton(id), player(id));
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
    const rig = new Rig(rest, player(id));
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
    const rig = new Rig(skeleton(id), player(id));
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
    const rig = new Rig(skeleton(id), player(id));
    const arm = (s: string) => {
      const [a, b, c] = ["UpperArm", "Forearm", "Hand"].map((n) => rig.points.get(s + n)!);
      return a!.distanceTo(c!) / (a!.distanceTo(b!) + b!.distanceTo(c!));
    };
    // Grader bort fra målet er pluss, mot målet er minus.
    const yaw = (n: string) => {
      const d = rig.points.get(`L_${n}`)!.clone().sub(rig.points.get(`R_${n}`)!);
      return (Math.atan2(d.x, -d.z) * 180) / Math.PI;
    };
    for (const club of ["driver", "wood", "long"] as const) {
      const at = (part: Moment["part"], k: number) => rig.solve({ ...still, club, part, k });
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

  it.each(FIGURES)("%s svinger hver kølle på sin måte", (id) => {
    const rig = new Rig(skeleton(id), player(id));
    const z = (n: string) => rig.points.get(n)!.z;
    const look = (club: (typeof SWINGS)[number]) => {
      const at = (part: Moment["part"], k: number) => rig.solve({ ...still, club, part, k });
      at("address", 0);
      const feet = [z("R_Foot") - z("L_Foot"), (z("R_Foot") + z("L_Foot")) / 2] as const;
      const away = -rig.root.x;
      at("back", 1);
      const [l, r] = [rig.points.get("L_UpperArm")!, rig.points.get("R_UpperArm")!];
      const top = { turn: Math.atan2(l.x - r.x, r.z - l.z), hands: rig.club.grip.y, shaft: rig.club.along.y };
      // Hvor bratt køllehodet kommer inn mot ballen og går videre: pluss er oppover.
      const tip = (part: Moment["part"], k: number) => (at(part, k), rig.club.tip.clone());
      const [before, hit, after] = [tip("down", 0.984), tip("down", 1), tip("through", 0.004)];
      const attack = (Math.atan2(hit.y - before.y, before.z - hit.z) + Math.atan2(after.y - hit.y, hit.z - after.z)) * 28.65;
      at("down", 1);
      const lean = rig.club.tip.z - rig.club.grip.z;
      at("through", 1);
      const [l2, r2] = [rig.points.get("L_UpperArm")!, rig.points.get("R_UpperArm")!];
      return { wide: feet[0], behind: feet[1], away, ...top, attack, lean, end: Math.abs(Math.atan2(l2.x - r2.x, r2.z - l2.z)) };
    };
    const all = SWINGS.map(look);
    // Fra driver til wedge: smalere, nærmere, ballen lenger bak, mindre vridning, kortere sving og mer ned på ballen.
    for (const [i, b] of all.entries()) {
      const a = all[i - 1];
      if (!a) continue;
      for (const k of ["wide", "behind", "away", "turn", "attack"] as const) expect(b[k], `${k} ${SWINGS[i]}`).toBeLessThan(a[k]);
      expect(b.lean, `lean ${SWINGS[i]}`).toBeGreaterThan(a.lean);
    }
    type Look = ReturnType<typeof look>;
    const [driver, , , short, wedge] = all as [Look, Look, Look, Look, Look];
    expect(driver.attack).toBeGreaterThan(1);
    expect(driver.attack).toBeLessThan(7);
    expect(short.attack).toBeLessThan(-2);
    expect(wedge.attack).toBeLessThan(-4);
    expect(wedge.attack).toBeGreaterThan(-10);
    expect(wedge.hands).toBeLessThan(driver.hands - 0.1);
    expect(wedge.end).toBeLessThan(driver.end);
  });

  it.each(FIGURES)("%s bøyer aldri håndleddene lenger enn et ekte håndledd går, med noen kølle", (id) => {
    const rest = skeleton(id);
    const rig = new Rig(rest, player(id));
    /** Hvor langt hånden er bøyd bakover (minus er innover), og mot tommelen (minus er mot lillefingeren), i grader. */
    const wrist = (s: "L_" | "R_") => {
      const p = (n: string) => rest.get(s + n)!;
      const finger = p("Finger2").clone().sub(p("Hand")).normalize();
      const index = p("Finger1").clone().sub(p("Finger4"));
      index.addScaledVector(finger, -index.dot(finger)).normalize();
      const palm = finger.clone().cross(index).multiplyScalar(s === "L_" ? 1 : -1);
      const arm = rig.points.get(`${s}Hand`)!.clone().sub(rig.points.get(`${s}Forearm`)!).normalize().applyQuaternion(rig.turns.get(`${s}Hand`)!.clone().invert());
      return { back: Math.asin(arm.dot(palm)) * 57.3, side: Math.atan2(-arm.dot(index), arm.dot(finger)) * 57.3 };
    };
    for (const club of CLUBS)
      for (const part of ["address", "back", "down", "through"] as const)
        for (let i = 0; i <= 20; i++) {
          rig.solve({ ...still, ...club, part, k: i / 20 });
          const [l, r] = [wrist("L_"), wrist("R_")];
          const at = `${JSON.stringify(club)} ${part} ${i / 20}`;
          for (const [name, v, from, to] of [["venstre bak", l.back, -20, 35], ["venstre side", l.side, -43, 40], ["høyre bak", r.back, -15, 68], ["høyre side", r.side, -55, 55]] as const) {
            expect(v, `${name} ${at}`).toBeGreaterThan(from);
            expect(v, `${name} ${at}`).toBeLessThan(to);
          }
          // På toppen er venstre håndledd flatt, som hos de beste.
          if (part === "back" && i === 20 && !("putt" in club)) expect(Math.abs(l.back), at).toBeLessThan(6);
        }
  });

  it.each(FIGURES)("%s snur aldri en hånd brått fra ett bilde til det neste", (id) => {
    const rig = new Rig(skeleton(id), player(id));
    for (const club of CLUBS) {
      let before: THREE.Quaternion[] | null = null;
      for (const part of ["back", "down", "through"] as const) {
        const n = Math.round(TEMPO[part] * 60);
        for (let i = 0; i <= n; i++) {
          rig.solve({ ...still, ...club, part, k: i / n });
          const now = ["L_Hand", "R_Hand"].map((b) => rig.turns.get(b)!.clone());
          before?.forEach((q, j) => expect((q.angleTo(now[j]!) * 180) / Math.PI, `${JSON.stringify(club)} ${part} ${i / n}`).toBeLessThan(75));
          before = now;
        }
      }
    }
  });

  it("treffer ballen én gang per slag, og kan bytte spiller underveis", () => {
    const g = new Golfer();
    g.group.visible = true;
    const n = g.group.children.length;
    for (const putt of [false, true]) {
      let hits = 0;
      g.address({ putt, club: "short", ground: () => 0 });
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
