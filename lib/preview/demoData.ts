/**
 * ════════════════════════════════════════════════════════════════════════════════════════════════════════
 *  DEMODATA – FORHÅNDSVISNING AV DESIGNET (designpakke v4)
 * ════════════════════════════════════════════════════════════════════════════════════════════════════════
 * Designet viser ting appen ikke har ennå: pakker og klippekort, saldo og klipp, ledige simulatortider,
 * dørkode, medlemsnummer og HCP. Tallene her er OPPDIKTET og samlet ETT sted, så de er lette å finne og
 * bytte ut. Ingenting her lagres eller sendes noe sted, og skjermene som bruker dem viser «Demodata».
 *
 * Erstattes av: bookingmotoren (fase 2: tider, priser, dørkode), butikken (fase 3: pakker og klippekort),
 * kreditter (fase 4: saldo og klipp) og Meg (fase 8: medlemskort og HCP).
 * Ikke bygg forretningslogikk på dette – legg den i lib/domain/ når fasen kommer.
 */
import type { Bonus, BonusKind, BonusPackage, BonusStep, StepType } from "@/lib/domain/bonus";
import type { EpochMs } from "@/lib/domain/types";

/* ----------------------------------------------------------------------------------- priser (kr) */

/** Enkelttimer på Book-siden. */
export const DEMO_PRICES = {
  simulatorHour: 300,
  golfbilRound: 350,
  scooterRound: 250,
  protimeHour: 450,
  kurs: 990,
} as const;

/* -------------------------------------------------------------------------- pakker og klippekort */

export type OfferId =
  | "sim10"
  | "dagtid"
  | "rangekort"
  | "protime5"
  | "sesongrange"
  | "bottebank"
  | "vinter"
  | "sesongstart"
  | "swingfiks"
  | "hcpjakt"
  | "vinterform"
  | "simrange"
  | "trening";
/** Bildet kortet bruker, fra klubbens `images`. */
export type OfferImage = "simulator" | "ballmaskin" | "protime";
/** Hvilken del av klubben tilbudet gjelder (filteret i butikken). */
export type OfferCategory = "range" | "simulator" | "protime";

export interface DemoOffer {
  id: OfferId;
  priceNok: number;
  /** Førpris (strøket over): det samme kjøpt hver for seg. */
  wasNok: number;
  image: OfferImage;
  /** Klippekort (én ting, mange ganger), pakke (én ting, mer for pengene) eller kombipakke (flere ting sammen). */
  kind: "clipcard" | "package" | "combo";
  /** Hva som er med. Klubben må ha alt dette for at tilbudet vises. */
  includes: readonly OfferCategory[];
}

/*
 * Førprisene er enkeltprisene lagt sammen: simulator 300 kr/t, full bøtte 100 kr, protime 500 kr per 30 min.
 */
export const DEMO_OFFERS: Record<OfferId, DemoOffer> = {
  sim10: { id: "sim10", priceNok: 2500, wasNok: 3000, image: "simulator", kind: "clipcard", includes: ["simulator"] },
  dagtid: { id: "dagtid", priceNok: 1990, wasNok: 3000, image: "simulator", kind: "clipcard", includes: ["simulator"] },
  rangekort: { id: "rangekort", priceNok: 800, wasNok: 1000, image: "ballmaskin", kind: "clipcard", includes: ["range"] },
  protime5: { id: "protime5", priceNok: 1990, wasNok: 2250, image: "protime", kind: "clipcard", includes: ["protime"] },
  sesongrange: { id: "sesongrange", priceNok: 2490, wasNok: 3200, image: "ballmaskin", kind: "package", includes: ["range"] },
  bottebank: { id: "bottebank", priceNok: 1990, wasNok: 2500, image: "ballmaskin", kind: "package", includes: ["range"] },
  vinter: { id: "vinter", priceNok: 4990, wasNok: 6000, image: "simulator", kind: "package", includes: ["simulator"] },
  sesongstart: { id: "sesongstart", priceNok: 2390, wasNok: 3000, image: "protime", kind: "combo", includes: ["protime", "simulator", "range"] },
  swingfiks: { id: "swingfiks", priceNok: 1690, wasNok: 2100, image: "protime", kind: "combo", includes: ["protime", "range"] },
  hcpjakt: { id: "hcpjakt", priceNok: 4990, wasNok: 6500, image: "protime", kind: "combo", includes: ["protime", "simulator", "range"] },
  vinterform: { id: "vinterform", priceNok: 3290, wasNok: 4000, image: "simulator", kind: "combo", includes: ["simulator", "protime"] },
  simrange: { id: "simrange", priceNok: 3190, wasNok: 4000, image: "simulator", kind: "combo", includes: ["simulator", "range"] },
  trening: { id: "trening", priceNok: 590, wasNok: 700, image: "ballmaskin", kind: "combo", includes: ["protime", "range"] },
};

/** Beløpene man kan fylle på saldoen til ballmaskinen med. Alle kan fylle på, også de som ikke er medlemmer. */
export const DEMO_TOPUP_AMOUNTS = [200, 500, 1000] as const;

let demoToppedUp = 0;
/** Det som er fylt på i denne økten (bare i minnet), lagt oppå saldoen fra TodayService. */
export function addDemoTopUp(nok: number): void {
  demoToppedUp += nok;
}
export function getDemoTopUp(): number {
  return demoToppedUp;
}


/** Rabatten i hele prosent, avrundet. */
export function discountPercent(o: Pick<DemoOffer, "priceNok" | "wasNok">): number {
  return Math.round((1 - o.priceNok / o.wasNok) * 100);
}

/** Simulator 10-klipp: pris per time. */
export const SIM10_PER_HOUR = DEMO_OFFERS.sim10.priceNok / 10;
/** Rangekort (10 fulle bøtter): pris per bøtte. */
export const RANGEKORT_PER_BUCKET = DEMO_OFFERS.rangekort.priceNok / 10;

/* ------------------------------------------------------------------------------------ simulator */

export const DEMO_SIMULATOR = {
  /** Åpent 06–23: første start 06:00, siste time slutter 23:00. */
  open: 6,
  close: 23,
  openHours: "06–23",
  /** Simulatorer som kan bookes i demoen (alle klubbene). Klubbens ekte antall står i config (facts.simulators). */
  bays: 3,
  maxPlayers: 4,
  /** Klipp igjen på klippekortet for den som er logget inn. */
  clipsLeft: 6,
  /** Varighet i minutter → pris. */
  durations: [
    { min: 30, priceNok: 150 },
    { min: 60, priceNok: 300 },
    { min: 90, priceNok: 450 },
    { min: 120, priceNok: 600 },
  ],
  upsellNok: 149,
  doorCode: "4821",
  /** Døra åpner så mange minutter før timen. */
  doorOpensMin: 10,
} as const;

/**
 * Ledige timer på simulator `sim` (1-basert) `dayOffset` dager fra i dag. Oppdiktet, men fast: samme dag og
 * simulator gir alltid det samme mønsteret, kveldene er travlest, og helgene litt travlere.
 */
export function demoFreeHours(dayOffset: number, sim: number, weekday: number): number[] {
  const free: number[] = [];
  for (let h = DEMO_SIMULATOR.open; h < DEMO_SIMULATOR.close; h++) {
    const x = (dayOffset * 7 + sim * 13 + h * 5 + ((h * h) % 11) + dayOffset * sim) % 10;
    const busyFrom = (h >= 17 && h <= 20 ? 3 : 6) - (weekday === 0 || weekday === 6 ? 1 : 0);
    if (x >= 10 - busyFrom) continue;
    free.push(h);
  }
  return free;
}

/* ------------------------------------------------------------------------------------ protime */

/**
 * Arbeidsdagen og de opptatte protimene til pro nummer `proIdx` (0-basert) `dayOffset` dager fra i dag, i minutter
 * fra midnatt. Oppdiktet, men fast. Hverdager 09–19, helg 10–15; annenhver pro har fri mandag (da gis `null`).
 */
export function demoProDay(dayOffset: number, proIdx: number, weekday: number): { open: number; close: number; busy: [number, number][] } | null {
  if (weekday === 1 && proIdx % 2 === 1) return null;
  const weekend = weekday === 0 || weekday === 6;
  const open = (weekend ? 10 : 9) * 60;
  const close = (weekend ? 15 : 19) * 60;
  const busy: [number, number][] = [];
  for (let m = open, i = 0; m < close; m += 30, i++) {
    const x = (dayOffset * 7 + proIdx * 11 + i * 5 + ((i * i) % 7)) % 10;
    if (x < 4 || (m >= 16 * 60 && m < 18 * 60 && x < 6)) busy.push([m, m + 30]);
  }
  return { open, close, busy };
}

/** Den siste protimen som ble booket i demoen (bekreftelsessiden leser den). */
export interface DemoProBooking {
  dayOffset: number;
  startMin: number;
  durMin: number;
  proId: string;
  focus: string[];
  priceNok: number;
}
let lastProBooking: DemoProBooking | null = null;
export function setDemoProBooking(b: DemoProBooking) {
  lastProBooking = b;
}
export function getDemoProBooking(): DemoProBooking | null {
  return lastProBooking;
}

/* ------------------------------------------------------------------------------------ VTG-kurs */

/** VTG-kurset for klubber som ikke har lagt det inn (alt er oppdiktet). */
export const DEMO_VTG: import("@/lib/domain/types").ClubVtg = {
  prices: [{ label: "VTG-kurs", priceNok: 2500 }],
  schedule: { sessions: 2, spacingDays: 1, weekday: 6, startMin: 600, durMin: 120 },
  capacity: 8,
  place: "Rangen ved klubbhuset",
  includes: ["Grunnleggende teknikk", "Regler og sikkerhet på banen", "Utstyr og rangeballer", "E-læring før kurset"],
};

/** Ledige plasser på kurs nummer `idx` (oppdiktet, men fast): noen er nesten fulle, ett er fullt. */
export function demoSeatsLeft(idx: number, capacity: number): number {
  return Math.min(capacity, [3, 6, 0, capacity, 1, 5][idx % 6]!);
}

/** Den siste påmeldingen i demoen (bekreftelsessiden leser den). */
export interface DemoCourseSignup {
  sessions: number[];
  durMin: number;
  label: string;
  priceNok: number;
}
let lastSignup: DemoCourseSignup | null = null;
export function setDemoCourseSignup(s: DemoCourseSignup) {
  lastSignup = s;
}
export function getDemoCourseSignup(): DemoCourseSignup | null {
  return lastSignup;
}

/* ------------------------------------------------------------------------------------ golfbil */

export const DEMO_GOLFBIL = {
  /** Første og siste starttid (hele timer). Bilen leveres senest ved stenging. */
  firstStart: 7,
  lastStart: 17,
  rounds: [
    { holes: 9, min: 150, priceNok: 250 },
    { holes: 18, min: 270, priceNok: 350 },
  ],
  /** Koden til bilens tenning/lås, og hvilken bil man får. */
  code: "2580",
  cartNo: 4,
  /** Koden virker så mange minutter før start. */
  codeOpensMin: 15,
} as const;

/** Scooter (Finn-scooter for én): samme oppsett som golfbilen, egne priser og egen kode. */
export const DEMO_SCOOTER = {
  firstStart: 7,
  lastStart: 17,
  rounds: [
    { holes: 9, min: 150, priceNok: 150 },
    { holes: 18, min: 270, priceNok: 250 },
  ],
  code: "1357",
  cartNo: 2,
  codeOpensMin: 15,
} as const;

/** Golfbil eller scooter. */
export type VehicleKind = "golfbil" | "scooter";

/** Ledige golfbiler ved hver starttid (oppdiktet, men fast): formiddagen og helgene er travlest. */
export function demoFreeCarts(dayOffset: number, hour: number, fleet: number, weekday: number): number {
  const weekend = weekday === 0 || weekday === 6;
  const busy = (dayOffset * 5 + hour * 3 + ((hour * hour) % 7)) % (fleet + 1);
  const peak = hour >= 9 && hour <= 12 ? 2 : 0;
  return Math.max(0, fleet - busy - peak - (weekend ? 1 : 0));
}

/**
 * Mat og drikke som står klar i golfbilen når runden starter, betalt sammen med bookingen.
 * Produktbildene er fra Open Food Facts (CC BY-SA, se public/varer/KILDER.md). Prisene er oppdiktet.
 */
export const DEMO_REFRESHMENTS = [
  { id: "imsdal", name: "Imsdal", sub: "Uten kullsyre · 0,5 l", priceNok: 30, image: "/varer/imsdal.jpg" },
  { id: "powerade", name: "Powerade", sub: "Mountain Blast · 0,5 l", priceNok: 39, image: "/varer/powerade.jpg" },
  { id: "coca-cola", name: "Coca-Cola", sub: "0,5 l", priceNok: 39, image: "/varer/coca-cola.jpg" },
  { id: "coca-cola-zero", name: "Coca-Cola Zero", sub: "0,5 l", priceNok: 39, image: "/varer/coca-cola-zero.jpg" },
  { id: "freia", name: "Freia Melkesjokolade", sub: "60 g", priceNok: 35, image: "/varer/freia-melkesjokolade.jpg" },
  { id: "lefse", name: "Vestlandslefsa", sub: "1 stk", priceNok: 29, image: "/varer/vestlandslefsa.jpg" },
  { id: "new-energy", name: "New Energy", sub: "Energibar · 45 g", priceNok: 29, image: "/varer/new-energy.jpg" },
] as const;

export interface DemoCartBooking {
  kind: VehicleKind;
  dayOffset: number;
  hour: number;
  holes: number;
  durationMin: number;
  /** Prisen for bilen alene. */
  cartNok: number;
  /** Mat og drikke i bilen: navn, antall og sum. */
  extras: { name: string; qty: number; sumNok: number }[];
  /** Totalt betalt (bil + mat og drikke). */
  priceNok: number;
}
let lastCartBooking: DemoCartBooking | null = null;
export function setDemoCartBooking(b: DemoCartBooking) {
  lastCartBooking = b;
}
export function getDemoCartBooking(): DemoCartBooking | null {
  return lastCartBooking;
}

/* -------------------------------------------------------------------------------- rangeballer */

export const DEMO_RANGE = {
  mats: 12,
  machineReady: true,
  buckets: [
    { id: "half", balls: 30, priceNok: 50 },
    { id: "full", balls: 60, priceNok: 100 },
  ],
} as const;
export type BucketId = (typeof DEMO_RANGE.buckets)[number]["id"];

/** Det siste kjøpet av baller i demoen: hentesiden leser det. */
export interface DemoRangePurchase {
  bucket: BucketId;
  balls: number;
  priceNok: number;
  paidWith: "balance" | "vipps";
}
let lastRange: DemoRangePurchase | null = null;
export function setDemoRangePurchase(p: DemoRangePurchase) {
  lastRange = p;
}
export function getDemoRangePurchase(): DemoRangePurchase | null {
  return lastRange;
}

/* -------------------------------------------------------------------------------- medlemskort */

export const DEMO_MEMBER = {
  number: "10482",
  hcp: "18,4",
} as const;

/* ------------------------------------------------------------------------- simulatorbookingen */

/** Den siste demobookingen, så bekreftelsessiden kan vise den. Bare i minnet: borte når appen lukkes. */
export interface DemoBooking {
  dayOffset: number;
  hour: number;
  durationMin: number;
  sim: number;
  payWithClip: boolean;
  priceNok: number;
}
let lastBooking: DemoBooking | null = null;
export function setDemoBooking(b: DemoBooking) {
  lastBooking = b;
}
export function getDemoBooking(): DemoBooking | null {
  return lastBooking;
}

/* ---------------------------------------------------------------------- kommende bookinger (Meg) */

/** En kommende booking i oversikten under Meg (i tillegg til den neste, som kommer fra TodayService). */
export interface DemoUpcoming {
  id: string;
  module: "golfbil" | "protime";
  startsAt: number;
  durationMin: number;
  /** «Golfbil 4», «Gavin Hinds» … */
  resource: string;
  code?: string;
  holes?: number;
}

/**
 * De andre kommende bookingene til den som er logget inn: en golfbil om tre dager (fristen for mat og drikke er
 * ikke passert), en golfbil snart (under 24 timer igjen, så det er for sent) og en protime. Oppdiktet, men fast
 * for samme `now`.
 */
export function demoMoreBookings(now: number, opts: { carts: boolean; pro?: string }): DemoUpcoming[] {
  const at = (days: number, hour: number) => {
    const d = new Date(now);
    d.setHours(hour, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return d.getTime();
  };
  const list: DemoUpcoming[] = [];
  const r18 = DEMO_GOLFBIL.rounds[1];
  const r9 = DEMO_GOLFBIL.rounds[0];
  if (opts.carts) {
    // Første starttid (07–17) minst tre timer frem: alltid under 24 timer unna.
    let soon = Math.ceil((now + 3 * 3_600_000) / 3_600_000) * 3_600_000;
    while (new Date(soon).getHours() < DEMO_GOLFBIL.firstStart || new Date(soon).getHours() > DEMO_GOLFBIL.lastStart) soon += 3_600_000;
    list.push({ id: "demo-cart-soon", module: "golfbil", startsAt: soon, durationMin: r9.min, resource: "Golfbil 2", code: "7314", holes: r9.holes });
    list.push({ id: "demo-cart", module: "golfbil", startsAt: at(3, 10), durationMin: r18.min, resource: `Golfbil ${DEMO_GOLFBIL.cartNo}`, code: DEMO_GOLFBIL.code, holes: r18.holes });
  }
  if (opts.pro) list.push({ id: "demo-pro", module: "protime", startsAt: at(6, 17), durationMin: 30, resource: opts.pro });
  return list.sort((a, b) => a.startsAt - b.startsAt);
}

/** Mat og drikke lagt til en booking i ettertid (bare i minnet, per booking-id). */
const demoBookingExtras = new Map<string, { name: string; qty: number; sumNok: number }[]>();
export function setDemoBookingExtras(id: string, lines: { name: string; qty: number; sumNok: number }[]): void {
  demoBookingExtras.set(id, lines);
}
export function getDemoBookingExtras(id: string): { name: string; qty: number; sumNok: number }[] {
  return demoBookingExtras.get(id) ?? [];
}

/* ------------------------------------------------------------------------------------- bonus */

/** Bonusene på forsiden hos testkundene, til klubben har lagt inn sine egne. Merkes med «Eksempel». */
export function demoBonus(now: EpochMs): Bonus {
  const day = new Date(now);
  const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  const step = (id: string, name: string, type: StepType, need: number, done: number): BonusStep => ({ id, name, text: "", type, need, done, status: done >= need ? "done" : done > 0 ? "going" : "idle", quiz: null, prize: "", gone: false });
  const pack = (kind: BonusKind, to: string | null, prize: string, steps: BonusStep[]): BonusPackage => ({ id: `demo-${kind}`, kind, name: "", text: "", badge: "", to, prize, gone: false, partial: null, steps });
  return {
    member: true,
    joined: true,
    badges: [],
    prizes: [],
    blocked: [],
    rounds: null,
    packages: [
      pack("start", null, "Gratis time i simulatoren", [step("s1", "Stikk innom klubben", "innsjekk", 1, 1), step("s2", "Kjøp din første bøtte", "baller", 1, 1), step("s3", "Ta velkomstquizen", "quiz", 1, 0), step("s4", "Book en protime", "protime", 1, 0)]),
      pack("month", iso(day.getFullYear(), day.getMonth() + 1, 0), "2 bøtter baller", [step("m1", "Kjøp 3 bøtter", "baller", 3, 3), step("m2", "Stikk innom 4 dager", "innsjekk", 4, 4), step("m3", "Spill i simulatoren", "simulator", 1, 1), step("m4", "Handle i proshopen", "butikk", 1, 0)]),
      pack("season", iso(day.getMonth() > 9 ? day.getFullYear() + 1 : day.getFullYear(), 9, 31), "Protime med proen", [step("y1", "Fullfør 5 måneder", "pakker", 5, 2), step("y2", "Bli med på et kurs", "kurs", 1, 1), step("y3", "Lei golfbil 2 ganger", "golfbil", 2, 0), step("y4", "Spill 5 ganger i simulatoren", "simulator", 5, 3), step("y5", "Stikk innom 20 dager", "innsjekk", 20, 20)]),
    ],
  };
}
