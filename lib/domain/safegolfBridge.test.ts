import { describe, expect, it } from "vitest";
import { parseSafeGolfMessage, safeGolfUrl, sharingMessage } from "./safegolfBridge";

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
  it("åpner hullet man kom fra", () => {
    expect(safeGolfUrl("https://x/golf-test", 7)).toBe("https://x/golf-test/hull/7");
    expect(safeGolfUrl("https://x/golf-test", null)).toBe("https://x/golf-test");
  });
});
