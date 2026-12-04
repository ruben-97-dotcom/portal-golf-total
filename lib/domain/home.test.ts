import { describe, expect, it } from "vitest";
import { CLUBS } from "@/config/clubs";
import { bookCarousel } from "./home";
import type { ClubConfig } from "./types";

const nordvegen = CLUBS.find((c) => c.slug === "nordvegen") as ClubConfig;
const withModules = (c: ClubConfig, on: Partial<ClubConfig["features"]["modules"]>): ClubConfig => ({
  ...c,
  features: { ...c.features, modules: { ...c.features.modules, ...on } },
});

describe("bookCarousel", () => {
  it("viser kortene i fast rekkefølge", () => {
    const all = withModules(nordvegen, { simulator: true, golfbil: true, protime: true, kurs: true, scooter: true, butikk: true });
    expect(bookCarousel(all)).toEqual(["simulator", "golfbil", "protime", "kurs", "scooter", "butikk"]);
  });
  it("skjuler moduler klubben ikke har", () => {
    const some = withModules(nordvegen, { simulator: false, golfbil: true, protime: true, kurs: false, scooter: false, butikk: true });
    expect(bookCarousel(some)).toEqual(["golfbil", "protime", "butikk"]);
  });
});
