import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CLUBS } from "@/config/clubs";
import { NORWAY_COURSES } from "@/config/norway/courses";
import { MAP_HEIGHT, MAP_WIDTH } from "@/config/norway/outline";
import { addPlayed, clampView, courseAt, groupCourses, markSeen, placeNames, MIN_WIDTH_KM, parsePlayed, progress, REGIONS, removePlayed, scratchRadius, scratchStrokes, searchCourses, viewOf, wholeMap, zoomAt } from "./courseMap";

const size = { width: MAP_WIDTH, height: MAP_HEIGHT, aspect: 1.2 };
const by = (id: string) => NORWAY_COURSES.find((c) => c.id === id)!;

describe("banene i Norge", () => {
  it("har unike id-er og navn, og ligger på kartet", () => {
    expect(NORWAY_COURSES.length).toBeGreaterThan(150);
    expect(new Set(NORWAY_COURSES.map((c) => c.id)).size).toBe(NORWAY_COURSES.length);
    expect(new Set(NORWAY_COURSES.map((c) => c.name)).size).toBe(NORWAY_COURSES.length);
    for (const c of NORWAY_COURSES) {
      expect(REGIONS, c.name).toContain(c.region);
      expect(c.x > 0 && c.x < MAP_WIDTH && c.y > 0 && c.y < MAP_HEIGHT, c.name).toBe(true);
    }
  });
  it("ligger riktig i forhold til hverandre", () => {
    const km = (a: string, b: string) => Math.hypot(by(a).x - by(b).x, by(a).y - by(b).y);
    expect(km("sola-golfklubb", "stavanger-golfklubb")).toBeCloseTo(7.7, 0);
    expect(by("tromso-golfklubb").y).toBeLessThan(by("trondheim-golfklubb").y);
    expect(by("oslo-golfklubb-bogstad").x).toBeGreaterThan(by("bergen-golfklubb").x);
  });
  it("hver klubb i appen har en bane på kartet", () => {
    for (const c of CLUBS) expect(by(c.courseId), c.name).toBeDefined();
  });
});

describe("spilte baner", () => {
  it("den første gangen gjelder, og den kan tas bort", () => {
    const one = addPlayed([], { id: "a", at: 1, auto: true, fresh: true });
    expect(addPlayed(one, { id: "a", at: 9, auto: false })).toBe(one);
    expect(markSeen(one)).toEqual([{ id: "a", at: 1, auto: true }]);
    expect(removePlayed(one, "a")).toEqual([]);
  });
  it("leser bare det vi kjenner", () => {
    expect(parsePlayed("x")).toEqual([]);
    expect(parsePlayed([null, { id: 1 }, { id: "a", at: 1, lat: 59.1, konto: "x" }, { id: "a", at: 2 }])).toEqual([{ id: "a", at: 1, auto: false }]);
  });
  it("teller per landsdel", () => {
    const p = progress(NORWAY_COURSES, [{ id: "sola-golfklubb", at: 1, auto: false }, { id: "finnes-ikke", at: 1, auto: false }]);
    expect(p.played).toBe(1);
    expect(p.regions.find((r) => r.region === "Vestlandet")!.played).toBe(1);
    expect(p.regions.reduce((a, r) => a + r.total, 0)).toBe(p.total);
  });
  it("søker på flere ord", () => {
    expect(searchCourses(NORWAY_COURSES, "  ")).toEqual([]);
    expect(searchCourses(NORWAY_COURSES, "OSLO bog").map((c) => c.id)).toEqual(["oslo-golfklubb-bogstad"]);
  });
});

describe("kartet på skjermen", () => {
  it("holder seg innenfor kartet", () => {
    const all = wholeMap(size);
    expect(all.w * size.aspect).toBeGreaterThanOrEqual(MAP_HEIGHT - 0.01);
    // Nær kan man dra litt forbi kanten. Med hele Norge i bildet ligger det midt på.
    const near = clampView({ x: -5000, y: 9999, w: 300 }, size);
    expect(near.x).toBeCloseTo(-105);
    expect(near.y).toBeCloseTo(MAP_HEIGHT - 360 + 126);
    const tall = { ...size, aspect: 2.16 };
    expect(clampView({ x: -500, y: 500, w: 9999 }, tall)).toEqual(wholeMap(tall));
    expect(clampView({ x: 0, y: 0, w: 1 }, size).w).toBe(MIN_WIDTH_KM);
  });
  it("punktet man zoomer på, blir stående", () => {
    const v = { x: 100, y: 800, w: 400 };
    const z = zoomAt(v, 2, 200, 1000, size);
    expect((200 - z.x) / z.w).toBeCloseTo((200 - v.x) / v.w);
  });
  it("viser en landsdel og finner banen man trykker på", () => {
    const list = NORWAY_COURSES.filter((c) => c.region === "Sørlandet");
    const v = viewOf(list, size);
    for (const c of list) expect(c.x >= v.x && c.x <= v.x + v.w && c.y >= v.y && c.y <= v.y + v.w * size.aspect, c.name).toBe(true);
    const sola = by("sola-golfklubb");
    expect(courseAt(NORWAY_COURSES, sola.x + 0.2, sola.y, 5)?.id).toBe("sola-golfklubb");
    expect(courseAt(NORWAY_COURSES, 0, 0, 5)).toBeNull();
  });
  it("viser et helt område mellom feltene øverst og nederst", () => {
    const phone = { ...size, aspect: 2.16 };
    const west = NORWAY_COURSES.filter((c) => c.region === "Vestlandet");
    const v = viewOf(west, phone, { top: 0.2, bottom: 0.22 });
    for (const c of west) {
      expect((c.y - v.y) / (v.w * phone.aspect)).toBeGreaterThan(0.2);
      expect((c.y - v.y) / (v.w * phone.aspect)).toBeLessThan(0.78);
    }
  });
  it("samler baner som ligger for tett til å trykkes på, og mister ingen", () => {
    for (const radius of [0, 5, 40, 200]) {
      const all = groupCourses(NORWAY_COURSES, radius).flatMap((m) => m.courses.map((c) => c.id));
      expect(all.length).toBe(NORWAY_COURSES.length);
      expect(new Set(all).size).toBe(all.length);
      // Ingen merker ligger så tett at man ikke treffer det man vil.
      const m = groupCourses(NORWAY_COURSES, radius);
      m.forEach((a, i) => m.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(radius * 0.9)));
    }
    expect(groupCourses(NORWAY_COURSES, 0)).toHaveLength(NORWAY_COURSES.length);
    expect(groupCourses(NORWAY_COURSES, 40).length).toBeLessThan(80);
  });
  it("viser bare navn det er plass til", () => {
    const [a, b, c] = ["sola-golfklubb", "solastranden-golfklubb", "alta-golfklubb"].map(by);
    expect(placeNames([a!, b!, c!], (n) => ({ x: n.x, y: n.y, w: 40, h: 10 }))).toEqual([a, c]);
  });
  it("strøkene er de samme hver gang", () => {
    const c = by("sola-golfklubb");
    expect(scratchStrokes(c, 20)).toEqual(scratchStrokes(c, 20));
    for (const p of scratchStrokes(c, 20)) expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeLessThan(35);
    expect(scratchRadius(0.1)).toBe(3);
    expect(scratchRadius(100)).toBe(60);
  });
});

describe("kartet kjenner bare banene", () => {
  it("vet ikke hvem man er, hvor man er eller hvilken runde det er, og sender ingenting", () => {
    for (const f of ["lib/domain/courseMap.ts", "lib/hooks/usePlayedCourses.ts", "components/live/CourseMapPage.tsx", "components/live/NorwayMap.tsx"]) {
      const code = readFileSync(join(process.cwd(), f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(code, f).not.toMatch(/account|useAuth|profile\b|contact|roundKey|useSharing|geolocation|latitude|usePosition|fetch\(|portal\./i);
    }
  });
});
