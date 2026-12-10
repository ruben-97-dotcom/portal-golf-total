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

export type OfferId = "sim10" | "rangekort" | "protime5" | "kveld";
/** Bildet kortet bruker, fra klubbens `images`. */
export type OfferImage = "simulator" | "ballmaskin" | "protime";

export interface DemoOffer {
  id: OfferId;
  priceNok: number;
  /** Førpris (strøket over). */
  wasNok: number;
  image: OfferImage;
  kind: "clipcard" | "package";
}

export const DEMO_OFFERS: Record<OfferId, DemoOffer> = {
  sim10: { id: "sim10", priceNok: 2500, wasNok: 3000, image: "simulator", kind: "clipcard" },
  rangekort: { id: "rangekort", priceNok: 800, wasNok: 1000, image: "ballmaskin", kind: "clipcard" },
  protime5: { id: "protime5", priceNok: 1990, wasNok: 2250, image: "protime", kind: "clipcard" },
  kveld: { id: "kveld", priceNok: 549, wasNok: 740, image: "simulator", kind: "package" },
};

/** «Populært nå» i Butikk, i denne rekkefølgen. */
export const DEMO_POPULAR: OfferId[] = ["rangekort", "protime5", "kveld"];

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
  openHours: "07–23",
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
  /** Timene som vises i rutenettet. */
  hours: [15, 16, 17, 18, 19, 20, 21, 22],
  /** Ledige timer per simulator (1-basert). Resten er opptatt. Samme mønster hver dag i demoen. */
  free: { 1: [17, 21, 22], 2: [17, 19, 20, 21, 22] } as Record<number, number[]>,
  /** Timen som er siste ledige (gul kant), per simulator. */
  lastFree: { 1: 17, 2: 20 } as Record<number, number>,
  upsellNok: 149,
  doorCode: "4821",
  /** Døra åpner så mange minutter før timen. */
  doorOpensMin: 10,
} as const;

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

/* -------------------------------------------------------------------------------- medlemskort */

export const DEMO_MEMBER = {
  number: "10482",
  hcp: "18,4",
  /** Kommende bookinger i tillegg til den neste (som kommer fra TodayService). */
  moreBookings: 1,
} as const;

/* ------------------------------------------------------------------------- simulatorbookingen */

/** Den siste demobookingen, så bekreftelsessiden kan vise den. Bare i minnet: borte når appen lukkes. */
export interface DemoBooking {
  dayOffset: number;
  hour: number;
  durationMin: number;
  sim: number;
  players: number;
  payWithClip: boolean;
  priceNok: number;
  upsell: boolean;
}
let lastBooking: DemoBooking | null = null;
export function setDemoBooking(b: DemoBooking) {
  lastBooking = b;
}
export function getDemoBooking(): DemoBooking | null {
  return lastBooking;
}
