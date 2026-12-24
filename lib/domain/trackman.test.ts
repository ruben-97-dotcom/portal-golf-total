import { describe, expect, it } from "vitest";
import { fromMs, isFull, newest, parseBag, parseTrackman, readDraft } from "./trackman";

describe("TrackMan-tallene", () => {
  it("leser det som er skrevet, med komma og valgt enhet", () => {
    expect(readDraft({ carry: "150,5", total: " 158 ", side: "−4", speed: "120", launch: "16.3", spin: "7000" }, "mph")).toEqual({ numbers: { carry: 150.5, total: 158, side: -4, speed: 53.645, launch: 16.3, spin: 7000 } });
    expect(readDraft({ carry: "150" }, "ms")).toEqual({ numbers: { carry: 150 } });
    expect(fromMs(53.645, "mph")).toBe(120);
    expect(fromMs(50, "kmh")).toBe(180);
  });
  it("sier hvilke felt som er feil", () => {
    expect(readDraft({}, "ms")).toEqual({ wrong: ["carry"] });
    expect(readDraft({ carry: "x", spin: "99" }, "ms")).toEqual({ wrong: ["carry", "spin"] });
    // Mph skrevet som m/s, og total som er kortere enn carry.
    expect(readDraft({ carry: "150", total: "140", speed: "120" }, "ms")).toEqual({ wrong: ["speed", "total"] });
  });
  it("slipper bare gjennom kjente køller og gyldige tall", () => {
    expect(parseBag({ "7i": { carry: 150, spin: 1, name: "Kari" }, x: { carry: 100 }, D: { total: 250 }, PW: null })).toEqual({ "7i": { carry: 150 } });
    for (const v of [null, "x", {}, { at: "i går" }]) expect(parseTrackman(v)).toBeNull();
  });
  it("det nyeste gjelder", () => {
    const a = { bag: {}, at: 1 };
    const b = { bag: {}, at: 2 };
    expect([newest(a, b), newest(b, a), newest(null, a), newest(a, null), newest(null, null)]).toEqual([b, b, a, a, null]);
  });
  it("vet når ballbanen kan regnes ut", () => {
    expect(isFull({ carry: 150, speed: 50, launch: 16, spin: 7000 })).toBe(true);
    expect(isFull({ carry: 150, speed: 50 })).toBe(false);
  });
});
