import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { Figure } from "@/components/game/figure";
import { Golfer } from "@/components/game/golfer";
import { FIGURES, readFigure } from "./figure";

describe("spilleren i banespillet", () => {
  it("husker et kjent valg, og velger den nøytrale ellers", () => {
    expect(FIGURES.map(readFigure)).toEqual(["woman", "man", "other"]);
    for (const v of [null, "", "x", 1]) expect(readFigure(v)).toBe("other");
  });
  it("tegner hele svingen for alle tre, med rimelig høyde og uten ugyldige punkter", () => {
    for (const id of FIGURES) {
      const g = new Golfer(new Figure(id));
      for (const putt of [false, true]) {
        g.address({ putt, wood: !putt, ground: () => 0 });
        g.swing(1, () => {});
        for (let i = 0; i < 20; i++) {
          g.update(0.12);
          const box = new THREE.Box3().setFromObject(g.group, true);
          expect(Number.isFinite(box.min.length() + box.max.length())).toBe(true);
          expect(box.min.y).toBeGreaterThan(-0.12);
          expect(box.max.y).toBeLessThan(3.2);
        }
      }
    }
  });
  it("bytter spiller uten å etterlate den gamle", () => {
    const g = new Golfer(new Figure("man"));
    const n = g.group.children.length;
    g.setBody(new Figure("woman"));
    expect(g.group.children.length).toBe(n);
  });
});
