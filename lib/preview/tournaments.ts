/**
 * DEMODATA: turneringer til forsiden, til klubbene kan legge dem inn i portalen. Klubbene er oppdiktet (og testkunden),
 * så ingen ekte klubb får en turnering den ikke har. Siden sier at det er eksempler, og ingen kan melde seg på.
 */
import type { Tournament } from "@/lib/domain/tournaments";
import type { ClubConfig, EpochMs } from "@/lib/domain/types";

const DAY = 86_400_000;

export function demoTournaments(now: EpochMs): Tournament[] {
  const today = new Date(now);
  // Utendørs er det sesong fra april. Fra september viser vi neste år.
  const year = today.getMonth() >= 8 ? today.getFullYear() + 1 : today.getFullYear();
  const summer = (month: number, day: number, hour = 9) => new Date(year, month - 1, day, hour).getTime();
  const soon = (days: number, hour: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + days, hour).getTime();
  const test = { clubName: "Golf Test", city: "Testbane", location: { lat: 59.4138, lng: 5.268 } };
  const rows: Omit<Tournament, "id" | "signupBy">[] = [
    { ...test, name: "Vintercup på simulator", startsAt: soon(12, 18), format: "simulator", holes: 18, maxHcp: null, priceNok: 250, spots: 24, taken: 20 },
    { clubName: "Eksempelklubben Bergen", city: "Bergen", location: { lat: 60.39, lng: 5.32 }, name: "Innendørs lagcup", startsAt: soon(25, 17), format: "simulator", holes: 9, maxHcp: null, priceNok: 200, spots: 32, taken: 11 },
    { ...test, name: "Åpningsturneringen", startsAt: summer(4, 24), format: "stableford", holes: 18, maxHcp: 54, priceNok: 350, spots: 72, taken: 31 },
    { clubName: "Eksempelklubben Stavanger", city: "Stavanger", location: { lat: 58.97, lng: 5.73 }, name: "Vårscramble", startsAt: summer(5, 8, 10), format: "scramble", holes: 18, maxHcp: null, priceNok: 400, spots: 80, taken: 80 },
    { clubName: "Eksempelklubben Oslo", city: "Oslo", location: { lat: 59.95, lng: 10.7 }, name: "Oslo Open for klubbspillere", startsAt: summer(6, 5), format: "slagspill", holes: 18, maxHcp: 18, priceNok: 550, spots: 90, taken: 52 },
    { ...test, name: "Sankthans-scramble", startsAt: summer(6, 23, 17), format: "scramble", holes: 9, maxHcp: null, priceNok: 300, spots: 60, taken: 22 },
    { clubName: "Eksempelklubben Trondheim", city: "Trondheim", location: { lat: 63.43, lng: 10.4 }, name: "Midnattsgolf", startsAt: summer(7, 3, 20), format: "stableford", holes: 18, maxHcp: 36, priceNok: 450, spots: 64, taken: 40 },
    { clubName: "Eksempelklubben Kristiansand", city: "Kristiansand", location: { lat: 58.15, lng: 8.0 }, name: "Sørlandscup", startsAt: summer(8, 14), format: "stableford", holes: 18, maxHcp: 54, priceNok: 400, spots: 88, taken: 37 },
  ];
  return rows.map((r, i) => ({ ...r, id: `eksempel-${i + 1}`, signupBy: r.startsAt - 3 * DAY }));
}

/** Turneringene på Info-siden til klubben. Bare testkundene har eksempler; en ekte klubb får aldri en den ikke har. */
export function demoClubTournaments(club: Pick<ClubConfig, "name" | "test" | "address" | "location">, now: EpochMs): Tournament[] {
  if (!club.test) return [];
  return demoTournaments(now)
    .filter((t) => t.clubName === "Golf Test")
    .map((t) => ({ ...t, clubName: club.name, city: club.address.city, location: club.location }));
}
