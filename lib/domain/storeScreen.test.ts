import { describe, expect, it } from "vitest";
import { parseStoreFeed, splitLines, storeBoard, unseen } from "./storeScreen";

const now = Date.parse("2027-06-01T10:00:00Z");
const min = (n: number) => new Date(now + n * 60_000).toISOString();
const linje = (id: string, stasjon: string, plukket = false) => ({ id, navn: id, antall: 1, meny: null, stasjon, plukket });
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
