/**
 * SafeGolf: ANONYM POSISJON. ABSOLUTT REGEL (CLAUDE.md): ingen skal noen gang kunne se hvem som deler.
 *
 * Alt som kan sendes, bygges HER, og typen har ikke plass til noe som peker på en person. Denne filen og tjenesten
 * som sender (lib/services/real/syntriqSafeGolf.ts) importerer aldri innlogging, kontakt eller booking.
 * anonymousPosition.test.ts vokter begge deler.
 *
 *  - Nøkkelen er tilfeldig, lages når delingen starter, og ligger bare i minnet. Ny nøkkel hver gang.
 *  - Ingenting deles før man har sagt ja. Ja eller nei huskes på telefonen (aldri nøkkelen), og et ja starter delingen neste
 *    gang man åpner SafeGolf.
 *  - «Stopp» sletter punktet på serveren med en gang og kaster nøkkelen. Lukkes appen, gjøres det samme.
 *  - Serveren har bare siste punkt, aldri et spor, og rydder bort punkter som ikke er oppdatert på to timer.
 *  - Delingen stopper av seg selv etter seks timer.
 */
import type { EpochMs } from "./types";

export interface PositionFix {
  lat: number;
  lng: number;
  accuracyM: number;
}

/** Nøyaktig det som sendes. Ikke legg til felter. */
export interface AnonymousPing {
  p_session: string;
  p_tenant: string;
  p_kind: "spiller";
  p_hole: null;
  p_lat: number;
  p_lng: number;
  p_accuracy: number;
  p_consent: true;
}

export const PING_EVERY_MS = 10_000;
export const MAX_SHARE_MS = 6 * 3_600_000;

/** Omtrent én meter. Mer presist trengs ikke for å se om noen står i landingsområdet. */
const round = (n: number) => Math.round(n * 1e5) / 1e5;

export function buildPing(roundKey: string, safegolfClub: string, fix: PositionFix): AnonymousPing {
  return {
    p_session: roundKey,
    p_tenant: safegolfClub,
    p_kind: "spiller",
    p_hole: null,
    p_lat: round(fix.lat),
    p_lng: round(fix.lng),
    p_accuracy: Math.round(fix.accuracyM),
    p_consent: true,
  };
}

export function shareExpired(startedAt: EpochMs, now: EpochMs): boolean {
  return now - startedAt >= MAX_SHARE_MS;
}

/** Det SafeGolf-siden viser: kameraene og hvor mange som er på banen. Ingen nøkler, ingen personer. */
export interface SafeGolfOverview {
  cameras: { hole: number | null; name: string; status: "drift" | "frakoblet" | "av" }[];
  peopleOut: number;
}

export function parseOverview(raw: unknown): SafeGolfOverview {
  const r = (raw && typeof raw === "object" ? raw : {}) as { kameraer?: unknown; personer?: unknown };
  const cams = Array.isArray(r.kameraer) ? (r.kameraer as Record<string, unknown>[]) : [];
  return {
    cameras: cams.map((c) => ({
      hole: typeof c.hull === "number" ? c.hull : null,
      name: typeof c.navn === "string" ? c.navn : "",
      status: c.status === "drift" || c.status === "av" ? c.status : "frakoblet",
    })),
    peopleOut: Array.isArray(r.personer) ? r.personer.length : 0,
  };
}
