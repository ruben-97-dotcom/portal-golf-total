/**
 * Samtalen med SafeGolf-appen når den vises inne i Clubkey (components/live/SafeGolfEmbed.tsx).
 *
 * Clubkey eier den anonyme delingen. SafeGolf får bare den tilfeldige nøkkelen for runden, og bare mens det deles, så
 * «spill igjennom» virker. Ikke legg noe om personen, kontoen eller bookingene i meldingene.
 * Tallene per kølle (Meg → TrackMan) sendes i en egen melding: bare tall, og SafeGolf bruker dem bare på telefonen.
 *   inn: safegolf:hei · safegolf:del (vil dele) · safegolf:butikk { hull } · safegolf:trackman { hull }
 *   ut:  clubkey:deling { nokkel } (null når ingenting deles) · clubkey:koller { koller } (null når ingenting er lagt inn)
 */
import type { Bag } from "./trackman";

export type FromSafeGolf = { type: "hello" } | { type: "share" } | { type: "shop" | "numbers"; hole: number | null };

export function parseSafeGolfMessage(data: unknown): FromSafeGolf | null {
  const d = (data && typeof data === "object" ? data : {}) as { type?: unknown; hull?: unknown };
  if (d.type === "safegolf:hei") return { type: "hello" };
  if (d.type === "safegolf:del") return { type: "share" };
  if (d.type === "safegolf:butikk" || d.type === "safegolf:trackman") {
    const h = d.hull;
    return { type: d.type === "safegolf:butikk" ? "shop" : "numbers", hole: typeof h === "number" && Number.isInteger(h) && h >= 1 && h <= 36 ? h : null };
  }
  return null;
}

export const sharingMessage = (roundKey: string | null) => ({ type: "clubkey:deling" as const, nokkel: roundKey });

/** Feltnavnene er SafeGolf sine. Hvert felt er skrevet opp, så ingenting annet kan følge med. */
export function numbersMessage(bag: Bag | null) {
  const list = Object.entries(bag ?? {}).map(([id, n]) => [id, { carry: n.carry, total: n.total, side: n.side, fart: n.speed, vinkel: n.launch, spinn: n.spin }] as const);
  return { type: "clubkey:koller" as const, koller: list.length ? Object.fromEntries(list) : null };
}

/** Adressen SafeGolf åpnes på: hullet man kom fra, ellers klubbens forside. */
export const safeGolfUrl = (app: string, hole: number | null): string => (hole ? `${app}/hull/${hole}` : app);
