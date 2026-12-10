import { describe, expect, it } from "vitest";
import { nextCourses, seasonStart } from "./courses";

const weekend = { sessions: 2, spacingDays: 1, weekday: 6, startMin: 600, durMin: 120 };
const mondays = { sessions: 3, spacingDays: 7, weekday: 1, startMin: 1080, durMin: 120 };

describe("VTG-kurs", () => {
  it("sesongen starter 1. april; i sesongen fra i morgen", () => {
    expect(seasonStart(new Date(2026, 11, 10))).toEqual(new Date(2027, 3, 1));
    expect(seasonStart(new Date(2027, 1, 3))).toEqual(new Date(2027, 3, 1));
    expect(seasonStart(new Date(2027, 4, 10))).toEqual(new Date(2027, 4, 11));
  });

  it("helgekurs: lørdag og søndag annenhver uke fra første lørdag i april", () => {
    const c = nextCourses(new Date(2026, 11, 10), weekend, 3);
    expect(c[0]).toEqual([new Date(2027, 3, 3, 10), new Date(2027, 3, 4, 10)]);
    expect(c[1]![0]).toEqual(new Date(2027, 3, 17, 10));
    expect(c.every((k) => k[0]!.getDay() === 6 && k[1]!.getDay() === 0)).toBe(true);
  });

  it("tre mandager på rad, og alle samlingene ligger i sesongen", () => {
    const c = nextCourses(new Date(2027, 7, 20), mondays, 4);
    for (const k of c) {
      expect(k).toHaveLength(3);
      expect(k.every((s) => s.getDay() === 1 && s.getHours() === 18)).toBe(true);
      expect(k[2]!.getMonth() <= 8 || k[0]!.getFullYear() === 2028).toBe(true);
    }
    expect(c[c.length - 1]![0]!.getFullYear()).toBe(2028);
  });
});
