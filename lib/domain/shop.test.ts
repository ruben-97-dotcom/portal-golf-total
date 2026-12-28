import { describe, expect, it } from "vitest";
import type { Basket } from "./basket";
import { parseBooking, splitBookings } from "./portal";
import { ballsToOffer, basketPrepMin, bubbleOrders, canCollectAsap, canRate, CLOSED_SHOP, earliestPickup, fitBasket, pickupTooSoon, followedOrders, itemsFor, occasionsIn, orderStep, parseShop, pickupPlaceFor, pickupSuggestions, readyOrders, roundPlan, splitByReady, withMemberPrices } from "./shop";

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

describe("hentetiden", () => {
  const items = parseShop({ apen: true, hentetid: true, varer: [vare("burger", { lagetid: 20 }), vare("suppe", { lagetid: 35, anledninger: ["runden"] }), vare("cola")] }).items;
  const t = Date.parse("2027-06-01T10:02:00Z");
  const min = (n: number) => t + n * 60_000;
  it("er det som tar lengst, ikke summen", () => {
    expect([{ burger: 2, cola: 1 }, { burger: 1, suppe: 1 }, { cola: 3 }, {}].map((k) => basketPrepMin(items, k as Basket))).toEqual([20, 35, 0, 0]);
  });
  it("rundes opp til nærmeste fem minutter", () => {
    expect([earliestPickup(t, 20), earliestPickup(t, 0), earliestPickup(min(3), 0)]).toEqual([min(23), min(3), min(3)]);
  });
  it("stopper en tid kjøkkenet ikke rekker, med to minutters slakk", () => {
    expect([min(-1), min(0), min(10), min(17), min(18), min(40)].map((at) => pickupTooSoon(at, t, 20))).toEqual([true, true, true, true, false, false]);
    expect(pickupTooSoon(min(1), t, 0)).toBe(false);
  });
  it("«så fort den er klar» bare når alt selges til nå", () => {
    expect([canCollectAsap(items, { burger: 1 }), canCollectAsap(items, { burger: 1, suppe: 1 })]).toEqual([true, false]);
  });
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
    expect(readyOrders(all).map((x) => x.order)).toMatchObject([{ nr: 42, status: "klar", occasion: "naa", pickupAt: null, pickupPlace: "Kafeen", lines: [], feedback: null }]);
  });
  const at = (h: number) => new Date(now + h * 3_600_000).toISOString();
  const o = (id: string, status: string, ordre: object = {}) =>
    b({ id, type: "butikk", status: status === "hentet" ? "brukt" : status === "avbrutt" ? "avbestilt" : "bekreftet", ordre: { nr: 42, status, anledning: "naa", hentes: null, hentested: "Kafeen", bestilt: at(-0.1), hentet_tid: status === "hentet" ? at(-0.05) : null, lukket: false, stjerner: null, startet: false, linjer: [{ navn: "Burger", antall: 2, meny: null }], ...ordre } });
  it("legger bestillinger som er på vei i boblen, det som haster først", () => {
    const all = [o("ny", "ny"), o("ny2", "ny", { nr: 43 }), o("klar", "klar"), o("betales", "venter"), o("avbrutt", "avbrutt"), b({ id: "tid" })];
    expect(bubbleOrders(all, now).map((x) => x.id)).toEqual(["klar", "ny", "ny2"]);
    expect(all[0]!.order!.lines).toEqual([{ name: "Burger", qty: 2, menu: "" }]);
  });
  it("viser ikke «Takk for handelen» fra forrige gang når man har bestilt på nytt", () => {
    const old = o("gammel", "hentet", { nr: 1 });
    expect(bubbleOrders([old], now)).toHaveLength(1);
    expect(bubbleOrders([old, o("betales", "venter", { nr: 2 })], now)).toEqual([]);
    expect(bubbleOrders([old, o("ny", "ny", { nr: 2 })], now).map((x) => x.id)).toEqual(["ny"]);
    expect(bubbleOrders([old, o("hentet", "hentet", { nr: 2 })], now).map((x) => x.id)).toEqual(["hentet"]);
    // En betaling som ble avbrutt, er ikke en ny bestilling.
    expect(bubbleOrders([old, o("avbrutt", "avbrutt", { nr: 2 })], now)).toHaveLength(1);
  });
  it("lar bestillinger til senere vente i listen til det nærmer seg eller klubben har begynt", () => {
    const later = { anledning: "runden", hentes: at(30) };
    expect(bubbleOrders([o("a", "ny", later)], now)).toEqual([]);
    expect(bubbleOrders([o("a", "ny", { ...later, hentes: at(1.5) }), o("b", "ny", { ...later, startet: true }), o("c", "klar", later)], now)).toHaveLength(3);
  });
  it("tar boblen bort når den er lukket, er gammel, eller portalen ikke tar imot tilbakemelding", () => {
    expect(bubbleOrders([o("a", "hentet", { lukket: true }), o("b", "hentet", { hentet_tid: at(-25) }), o("c", "hentet", { lukket: undefined }), o("d", "ny", { bestilt: at(-25) })], now)).toEqual([]);
  });
  it("viser hvor langt klubben er kommet", () => {
    expect([o("a", "ny"), o("a", "ny", { startet: true }), o("a", "klar"), o("a", "hentet")].map((x) => orderStep(x.order!))).toEqual(["mottatt", "gjores", "klar", "hentet"]);
  });
  it("tar imot stjerner én gang, i 30 dager", () => {
    expect([o("a", "hentet", { lukket: true }), o("a", "hentet", { stjerner: 3 }), o("a", "hentet", { hentet_tid: at(-24 * 31) }), o("a", "klar"), o("a", "hentet", { lukket: undefined })].map((x) => canRate(x.order!, now))).toEqual([true, false, false, false, false]);
  });
  it("viser det som kommer først, og det som har vært etterpå", () => {
    const list = [
      b({ id: "gammel", starter: at(-50), slutter: at(-49) }), o("hentet", "hentet"), b({ id: "om to dager", starter: at(48), slutter: at(49) }), b({ id: "avbestilt", status: "avbestilt", starter: at(-60), slutter: at(-59) }),
      b({ id: "pågår", starter: at(-0.5), slutter: at(0.5) }), b({ id: "kurs i dag", type: "kurs", starter: at(-5), slutter: null }), o("i morgen", "ny", { hentes: at(24) }), b({ id: "ble ferdig", starter: at(-2), slutter: at(0) }),
    ];
    const { upcoming, past } = splitBookings(list, now);
    expect(upcoming.map((x) => x.id)).toEqual(["kurs i dag", "pågår", "i morgen", "om to dager"]);
    expect(past.map((x) => x.id)).toEqual(["hentet", "ble ferdig", "gammel", "avbestilt"]);
  });
});

describe("under og etter runden", () => {
  const t = Date.parse("2027-06-01T10:02:00Z");
  const at = (min: number) => t + min * 60_000;
  const { items } = parseShop({ apen: true, hentetid: true, varer: [vare("burger", { lagetid: 20 }), vare("cola", { gruppe: "drikke" }), vare("handske", { gruppe: "utstyr" }), vare("Prov1 dusin", { gruppe: "golfballer" }), vare("Prov1x 3-pk", { gruppe: "golfballer" }), vare("Chrome Soft, 3 pakning", { gruppe: "golfballer" }), vare("Bridgestone 3pk", { gruppe: "golfballer", maks: 0 })] });
  const names = (l: readonly { name: string }[]) => l.map((i) => i.name);

  it("det som bare plukkes med rekker alltid, og maten bare når den blir klar til man passerer", () => {
    expect(names(splitByReady(items, at(10), t).late)).toEqual(["burger"]);
    expect(splitByReady(items, at(30), t).late).toEqual([]);
  });

  it("skiller passeringen underveis fra når runden er ferdig, og glemmer det som er passert", () => {
    const visits = [{ at: at(30), afterHole: 9 }, { at: at(160), afterHole: 18 }];
    expect(roundPlan(visits, t)).toEqual({ passing: visits[0], finish: visits[1] });
    expect(roundPlan(visits, at(40))).toEqual({ passing: null, finish: visits[1] });
    expect(roundPlan(visits.slice(1), t)).toEqual({ passing: null, finish: visits[1] });
    expect(roundPlan([], t)).toEqual({ passing: null, finish: null });
  });

  it("spør om golfballer bare når kurven er ren mat og drikke, med 3-pakninger som er på lager", () => {
    expect(names(ballsToOffer(items, { burger: 1, cola: 2 }))).toEqual(["Prov1x 3-pk", "Chrome Soft, 3 pakning"]);
    expect(ballsToOffer(items, { burger: 1, handske: 1 })).toEqual([]);
    expect(ballsToOffer(items, { burger: 1, "Prov1 dusin": 1 })).toEqual([]);
    expect(ballsToOffer(items, {})).toEqual([]);
    expect(names(ballsToOffer(items.filter((i) => !/3/.test(i.name)), { cola: 1 }))).toEqual(["Prov1 dusin"]);
  });
});
