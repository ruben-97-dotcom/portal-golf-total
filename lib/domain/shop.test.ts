import { describe, expect, it } from "vitest";
import type { Basket } from "./basket";
import { parseBooking } from "./portal";
import { CLOSED_SHOP, fitBasket, followedOrders, itemsFor, occasionsIn, parseShop, pickupPlaceFor, pickupSuggestions, readyOrders, withMemberPrices } from "./shop";

const vare = (id: string, o: object = {}) => ({ id, type: "vare", gruppe: "mat", navn: id, beskrivelse: "", bilde: "", pris_ore: 5000, anledninger: ["naa", "runden"], maks: 10, faa_igjen: false, ...o });
const shop = parseShop({
  ok: true,
  apen: true,
  hentested: "Kafeen",
  varer: [
    vare("burger", { bilde: "https://x.no/b.jpg" }),
    vare("baller", { gruppe: "golfballer", stasjon: "proshop", maks: 2, faa_igjen: true, anledninger: ["runden"], bilde: "javascript:alert(1)" }),
    vare("meny", { type: "meny", stasjon: "begge", pris_ore: 8000, for_ore: 10000, anledninger: ["runden"], innhold: [{ navn: "burger", antall: 1 }, { navn: "baller", antall: 1 }] }),
    vare("rar", { gruppe: "noe nytt" }),
    vare("gratis", { pris_ore: 0 }),
  ],
});

describe("butikken", () => {
  it("sier hvor akkurat denne handlekurven hentes", () => {
    const s = { ...shop, pickupPlaceProshop: "Proshopen" };
    expect(([{ burger: 1 }, { baller: 1 }, { burger: 1, baller: 1 }, { meny: 1 }] as Basket[]).map((b) => pickupPlaceFor(s, b))).toEqual(["Kafeen", "Proshopen", "Kafeen", "Kafeen"]);
    expect(pickupPlaceFor({ ...s, proshopGathers: true }, { meny: 1 })).toBe("Proshopen");
    expect(pickupPlaceFor(shop, { baller: 1 })).toBe("Kafeen"); // eget sted er ikke fylt ut
  });
  it("er stengt når klubben ikke har åpnet den, eller svaret er ukjent", () => {
    for (const r of [null, {}, { ok: true, apen: false }, "x"]) expect(parseShop(r)).toEqual(CLOSED_SHOP);
  });
  it("tolker varer og menyer", () => {
    expect(shop.items.map((i) => [i.id, i.section, i.priceNok, i.savesNok])).toEqual([
      ["burger", "mat", 50, 0],
      ["baller", "golfballer", 50, 0],
      ["meny", "meny", 80, 20],
      ["rar", "annet", 50, 0],
    ]);
    expect(shop.items[2]!.contents).toEqual([{ name: "burger", qty: 1 }, { name: "baller", qty: 1 }]);
    expect(shop.items.map((i) => i.image)).toEqual(["https://x.no/b.jpg", undefined, undefined, undefined]);
  });
  it("medlemsprisen brukes bare når klubben har bekreftet medlemskapet", () => {
    const s = parseShop({ apen: true, varer: [vare("a", { medlemspris_ore: 4000 }), vare("b"), vare("dyr", { medlemspris_ore: 6000 }), vare("m", { type: "meny", pris_ore: 8000, for_ore: 10000, medlemspris_ore: 7000 })] });
    expect(s.items.map((i) => [i.priceNok, i.memberNok])).toEqual([[50, 40], [50, null], [50, null], [80, 70]]);
    expect(withMemberPrices(s, false)).toBe(s);
    expect(withMemberPrices(s, true).items.map((i) => [i.priceNok, i.ordinaryNok, i.savesNok])).toEqual([[40, 50, 0], [50, null, 0], [50, null, 0], [70, 80, 30]]);
  });
  it("viser bare det klubben selger til anledningen", () => {
    expect(occasionsIn(shop.items)).toEqual(["naa", "runden"]);
    expect(itemsFor(shop.items, "naa").map((i) => i.id)).toEqual(["burger", "rar"]);
  });
  it("kurven følger anledningen og det som er igjen", () => {
    const basket = { burger: 2, baller: 5, borte: 1 };
    expect(fitBasket(basket, shop.items, "runden")).toEqual({ burger: 2, baller: 2 });
    expect(fitBasket(basket, shop.items, "naa")).toEqual({ burger: 2 });
  });
});

describe("henting", () => {
  const b = (o: object) => parseBooking({ id: "1", type: "tid", tittel: "Sim 1", status: "bekreftet", starter: "2027-01-10T17:00:00Z", ...o });
  const now = Date.parse("2027-01-10T12:00:00Z");
  it("foreslår tidene man alt har booket", () => {
    const list = [b({}), b({ tittel: "Før", starter: "2027-01-10T14:00:00Z" }), b({ starter: "2027-01-09T14:00:00Z" }), b({ status: "avbestilt" }), b({ type: "golfbil", tittel: "Bil" })];
    expect(pickupSuggestions(list, "simulator", now).map((s) => s.title)).toEqual(["Før", "Sim 1"]);
    expect(pickupSuggestions(list, "runden", now).map((s) => s.title)).toEqual(["Bil"]);
    expect(pickupSuggestions(list, "naa", now)).toEqual([]);
  });
  it("følger bestillingen til den er hentet, og sier fra når den er klar", () => {
    const o = (status: string, booking = "bekreftet") => b({ id: status, type: "butikk", status: booking, ordre: { nr: 42, status, anledning: "naa", hentes: null, hentested: "Kafeen" } });
    const all = [b({}), o("venter"), o("ny"), o("klar"), o("hentet", "brukt"), o("avbrutt", "avbestilt")];
    expect(followedOrders(all).map((x) => x.id)).toEqual(["venter", "ny", "klar"]);
    expect(readyOrders(all).map((x) => x.order)).toEqual([{ nr: 42, status: "klar", occasion: "naa", pickupAt: null, pickupPlace: "Kafeen" }]);
  });
});
