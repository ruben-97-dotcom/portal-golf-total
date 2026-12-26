import { describe, expect, it } from "vitest";
import { addTry, judge, LIMITS, mainFault, NO_SCORE, placement, SwingWatcher, toBody, type Body, type Landmark, type Swing } from "./coach";
import { MOVEMENTS, motionAt, motionLength, type Movement } from "./movement";

/** Kropp med hendene i en vinkel om skuldrene, som sett forfra. */
const body = (t: number, a: number, o: { lift?: number; sway?: number; walk?: number; noise?: number } = {}): Body => {
  const n = (o.noise ?? 0) * Math.sin(t * 1.7);
  const w = o.walk ?? 0;
  const x = (o.sway ?? 0) + w;
  const shoulders = { x: x + n, y: 1.35 + (o.lift ?? 0) };
  return { t, leg: 0.85, head: { x: x - n, y: 1.55 + (o.lift ?? 0) + n }, shoulders, hips: { x: x * 0.6 + w * 0.4, y: 0.9 }, feet: { x: w, y: 0.05 }, hands: { x: shoulders.x + 0.6 * Math.sin(a), y: shoulders.y - 0.6 * Math.cos(a) } };
};
/** Spiller bevegelsen fra 3D-figuren for treneren. */
function play(m: Movement, wrong: boolean, fps = 30, noise = 0.004, mirror = 1): Swing[] {
  const w = new SwingWatcher(m);
  const out: Swing[] = [];
  const end = motionLength(m, wrong) * 3 * 1000;
  for (let t = 0; t < end; t += 1000 / fps) {
    const f = motionAt(m, wrong, t / 1000);
    const e = w.see(body(t, f.arms * mirror, { lift: f.lift, sway: f.sway, noise }));
    if (e?.type === "swing") out.push(e.swing);
  }
  return out;
}

describe("treneren", () => {
  it.each(MOVEMENTS)("godkjenner den riktige bevegelsen, og sier fra om feilen: %s", (m) => {
    for (const fps of [20, 30]) {
      const right = play(m, false, fps);
      expect(right.length).toBeGreaterThanOrEqual(2);
      expect(right.map((s) => judge(m, s))).toEqual(right.map(() => "good"));
      const wrong = play(m, true, fps);
      expect(wrong.length).toBeGreaterThanOrEqual(2);
      expect(wrong.map((s) => judge(m, s))).not.toContain("good");
    }
  });
  it("virker likt for venstrehendte", () => {
    expect(play("tempo", false, 30, 0.004, -1).map((s) => judge("tempo", s))).toEqual(play("tempo", false).map(() => "good"));
  });
  it("måler tiden i baksvingen omtrent riktig", () => {
    for (const s of play("tempo", false)) {
      expect(s.back).toBeGreaterThan(800);
      expect(s.back).toBeLessThan(1350);
      expect(s.down).toBeGreaterThan(300);
      expect(s.down).toBeLessThan(600);
    }
  });
  it("teller ikke vipping med køllen, gåing eller å stå stille", () => {
    const run = (at: (t: number) => Body) => {
      const w = new SwingWatcher("tempo");
      let n = 0;
      for (let t = 0; t < 12000; t += 33) if (w.see(at(t))?.type === "swing") n++;
      return n;
    };
    expect(run((t) => body(t, 0))).toBe(0);
    expect(run((t) => body(t, t % 3000 < 1000 ? 0 : 0.3 * Math.sin(t / 200)))).toBe(0);
    expect(run((t) => body(t, 0.5 * Math.sin(t / 250), { walk: t / 1500 }))).toBe(0);
  });
  it("starter på nytt når bildet forsvinner midt i en sving", () => {
    const w = new SwingWatcher("tempo");
    for (let t = 0; t < 900; t += 33) w.see(body(t, 0));
    w.see(body(950, -0.9));
    expect(w.swinging).toBe(true);
    expect(w.see(body(2500, 0.5))).toBeNull();
    expect(w.swinging).toBe(false);
  });
  it("teller forsøkene og husker det vanligste rådet", () => {
    const s = (["good", "lifted", "lifted", "dipped", "good"] as const).reduce(addTry, NO_SCORE);
    expect(s).toMatchObject({ good: 2, tries: 5 });
    expect(mainFault(s)).toBe("lifted");
    expect(mainFault(NO_SCORE)).toBeNull();
    expect(LIMITS.goal).toBeGreaterThan(0);
  });
});

describe("plasseringen foran kameraet", () => {
  const person = (top: number, bottom: number): Landmark[] =>
    Array.from({ length: 33 }, (_, i) => ({ x: 0.5, y: top + (bottom - top) * (i < 11 ? 0 : i < 13 ? 0.2 : i < 23 ? 0.5 : i < 25 ? 0.5 : i < 27 ? 0.75 : 1), visibility: 0.9 }));
  it("sier hva man skal gjøre", () => {
    expect(placement(undefined)).toBe("nobody");
    expect(placement(person(0.1, 0.9))).toBe("ok");
    expect(placement(person(0.1, 1.2))).toBe("back");
    expect(placement(person(0.5, 0.7))).toBe("closer");
  });
  it("gir samme mål nært og langt unna", () => {
    const [near, far] = [toBody(person(0.05, 0.95), 0.6, 0)!, toBody(person(0.3, 0.75), 0.6, 0)!];
    expect((near.head.y - near.feet.y) / near.leg).toBeCloseTo((far.head.y - far.feet.y) / far.leg, 5);
  });
});
