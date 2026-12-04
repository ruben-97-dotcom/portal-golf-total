import { describe, expect, it } from "vitest";
import { cartsAllowed, courseDetails, formatHoleList, summarizeCourse } from "./courseStatus";
import type { CourseConditions } from "./types";

const base: CourseConditions = {
  open: true,
  winterGreens: false,
  trolleyBan: false,
  cartBan: false,
  workOnHoles: [],
  note: null,
  updatedAt: 0,
};

describe("summarizeCourse", () => {
  it("er åpen når ingenting er satt", () => {
    expect(summarizeCourse(base)).toEqual({ level: "open", flags: [], workOnHoles: [] });
  });

  it("er åpen med begrensninger når noe er satt, i fast rekkefølge", () => {
    const s = summarizeCourse({ ...base, cartBan: true, winterGreens: true, workOnHoles: [12, 4, 4] });
    expect(s.level).toBe("restricted");
    expect(s.flags).toEqual(["winterGreens", "cartBan", "work"]);
    expect(s.workOnHoles).toEqual([4, 12]);
  });

  it("er stengt uansett hva annet som er satt", () => {
    const s = summarizeCourse({ ...base, open: false, cartBan: true, workOnHoles: [3] });
    expect(s).toEqual({ level: "closed", flags: [], workOnHoles: [] });
  });

  it("ignorerer ugyldige hullnummer", () => {
    expect(summarizeCourse({ ...base, workOnHoles: [0, -2, 1.5] }).level).toBe("open");
  });
});

describe("formatHoleList", () => {
  it("skriver lister som i norsk tekst", () => {
    expect(formatHoleList([])).toBe("");
    expect(formatHoleList([4])).toBe("4");
    expect(formatHoleList([4, 7])).toBe("4 og 7");
    expect(formatHoleList([4, 7, 12])).toBe("4, 7 og 12");
  });
});

describe("cartsAllowed", () => {
  it("nekter golfbil ved golfbilforbud eller stengt bane", () => {
    expect(cartsAllowed(base)).toBe(true);
    expect(cartsAllowed({ ...base, cartBan: true })).toBe(false);
    expect(cartsAllowed({ ...base, open: false })).toBe(false);
  });
});

describe("courseDetails", () => {
  const open = { open: true, winterGreens: false, trolleyBan: false, cartBan: false, workOnHoles: [], note: null, updatedAt: 0 };
  it("viser greener og golfbil når banen er åpen", () => {
    expect(courseDetails(open)).toEqual(["summerGreens", "cartsAllowed"]);
  });
  it("tar med begrensningene", () => {
    expect(courseDetails({ ...open, winterGreens: true, cartBan: true, trolleyBan: true, workOnHoles: [5] })).toEqual([
      "winterGreens",
      "cartBan",
      "trolleyBan",
      "work",
    ]);
  });
  it("har ingen detaljer når banen er stengt", () => {
    expect(courseDetails({ ...open, open: false, cartBan: true })).toEqual([]);
  });
});
