import { describe, expect, it } from "vitest";
import { byMonth, signupState, spotsLeft, upcomingTournaments, type Tournament } from "./tournaments";

const at = (m: number, d: number) => new Date(2027, m - 1, d, 9).getTime();
const make = (id: string, o: Partial<Tournament> = {}): Tournament => ({
  id, name: id, clubName: "K", city: "S", location: { lat: 59.41, lng: 5.27 }, startsAt: at(6, 1), signupBy: at(5, 25),
  format: "stableford", holes: 18, maxHcp: null, priceNok: 300, spots: 60, taken: 10, ...o,
});
const NOW = at(5, 1);
const haugesund = { lat: 59.41, lng: 5.27 };

describe("turneringer", () => {
  it("viser bare kommende, tidligst først", () => {
    const hits = upcomingTournaments([make("juli", { startsAt: at(7, 1) }), make("april", { startsAt: at(4, 1) }), make("juni")], NOW);
    expect(hits.map((h) => h.tournament.id)).toEqual(["juni", "juli"]);
    expect(hits[0]?.meters).toBeNull();
  });
  it("i nærheten tar bare med dem innen kjøreavstand, og ingen uten posisjon", () => {
    const list = [make("nær"), make("oslo", { location: { lat: 59.91, lng: 10.75 } })];
    expect(upcomingTournaments(list, NOW, { position: haugesund, near: true }).map((h) => h.tournament.id)).toEqual(["nær"]);
    expect(upcomingTournaments(list, NOW, { near: true })).toEqual([]);
    expect(upcomingTournaments(list, NOW, { position: haugesund })).toHaveLength(2);
  });
  it("filtrerer på spilleform", () => {
    expect(upcomingTournaments([make("a"), make("b", { format: "scramble" })], NOW, { format: "scramble" }).map((h) => h.tournament.id)).toEqual(["b"]);
  });
  it("sier om det er plass", () => {
    expect(signupState(make("a"), NOW)).toBe("open");
    expect(signupState(make("a", { taken: 56 }), NOW)).toBe("few");
    expect(signupState(make("a", { taken: 60 }), NOW)).toBe("full");
    expect(signupState(make("a"), at(5, 26))).toBe("closed");
    expect(spotsLeft(make("a", { taken: 70 }))).toBe(0);
  });
  it("deler i måneder", () => {
    const hits = upcomingTournaments([make("a"), make("b", { startsAt: at(6, 9) }), make("c", { startsAt: at(8, 1) })], NOW);
    expect(byMonth(hits).map((g) => [g.month, g.hits.length])).toEqual([[5, 2], [7, 1]]);
  });
});
