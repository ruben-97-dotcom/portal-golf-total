/**
 * DEMODATA: det forsiden viser for i dag. Oppdiktet, men plausibelt: en simulatortime kl. 18 for den som er
 * logget inn, ledige golfbiler, neste protime og en saldo til ballmaskinen. Erstattes av bookingmotoren (fase 2),
 * kreditter (fase 4), kurs (fase 5) og SafeGolf (fase 7).
 */
import type { ClubConfig, EpochMs, SafeGolfLive, TodaySummary } from "@/lib/domain/types";
import type { Clock, ClubRepository, TodayService } from "../types";

const SAFEGOLF_DEMO: Record<string, SafeGolfLive> = {
  nordvegen: { camerasLive: 7, holesWithPeople: 2, greenkeepersOut: 1 },
  haugaland: { camerasLive: 5, holesWithPeople: 1, greenkeepersOut: 1 },
};

const EMPTY: TodaySummary = { nextBooking: null, modules: {}, safegolf: null };

/** Klokkeslett i dag (lokal tid), eller i morgen hvis det er passert. */
function atHour(now: EpochMs, hour: number, minute = 0, notBefore = now): EpochMs {
  const d = new Date(now);
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() <= notBefore) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** Neste gang ukedagen `weekday` (0 = søndag) kl. `hour`. */
function nextWeekday(now: EpochMs, weekday: number, hour: number): EpochMs {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  if (d.getTime() <= now) d.setDate(d.getDate() + 7);
  return d.getTime();
}

export function buildDemoToday(club: ClubConfig, profileId: string | null, now: EpochMs): TodaySummary {
  // Klubber som er koblet til portalen skal aldri vise oppdiktede tall.
  if (club.syntriq) return EMPTY;
  const m = club.features.modules;
  const summary: TodaySummary = { nextBooking: null, modules: {}, safegolf: club.features.safegolf ? (SAFEGOLF_DEMO[club.slug] ?? null) : null };

  if (profileId && m.simulator && club.facts.simulators > 0) {
    summary.nextBooking = {
      id: `demo-${club.slug}-sim`,
      clubSlug: club.slug,
      module: "simulator",
      resourceName: `Simulator ${Math.min(2, club.facts.simulators)}`,
      startsAt: atHour(now, 18, 0, now + 30 * 60_000),
      durationMin: 60,
      code: "4821",
    };
  }
  if (m.simulator) summary.modules.simulator = { kind: "freeFrom", at: Math.max(atHour(now, 19), Math.ceil(now / 3_600_000) * 3_600_000) };
  if (m.golfbil && club.facts.carts > 0) summary.modules.golfbil = { kind: "freeCount", count: Math.min(4, club.facts.carts) };
  if (m.protime) summary.modules.protime = { kind: "nextSlot", at: nextWeekday(now, 4, 10) };
  if (m.ballmaskin && profileId) summary.modules.ballmaskin = { kind: "balance", nok: 240 };
  if (m.kurs) summary.modules.kurs = { kind: "seatsLeft", count: 3 };
  if (m.scooter) summary.modules.scooter = { kind: "freeNow" };
  return summary;
}

export class MockTodayService implements TodayService {
  private cache = new Map<string, TodaySummary>();
  constructor(
    private clock: Clock,
    private clubs: ClubRepository,
  ) {}

  snapshot(slug: string, profileId: string | null): TodaySummary {
    const key = `${slug}|${profileId ?? ""}`;
    let s = this.cache.get(key);
    if (!s) {
      const club = this.clubs.get(slug);
      s = club ? buildDemoToday(club, profileId, this.clock.now()) : EMPTY;
      this.cache.set(key, s);
    }
    return s;
  }
  subscribe() {
    return () => {};
  }
}
