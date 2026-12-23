import { describe, expect, it } from "vitest";
import { handsOut, parseStoreFeed, readyToPack, splitLines, storeBoard, unseen } from "./storeScreen";

const now = Date.parse("2027-06-01T10:00:00Z");
const min = (n: number) => new Date(now + n * 60_000).toISOString();
const linje = (id: string, stasjon: string, plukket = false) => ({ id, navn: id, antall: 1, meny: null, stasjon, plukket, levert: plukket });
const ordre = (nr: number, o: object = {}) => ({ id: `o${nr}`, nr, status: "ny", anledning: "naa", hentes: null, bestilt: min(-nr), navn: "Kari", belop_ore: 33300, betalt: true, linjer: [linje("burger", "kjokken"), linje("baller", "proshop")], ...o });
const feed = (stasjon: string, ...o: object[]) => parseStoreFeed({ ok: true, navn: "S", stasjon, klubb: "Golf Test", hentested: "Kafeen", ordre: o });
const nrs = (l: { nr: number }[]) => l.map((o) => o.nr);

describe("bestillingsskjermen", () => {
  it("deler bestillingen mellom kjøkken og proshop", () => {
    const [o] = feed("kjokken", ordre(1)).orders;
    expect(splitLines(o!, "kjokken").mine.map((l) => l.name)).toEqual(["burger"]);
    expect(splitLines(o!, "kjokken").others.map((l) => l.name)).toEqual(["baller"]);
    expect(splitLines(o!, "alle").mine).toHaveLength(2);
  });
  it("viser en bestilling som tar lang tid, i god tid før den må begynnes på", () => {
    const board = storeBoard(feed("kjokken", ordre(1, { hentes: min(85), lagetid: 80 }), ordre(2, { hentes: min(100), lagetid: 80 }), ordre(3, { hentes: min(60), lagetid: 5 })), now);
    expect([nrs(board.now), nrs(board.later)]).toEqual([[1], [3, 2]]);
  });
  it("sorterer i nå, venter på andre, klar og senere", () => {
    const orders = [
      ordre(1),
      ordre(2, { linjer: [linje("burger", "kjokken", true), linje("baller", "proshop")] }),
      ordre(3, { status: "klar" }),
      ordre(4, { hentes: min(300), anledning: "runden" }),
      ordre(5, { hentes: min(30), anledning: "simulator" }),
      ordre(6),
    ];
    const kitchen = storeBoard(feed("kjokken", ...orders), now);
    expect([nrs(kitchen.now), nrs(kitchen.waiting), nrs(kitchen.ready), nrs(kitchen.later)]).toEqual([[6, 1, 5], [2], [3], [4]]);
    expect(nrs(storeBoard(feed("proshop", ...orders), now).now)).toEqual([6, 2, 1, 5]);
    // Er alt krysset av hos begge, må noen fortsatt trykke at den er klar. Den må aldri bli stående uten knapp.
    expect(nrs(storeBoard(feed("kjokken", ordre(8, { linjer: [linje("burger", "kjokken", true), linje("baller", "proshop", true)] })), now).now)).toEqual([8]);
    // «Alle» har ingen å vente på: er alt krysset av, står bestillingen til noen trykker at den er klar.
    expect(nrs(storeBoard(feed("alle", ordre(7, { linjer: [linje("burger", "kjokken", true)] })), now).now)).toEqual([7]);
  });
  it("restauranten samler, og proshopen leverer dit", () => {
    const o = (a: boolean, b: boolean) => ordre(1, { utlever: "kjokken", linjer: [linje("burger", "kjokken", a), linje("baller", "proshop", b)] });
    const where = (st: string, x: object) => Object.entries(storeBoard(feed(st, x), now)).find(([, l]) => l.length)?.[0];
    expect([where("kjokken", o(true, false)), where("proshop", o(true, false))]).toEqual(["waiting", "now"]);
    // Levert fra proshopen: den er ferdig med den, også når den var sist. Restauranten må pakke og gi beskjed.
    expect([where("kjokken", o(true, true)), where("proshop", o(true, true))]).toEqual(["now", "waiting"]);
    const [x] = feed("kjokken", o(true, true)).orders;
    expect([handsOut(x!, "kjokken"), handsOut(x!, "proshop"), readyToPack(x!, "kjokken"), readyToPack(x!, "proshop")]).toEqual([true, false, true, false]);
    // Da piper det igjen hos restauranten, selv om de har sett bestillingen før.
    expect(unseen([x!], "kjokken", new Set(["o1"]))).toHaveLength(1);
    expect(unseen([x!], "kjokken", new Set(["o1", "o1:samlet"]))).toHaveLength(0);
  });
  it("krysset av er ikke det samme som levert", () => {
    const f = feed("proshop", ordre(1, { utlever: "kjokken", linjer: [linje("burger", "kjokken"), { ...linje("baller", "proshop", true), levert: false }] }));
    expect(storeBoard(f, now).now).toHaveLength(1);
  });
  it("bruker klubbens egen tid og egne navn", () => {
    const f = parseStoreFeed({ ok: true, stasjon: "proshop", klargjor: 90, steder: { kjokken: "restauranten" }, ordre: [ordre(1, { hentes: min(80) })] });
    expect(storeBoard(f, now).now).toHaveLength(1);
    expect(f.names).toEqual({ kjokken: "restauranten", proshop: "proshopen" });
  });
  it("piper bare for det ingen har tatt tak i", () => {
    const f = feed("kjokken", ordre(1), ordre(2), ordre(3, { linjer: [linje("burger", "kjokken", true)] }));
    expect(nrs(unseen(f.orders, f.station, new Set(["o1"])))).toEqual([2]);
  });
  it("en ukjent stasjon blir tavla, som bare viser numre", () => {
    const f = feed("noe", { id: "a", nr: 12, status: "klar", hentes: null, klar_tid: min(0) });
    expect(f.station).toBe("tavle");
    expect(f.orders[0]).toMatchObject({ nr: 12, ready: true, name: "", lines: [] });
  });
});
