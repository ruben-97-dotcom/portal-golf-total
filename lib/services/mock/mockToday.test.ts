import { describe, expect, it } from "vitest";
import { findClub } from "@/config/clubs";
import { buildDemoToday, MockTodayService } from "./mockToday";
import { StaticClubRepository } from "./staticClubs";

const now = new Date(2026, 11, 4, 12, 45).getTime(); // fredag
const nordvegen = findClub("nordvegen")!;
const karmoy = findClub("karmoy")!;

describe("demodata for forsiden", () => {
  it("gir en simulatortime kl. 18 i dag bare til den som er logget inn", () => {
    const b = buildDemoToday(nordvegen, "p1", now).nextBooking!;
    expect(new Date(b.startsAt).getHours()).toBe(18);
    expect(new Date(b.startsAt).getDate()).toBe(4);
    expect(b.code).toMatch(/^\d{4}$/);
    expect(buildDemoToday(nordvegen, null, now).nextBooking).toBeNull();
  });

  it("flytter timen til i morgen når klokka er passert", () => {
    const late = new Date(2026, 11, 4, 17, 50).getTime();
    expect(new Date(buildDemoToday(nordvegen, "p1", late).nextBooking!.startsAt).getDate()).toBe(5);
  });

  it("viser saldo bare for innloggede, og ingen status for moduler klubben ikke har", () => {
    expect(buildDemoToday(nordvegen, "p1", now).modules.ballmaskin).toEqual({ kind: "balance", nok: 240 });
    expect(buildDemoToday(nordvegen, null, now).modules.ballmaskin).toBeUndefined();
    expect(buildDemoToday(karmoy, null, now).modules.scooter).toBeUndefined();
  });

  it("har SafeGolf-tall bare for SafeGolf-klubber", () => {
    expect(buildDemoToday(nordvegen, null, now).safegolf?.camerasLive).toBe(7);
    expect(buildDemoToday(karmoy, null, now).safegolf).toBeNull();
  });

  it("protimen er neste torsdag kl. 10", () => {
    const at = new Date((buildDemoToday(nordvegen, null, now).modules.protime as { at: number }).at);
    expect([at.getDay(), at.getHours(), at.getDate()]).toEqual([4, 10, 10]);
  });

  it("gir samme objekt hver gang (stabil referanse for useSyncExternalStore)", () => {
    const s = new MockTodayService({ now: () => now }, new StaticClubRepository());
    expect(s.snapshot("nordvegen", "p1")).toBe(s.snapshot("nordvegen", "p1"));
  });
});
