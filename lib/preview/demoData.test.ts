import { describe, expect, it } from "vitest";
import { DEMO_GOLFBIL, DEMO_OFFERS, DEMO_RANGE, DEMO_SIMULATOR, demoFreeCarts, demoFreeHours, demoMoreBookings, demoProDay, discountPercent, RANGEKORT_PER_BUCKET, SIM10_PER_HOUR } from "./demoData";

describe("demodata (forhåndsvisning)", () => {
  it("regner rabatten som designet viser", () => {
    expect(discountPercent(DEMO_OFFERS.rangekort)).toBe(20);
    expect(discountPercent(DEMO_OFFERS.protime5)).toBe(12);
    expect(discountPercent(DEMO_OFFERS.vinter)).toBe(17);
    expect(discountPercent(DEMO_OFFERS.simrange)).toBe(20);
  });
  it("kombipakkene er billigere enn det samme kjøpt hver for seg, og har mer enn én del", () => {
    for (const o of Object.values(DEMO_OFFERS).filter((x) => x.kind === "combo")) {
      expect(o.priceNok).toBeLessThan(o.wasNok);
      expect(o.includes.length).toBeGreaterThan(1);
    }
    expect(discountPercent(DEMO_OFFERS.sim10)).toBe(17);
  });
  it("har prisene per time og bøtte", () => {
    expect(SIM10_PER_HOUR).toBe(250);
    expect(RANGEKORT_PER_BUCKET).toBe(80);
    // Rangekortet er 10 fulle bøtter for prisen av 8.
    expect(DEMO_OFFERS.rangekort.wasNok).toBe(10 * DEMO_RANGE.buckets.find((b) => b.id === "full")!.priceNok);
    expect(DEMO_OFFERS.rangekort.priceNok).toBe(8 * DEMO_RANGE.buckets.find((b) => b.id === "full")!.priceNok);
  });
  it("har ledige simulatortider innenfor åpningstiden, hver dag", () => {
    for (let day = 0; day < 62; day++) {
      const all = [1, 2, 3].flatMap((sim) => demoFreeHours(day, sim, day % 7));
      expect(all.length).toBeGreaterThan(10);
      for (const h of all) {
        expect(h).toBeGreaterThanOrEqual(DEMO_SIMULATOR.open);
        expect(h).toBeLessThan(DEMO_SIMULATOR.close);
      }
    }
    // Fast mønster: samme dag og simulator gir samme svar.
    expect(demoFreeHours(3, 2, 1)).toEqual(demoFreeHours(3, 2, 1));
    // Simulatorene er ikke ledige på de samme timene.
    expect(demoFreeHours(0, 1, 4)).not.toEqual(demoFreeHours(0, 2, 4));
  });
  it("har ledige golfbiler, aldri flere enn klubben har", () => {
    for (let day = 0; day < 62; day++) {
      let any = 0;
      for (let h = DEMO_GOLFBIL.firstStart; h <= DEMO_GOLFBIL.lastStart; h++) {
        const n = demoFreeCarts(day, h, 6, day % 7);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(6);
        any += n;
      }
      expect(any).toBeGreaterThan(0);
    }
  });

  it("protimer: arbeidsdagen holder seg innenfor åpningstiden, og annenhver pro har fri mandag", () => {
    for (let d = 0; d < 14; d++) {
      const day = demoProDay(d, 0, (d + 3) % 7)!;
      expect(day.busy.every(([a, b]) => a >= day.open && b <= day.close)).toBe(true);
      expect(day.busy.length).toBeLessThan((day.close - day.open) / 30);
    }
    expect(demoProDay(0, 1, 1)).toBeNull();
    expect(demoProDay(0, 0, 1)).not.toBeNull();
  });
});

describe("kommende bookinger (Meg)", () => {
  it.each([3, 14, 23])("har en golfbil med åpen frist for mat og drikke og en under 24 timer (kl. %i)", (hour) => {
    const now = new Date(2026, 5, 10, hour, 20).getTime();
    const list = demoMoreBookings(now, { carts: true, pro: "Gavin Hinds" });
    const carts = list.filter((b) => b.module === "golfbil");
    expect(carts.some((b) => b.startsAt - now > 24 * 3_600_000)).toBe(true);
    expect(carts.some((b) => b.startsAt - now < 24 * 3_600_000)).toBe(true);
    expect(list.map((b) => b.startsAt)).toEqual([...list.map((b) => b.startsAt)].sort((a, b) => a - b));
  });
  it("uten golfbiler og pro er lista tom", () => {
    expect(demoMoreBookings(Date.now(), { carts: false })).toEqual([]);
  });
});
