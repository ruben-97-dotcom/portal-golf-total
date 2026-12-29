import { describe, expect, it } from "vitest";
import { canCancel, canUseCredit, contactProblem, osloTime, parseBalls, parseBooking, parseCartDay, parseCourses, parseCourseStatus, parseTimeResources, startOptions, parsePaymentMode } from "./portal";

const sim = (id: string, opptatt: unknown[] = [], slag = "simulator") => ({
  id, type: "ressurs", tittel: id, data: { slag, pris: 250, apner: "20:00", stenger: "23:00", slot_min: 60, paamelding: true }, opptatt,
});

describe("norsk tid", () => {
  it("følger vinter- og sommertid", () => {
    expect(new Date(osloTime("2026-12-23", 22 * 60)).toISOString()).toBe("2026-12-23T21:00:00.000Z");
    expect(new Date(osloTime("2027-06-01", 8 * 60 + 30)).toISOString()).toBe("2027-06-01T06:30:00.000Z");
    // Dagen klokka stilles frem.
    expect(new Date(osloTime("2027-03-28", 12 * 60)).toISOString()).toBe("2027-03-28T10:00:00.000Z");
  });
});

describe("ledige tider fra portalen", () => {
  const raw = { ok: true, aktiv: true, poster: [sim("a", [{ starter: "2026-12-23T19:00:00+00:00", slutter: "2026-12-23T20:00:00+00:00" }]), sim("b"), sim("pro", [], "instruktor")] };
  const sims = parseTimeResources(raw, "simulator");

  it("skiller simulatorer og protimer", () => {
    expect(sims.map((s) => s.id)).toEqual(["a", "b"]);
    expect(parseTimeResources(raw, "protime").map((s) => s.id)).toEqual(["pro"]);
  });
  it("viser hvem som er ledig på hver tid, og siste økt slutter ved stengetid", () => {
    const o = startOptions(sims, "2026-12-23", Date.parse("2026-12-23T08:00:00Z"));
    expect(o.map((x) => [x.label, x.free])).toEqual([["20:00", ["b"]], ["21:00", ["a", "b"]], ["22:00", ["a", "b"]]]);
  });
  it("tilbyr ikke tider som har startet", () => {
    const o = startOptions(sims, "2026-12-23", Date.parse("2026-12-23T20:00:00Z"));
    expect(o.map((x) => x.free.length)).toEqual([0, 0, 2]);
  });
  it("gir ingenting når modulen er av", () => {
    expect(parseTimeResources({ ok: true, aktiv: false, poster: [] }, "simulator")).toEqual([]);
    expect(parseTimeResources(null, "simulator")).toEqual([]);
    expect(parseCartDay({ enabled: false, valg: [] })).toBeNull();
    expect(parseCartDay({ enabled: true, valg: [] })).toBeNull();
  });
});

it("golfbil: 9 hull før 18, med hver sin pris og sine tider", () => {
  const slot = { start: "10:00", end: "12:30", free: 2 };
  const day = parseCartDay({ enabled: true, valg: [{ hull: 18, minutter: 300, pris: 375, slots: [] }, { hull: 9, minutter: 150, pris: 250, slots: [slot] }] });
  expect(day).toEqual([{ holes: 9, minutes: 150, priceNok: 250, slots: [slot] }, { holes: 18, minutes: 300, priceNok: 375, slots: [] }]);
});

it("kurs: skjuler gjennomførte og passerte, og regner plasser", () => {
  const c = parseCourses(
    [
      { id: "1", title: "Gammelt", date_start: "2026-05-01", status: "open" },
      { id: "2", title: "Ferdig", date_start: "2027-05-01", status: "completed" },
      { id: "3", title: "VTG", date_start: "2027-05-01", status: "open", capacity: 8, enrolled: 3, price: 1995 },
      { id: "4", title: "Fullt", date_start: "2027-04-01", status: "full", capacity: 8, enrolled: 8 },
    ],
    "2026-12-21",
  );
  expect(c.map((x) => [x.id, x.seatsLeft, x.open])).toEqual([["4", 0, false], ["3", 5, true]]);
});

it("baller: øre blir kroner", () => {
  expect(parseBalls({ produkter: [{ id: "x", navn: "Liten", antall_baller: 25, pris_ore: 3000 }] })).toEqual([{ id: "x", title: "Liten", balls: 25, priceNok: 30 }]);
});

it("avbestilling: bare tider og golfbil som ikke har startet", () => {
  const b = parseBooking({ id: "1", type: "golfbil", tittel: "Golfbil 1", starter: "2027-06-01T06:30:00Z", belop_ore: 37500, status: "bekreftet" });
  const before = Date.parse("2027-06-01T06:00:00Z");
  expect(b.priceNok).toBe(375);
  expect(canCancel(b, before)).toBe(true);
  expect(canCancel(b, before + 3_600_000)).toBe(false);
  expect(canCancel({ ...b, status: "avbestilt" }, before)).toBe(false);
  // Turneringer: også fra venteliste, men ikke når klubben har fått betalt.
  const cup = parseBooking({ id: "2", type: "turnering", tittel: "Cup", starter: "2027-06-01T06:30:00Z", status: "venteliste" });
  expect([cup.type, cup.status, canCancel(cup, before), canCancel({ ...cup, status: "bekreftet", payment: "betalt" }, before), canCancel({ ...cup, status: "avbestilt" }, before)]).toEqual(["turnering", "venteliste", true, false, false]);
  expect(canCancel({ ...b, type: "kurs" }, before)).toBe(false);
});

it("lommeboka kan bare brukes på en time som ikke er betalt, og ikke har startet", () => {
  const b = parseBooking({ id: "b", type: "tid", starter: "2027-06-01T10:00:00Z", belop_ore: 25000, status: "bekreftet" });
  const before = Date.parse("2027-06-01T09:00:00Z");
  expect([canUseCredit(b, before), canUseCredit(b, before + 3_600_000), canUseCredit({ ...b, payment: "betalt" }, before), canUseCredit({ ...b, type: "golfbil" }, before), canUseCredit({ ...b, priceNok: 0 }, before)]).toEqual([true, false, false, false, false]);
  expect([b.credit, parseBooking({ tilgode: true }).credit]).toEqual([false, true]);
});

it("banestatus fra portalen", () => {
  expect(parseCourseStatus({ open: true, status: "partial", greens: "vintergreener", buggy: false, message: " Hei ", updated_at: "2026-12-15T08:00:00Z" })).toMatchObject({ open: true, winterGreens: true, cartBan: true, note: "Hei" });
  expect(parseCourseStatus({ open: true, status: "closed" })?.open).toBe(false);
  expect(parseCourseStatus(null)).toBeNull();
});

it("kontaktfeltene", () => {
  const ok = { name: "Test Person", phone: "+47 400 00 000", email: "a@b.no" };
  expect(contactProblem(ok)).toBeNull();
  expect(contactProblem({ ...ok, name: " " })).toBe("name");
  expect(contactProblem({ ...ok, phone: "12" })).toBe("phone");
  expect(contactProblem({ ...ok, email: "a@b" })).toBe("email");
});

it("betalte bookinger kan avbestilles til 24 timer før, ubetalte til start", () => {
  const h = 3_600_000;
  const b = (raw: object) => parseBooking({ id: "1", type: "tid", starter: new Date(30 * h).toISOString(), status: "bekreftet", ...raw });
  expect(canCancel(b({ betaling: "betalt" }), 5 * h)).toBe(true);
  expect(canCancel(b({ betaling: "betalt" }), 7 * h)).toBe(false);
  expect(canCancel(b({}), 29 * h)).toBe(true);
  expect(b({ kan_betales: true, betaling: "tull" })).toMatchObject({ canPay: true, payment: null });
  expect([{ aktiv: true, betaling: true }, { aktiv: true, testbetaling: true }, { aktiv: true }, { betaling: true }].map(parsePaymentMode)).toEqual(["app", "test", "club", "club"]);
});
