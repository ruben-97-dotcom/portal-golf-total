import { describe, expect, it } from "vitest";
import { CLUBS } from "@/config/clubs";
import { enabledModules, navTabs, nearestClub, normalizeQuery, searchClubs } from "./clubs";
import type { ClubConfig } from "./types";

const clubs = [...CLUBS];
const by = (slug: string) => clubs.find((c) => c.slug === slug)!;

describe("searchClubs", () => {
  it("gir alle klubbene alfabetisk når søket er tomt", () => {
    expect(searchClubs(clubs, "  ").map((c) => c.slug)).toEqual(["haugaland", "karmoy", "nordvegen", "sola"]);
  });

  it("finner på navn, kortnavn og sted, uten å bry seg om store bokstaver", () => {
    expect(searchClubs(clubs, "karmøy").map((c) => c.slug)).toEqual(["karmoy"]);
    expect(searchClubs(clubs, "SOLA GK").map((c) => c.slug)).toEqual(["sola"]);
    expect(searchClubs(clubs, "sveio").map((c) => c.slug)).toEqual(["haugaland"]);
    expect(searchClubs(clubs, "nordvegen golfklubb").map((c) => c.slug)).toEqual(["nordvegen"]);
  });

  it("gir tom liste når ingenting passer", () => {
    expect(searchClubs(clubs, "bergen")).toEqual([]);
  });

  it("normaliserer golfklubb til gk", () => {
    expect(normalizeQuery("Sola Golfklubb!")).toBe("sola gk");
  });
});

describe("nearestClub", () => {
  it("finner nærmeste klubb", () => {
    // Ved hull 8 på Nordvegen.
    expect(nearestClub(clubs, { lat: 59.4006689, lng: 5.2426647 })?.club.slug).toBe("nordvegen");
    // Stavanger lufthavn Sola.
    expect(nearestClub(clubs, { lat: 58.8767, lng: 5.6378 })?.club.slug).toBe("sola");
  });

  it("gir null uten klubber", () => {
    expect(nearestClub([], { lat: 59, lng: 5 })).toBeNull();
  });
});

describe("navTabs", () => {
  it("viser SafeGolf-fanen bare for SafeGolf-klubber", () => {
    expect(navTabs(by("nordvegen"))).toEqual(["home", "book", "shop", "safegolf", "me"]);
    expect(navTabs(by("karmoy"))).toEqual(["home", "book", "me"]);
    expect(navTabs(by("sola"))).toEqual(["home", "book", "shop", "me"]);
  });

  it("skjuler Book og Butikk når klubben ikke har noe der", () => {
    const off = Object.fromEntries(Object.keys(by("sola").features.modules).map((k) => [k, false]));
    const club: ClubConfig = { ...by("sola"), features: { safegolf: false, modules: off as ClubConfig["features"]["modules"] } };
    expect(navTabs(club)).toEqual(["home", "me"]);
    expect(enabledModules(club)).toEqual([]);
  });

  it("gir modulene i fast rekkefølge", () => {
    expect(enabledModules(by("karmoy"))).toEqual(["simulator", "golfbil", "protime", "startid", "ballmaskin", "kurs", "feilmelding"]);
  });
});
