import { describe, expect, it } from "vitest";
import { byMonth, canSignUp, golferProblem, hcpLabel, parseHcp, parseTournaments, signupState, spotsLeft, upcomingTournaments, type Tournament } from "./tournaments";

const at = (m: number, d: number) => new Date(2027, m - 1, d, 9).getTime();
const make = (id: string, o: Partial<Tournament> = {}): Tournament => ({
  id, name: id, clubSlug: "k", portalSlug: "k", clubName: "K", city: "S", location: { lat: 59.41, lng: 5.27 }, startsAt: at(6, 1), endsAt: at(6, 2), opensAt: at(4, 1), closesAt: at(5, 25),
  format: "Stableford", description: null, holes: 18, maxHcp: null, priceNok: 450, memberPriceNok: 250, membersOnly: false, waitlist: true, spots: 60, taken: 10, waiting: 0, ...o,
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
  it("sier om man kan melde seg på", () => {
    expect(signupState(make("a"), at(3, 1))).toBe("soon");
    expect(signupState(make("a"), NOW)).toBe("open");
    expect(signupState(make("a", { spots: null, taken: 500 }), NOW)).toBe("open");
    expect(signupState(make("a", { taken: 56 }), NOW)).toBe("few");
    expect(signupState(make("a", { taken: 60 }), NOW)).toBe("waitlist");
    expect(signupState(make("a", { taken: 60, waitlist: false }), NOW)).toBe("full");
    expect(signupState(make("a"), at(5, 26))).toBe("closed");
    expect(signupState(make("a"), at(5, 25))).toBe("closed");
    expect(["soon", "open", "few", "waitlist", "full", "closed"].filter((s) => canSignUp(s as never))).toEqual(["open", "few", "waitlist"]);
  });
  it("en ledig plass går til dem som alt venter", () => {
    expect(spotsLeft(make("a", { taken: 59, waiting: 2 }))).toBe(0);
    expect(spotsLeft(make("a", { taken: 59, waiting: 2, waitlist: false }))).toBe(1);
    expect(spotsLeft(make("a", { taken: 70 }))).toBe(0);
    expect(spotsLeft(make("a", { spots: null }))).toBeNull();
  });
  it("leser handicap, også pluss", () => {
    expect(["24,5", "+1,2", "0", " 36 ", "54.0", "55", "+11", "abc", "", "12,34"].map(parseHcp)).toEqual([24.5, -1.2, 0, 36, 54, null, null, null, null, null]);
    expect([24.5, -1.2, 0].map(hcpLabel)).toEqual(["24,5", "+1,2", "0"]);
  });
  it("den som ikke er medlem, må oppgi klubb og medlemsnummer", () => {
    const t = make("a", { maxHcp: 36 });
    const g = { hcp: "24,5", homeClub: "", memberNo: "" };
    expect(golferProblem(g, t, true)).toBeNull();
    expect(golferProblem({ ...g, hcp: "" }, t, true)).toBe("hcp");
    expect(golferProblem({ ...g, hcp: "36,1" }, t, true)).toBe("tooHigh");
    expect(golferProblem({ ...g, hcp: "+2" }, t, true)).toBeNull();
    expect(golferProblem(g, t, false)).toBe("homeClub");
    expect(golferProblem({ ...g, homeClub: "Sola GK" }, t, false)).toBe("memberNo");
    expect(golferProblem({ ...g, homeClub: "Sola GK", memberNo: "22-1234" }, t, false)).toBeNull();
  });
  it("leser svaret fra portalen, og hopper over klubber som ikke er i appen", () => {
    const clubs = [{ slug: "min", name: "Min GK", address: { city: "Byen" }, location: haugesund, syntriq: { slug: "min-portal" } }] as never;
    const row = { id: "1", slug: "min-portal", klubb: "x", navn: "Cup", starter: "2027-06-01T07:00:00Z", slutter: "2027-06-01T13:00:00Z", hull: 18, aapner: "2027-04-01T10:00:00Z", stenger: "2027-05-30T16:00:00Z", plasser: null, venteliste: true, pris_ore: 45000, medlemspris_ore: 0, maks_hcp: null, bare_medlemmer: false, form: " ", beskrivelse: null, paameldt: 3, paa_vent: 0 };
    expect(parseTournaments([row, { ...row, slug: "annen" }, { ...row, starter: null }, null], clubs)).toEqual([
      expect.objectContaining({ id: "1", clubSlug: "min", portalSlug: "min-portal", clubName: "Min GK", city: "Byen", priceNok: 450, memberPriceNok: 0, spots: null, format: null, taken: 3, opensAt: Date.parse(row.aapner) }),
    ]);
    expect(parseTournaments({ feil: 1 }, clubs)).toEqual([]);
  });
  it("deler i måneder", () => {
    const hits = upcomingTournaments([make("a"), make("b", { startsAt: at(6, 9) }), make("c", { startsAt: at(8, 1) })], NOW);
    expect(byMonth(hits).map((g) => [g.month, g.hits.length])).toEqual([[5, 2], [7, 1]]);
  });
});
