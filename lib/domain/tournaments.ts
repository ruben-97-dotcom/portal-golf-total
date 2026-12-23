/** Åpne turneringer på tvers av klubbene som bruker Clubkey. Rene funksjoner. */
import { haversine } from "./geo";
import type { EpochMs, LatLng } from "./types";

export type TournamentFormat = "stableford" | "slagspill" | "scramble" | "simulator";
export const TOURNAMENT_FORMATS: readonly TournamentFormat[] = ["stableford", "slagspill", "scramble", "simulator"];

export interface Tournament {
  id: string;
  name: string;
  clubName: string;
  city: string;
  location: LatLng;
  startsAt: EpochMs;
  /** Siste frist for påmelding. */
  signupBy: EpochMs;
  format: TournamentFormat;
  holes: number;
  /** Høyeste HCP som får være med. null = alle. */
  maxHcp: number | null;
  priceNok: number;
  spots: number;
  taken: number;
}

/** «I nærheten» er så langt man gjerne kjører for en turnering. */
export const NEARBY_METERS = 100_000;

export interface TournamentHit {
  tournament: Tournament;
  /** null når telefonen ikke har sagt hvor den er. */
  meters: number | null;
}

/** Turneringene som ikke har startet, tidligst først. `near` tar bare med dem i nærheten av posisjonen. */
export function upcomingTournaments(
  list: readonly Tournament[],
  now: EpochMs,
  opts: { position?: LatLng | null; near?: boolean; format?: TournamentFormat | null } = {},
): TournamentHit[] {
  const { position = null, near = false, format = null } = opts;
  return list
    .filter((t) => t.startsAt > now && (!format || t.format === format))
    .map((tournament) => ({ tournament, meters: position ? haversine(position, tournament.location) : null }))
    .filter((h) => !near || (h.meters !== null && h.meters <= NEARBY_METERS))
    .sort((a, b) => a.tournament.startsAt - b.tournament.startsAt);
}

export type SignupState = "open" | "few" | "full" | "closed";

/** Om man kan melde seg på. «few» når det er fem plasser eller færre igjen. */
export function signupState(t: Tournament, now: EpochMs): SignupState {
  if (now > t.signupBy) return "closed";
  const left = spotsLeft(t);
  return left === 0 ? "full" : left <= 5 ? "few" : "open";
}

export const spotsLeft = (t: Tournament): number => Math.max(0, t.spots - t.taken);

/** Delt i måneder, i samme rekkefølge som listen. */
export function byMonth(hits: readonly TournamentHit[]): { year: number; month: number; hits: TournamentHit[] }[] {
  const out: { year: number; month: number; hits: TournamentHit[] }[] = [];
  for (const h of hits) {
    const d = new Date(h.tournament.startsAt);
    const last = out[out.length - 1];
    if (last && last.year === d.getFullYear() && last.month === d.getMonth()) last.hits.push(h);
    else out.push({ year: d.getFullYear(), month: d.getMonth(), hits: [h] });
  }
  return out;
}
