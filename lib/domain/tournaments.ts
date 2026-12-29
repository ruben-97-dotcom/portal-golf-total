/** Turneringene klubbene har lagt ut i portalen, og reglene for påmelding. Rene funksjoner; databasen avgjør alltid til slutt. */
import { haversine } from "./geo";
import type { ClubConfig, EpochMs, LatLng } from "./types";

export interface Tournament {
  id: string;
  name: string;
  /** Klubben i appen, og navnet i portalen. */
  clubSlug: string;
  portalSlug: string;
  clubName: string;
  city: string;
  location: LatLng;
  startsAt: EpochMs;
  endsAt: EpochMs;
  holes: number;
  /** Når påmeldingen åpner og stenger. */
  opensAt: EpochMs;
  closesAt: EpochMs;
  /** Det klubben har skrevet, for eksempel «Stableford». */
  format: string | null;
  description: string | null;
  /** Høyeste HCP som får være med. null = alle. */
  maxHcp: number | null;
  priceNok: number;
  /** For dem klubben har bekreftet som medlemmer. */
  memberPriceNok: number;
  membersOnly: boolean;
  waitlist: boolean;
  /** null = ingen grense. */
  spots: number | null;
  taken: number;
  waiting: number;
}

/** Det spilleren fyller ut i tillegg til navn, mobil og e-post. Klubb og nummer bare for dem som ikke er medlem. */
export interface GolferInfo {
  hcp: string;
  homeClub: string;
  memberNo: string;
}

/** «I nærheten» er så langt man gjerne kjører for en turnering. */
export const NEARBY_METERS = 100_000;

export interface TournamentHit {
  tournament: Tournament;
  /** null når telefonen ikke har sagt hvor den er. */
  meters: number | null;
}

/** Turneringene som ikke har startet, tidligst først. `near` tar bare med dem i nærheten av posisjonen. */
export function upcomingTournaments(list: readonly Tournament[], now: EpochMs, opts: { position?: LatLng | null; near?: boolean } = {}): TournamentHit[] {
  const { position = null, near = false } = opts;
  return list
    .filter((t) => t.startsAt > now)
    .map((tournament) => ({ tournament, meters: position ? haversine(position, tournament.location) : null }))
    .filter((h) => !near || (h.meters !== null && h.meters <= NEARBY_METERS))
    .sort((a, b) => a.tournament.startsAt - b.tournament.startsAt);
}

/** «few» når det er fem plasser eller færre igjen, «waitlist» når det er fullt og man kan stille seg i kø. */
export type SignupState = "soon" | "open" | "few" | "waitlist" | "full" | "closed";

export function signupState(t: Tournament, now: EpochMs): SignupState {
  if (now < t.opensAt) return "soon";
  if (now >= t.closesAt) return "closed";
  const left = spotsLeft(t);
  if (left === null) return "open";
  if (left > 0) return left <= 5 ? "few" : "open";
  return t.waitlist ? "waitlist" : "full";
}

export const canSignUp = (s: SignupState): boolean => s === "open" || s === "few" || s === "waitlist";

/** null = ingen grense. En ledig plass går til dem som alt venter, så den er ikke ledig for andre. */
export const spotsLeft = (t: Tournament): number | null => (t.spots === null ? null : Math.max(0, t.spots - t.taken - (t.waitlist ? t.waiting : 0)));

/** «24,5», «+1,2» og «36». Plusshandicap blir minus. null når det ikke er et handicap. */
export function parseHcp(s: string): number | null {
  const m = /^([+-]?)(\d{1,2}(?:[.,]\d)?)$/.exec(s.trim());
  if (!m) return null;
  const n = (m[1] ? -1 : 1) * Number(m[2]!.replace(",", "."));
  return n >= -10 && n <= 54 ? n : null;
}

/** 24.5 → «24,5», -1.2 → «+1,2». */
export const hcpLabel = (n: number): string => (n < 0 ? "+" : "") + String(Math.abs(n)).replace(".", ",");

export type GolferProblem = "hcp" | "tooHigh" | "homeClub" | "memberNo";
/** Hva som mangler, eller null. Samme krav som databasen. */
export function golferProblem(g: GolferInfo, t: Pick<Tournament, "maxHcp">, member: boolean): GolferProblem | null {
  const hcp = parseHcp(g.hcp);
  if (hcp === null) return "hcp";
  if (t.maxHcp !== null && hcp > t.maxHcp) return "tooHigh";
  if (member) return null;
  if (g.homeClub.trim().length < 2) return "homeClub";
  if (!/^[0-9A-Za-zÆØÅæøå][0-9A-Za-zÆØÅæøå /-]{0,23}$/.test(g.memberNo.trim())) return "memberNo";
  return null;
}

/** `public_golf_turneringer` → turneringene hos klubbene i appen. Ufullstendige rader hoppes over. */
export function parseTournaments(raw: unknown, clubs: readonly Pick<ClubConfig, "slug" | "name" | "address" | "location" | "syntriq">[]): Tournament[] {
  if (!Array.isArray(raw)) return [];
  const time = (v: unknown) => (typeof v === "string" ? Date.parse(v) : NaN);
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return raw.flatMap((r: Record<string, unknown> | null) => {
    const club = r && clubs.find((c) => c.syntriq?.slug === r.slug);
    if (!club || typeof r.id !== "string") return [];
    const t: Tournament = {
      id: r.id, name: text(r.navn) ?? "", clubSlug: club.slug, portalSlug: club.syntriq!.slug, clubName: club.name, city: club.address.city, location: club.location,
      startsAt: time(r.starter), endsAt: time(r.slutter), holes: Number(r.hull) || 18, opensAt: time(r.aapner), closesAt: time(r.stenger),
      format: text(r.form), description: text(r.beskrivelse), maxHcp: typeof r.maks_hcp === "number" ? r.maks_hcp : null,
      priceNok: Number(r.pris_ore) / 100, memberPriceNok: Number(r.medlemspris_ore) / 100, membersOnly: r.bare_medlemmer === true, waitlist: r.venteliste === true,
      spots: typeof r.plasser === "number" ? r.plasser : null, taken: Number(r.paameldt) || 0, waiting: Number(r.paa_vent) || 0,
    };
    return [t.startsAt, t.endsAt, t.opensAt, t.closesAt, t.priceNok, t.memberPriceNok].every(Number.isFinite) ? [t] : [];
  });
}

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
