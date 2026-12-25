import { describe, expect, it } from "vitest";
import { CLUBS } from "@/config/clubs";
import { clubPlaceName, enabledModules, initialsOf, navTabs, navTabsInBar, nearestClub, normalizeQuery, searchClubs, byDistance, clubsWith, PLAY_MODULES } from "./clubs";
import type { ClubConfig } from "./types";

const clubs = [...CLUBS];
const by = (slug: string) => clubs.find((c) => c.slug === slug)!;

describe("searchClubs", () => {
  it("gir alle klubbene alfabetisk når søket er tomt", () => {
    expect(searchClubs(clubs, "  ").map((c) => c.slug)).toEqual(["golf-test", "haugaland", "haugaland-test", "karmoy", "nordvegen", "sola"]);
  });

  it("finner på navn, kortnavn og sted, uten å bry seg om store bokstaver", () => {
    expect(searchClubs(clubs, "karmøy").map((c) => c.slug)).toEqual(["karmoy"]);
    expect(searchClubs(clubs, "SOLA GK").map((c) => c.slug)).toEqual(["sola"]);
    expect(searchClubs(clubs, "sveio").map((c) => c.slug)).toEqual(["haugaland", "haugaland-test"]);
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
    expect(navTabs(by("karmoy"))).toEqual(["home", "book", "shop", "me"]);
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

describe("forsiden", () => {
  it("henter stedsnavnet fra klubbnavnet", () => {
    expect(clubPlaceName(by("nordvegen"))).toBe("Nordvegen");
    expect(clubPlaceName(by("karmoy"))).toBe("Karmøy");
    expect(clubPlaceName({ name: "Sola GK" })).toBe("Sola");
  });

  it("setter SafeGolf midt i bunnmenyen, og bare for SafeGolf-klubber", () => {
    expect(navTabsInBar(by("nordvegen"))).toEqual(["home", "book", "safegolf", "shop", "me"]);
    expect(navTabsInBar(by("sola"))).toEqual(["home", "book", "shop", "me"]);
    expect(navTabsInBar(by("karmoy"))).toEqual(["home", "book", "shop", "me"]);
    // Koblede klubber har Info i stedet for Meg, som ligger øverst til høyre.
    for (const slug of ["golf-test", "haugaland-test"]) expect(navTabsInBar(by(slug))).toEqual(["home", "book", "safegolf", "shop", "info"]);
  });

  it("lager initialer", () => {
    expect(initialsOf("Ola", "Nordmann")).toBe("ON");
  });
});

describe("forsiden på tvers av klubbene", () => {
  it("sorterer nærmest først, med testkunden sist", () => {
    const sola = CLUBS.find((c) => c.slug.includes("sola"))!;
    const rows = byDistance(CLUBS, sola.location);
    expect(rows[0]?.club.slug).toBe(sola.slug);
    expect(rows.at(-1)?.club.test).toBe(true);
    expect(byDistance(CLUBS, null).every((r) => r.meters === null)).toBe(true);
  });
  it("viser bare klubber som har det man vil gjøre", () => {
    for (const m of PLAY_MODULES) expect(clubsWith(CLUBS, m).every((c) => c.features.modules[m])).toBe(true);
  });
  it("ingen klubb har adressen til en av fanene", () => {
    expect(CLUBS.some((c) => ["spill", "turneringer", "meg", "store", "demo", "api"].includes(c.slug))).toBe(false);
  });
});
