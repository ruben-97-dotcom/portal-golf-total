import { describe, expect, it } from "vitest";
import { abilitiesMessage, edgeMessage, numbersMessage, parseSafeGolfMessage, parseSafeGolfSettings, roundMessage, safeGolfUrl, settingsMessage, sharingMessage, statusMessage } from "./safegolfBridge";

describe("samtalen med SafeGolf", () => {
  it("forstår meldingene fra SafeGolf, og ingenting annet", () => {
    expect(parseSafeGolfMessage({ type: "safegolf:hei" })).toEqual({ type: "hello", settings: false, edge: false, bottom: false, round: false });
    expect(parseSafeGolfMessage({ type: "safegolf:hei", innstillinger: true, kant: true, bunn: true, runde: true })).toEqual({ type: "hello", settings: true, edge: true, bottom: true, round: true });
    expect(parseSafeGolfMessage({ type: "safegolf:stopp" })).toEqual({ type: "stop" });
    expect(parseSafeGolfMessage({ type: "safegolf:lukk" })).toEqual({ type: "close" });
    // «Spilt» kan aldri ta med seg et sted, uansett hva som sendes.
    expect(parseSafeGolfMessage({ type: "safegolf:spilt", hull: 4, lat: 59.1, lng: 5.2 })).toEqual({ type: "played" });
    expect(parseSafeGolfMessage({ type: "safegolf:del" })).toEqual({ type: "share" });
    expect(parseSafeGolfMessage({ type: "safegolf:butikk", hull: 7 })).toEqual({ type: "shop", hole: 7, visits: [] });
    for (const hull of [undefined, "7", 0, 99, 1.5]) expect(parseSafeGolfMessage({ type: "safegolf:butikk", hull })).toEqual({ type: "shop", hole: null, visits: [] });
    // Når man er ved klubbhuset: bare hele ti minutter og hullnummeret slipper inn, uansett hva som sendes.
    const forbi = [{ om: 40, etter: 9, lat: 59.5, lng: 5.3 }, { om: 43, etter: 9 }, { om: -10, etter: 9 }, { om: 160, etter: 18 }, { om: 170, etter: "18" }];
    expect(parseSafeGolfMessage({ type: "safegolf:butikk", hull: 7, forbi })).toEqual({ type: "shop", hole: 7, visits: [{ minutes: 40, afterHole: 9 }, { minutes: 160, afterHole: 18 }] });
    for (const d of [null, undefined, "safegolf:hei", {}, { type: "annet" }]) expect(parseSafeGolfMessage(d)).toBeNull();
  });
  it("åpner slagsimulatoren bare for et ekte hull, med flagget og ingenting annet", () => {
    const flagg = { lat: 59.55, lng: 5.37 };
    expect(parseSafeGolfMessage({ type: "safegolf:simuler", hull: 4, flagg: { ...flagg, meg: 1 }, lat: 1 })).toEqual({ type: "simulate", hole: 4, flag: flagg });
    for (const feil of [null, undefined, {}, { lat: "59", lng: 5 }, { lat: 159, lng: 5 }]) expect(parseSafeGolfMessage({ type: "safegolf:simuler", hull: 4, flagg: feil })).toMatchObject({ flag: null });
    for (const hull of [undefined, 0, 99, "4"]) expect(parseSafeGolfMessage({ type: "safegolf:simuler", hull, flagg })).toBeNull();
    expect(abilitiesMessage(true)).toEqual({ type: "clubkey:kan", simulering: true, runde: true });
  });
  it("tar bare imot en ren farge til feltet bak klokka", () => {
    expect(parseSafeGolfMessage({ type: "safegolf:kant", farge: "#5b7a3c" })).toEqual({ type: "edge", color: "#5b7a3c" });
    for (const farge of [null, "red", "#5b7a3c;background:url(x)", 3]) expect(parseSafeGolfMessage({ type: "safegolf:kant", farge })).toEqual({ type: "edge", color: null });
    expect(edgeMessage(59, 34)).toEqual({ type: "clubkey:kant", topp: 59, bunn: 34 });
  });
  it("«Start runden» tar aldri med hvor man er, og svaret sier bare hva som ble valgt", () => {
    expect(parseSafeGolfMessage({ type: "safegolf:start", fortsett: false, hull: 4, lat: 59 })).toEqual({ type: "start", resume: false });
    expect(parseSafeGolfMessage({ type: "safegolf:start", fortsett: true })).toEqual({ type: "start", resume: true });
    expect(parseSafeGolfMessage({ type: "safegolf:avslutt", hull: 9 })).toEqual({ type: "end" });
    expect((["shared", "without", "cancelled"] as const).map((a) => roundMessage(a))).toEqual(["delt", "uten", "avbrutt"].map((svar) => ({ type: "clubkey:runde", svar })));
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
