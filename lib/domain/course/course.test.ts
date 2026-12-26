import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { cartBlocked, cartStart, driveCart } from "./cart";
import { CALM, conditionsNow, windFor, withSymbol, withTemperature, type Conditions } from "./conditions";
import { alongLine, bearing, centroid, distance, move, pinPosition, readCourse, type Point } from "./course";
import { aimOffset, greenGrid } from "./green";
import { canHitFrom, realPin, toCourse } from "./place";
import { holeFacts, planHole, startingChip, startingPutt, suggest, suggestPutt } from "./plan";
import { afterShot, parseRound, scoreName, startHole, totalScore } from "./round";
import { gameBag, playPutt, playShot, spreadFor, type ShotInput } from "./shot";

const raw = inflateSync(readFileSync("public/bane3d/haugaland/bane.bin"));
const course = readCourse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const holes = course.head.holes;
const clubs = gameBag({});
const still: Conditions = { symbol: "sun", wind: 0, windFrom: 0, temperature: 20 };
/** Fast rekke av tilfeldige tall, så testene er like hver gang. */
const seeded = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const club = (id: string, list = clubs) => list.find((c) => c.id === id)!;
const hole3 = course.hole(3);
const shot = (o: Partial<ShotInput>) => playShot(course, { from: hole3.line[0]!, dir: bearing(hole3.line[0]!, hole3.line[1]!), club: club("7i"), power: 1, conditions: still, trees: false, ...o });

describe("fra kartet til banen (slagsimulatoren)", () => {
  const ORIGIN = { lat: 59.55969976, lng: 5.37190056 };
  const toMap = ([x, z]: Point) => ({ lng: ORIGIN.lng + x / (1e5 * 0.56534), lat: ORIGIN.lat - z / (1e5 * 1.1132) });
  const h = course.hole(1);
  const pin = pinPosition(course, h);
  it("treffer det samme stedet i modellen, og sier nei til baner den ikke kjenner", () => {
    const tee = toCourse("haugaland", toMap(h.tee[0]!))!;
    expect(distance(tee, h.tee[0]!)).toBeLessThan(0.1);
    expect(toCourse("ukjent", ORIGIN)).toBeNull();
  });
  it("man slår fra der man står på hullet, men ikke fra greenen, et annet hull eller utenfor banen", () => {
    expect(canHitFrom(course, h, pin, h.tee[0]!)).toBe(true);
    const far = holes.map((x) => x.tee[0]!).find((p) => alongLine(h.line, p).off > 150)!;
    expect(canHitFrom(course, h, pin, pin)).toBe(false);
    expect(canHitFrom(course, h, pin, far)).toBe(false);
    expect(canHitFrom(course, h, pin, [99_999, 0])).toBe(false);
  });
  it("bruker flagget fra klubben bare når det står på greenen", () => {
    const flag = centroid(h.green);
    expect(distance(realPin("haugaland", course, h, toMap(flag))!, flag)).toBeLessThan(0.1);
    expect(realPin("haugaland", course, h, toMap(h.tee[0]!))).toBeNull();
    expect(realPin("haugaland", course, h, toMap(centroid(course.hole(9).green)))).toBeNull();
    expect(realPin("haugaland", course, h, null)).toBeNull();
  });
});

describe("banen", () => {
  it("har 18 hull, par 72 stemmer, og greenen og utslagene ligger der de skal", () => {
    expect(holes).toHaveLength(18);
    for (const h of holes) {
      const c = centroid(h.green);
      expect(course.surfaceAt(c[0], c[1]), `green ${h.n}`).toBe("green");
      expect(course.surfaceAt(...(pinPosition(course, h) as [number, number]))).toBe("green");
      for (const t of h.tee) expect(course.surfaceAt(t[0], t[1]), `tee ${h.n}`).toBe("tee");
      expect(Math.abs(alongLine(h.line, h.tee[0]!).left - h.length[0]!)).toBeLessThan(25);
    }
  });
  it("retninger: nord er 0 og øst er en kvart sirkel", () => {
    expect(bearing([0, 0], [0, -10])).toBeCloseTo(0);
    expect(bearing([0, 0], [10, 0])).toBeCloseTo(Math.PI / 2);
    expect(move([0, 0], Math.PI / 2, 10)[0]).toBeCloseTo(10);
  });
});

describe("været", () => {
  it("tar imot været fra Yr, og holder snø og regn i takt med temperaturen", () => {
    const w = conditionsNow({ time: 0, temperature: 4, windSpeed: 7, windFrom: "SV", precipitationMm: 0, symbol: "cloud" });
    expect(w).toEqual({ symbol: "cloud", wind: 7, windFrom: 225, temperature: 4 });
    expect(withSymbol(w, "snow").temperature).toBe(0);
    expect(withTemperature(withSymbol(w, "snow"), 12).symbol).toBe("rain");
  });
  it("vind fra sør er medvind når man slår mot nord", () => {
    expect(windFor({ ...CALM, wind: 5, windFrom: 180 }, 0).tail).toBeCloseTo(5);
    expect(windFor({ ...CALM, wind: 5, windFrom: 270 }, 0).right).toBeCloseTo(5);
  });
});

describe("slagene", () => {
  it("køllene går så langt som spilleren har lagt inn, og resten av sekken følger etter", () => {
    const mine = gameBag({ D: { carry: 230, total: 250 }, "7i": { carry: 150, speed: 53, launch: 17, spin: 6600 } });
    expect(club("D", mine)).toMatchObject({ carry: 230, own: true });
    expect(club("7i", mine).speed).toBe(53);
    expect(club("8i", mine).own).toBe(false);
    expect(club("8i", mine).carry).toBeGreaterThan(130);
    for (const c of [...mine, ...clubs]) {
      const flat = { ...course, inside: () => true, heightAt: () => 0, slopeAt: () => [0, 0], surfaceAt: () => "fairway", treesNear: () => [] } as unknown as typeof course;
      const r = playShot(flat, { from: [0, 0], dir: 0, club: { ...c, id: "7i" }, power: 1, conditions: still });
      expect(Math.abs(r.carry - c.carry), c.id).toBeLessThan(2.5);
      if (c.id === "D" && c.own) expect(Math.abs(distance([0, 0], r.rest) - 250)).toBeLessThan(3);
      else expect(distance([0, 0], r.rest) - r.carry, c.id).toBeGreaterThanOrEqual(-0.5);
    }
  });
  it("motvind og kulde gjør slaget kortere, medvind lengre, og sidevind skyver", () => {
    const dir = bearing(hole3.line[0]!, hole3.line[1]!);
    const deg = (dir * 180) / Math.PI;
    const calm = shot({}).carry;
    expect(shot({ conditions: { ...still, wind: 8, windFrom: deg } }).carry).toBeLessThan(calm - 8);
    expect(shot({ conditions: { ...still, wind: 8, windFrom: deg + 180 } }).carry).toBeGreaterThan(calm + 4);
    expect(shot({ conditions: { ...still, temperature: 0 } }).carry).toBeLessThan(calm - 1);
    const pushed = shot({ conditions: { ...still, wind: 8, windFrom: deg - 90 } }).landing;
    expect(Math.sin(bearing(hole3.line[0]!, pushed) - dir)).toBeGreaterThan(0.03);
  });
  it("halv sving går omtrent halvveis", () => {
    const r = shot({ power: 0.5 }).carry / shot({}).carry;
    expect(r).toBeGreaterThan(0.4);
    expect(r).toBeLessThan(0.62);
  });
  it("tilfeldige slag sprer seg rundt snittet", () => {
    const random = seeded(1);
    const s = Array.from({ length: 200 }, () => shot({ random }).carry);
    const mean = s.reduce((a, b) => a + b, 0) / s.length;
    expect(Math.abs(mean - shot({}).carry)).toBeLessThan(5);
    expect(Math.max(...s) - Math.min(...s)).toBeGreaterThan(15);
    expect(spreadFor("D", "rough").angle).toBeGreaterThan(spreadFor("D", "tee").angle);
  });
});

describe("runden", () => {
  it("vann gir straffeslag og et tørt sted å droppe", () => {
    // Fra et utslag rett mot det nærmeste vannet innenfor rekkevidde.
    const from = hole3.line[0]!;
    let wet = null;
    for (const h of holes) for (let a = 0; a < 360 && !wet; a += 6) for (const c of clubs) {
      const r = playShot(course, { from: h.tee[0]!, dir: (a * Math.PI) / 180, club: c, power: 1, conditions: still, trees: false });
      if (r.end === "water") wet = { h, r };
    }
    expect(wet).not.toBeNull();
    const s = startHole(course, wet!.h, 0);
    const { state, event } = afterShot(course, s, wet!.r);
    expect(event).toBe("water");
    expect(state.strokes).toBe(2);
    expect(course.surfaceAt(state.ball[0], state.ball[1])).not.toBe("water");
    expect(from).toBeDefined();
  });
  it("korte putter kan gå i hullet", () => {
    let holed = 0;
    for (const h of holes) {
      const pin = pinPosition(course, h);
      for (let a = 0; a < 6; a++) {
        const from = move(pin, a, 1.2);
        if (playPutt(course, { from, dir: bearing(from, pin), length: 1.7, cup: pin, conditions: still }).end === "holed") holed++;
      }
    }
    expect(holed / (18 * 6)).toBeGreaterThan(0.7);
  });
  it("forslaget til putt går i fra seks meter på de fleste greenene", () => {
    let holed = 0;
    for (const h of holes) {
      const pin = pinPosition(course, h);
      const from = [0, 1, 2, 3, 4, 5, 6, 7].map((a) => move(pin, a * 0.785, 5)).find((p) => course.surfaceAt(p[0], p[1]) === "green") ?? move(pin, 1, 2);
      if (playPutt(course, { from, ...suggestPutt(course, from, pin, still), cup: pin, conditions: still }).end === "holed") holed++;
    }
    expect(holed).toBeGreaterThanOrEqual(14);
  });
  it("putting: rett på hullet holder på korte putter, men ikke på lange. Leser man greenen, går mye mer i", () => {
    const rate = (m: number, read: boolean) => {
      let n = 0;
      let holed = 0;
      for (const h of holes) {
        const pin = pinPosition(course, h);
        for (let a = 0; a < 8; a++) {
          const from = move(pin, a * 0.785, m);
          if (course.surfaceAt(from[0], from[1]) !== "green") continue;
          const aim = read ? suggestPutt(course, from, pin, still) : startingPutt(course, from, pin);
          const random = seeded(a + h.n * 31 + m * 7);
          for (let k = 0; k < 6; k++, n++) if (playPutt(course, { from, ...aim, cup: pin, conditions: still, random }).end === "holed") holed++;
        }
      }
      return holed / n;
    };
    expect(rate(1.2, false)).toBeGreaterThan(0.75);
    expect(rate(3, false)).toBeLessThan(0.5);
    expect(rate(6, false)).toBeLessThan(0.25);
    expect(rate(3, true)).toBeGreaterThan(rate(3, false) + 0.2);
    expect(rate(6, true)).toBeGreaterThan(rate(6, false) + 0.2);
    expect(rate(6, true)).toBeLessThan(0.75);
  });
  it("farten som er satt opp, stopper i nærheten av hullet", () => {
    for (const h of holes) {
      const pin = pinPosition(course, h);
      const from = [0, 1, 2, 3, 4, 5, 6, 7].map((a) => move(pin, a * 0.785, 6)).find((p) => course.surfaceAt(p[0], p[1]) === "green");
      if (!from) continue;
      const r = playPutt(course, { from, ...startingPutt(course, from, pin), cup: pin, conditions: still });
      expect(distance(r.rest, pin), `hull ${h.n}`).toBeLessThan(3.2);
    }
  });
  it("chip: siktes rett på flagget, og lengden er omtrent riktig", () => {
    for (const h of holes) {
      const pin = pinPosition(course, h);
      const from = move(pin, bearing(pin, h.line[0]!), 28);
      const c = startingChip(course, h, from, pin, clubs, still);
      expect(aimOffset(from, pin, c.dir)).toBeCloseTo(0);
      expect(c.power * 20).toBeCloseTo(Math.round(c.power * 20));
    }
  });
  it("rutenettet dekker greenen, og strekene går alltid nedover slik ballen ruller", () => {
    for (const h of holes) {
      const pin = pinPosition(course, h);
      const lines = greenGrid(course, h, move(pin, 1, 5), pin);
      expect(lines.length).toBeGreaterThan(150);
      for (const l of lines) {
        const [x, z] = course.slopeAt((l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2);
        expect(x * (l.b[0] - l.a[0]) + z * (l.b[1] - l.a[1])).toBeLessThanOrEqual(1e-9);
        expect(l.fall).toBeLessThanOrEqual(l.steep + 1e-9);
        expect(course.surfaceAt(l.a[0], l.a[1])).toBe("green");
      }
    }
  });
  it("hvor man sikter, i meter ved hullet", () => {
    expect(aimOffset([0, 0], [0, -4], 0.1)).toBeCloseTo(0.4, 1);
    expect(aimOffset([0, 0], [0, -4], -0.1)).toBeCloseTo(-0.4, 1);
  });
  it("scorekortet og lagret runde", () => {
    expect(totalScore(holes, { 1: 5, 2: 3 })).toEqual({ strokes: 8, toPar: 1, played: 2 });
    expect(scoreName(3, 4)).toBe("birdie");
    expect(scoreName(1, 3)).toBe("ace");
    expect(parseRound({ tee: 1, hole: 3, scores: { 1: 5, 2: 99, x: 2 } }, 18, 4)).toEqual({ tee: 1, hole: 3, scores: { 1: 5 } });
    expect(parseRound({ tee: 9, hole: 3, scores: { 1: 5 } }, 18, 4)).toBeNull();
  });
});

describe("forslaget", () => {
  it("kommer til greenen på alle hull uten å gå i vannet, på et rimelig antall slag", () => {
    for (const h of holes) {
      const s = startHole(course, h, 1);
      const steps = [...planHole(course, h, s.tee, s.pin, clubs, CALM)];
      const last = steps[steps.length - 1]!;
      expect(last.surface, `hull ${h.n}: ${steps.map((x) => `${x.club} ${Math.round(x.meters)} m ${x.surface}`).join(", ")}`).toBe("green");
      expect(steps.length, `hull ${h.n}`).toBeLessThanOrEqual(h.par);
      for (const x of steps) expect(x.result.end).toBe("stopped");
    }
  }, 60_000);
  it("bruker aldri driver fra fairway", () => {
    const p: Point = move(hole3.line[1]!, 0, 0);
    expect(suggest(course, hole3, p, pinPosition(course, hole3), clubs, CALM).club).not.toBe("D");
  });
  it("vet om hullet svinger, og hva som ligger langs det", () => {
    const f = holeFacts(course, course.hole(1), course.hole(1).tee[1]!);
    expect(Math.abs(f.meters - 244)).toBeLessThan(15);
    const all = holes.flatMap((h) => holeFacts(course, h, h.tee[1]!).hazards);
    expect(all.some((h) => h.kind === "water")).toBe(true);
    expect(all.some((h) => h.kind === "bunker")).toBe(true);
  });
});

describe("golfbilen", () => {
  it("starter fritt ved alle utslag, kjører, og stopper aldri i vannet", () => {
    const random = seeded(3);
    for (const h of holes) {
      let s = cartStart(course, h, h.tee[1]!);
      expect(cartBlocked(course, s.x, s.z), `hull ${h.n}`).toBeNull();
      const from: Point = [s.x, s.z];
      let far = 0;
      let steer = 0;
      for (let i = 0; i < 1500; i++) {
        if (i % 60 === 0) steer = random() * 1.4 - 0.7;
        s = driveCart(course, s, { gas: i % 400 > 340 ? -1 : 1, steer }, 1 / 30).state;
        far = Math.max(far, distance(from, [s.x, s.z]));
        expect(course.surfaceAt(s.x, s.z)).not.toBe("water");
      }
      expect(far, `hull ${h.n}`).toBeGreaterThan(8);
    }
  });
  it("står stille uten gass", () => {
    const s = cartStart(course, course.hole(1), course.hole(1).tee[1]!);
    expect(driveCart(course, s, { gas: 0, steer: 0 }, 1).state).toMatchObject({ x: s.x, z: s.z, speed: 0 });
  });
});
