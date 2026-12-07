import { describe, expect, it } from "vitest";
import { DEMO_OFFERS, DEMO_SIMULATOR, discountPercent, RANGEKORT_PER_BUCKET, SIM10_PER_HOUR } from "./demoData";

describe("demodata (forhåndsvisning)", () => {
  it("regner rabatten som designet viser", () => {
    expect(discountPercent(DEMO_OFFERS.rangekort)).toBe(20);
    expect(discountPercent(DEMO_OFFERS.protime5)).toBe(12);
    expect(discountPercent(DEMO_OFFERS.kveld)).toBe(26);
    expect(discountPercent(DEMO_OFFERS.sim10)).toBe(17);
  });
  it("har prisene per time og bøtte", () => {
    expect(SIM10_PER_HOUR).toBe(250);
    expect(RANGEKORT_PER_BUCKET).toBe(40);
  });
  it("har siste ledige blant de ledige timene", () => {
    for (const [sim, hour] of Object.entries(DEMO_SIMULATOR.lastFree)) expect(DEMO_SIMULATOR.free[Number(sim)]).toContain(hour);
  });
});
