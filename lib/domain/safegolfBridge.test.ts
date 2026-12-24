import { describe, expect, it } from "vitest";
import { numbersMessage, parseSafeGolfMessage, safeGolfUrl, sharingMessage } from "./safegolfBridge";

describe("samtalen med SafeGolf", () => {
  it("forstår meldingene fra SafeGolf, og ingenting annet", () => {
    expect(parseSafeGolfMessage({ type: "safegolf:hei" })).toEqual({ type: "hello" });
    expect(parseSafeGolfMessage({ type: "safegolf:del" })).toEqual({ type: "share" });
    expect(parseSafeGolfMessage({ type: "safegolf:butikk", hull: 7 })).toEqual({ type: "shop", hole: 7 });
    for (const hull of [undefined, "7", 0, 99, 1.5]) expect(parseSafeGolfMessage({ type: "safegolf:butikk", hull })).toEqual({ type: "shop", hole: null });
    for (const d of [null, undefined, "safegolf:hei", {}, { type: "annet" }]) expect(parseSafeGolfMessage(d)).toBeNull();
  });
  it("sender bare den tilfeldige nøkkelen", () => {
    expect(Object.keys(sharingMessage("k")).sort()).toEqual(["nokkel", "type"]);
    expect(sharingMessage(null).nokkel).toBeNull();
  });
  it("tallene per kølle er bare tall, i en egen melding uten nøkkelen til runden", () => {
    expect(parseSafeGolfMessage({ type: "safegolf:trackman", hull: 3 })).toEqual({ type: "numbers", hole: 3 });
    const sneaky = { carry: 150, speed: 50, navn: "Kari" } as { carry: number };
    const m = numbersMessage({ "7i": sneaky });
    expect(Object.keys(m).sort()).toEqual(["koller", "type"]);
    expect(Object.keys(m.koller!["7i"]!).sort()).toEqual(["carry", "fart", "side", "spinn", "total", "vinkel"]);
    expect(m.koller!["7i"]).toMatchObject({ carry: 150, fart: 50 });
    expect([numbersMessage(null).koller, numbersMessage({}).koller]).toEqual([null, null]);
  });
  it("åpner hullet man kom fra", () => {
    expect(safeGolfUrl("https://x/golf-test", 7)).toBe("https://x/golf-test/hull/7");
    expect(safeGolfUrl("https://x/golf-test", null)).toBe("https://x/golf-test");
  });
});
