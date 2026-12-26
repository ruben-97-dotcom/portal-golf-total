import { describe, expect, it } from "vitest";
import { numbersMessage, parseSafeGolfMessage, parseSafeGolfSettings, safeGolfUrl, settingsMessage, sharingMessage, statusMessage } from "./safegolfBridge";

describe("samtalen med SafeGolf", () => {
  it("forstår meldingene fra SafeGolf, og ingenting annet", () => {
    expect(parseSafeGolfMessage({ type: "safegolf:hei" })).toEqual({ type: "hello", settings: false });
    expect(parseSafeGolfMessage({ type: "safegolf:hei", innstillinger: true })).toEqual({ type: "hello", settings: true });
    expect(parseSafeGolfMessage({ type: "safegolf:stopp" })).toEqual({ type: "stop" });
    expect(parseSafeGolfMessage({ type: "safegolf:lukk" })).toEqual({ type: "close" });
    // «Spilt» kan aldri ta med seg et sted, uansett hva som sendes.
    expect(parseSafeGolfMessage({ type: "safegolf:spilt", hull: 4, lat: 59.1, lng: 5.2 })).toEqual({ type: "played" });
    expect(parseSafeGolfMessage({ type: "safegolf:del" })).toEqual({ type: "share" });
    expect(parseSafeGolfMessage({ type: "safegolf:butikk", hull: 7 })).toEqual({ type: "shop", hole: 7 });
    for (const hull of [undefined, "7", 0, 99, 1.5]) expect(parseSafeGolfMessage({ type: "safegolf:butikk", hull })).toEqual({ type: "shop", hole: null });
    for (const d of [null, undefined, "safegolf:hei", {}, { type: "annet" }]) expect(parseSafeGolfMessage(d)).toBeNull();
  });
  it("sender bare den tilfeldige nøkkelen", () => {
    expect(Object.keys(sharingMessage("k")).sort()).toEqual(["nokkel", "type"]);
    expect(sharingMessage(null).nokkel).toBeNull();
  });
  it("sier om det deles i en egen melding, uten nøkkelen", () => {
    expect(statusMessage("on")).toEqual({ type: "clubkey:status", deling: "on" });
  });
  it("husker bare innstillingene på hullet, og ingenting annet som følger med", () => {
    const saved = { turnering: true, vaken: false, mat: false, tee: "Gul" };
    expect(parseSafeGolfMessage({ type: "safegolf:innstillinger", valg: { ...saved, nokkel: "abc", lat: 59.4 } })).toEqual({ type: "settings", settings: saved });
    expect(parseSafeGolfSettings({ tee: "x".repeat(21), turnering: "ja" })).toEqual({ turnering: false, vaken: false, mat: true, tee: null });
    for (const valg of [null, undefined, "x"]) expect(parseSafeGolfMessage({ type: "safegolf:innstillinger", valg })).toBeNull();
    expect(settingsMessage(null).valg).toBeNull();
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
