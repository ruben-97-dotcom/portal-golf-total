/**
 * Bestillingsskjermen i klubben (store.clubkey.no). Kjøkkenet ser mat og drikke, proshopen resten, «alle» alt, og
 * tavla er den kundene ser: bare numrene. Ren logikk; databasen avgjør hva en skjerm får se og gjøre.
 */
import type { Occasion } from "./shop";
import type { EpochMs } from "./types";

export type Station = "alle" | "kjokken" | "proshop" | "tavle";
export type StoreAction = "plukk" | "angre_plukk" | "ferdig" | "angre" | "hentet";

export interface StoreLine {
  id: string;
  name: string;
  qty: number;
  menu: string | null;
  station: "kjokken" | "proshop";
  picked: boolean;
}
export interface StoreOrder {
  id: string;
  nr: number;
  ready: boolean;
  occasion: Occasion;
  pickupAt: EpochMs | null;
  orderedAt: EpochMs | null;
  name: string;
  totalNok: number;
  paid: boolean;
  lines: readonly StoreLine[];
}
export interface StoreFeed {
  screen: string;
  station: Station;
  club: string;
  pickupPlace: string;
  orders: readonly StoreOrder[];
}

/** Så lenge før hentetiden en bestilling skal gjøres klar. Før det står den under «Senere». */
export const PREPARE_MS = 45 * 60_000;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const time = (v: unknown): EpochMs | null => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null);
const STATIONS: readonly Station[] = ["alle", "kjokken", "proshop", "tavle"];

export function parseStoreFeed(raw: unknown): StoreFeed {
  const r = obj(raw);
  return {
    screen: str(r.navn),
    station: STATIONS.find((s) => s === r.stasjon) ?? "tavle",
    club: str(r.klubb),
    pickupPlace: str(r.hentested),
    orders: list(r.ordre).map((o) => ({
      id: str(o.id),
      nr: Number(o.nr) || 0,
      ready: o.status === "klar",
      occasion: o.anledning === "runden" || o.anledning === "simulator" ? o.anledning : "naa",
      pickupAt: time(o.hentes),
      orderedAt: time(o.bestilt),
      name: str(o.navn),
      totalNok: (Number(o.belop_ore) || 0) / 100,
      paid: o.betalt === true,
      lines: list(o.linjer).map((l) => ({ id: str(l.id), name: str(l.navn), qty: Number(l.antall) || 1, menu: str(l.meny) || null, station: l.stasjon === "kjokken" ? "kjokken" : "proshop", picked: l.plukket === true })),
    })),
  };
}

/** Linjene denne skjermen skal gjøre klar, og resten. */
export function splitLines(o: StoreOrder, station: Station): { mine: StoreLine[]; others: StoreLine[] } {
  const own = (l: StoreLine) => station === "alle" || l.station === station;
  return { mine: o.lines.filter(own), others: o.lines.filter((l) => !own(l)) };
}

export interface StoreBoard {
  /** Skal gjøres klar nå, den det haster mest med først. */
  now: StoreOrder[];
  /** Vår del er ferdig, men en annen stasjon mangler noe. */
  waiting: StoreOrder[];
  ready: StoreOrder[];
  later: StoreOrder[];
}

export function storeBoard(feed: StoreFeed, now: EpochMs): StoreBoard {
  const board: StoreBoard = { now: [], waiting: [], ready: [], later: [] };
  const due = (o: StoreOrder) => o.pickupAt ?? o.orderedAt ?? 0;
  for (const o of [...feed.orders].sort((a, b) => due(a) - due(b) || a.nr - b.nr)) {
    const { mine, others } = splitLines(o, feed.station);
    if (o.ready) board.ready.push(o);
    else if (o.pickupAt !== null && o.pickupAt > now + PREPARE_MS) board.later.push(o);
    else if (mine.every((l) => l.picked) && others.some((l) => !l.picked) && feed.station !== "tavle") board.waiting.push(o);
    else board.now.push(o);
  }
  return board;
}

/** Nye bestillinger ingen har tatt tak i. Skjermen piper til noen trykker på dem. */
export function unseen(orders: readonly StoreOrder[], station: Station, seen: ReadonlySet<string>): StoreOrder[] {
  return orders.filter((o) => !seen.has(o.id) && !splitLines(o, station).mine.some((l) => l.picked));
}
