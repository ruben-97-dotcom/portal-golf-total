/**
 * Samtalen med SafeGolf-appen når den vises inne i Clubkey (components/live/SafeGolfEmbed.tsx).
 *
 * Clubkey eier den anonyme delingen. SafeGolf får bare den tilfeldige nøkkelen for runden, og bare mens det deles, så
 * «spill igjennom» virker. Ikke legg noe om personen, kontoen eller bookingene i meldingene.
 * Tallene per kølle (Meg → TrackMan) sendes i en egen melding: bare tall, og SafeGolf bruker dem bare på telefonen.
 *   inn: safegolf:hei · safegolf:del (vil dele) · safegolf:stopp · safegolf:butikk { hull } · safegolf:trackman { hull }
 *        safegolf:innstillinger { valg } (skal huskes) · safegolf:lukk (tilbake til klubben)
 *        safegolf:spilt (har vært på minst tre hull i dag; uten hull, tid eller sted)
 *   ut:  clubkey:deling { nokkel } (null når ingenting deles) · clubkey:koller { koller } (null når ingenting er lagt inn)
 *        clubkey:status { deling } (om det deles, uten nøkkel) · clubkey:innstillinger { valg } (null når ingenting er valgt)
 */
import type { Bag } from "./trackman";

/** Innstillingene på hullet. SafeGolf eier dem; Clubkey husker dem, fordi lagringen til en side i en ramme kan bli tømt. */
export interface SafeGolfSettings {
  turnering: boolean;
  vaken: boolean;
  mat: boolean;
  tee: string | null;
}

/** Bare disse feltene, uansett hva som ble sendt eller lå lagret. */
export function parseSafeGolfSettings(raw: unknown): SafeGolfSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  return {
    turnering: r.turnering === true,
    vaken: r.vaken === true,
    mat: r.mat !== false,
    tee: typeof r.tee === "string" && r.tee.length > 0 && r.tee.length <= 20 ? r.tee : null,
  };
}

export type FromSafeGolf =
  /** `settings`: SafeGolf har egen knapp for innstillinger, delingen og veien tilbake, så Clubkey viser ingen linje øverst. */
  | { type: "hello"; settings: boolean }
  | { type: "share" | "stop" | "close" | "played" }
  | { type: "shop" | "numbers"; hole: number | null }
  | { type: "settings"; settings: SafeGolfSettings };

export function parseSafeGolfMessage(data: unknown): FromSafeGolf | null {
  const d = (data && typeof data === "object" ? data : {}) as { type?: unknown; hull?: unknown; innstillinger?: unknown; valg?: unknown };
  if (d.type === "safegolf:hei") return { type: "hello", settings: d.innstillinger === true };
  if (d.type === "safegolf:del") return { type: "share" };
  if (d.type === "safegolf:stopp") return { type: "stop" };
  if (d.type === "safegolf:lukk") return { type: "close" };
  if (d.type === "safegolf:spilt") return { type: "played" };
  if (d.type === "safegolf:innstillinger") {
    const settings = parseSafeGolfSettings(d.valg);
    return settings && { type: "settings", settings };
  }
  if (d.type === "safegolf:butikk" || d.type === "safegolf:trackman") {
    const h = d.hull;
    return { type: d.type === "safegolf:butikk" ? "shop" : "numbers", hole: typeof h === "number" && Number.isInteger(h) && h >= 1 && h <= 36 ? h : null };
  }
  return null;
}

export const sharingMessage = (roundKey: string | null) => ({ type: "clubkey:deling" as const, nokkel: roundKey });

/** Bare om det deles. Nøkkelen går i sin egen melding. */
export const statusMessage = (state: string) => ({ type: "clubkey:status" as const, deling: state });

export const settingsMessage = (settings: SafeGolfSettings | null) => ({ type: "clubkey:innstillinger" as const, valg: settings });

/** Feltnavnene er SafeGolf sine. Hvert felt er skrevet opp, så ingenting annet kan følge med. */
export function numbersMessage(bag: Bag | null) {
  const list = Object.entries(bag ?? {}).map(([id, n]) => [id, { carry: n.carry, total: n.total, side: n.side, fart: n.speed, vinkel: n.launch, spinn: n.spin }] as const);
  return { type: "clubkey:koller" as const, koller: list.length ? Object.fromEntries(list) : null };
}

/** Adressen SafeGolf åpnes på: hullet man kom fra, ellers klubbens forside. */
export const safeGolfUrl = (app: string, hole: number | null): string => (hole ? `${app}/hull/${hole}` : app);
