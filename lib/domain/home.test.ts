import { describe, expect, it } from "vitest";
import { CLUBS } from "@/config/clubs";
import { homeStats, homeTiles, splitClubName } from "./home";
import type { ClubConfig, TodaySummary } from "./types";

const club = (slug: string): ClubConfig => {
  const c = CLUBS.find((x) => x.slug === slug);
  if (!c) throw new Error(slug);
  return c;
};
const withModules = (c: ClubConfig, on: Partial<ClubConfig["features"]["modules"]>): ClubConfig => ({
  ...c,
  features: { ...c.features, modules: { ...c.features.modules, ...on } },
});

const today: TodaySummary = {
  nextBooking: null,
  safegolf: null,
  modules: {
    simulator: { kind: "freeFrom", at: 0 },
    golfbil: { kind: "freeCount", count: 4 },
    ballmaskin: { kind: "balance", nok: 240 },
    kurs: { kind: "seatsLeft", count: 3 },
  },
};

describe("splitClubName", () => {
  it("gir det siste ordet for seg", () => {
    expect(splitClubName("Nordvegen Golfklubb")).toEqual(["Nordvegen", "Golfklubb"]);
    expect(splitClubName("Sola GK")).toEqual(["Sola", "GK"]);
    expect(splitClubName("Haugaland")).toEqual(["Haugaland", ""]);
  });
});

describe("homeStats", () => {
  const all = withModules(club("nordvegen"), { simulator: true, golfbil: true, ballmaskin: true, kurs: true });
  it("viser golfbiler, simulator og kurs når man er logget ut", () => {
    expect(homeStats(all, today, false).map((s) => s.id)).toEqual(["carts", "simulator", "courses"]);
  });
  it("viser saldo, golfbiler og kurs når man er logget inn", () => {
    expect(homeStats(all, today, true).map((s) => s.id)).toEqual(["balance", "carts", "courses"]);
  });
  it("hopper over moduler klubben ikke har", () => {
    const noCarts = withModules(all, { golfbil: false });
    expect(homeStats(noCarts, today, false).map((s) => s.id)).toEqual(["simulator", "courses", "balance"]);
  });
  it("viser ikke saldo uten tall (utlogget)", () => {
    const { ballmaskin: _, ...rest } = today.modules;
    const t = { ...today, modules: rest };
    expect(homeStats(withModules(all, { golfbil: false }), t, false).map((s) => s.id)).toEqual(["simulator", "courses"]);
  });
});

describe("homeTiles", () => {
  it("legger simulator og bestilling over hele bredden og resten i par", () => {
    const c = withModules(club("nordvegen"), { simulator: true, golfbil: true, protime: true, ballmaskin: true, kurs: true, butikk: true });
    expect(homeTiles(c)).toEqual([
      { module: "simulator", wide: true },
      { module: "golfbil", wide: false },
      { module: "protime", wide: false },
      { module: "ballmaskin", wide: false },
      { module: "kurs", wide: false },
      { module: "butikk", wide: true },
    ]);
  });
  it("lar en flis som står alene gå over hele bredden", () => {
    const c = withModules(club("nordvegen"), { simulator: false, golfbil: false, protime: true, ballmaskin: true, kurs: true, butikk: false });
    expect(homeTiles(c).map((s) => s.wide)).toEqual([false, false, true]);
  });
});
