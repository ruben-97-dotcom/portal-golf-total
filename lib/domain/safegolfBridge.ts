/**
 * Samtalen med SafeGolf-appen når den vises inne i Clubkey (components/live/SafeGolfEmbed.tsx).
 *
 * Clubkey eier den anonyme delingen. SafeGolf får bare den tilfeldige nøkkelen for runden, og bare mens det deles, så
 * «spill igjennom» virker. Ikke legg noe om personen, kontoen eller bookingene i meldingene.
 * Tallene per kølle (Meg → TrackMan) sendes i en egen melding: bare tall, og SafeGolf bruker dem bare på telefonen.
 *   inn: safegolf:hei · safegolf:del (vil dele) · safegolf:stopp · safegolf:butikk { hull } · safegolf:trackman { hull }
 *        … butikk kan ha { forbi } (om hvor mange minutter man er ved klubbhuset igjen, hele ti minutter, regnet ut i SafeGolf. Aldri hvor man står)
 *        safegolf:innstillinger { valg } (skal huskes) · safegolf:lukk (tilbake til klubben)
 *        safegolf:simuler { hull, flagg } (åpne slagsimulatoren; flagget er klubbens, fra Flaggplassering, aldri hvor noen står)
 *        safegolf:spilt (har vært på minst tre hull i dag; uten hull, tid eller sted)
 *        safegolf:kant { farge } (fargen øverst på siden, så feltet bak klokka fortsetter bildet)
 *        safegolf:start { fortsett } («Start runden»: spør om deling hvis man ikke har sagt ja. Med fortsett spørres det aldri)
 *        safegolf:avslutt (runden er over: delingen stopper, men valget huskes til neste runde)
 *   ut:  clubkey:deling { nokkel } (null når ingenting deles) · clubkey:koller { koller } (null når ingenting er lagt inn)
 *        clubkey:runde { svar } (svar på safegolf:start: «delt», «uten» eller «avbrutt»)
 *        clubkey:kan { simulering, runde } (hva denne Clubkey kan åpne, så eldre utgaver på begge sider virker som før)
 *        clubkey:kant { topp, bunn } (hvor mange piksler klokka og knappene nederst dekker, så det som skal leses i SafeGolf ligger mellom)
 *        clubkey:status { deling } (om det deles, uten nøkkel) · clubkey:innstillinger { valg } (null når ingenting er valgt)
 */
import type { Bag } from "./trackman";
import type { LatLng } from "./types";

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

/** Så lenge til man er ved klubbhuset igjen, og hullet man da har spilt. Blir på telefonen. */
export interface ClubhouseIn {
  minutes: number;
  afterHole: number;
}

/** Bare grove anslag: hele ti minutter, høyst fire, og ingen andre felt. */
function parseVisits(raw: unknown): ClubhouseIn[] {
  return (Array.isArray(raw) ? raw.slice(0, 4) : []).flatMap((v: { om?: unknown; etter?: unknown } | null) => {
    const [minutes, afterHole] = [v?.om, v?.etter];
    const ok = typeof minutes === "number" && minutes % 10 === 0 && minutes >= 10 && minutes <= 480 && typeof afterHole === "number" && Number.isInteger(afterHole) && afterHole >= 1 && afterHole <= 36;
    return ok ? [{ minutes, afterHole }] : [];
  });
}

export type FromSafeGolf =
  /** `settings`: SafeGolf har egen knapp for innstillinger, delingen og veien tilbake, så Clubkey viser ingen linje øverst. */
  | { type: "hello"; settings: boolean; /** Bildet kan gå helt opp bak klokka. */ edge: boolean; /** Og helt ned bak knappene til Safari. */ bottom: boolean; /** Har egen «Start runden». Da spør og deler vi først når runden startes, ikke når siden åpnes. */ round: boolean }
  | { type: "start"; /** Siden ble lastet på nytt midt i runden: del igjen hvis man har sagt ja, men ikke spør. */ resume: boolean }
  | { type: "edge"; color: string | null }
  | { type: "share" | "stop" | "end" | "close" | "played" }
  | { type: "shop"; hole: number | null; visits: ClubhouseIn[] }
  | { type: "numbers"; hole: number | null }
  | { type: "simulate"; hole: number; flag: LatLng | null }
  | { type: "settings"; settings: SafeGolfSettings };

export function parseSafeGolfMessage(data: unknown): FromSafeGolf | null {
  const d = (data && typeof data === "object" ? data : {}) as { type?: unknown; hull?: unknown; innstillinger?: unknown; valg?: unknown; flagg?: unknown; kant?: unknown; bunn?: unknown; runde?: unknown; fortsett?: unknown; forbi?: unknown; farge?: unknown };
  if (d.type === "safegolf:hei") return { type: "hello", settings: d.innstillinger === true, edge: d.kant === true, bottom: d.bunn === true, round: d.runde === true };
  if (d.type === "safegolf:kant") return { type: "edge", color: typeof d.farge === "string" && /^#[0-9a-f]{6}$/i.test(d.farge) ? d.farge : null };
  if (d.type === "safegolf:del") return { type: "share" };
  if (d.type === "safegolf:stopp") return { type: "stop" };
  if (d.type === "safegolf:start") return { type: "start", resume: d.fortsett === true };
  if (d.type === "safegolf:avslutt") return { type: "end" };
  if (d.type === "safegolf:lukk") return { type: "close" };
  if (d.type === "safegolf:spilt") return { type: "played" };
  if (d.type === "safegolf:innstillinger") {
    const settings = parseSafeGolfSettings(d.valg);
    return settings && { type: "settings", settings };
  }
  const h = d.hull;
  const hole = typeof h === "number" && Number.isInteger(h) && h >= 1 && h <= 36 ? h : null;
  if (d.type === "safegolf:butikk") return { type: "shop", hole, visits: parseVisits(d.forbi) };
  if (d.type === "safegolf:trackman") return { type: "numbers", hole };
  if (d.type === "safegolf:simuler" && hole !== null) return { type: "simulate", hole, flag: place(d.flagg) };
  return null;
}

function place(raw: unknown): LatLng | null {
  const p = (raw && typeof raw === "object" ? raw : {}) as { lat?: unknown; lng?: unknown };
  return typeof p.lat === "number" && typeof p.lng === "number" && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? { lat: p.lat, lng: p.lng } : null;
}

export const abilitiesMessage = (simulate: boolean) => ({ type: "clubkey:kan" as const, simulering: simulate, runde: true });

/** Hva spilleren valgte da runden ble startet. «cancelled»: arket ble bare lukket, så runden starter ikke. */
export const roundMessage = (answer: "shared" | "without" | "cancelled") => ({ type: "clubkey:runde" as const, svar: { shared: "delt", without: "uten", cancelled: "avbrutt" }[answer] });

export const edgeMessage = (top: number, bottom: number) => ({ type: "clubkey:kant" as const, topp: top, bunn: bottom });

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
