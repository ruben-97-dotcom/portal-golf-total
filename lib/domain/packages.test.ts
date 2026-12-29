import { expect, it } from "vitest";
import { NO_PACKAGES, parsePackages, validFor } from "./packages";

const pack = { id: "p", navn: "Vinterpakke", beskrivelse: "", bilde: null, pris_ore: 99000, vanlig_ore: 155000, botter: 10, botte: "Medium kurv", simulator_min: 180, protime_min: 30, gyldig_dager: 365, bruk_ukedager: [1, 2], bruk_fra: "08:00:00", bruk_til: null, salg_til: "2027-01-31", versjon: "v", stopp: null };

it("leser pakkene, og tåler at klubben ikke har dem", () => {
  for (const x of [null, {}, { paa: false }, "nei"]) expect(parsePackages(x)).toEqual(NO_PACKAGES);
  const r = parsePackages({ paa: true, medlem: true, betaling: true, antall: 1, pakker: [pack, { ...pack, id: "" }], mine: [{ id: "k", navn: "Vinterpakke", simulator_min: 60, gyldig_til: "2027-12-28T23:00:00+00:00" }, { id: "x", gyldig_til: null }] });
  expect(r.packages).toHaveLength(1);
  expect(r.packages[0]).toMatchObject({ priceNok: 990, ordinaryNok: 1550, buckets: 10, weekdays: [1, 2], from: "08:00", until: null, state: "ok", version: "v" });
  expect(r.mine).toMatchObject([{ id: "k", simulatorMin: 60, buckets: 0, expiresAt: Date.parse("2027-12-28T23:00:00Z") }]);
});
it("tar med angrefristen og hvem man kjøper av", () => {
  const r = parsePackages({ paa: true, angre_til: "2027-01-12", selger: { navn: "Klubben", epost: "post@klubb.no", telefon: null, orgnr: "999" } });
  expect(r).toMatchObject({ regretUntil: "2027-01-12", seller: { name: "Klubben", email: "post@klubb.no", phone: "", orgNo: "999", address: "" } });
  expect(parsePackages({ paa: true, angre_til: "snart" }).regretUntil).toBeNull();
});
it("viser aldri en rabatt som ikke finnes, og kjenner utsolgt og maks", () => {
  const one = (o: object) => parsePackages({ paa: true, pakker: [{ ...pack, ...o }] }).packages[0]!;
  expect([one({ vanlig_ore: 99000 }).ordinaryNok, one({ vanlig_ore: 50000 }).ordinaryNok, one({ vanlig_ore: null }).ordinaryNok]).toEqual([null, null, null]);
  expect([one({ stopp: "maks" }).state, one({ stopp: "utsolgt" }).state, one({ stopp: "noe_nytt" }).state]).toEqual(["max", "soldOut", "soldOut"]);
});
it("varighet i måneder når det går opp", () => {
  expect([365, 730, 180, 90, 30, 45, 100].map((d) => Object.values(validFor(d)).join(" "))).toEqual(["12 months", "24 months", "6 months", "3 months", "30 days", "45 days", "100 days"]);
});
