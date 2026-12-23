/**
 * Bestillingsskjermen i klubben (www.clubkey.no/store). Kjøkkenet ser mat og drikke, proshopen resten, «alle» alt, og
 * tavla er den kundene ser: bare numrene. Ren logikk; databasen avgjør hva en skjerm får se og gjøre.
 */
import type { Occasion } from "./shop";
import type { EpochMs } from "./types";

export type Station = "alle" | "kjokken" | "proshop" | "tavle";
export type Place = "kjokken" | "proshop";
export type StoreAction = "plukk" | "angre_plukk" | "ferdig" | "samlet" | "angre" | "hentet";

export interface StoreLine {
  id: string;
  name: string;
  qty: number;
  menu: string | null;
  station: Place;
  picked: boolean;
  /** Stedet har meldt sin del ferdig, og levert den dit bestillingen samles. */
  done: boolean;
}
export interface StoreOrder {
  id: string;
  nr: number;
  ready: boolean;
  occasion: Occasion;
  pickupAt: EpochMs | null;
  /** Omtrent hvor lang tid den tar å gjøre klar. */
  prepMin: number;
  orderedAt: EpochMs | null;
  name: string;
  totalNok: number;
  paid: boolean;
  lines: readonly StoreLine[];
  /** Stedet som samler bestillingen og leverer den ut. null = felles disk, den som blir ferdig sist. */
  handOut: Place | null;
  pickupPlace: string;
}
export interface StoreFeed {
  screen: string;
  station: Station;
  club: string;
  /** Det klubben kaller stedene, f.eks. «restauranten». */
  names: Record<Place, string>;
  /** Så lenge før hentetiden en bestilling skal gjøres klar. Før det står den under «Senere». */
  prepareMs: number;
  pickupPlace: string;
  orders: readonly StoreOrder[];
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const time = (v: unknown): EpochMs | null => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null);
const STATIONS: readonly Station[] = ["alle", "kjokken", "proshop", "tavle"];

export function parseStoreFeed(raw: unknown): StoreFeed {
  const r = obj(raw);
  const names = obj(r.steder);
  return {
    screen: str(r.navn),
    station: STATIONS.find((s) => s === r.stasjon) ?? "tavle",
    club: str(r.klubb),
    names: { kjokken: str(names.kjokken) || "kjøkkenet", proshop: str(names.proshop) || "proshopen" },
    prepareMs: (Number(r.klargjor) || 45) * 60_000,
    pickupPlace: str(r.hentested),
    orders: list(r.ordre).map((o) => ({
      id: str(o.id),
      nr: Number(o.nr) || 0,
      ready: o.status === "klar",
      occasion: o.anledning === "runden" || o.anledning === "simulator" ? o.anledning : "naa",
      pickupAt: time(o.hentes),
      prepMin: Number(o.lagetid) || 0,
      orderedAt: time(o.bestilt),
      name: str(o.navn),
      totalNok: (Number(o.belop_ore) || 0) / 100,
      paid: o.betalt === true,
      handOut: o.utlever === "kjokken" || o.utlever === "proshop" ? o.utlever : null,
      pickupPlace: str(o.hentested),
      lines: list(o.linjer).map((l) => ({ id: str(l.id), name: str(l.navn), qty: Number(l.antall) || 1, menu: str(l.meny) || null, station: l.stasjon === "kjokken" ? "kjokken" : "proshop", picked: l.plukket === true, done: l.levert === true })),
    })),
  };
}

/** Linjene denne skjermen skal gjøre klar, og resten. */
export function splitLines(o: StoreOrder, station: Station): { mine: StoreLine[]; others: StoreLine[] } {
  const own = (l: StoreLine) => station === "alle" || l.station === station;
  return { mine: o.lines.filter(own), others: o.lines.filter((l) => !own(l)) };
}

/** Om denne skjermen gir kunden beskjed og leverer ut. Ellers leverer den sin del til stedet som gjør det. */
export function handsOut(o: StoreOrder, station: Station): boolean {
  return station === "alle" || o.handOut === null || o.handOut === station;
}

/** Alt fra det andre stedet har kommet, og vår del er ferdig: legg det i posen og gi kunden beskjed. */
export function readyToPack(o: StoreOrder, station: Station): boolean {
  const { mine, others } = splitLines(o, station);
  return !o.ready && handsOut(o, station) && others.length > 0 && o.lines.every((l) => l.done) && mine.length > 0;
}

export interface StoreBoard {
  /** Skal gjøres klar nå, den det haster mest med først. */
  now: StoreOrder[];
  /** Vår del er ferdig, og resten er opp til det andre stedet. */
  waiting: StoreOrder[];
  ready: StoreOrder[];
  later: StoreOrder[];
}

/** Så lenge før kjøkkenet må begynne, skal en bestilling med klokkeslett senest frem på skjermen. */
const PREP_SLACK_MIN = 10;

export function storeBoard(feed: StoreFeed, now: EpochMs): StoreBoard {
  const board: StoreBoard = { now: [], waiting: [], ready: [], later: [] };
  const due = (o: StoreOrder) => o.pickupAt ?? o.orderedAt ?? 0;
  for (const o of [...feed.orders].sort((a, b) => due(a) - due(b) || a.nr - b.nr)) {
    const { mine, others } = splitLines(o, feed.station);
    if (o.ready) board.ready.push(o);
    else if (o.pickupAt !== null && o.pickupAt > now + Math.max(feed.prepareMs, (o.prepMin + PREP_SLACK_MIN) * 60_000)) board.later.push(o);
    else if (feed.station !== "tavle" && mine.every((l) => l.done) && (others.some((l) => !l.done) || !handsOut(o, feed.station))) board.waiting.push(o);
    else board.now.push(o);
  }
  return board;
}

/** Det skjermen husker at noen har sett. En bestilling teller som ny igjen når det siste kommer fra det andre stedet. */
export const seenKey = (o: StoreOrder, station: Station) => (readyToPack(o, station) ? `${o.id}:samlet` : o.id);

/** Bestillinger ingen har tatt tak i. Skjermen piper til noen trykker på dem. */
export function unseen(orders: readonly StoreOrder[], station: Station, seen: ReadonlySet<string>): StoreOrder[] {
  return orders.filter((o) => !seen.has(seenKey(o, station)) && (readyToPack(o, station) || !splitLines(o, station).mine.some((l) => l.picked)));
}
