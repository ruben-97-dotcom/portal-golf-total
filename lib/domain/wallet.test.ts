import { expect, it } from "vitest";
import { bucketsOf, endsSoon, firstExpiry, itemsOf, packsOf, parseBucketCode, parseFit, parseRefundQuote, parseWallet, sum } from "./wallet";

const at = "2027-02-01T23:00:00+00:00";
const raw = {
  paa: true, maskin: true,
  poster: [
    { id: "1", kilde: "bonus", type: "baller", navn: "2 bøtter baller", produkt_id: "p", botte: "Liten kurv", baller: 50, antall: 2, rest: 1, utloper: "2027-01-10T10:00:00Z" },
    { id: "2", kilde: "pakke", type: "baller", navn: "Vinterpakke", produkt_id: "p", botte: "Liten kurv", baller: 50, antall: 10, rest: 9, utloper: at },
    { id: "2", kilde: "pakke", type: "simulator", navn: "Vinterpakke", antall: 180, rest: 90, utloper: at, ukedager: [1, 2], fra: "08:00:00", til: "15:00:00" },
    { id: "3", kilde: "pakke", type: "simulator", navn: "Tom", antall: 60, rest: 0, utloper: at },
    { id: "4", kilde: "pakke", type: "kaffe", navn: "Ukjent", antall: 1, rest: 1, utloper: at },
    { id: "5", kilde: "pakke", type: "protime", navn: "Uten dato", antall: 30, rest: 30, utloper: null },
  ],
  koder: [{ kode: "123456", produkt_id: "p", botte: "Liten kurv", baller: 50, utloper: at }, { kode: "", utloper: at }],
  brukt: [{ type: "simulator", antall: 60, tittel: "Simulator 1", tid: at }, { type: "x", tid: at }],
};

it("tolker lommeboka, og hopper over det som er tomt eller ukjent", () => {
  const w = parseWallet(raw)!;
  expect(w.items.map((i) => [i.kind, i.free, i.left])).toEqual([["balls", true, 1], ["balls", false, 9], ["simulator", false, 90]]);
  expect(new Set(w.items.map((i) => i.id)).size).toBe(3);
  expect(w.items[2]).toMatchObject({ weekdays: [1, 2], from: "08:00", until: "15:00", total: 180 });
  expect([w.machine, w.codes.map((c) => c.code), w.used]).toEqual([true, ["123456"], [{ kind: "simulator", amount: 60, title: "Simulator 1", at: Date.parse(at) }]]);
});
it("bøttene samles per størrelse, og det første som går ut, er lett å finne", () => {
  const w = parseWallet(raw)!;
  expect(bucketsOf(w)).toMatchObject([{ productId: "p", name: "Liten kurv", balls: 50, left: 10 }]);
  const balls = itemsOf(w, "balls");
  expect([sum(balls), firstExpiry(balls), firstExpiry([])]).toEqual([10, Date.parse("2027-01-10T10:00:00Z"), null]);
  expect([endsSoon(balls[0]!.expiresAt, Date.parse("2027-01-01T00:00:00Z")), endsSoon(balls[1]!.expiresAt, Date.parse("2027-01-01T00:00:00Z"))]).toEqual([true, false]);
});
it("av, rare svar og koden", () => {
  expect([parseWallet({ paa: false }), parseWallet(null), parseBucketCode({ ok: true }), parseBucketCode({ kode: "1", utloper: "x" })]).toEqual([null, null, null, null]);
  expect([parseFit({ nok: true, har: 60, trengs: 60 }), parseFit(null)]).toEqual([{ enough: true, have: 60, need: 60 }, { enough: false, have: 0, need: 0 }]);
});

it("en pakke står én gang, og bonus er ikke en pakke", () => {
  expect(packsOf(parseWallet(raw)!)).toEqual([{ id: "2", name: "Vinterpakke", expiresAt: Date.parse(at), regretUntil: null }]);
  const w = parseWallet({ ...raw, angre: [{ kjop: "2", til: "2027-01-12" }, { kjop: "3", til: null }] })!;
  expect([packsOf(w)[0]!.regretUntil, w.regretUntil.size]).toEqual(["2027-01-12", 1]);
});
it("tolker penger tilbake, og svaret uten beløp er ikke noe svar", () => {
  const w = parseWallet({ ...raw, refusjoner: [{ kjop: "2", navn: "Vinterpakke", belop_ore: 79200, status: "avslatt", melding: "Ring oss" }, { kjop: "3", status: "ukjent" }] })!;
  expect(w.refunds).toEqual([{ packId: "2", name: "Vinterpakke", amountNok: 792, state: "declined", message: "Ring oss" }]);
  expect(parseWallet(raw)!.refunds).toEqual([]);
  expect(parseRefundQuote({ ok: true, belop_ore: 0 })).toBeNull();
  expect(parseRefundQuote({ ok: true, belop_ore: 79200, pris_ore: 99000, straks: true, innhold: [{ type: "baller", antall: 10, rest: 8 }, { type: "x" }] })).toEqual({ amountNok: 792, priceNok: 990, instant: true, parts: [{ kind: "balls", left: 8, total: 10 }] });
});
