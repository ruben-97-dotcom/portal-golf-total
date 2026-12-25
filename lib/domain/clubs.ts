/**
 * Klubbvelgeren: søk og «nærmeste klubb». Rene funksjoner.
 */
import { haversine } from "./geo";
import type { ClubConfig, LatLng, ModuleId } from "./types";
import { MODULE_IDS } from "./types";

/** Små bokstaver, æøå beholdt, og «gk»/«golfklubb» likestilt, så «sola gk» finner Sola Golfklubb. */
export function normalizeQuery(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFC")
    .replace(/\bgolfklubb\b/g, "gk")
    .replace(/[^a-z0-9æøåäö ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Klubber som matcher søket (navn, kortnavn eller sted), sortert alfabetisk. Tomt søk gir alle. */
export function searchClubs(clubs: ClubConfig[], query: string): ClubConfig[] {
  const q = normalizeQuery(query);
  const sorted = [...clubs].sort((a, b) => a.name.localeCompare(b.name, "nb"));
  if (!q) return sorted;
  const words = q.split(" ");
  return sorted.filter((c) => {
    const hay = normalizeQuery(`${c.name} ${c.shortName} ${c.address.city}`);
    return words.every((w) => hay.includes(w));
  });
}

export interface NearestClub {
  club: ClubConfig;
  meters: number;
}

/** Klubben nærmest posisjonen, eller null når lista er tom. */
export function nearestClub(clubs: ClubConfig[], position: LatLng): NearestClub | null {
  let best: NearestClub | null = null;
  for (const club of clubs) {
    if (club.test) continue;
    const meters = haversine(position, club.location);
    if (!best || meters < best.meters) best = { club, meters };
  }
  return best;
}

/** Klubbene med avstand, nærmest først. Uten posisjon står rekkefølgen, og testkunden har aldri noen avstand å vise. */
export function byDistance(clubs: readonly ClubConfig[], position: LatLng | null): { club: ClubConfig; meters: number | null }[] {
  const rows = clubs.map((club) => ({ club, meters: position ? haversine(position, club.location) : null }));
  return position ? rows.sort((a, b) => Number(!!a.club.test) - Number(!!b.club.test) || a.meters! - b.meters!) : rows;
}

/** Det man kan gjøre hos en klubb man ikke er medlem i (Spill-fanen på forsiden). */
export const PLAY_MODULES: readonly ModuleId[] = ["startid", "simulator", "ballmaskin", "protime", "kurs", "golfbil", "scooter"];

/** Klubbene som har modulen, alfabetisk. */
export function clubsWith(clubs: readonly ClubConfig[], m: ModuleId): ClubConfig[] {
  return clubs.filter((c) => c.features.modules[m]).sort((a, b) => a.name.localeCompare(b.name, "nb"));
}

/** Er du lenger unna enn dette, åpner vi ikke klubben av oss selv – du står neppe på banen. */
export const NEAREST_AUTO_OPEN_METERS = 30_000;

/** Modulene klubben har slått på, i fast rekkefølge. */
export function enabledModules(club: ClubConfig): ModuleId[] {
  return MODULE_IDS.filter((m) => club.features.modules[m]);
}

export type NavTab = "home" | "book" | "shop" | "safegolf" | "me" | "info";

const BOOKING_MODULES: ModuleId[] = ["simulator", "golfbil", "scooter", "protime", "startid"];

/**
 * Fanene i bunnmenyen: Hjem · Book · Butikk · (SafeGolf) · Meg.
 * Book og Butikk vises bare når klubben har noe der (butikken selger også rangeballer og klippekort). SafeGolf vises bare for SafeGolf-klubber –
 * klubber uten SafeGolf ser ingen spor av den.
 */
export function navTabs(club: ClubConfig): NavTab[] {
  const m = club.features.modules;
  const tabs: NavTab[] = ["home"];
  if (BOOKING_MODULES.some((b) => m[b])) tabs.push("book");
  if (m.butikk || m.ballmaskin) tabs.push("shop");
  if (club.features.safegolf) tabs.push("safegolf");
  // Koblede klubber: Meg ligger øverst til høyre, så plassen brukes til Info. Foreløpig bare testkundene.
  tabs.push(club.syntriq ? "info" : "me");
  return tabs;
}

/** Stedsnavnet i klubbnavnet, til «Klar for golf på Nordvegen?»: «Nordvegen Golfklubb» → «Nordvegen». */
export function clubPlaceName(club: Pick<ClubConfig, "name">): string {
  return club.name.replace(/\s+(golfklubb|golfklub|golf club|gk)$/i, "").trim();
}

/**
 * Fanene i den rekkefølgen bunnmenyen viser dem: SafeGolf står i midten som en hevet knapp
 * (Hjem · Book · SafeGolf · Butikk · Meg, eller Info hos koblede klubber).
 */
export function navTabsInBar(club: ClubConfig): NavTab[] {
  const tabs = navTabs(club).filter((t) => t !== "safegolf");
  if (!club.features.safegolf) return tabs;
  const mid = Math.floor(tabs.length / 2);
  return [...tabs.slice(0, mid), "safegolf", ...tabs.slice(mid)];
}

/** Initialene til profilknappen: «Ola Nordmann» → «ON». */
export function initialsOf(firstName: string, lastName: string): string {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase();
}
