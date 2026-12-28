/**
 * Klubbens butikk (varene og prisene styres i Syntriq-portalen): hva som kan kjøpes til hvilken anledning, menyer,
 * handlekurven og når det hentes. Ren logikk. Databasen er fasiten for pris og hvor mange som er igjen.
 */
import { changeQty, type Basket } from "./basket";
import type { PortalBooking } from "./portal";
import type { EpochMs } from "./types";

/** Når man skal ha varene: nå, før runden eller til simulatortimen. Klubben velger per vare. */
export type Occasion = "naa" | "runden" | "simulator";
export const OCCASIONS: readonly Occasion[] = ["naa", "runden", "simulator"];

/** Hvor det bestilles. Klubben krysser av per vare hvor den selges. */
export type ShopPlace = "clubkey" | "safegolf";

export type ShopGroup = "mat" | "drikke" | "golfballer" | "utstyr" | "klaer" | "annet";
/** Rekkefølgen i butikken. Menyene står først. */
export const SHOP_SECTIONS: readonly ("meny" | ShopGroup)[] = ["meny", "mat", "drikke", "golfballer", "utstyr", "klaer", "annet"];

export interface ShopItem {
  id: string;
  section: "meny" | ShopGroup;
  name: string;
  text: string;
  image: string | undefined;
  priceNok: number;
  /** Prisen for medlemmer klubben har bekreftet. null = samme pris for alle. */
  memberNok: number | null;
  /** Vanlig pris, når `priceNok` er medlemsprisen. */
  ordinaryNok: number | null;
  occasions: readonly Occasion[];
  /** Flest man kan ta. 0 = utsolgt. */
  max: number;
  /** Omtrent hvor mange minutter den tar å gjøre klar. 0 = med en gang. */
  prepMin: number;
  /** Hvem som gjør den klar. En meny kan komme fra begge. */
  madeBy: "kjokken" | "proshop" | "begge";
  few: boolean;
  /** Det en meny består av. Tom for vanlige varer. */
  contents: readonly { name: string; qty: number }[];
  /** Hvor mye man sparer på menyen, 0 når den ikke er billigere. */
  savesNok: number;
}

export interface PortalShop {
  open: boolean;
  pickupPlace: string;
  /** Der proshopen leverer ut det den har ansvaret for. */
  pickupPlaceProshop: string;
  /** Proshopen samler også bestillinger som kommer fra begge steder. */
  proshopGathers: boolean;
  /** Portalen tar imot klokkeslett også når man bestiller til «nå». */
  pickTime: boolean;
  items: readonly ShopItem[];
}

export type ShopOrderStatus = "venter" | "ny" | "klar" | "hentet" | "avbrutt";
export interface ShopOrderInfo {
  /** Hentenummeret kunden og klubben ser. */
  nr: number;
  status: ShopOrderStatus;
  occasion: Occasion;
  /** null = så snart den er klar. */
  pickupAt: EpochMs | null;
  pickupPlace: string;
  /** Når den omtrent er klar, for den som henter så fort den er klar. null = ikke anslått. */
  readyAbout: EpochMs | null;
  prepMin: number;
  /** Kunden kan endre hentetiden til klubben har begynt. `asap`: også til så fort den er klar. */
  change: { asap: boolean } | null;
  /** Det som er bestilt, i lesbar form. Tomt til portalen sender det. */
  lines: readonly { name: string; qty: number; menu: string }[];
  /** Klubben har begynt på bestillingen. */
  started: boolean;
  placedAt: EpochMs | null;
  collectedAt: EpochMs | null;
  /** Tilbakemeldingen fra kunden. null når portalen ikke tar imot tilbakemelding ennå. */
  feedback: { closed: boolean; stars: number | null } | null;
}

/** Det som sendes når man kjøper. `totalNok` er summen kunden så; er prisen endret, sier databasen nei. */
export interface ShopOrder {
  lines: readonly { id: string; qty: number }[];
  totalNok: number;
  occasion: Occasion;
  pickupAt: EpochMs | null;
  place: ShopPlace;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const kr = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) / 100 : 0);

export const CLOSED_SHOP: PortalShop = { open: false, pickupPlace: "", pickupPlaceProshop: "", proshopGathers: false, pickTime: false, items: [] };

export function parseShop(raw: unknown): PortalShop {
  const r = obj(raw);
  if (r.apen !== true) return CLOSED_SHOP;
  return {
    open: true,
    pickupPlace: str(r.hentested),
    pickupPlaceProshop: str(r.hentested_proshop) || str(r.hentested),
    proshopGathers: r.samling === "proshop",
    pickTime: r.hentetid === true,
    items: (Array.isArray(r.varer) ? r.varer.map(obj) : []).flatMap((v): ShopItem[] => {
      const priceNok = kr(v.pris_ore);
      if (!str(v.id) || priceNok <= 0) return [];
      const section = v.type === "meny" ? "meny" : (SHOP_SECTIONS.find((s) => s !== "meny" && s === v.gruppe) ?? "annet");
      return [
        {
          id: str(v.id),
          section,
          name: str(v.navn),
          text: str(v.beskrivelse),
          image: str(v.bilde).startsWith("https://") ? str(v.bilde) : undefined,
          priceNok,
          memberNok: kr(v.medlemspris_ore) > 0 && kr(v.medlemspris_ore) < priceNok ? kr(v.medlemspris_ore) : null,
          ordinaryNok: null,
          occasions: OCCASIONS.filter((o) => Array.isArray(v.anledninger) && v.anledninger.includes(o)),
          max: Math.max(0, Math.min(10, Math.floor(Number(v.maks) || 0))),
          few: v.faa_igjen === true,
          prepMin: Math.max(0, Math.floor(Number(v.lagetid) || 0)),
          madeBy: v.stasjon === "proshop" || v.stasjon === "begge" ? v.stasjon : "kjokken",
          contents: (Array.isArray(v.innhold) ? v.innhold.map(obj) : []).map((i) => ({ name: str(i.navn), qty: Number(i.antall) || 1 })),
          savesNok: section === "meny" ? Math.max(0, kr(v.for_ore) - priceNok) : 0,
        },
      ];
    }),
  };
}

/**
 * Butikken midt i runden (SafeGolf): alt klubben har krysset av for SafeGolf, kan bestilles nå. Valget «Når kan den bestilles
 * til?» gjelder bare appen og nettsiden. Samme regel som golf_butikk_bestill i databasen.
 */
export function duringRound(shop: PortalShop): PortalShop {
  return { ...shop, items: shop.items.map((i) => ({ ...i, occasions: ["naa"] })) };
}

/** Prisene slik en bekreftet medlem betaler dem. Samme regel som golf_butikk_bestill i databasen. */
export function withMemberPrices(shop: PortalShop, confirmed: boolean): PortalShop {
  if (!confirmed) return shop;
  const items = shop.items.map((i) =>
    i.memberNok === null ? i : { ...i, priceNok: i.memberNok, ordinaryNok: i.priceNok, memberNok: null, savesNok: i.section === "meny" ? i.savesNok + i.priceNok - i.memberNok : 0 },
  );
  return { ...shop, items };
}

/** Hvor denne handlekurven hentes. Samme regel som golf_butikk_utlever i databasen. */
export function pickupPlaceFor(shop: PortalShop, basket: Basket): string {
  const makers = new Set(shop.items.filter((i) => basket[i.id]).map((i) => i.madeBy));
  const proshop = makers.size === 1 && makers.has("proshop");
  const mixed = makers.has("begge") || makers.size > 1;
  return proshop || (mixed && shop.proshopGathers) ? shop.pickupPlaceProshop : shop.pickupPlace;
}

/** Anledningene klubben faktisk selger noe til. */
export function occasionsIn(items: readonly ShopItem[]): Occasion[] {
  return OCCASIONS.filter((o) => items.some((i) => i.occasions.includes(o)));
}

export function itemsFor(items: readonly ShopItem[], occasion: Occasion): ShopItem[] {
  return items.filter((i) => i.occasions.includes(occasion));
}

/** Tar ut det som ikke selges til anledningen, og kutter ned til det som er igjen. */
export function fitBasket(basket: Basket, items: readonly ShopItem[], occasion: Occasion): Basket {
  let next: Basket = {};
  for (const i of itemsFor(items, occasion)) if (basket[i.id]) next = changeQty(next, i.id, basket[i.id]!, i.max);
  return next;
}

/** Hentetider fra det man alt har booket: simulator- og protimer til simulatoren, golfbil til runden. Nærmeste først. */
export function pickupSuggestions(bookings: readonly PortalBooking[], occasion: Occasion, now: EpochMs): { at: EpochMs; title: string }[] {
  const type = occasion === "simulator" ? "tid" : occasion === "runden" ? "golfbil" : null;
  return bookings
    .flatMap((b) => (b.type === type && b.status === "bekreftet" && b.startsAt !== null && b.startsAt > now ? [{ at: b.startsAt, title: b.title }] : []))
    .sort((a, b) => a.at - b.at)
    .slice(0, 3);
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Hvor lang tid handlekurven tar: det som tar lengst. Samme regel som golf_butikk_bestill i databasen. */
export function basketPrepMin(items: readonly ShopItem[], basket: Basket): number {
  return Math.max(0, ...items.filter((i) => basket[i.id]).map((i) => i.prepMin));
}

/** Tidligste klokkeslett å tilby, rundet opp til nærmeste fem minutter. */
export function earliestPickup(now: EpochMs, prepMin: number): EpochMs {
  const step = 5 * MINUTE;
  return Math.ceil((now + prepMin * MINUTE) / step) * step;
}

/** Rekker ikke klubben det? To minutters slakk, som i databasen, så tiden ikke går ut mens man fyller ut kassen. */
export function pickupTooSoon(at: EpochMs, now: EpochMs, prepMin: number): boolean {
  return at <= now || at < now + (prepMin - 2) * MINUTE;
}

/** Et klokkeslett man er ved klubbhuset, og hullet man da har spilt. */
export interface ClubhouseVisit {
  at: EpochMs;
  afterHole: number;
}

/** Anslagene som klokkeslett, rundet til nærmeste ti minutter. Det er et anslag, og skal se slik ut. */
export function clubhouseVisits(ahead: readonly { minutes: number; afterHole: number }[], now: EpochMs): ClubhouseVisit[] {
  const step = 10 * MINUTE;
  return ahead.map((v) => ({ at: Math.round((now + v.minutes * MINUTE) / step) * step, afterHole: v.afterHole }));
}

/** Neste gang man passerer klubbhuset under runden, og når runden er ferdig (det siste besøket). null = vet ikke, eller passert. */
export function roundPlan(visits: readonly ClubhouseVisit[], now: EpochMs): { passing: ClubhouseVisit | null; finish: ClubhouseVisit | null } {
  const last = visits.at(-1);
  return { passing: visits.slice(0, -1).find((v) => v.at > now) ?? null, finish: last && last.at > now ? last : null };
}

/** Hva som rekker å bli klart til `at`, og hva som ikke gjør det. */
export function splitByReady(items: readonly ShopItem[], at: EpochMs, now: EpochMs): { ready: ShopItem[]; late: ShopItem[] } {
  const late = items.filter((i) => pickupTooSoon(at, now, i.prepMin));
  return { ready: items.filter((i) => !late.includes(i)), late };
}

const FOOD: readonly ShopItem["section"][] = ["meny", "mat", "drikke"];
const THREE_PACK = /\b(3|tre)[\s-]*(pk|pack|pakk|pakning|stk|ball)/i;
/**
 * Golfballene det spørres om før kassen, når kurven bare har mat og drikke. Helst 3-pakningene, høyst fire, og bare det
 * klubben har på lager. Tom = ikke spør.
 */
export function ballsToOffer(items: readonly ShopItem[], basket: Basket): ShopItem[] {
  const picked = items.filter((i) => basket[i.id]);
  if (!picked.length || picked.some((i) => !FOOD.includes(i.section))) return [];
  const balls = items.filter((i) => i.section === "golfballer" && i.max > 0);
  const three = balls.filter((i) => THREE_PACK.test(`${i.name} ${i.text}`));
  return (three.length ? three : balls).slice(0, 4);
}

/** Kan alt i kurven hentes så fort det er klart? Klubben kan ha varer som må bestilles til runden. */
export function canCollectAsap(items: readonly ShopItem[], basket: Basket): boolean {
  return items.filter((i) => basket[i.id]).every((i) => i.occasions.includes("naa"));
}

/** Så langt frem kan man velge klokkeslett når man bestiller til «nå». */
export const NOW_WINDOW_MS = 12 * HOUR;

/** Bestillinger appen må følge med på, så man får beskjed når de er klare. */
export function followedOrders(bookings: readonly PortalBooking[]): PortalBooking[] {
  return bookings.filter((b) => b.status === "bekreftet" && (b.order?.status === "venter" || b.order?.status === "ny" || b.order?.status === "klar"));
}
const DAY = 24 * HOUR;
/** Boblen følger bestillinger som skal hentes snart. Skal den hentes senere, står den under kommende så lenge. */
export const BUBBLE_BEFORE_MS = 2 * HOUR;
/** Så lenge kan man gi tilbakemelding. Samme grense som i databasen. */
const FEEDBACK_MS = 30 * DAY;

/** Ligger bestillingen i boblen nå? Den blir der til kunden lukker den, men aldri mer enn et døgn på overtid. */
export function inBubble(b: PortalBooking, now: EpochMs): boolean {
  const o = b.order;
  if (!o) return false;
  if (o.status === "hentet") return !!o.feedback && !o.feedback.closed && o.collectedAt !== null && now - o.collectedAt < DAY;
  if (b.status !== "bekreftet" || (o.status !== "ny" && o.status !== "klar")) return false;
  const due = o.pickupAt ?? o.placedAt;
  if (due !== null && now - due > DAY) return false;
  return o.status === "klar" || o.started || o.pickupAt === null || o.pickupAt - now <= BUBBLE_BEFORE_MS;
}

const URGENT: Record<string, number> = { klar: 0, ny: 1, hentet: 2 };
/**
 * Bestillingene i boblen, det som haster mest først. Bare den siste bestillingen spør om tilbakemelding: har man bestilt på
 * nytt, skal ikke «Takk for handelen» fra forrige gang dukke opp. Den kan man fortsatt svare på under «Bookinger og kjøp».
 */
export function bubbleOrders(bookings: readonly PortalBooking[], now: EpochMs): (PortalBooking & { order: ShopOrderInfo })[] {
  const latest = Math.max(0, ...bookings.map((b) => (b.order && b.order.status !== "avbrutt" ? b.order.nr : 0)));
  return bookings
    .filter((b): b is PortalBooking & { order: ShopOrderInfo } => inBubble(b, now) && (b.order!.status !== "hentet" || b.order!.nr === latest))
    .sort((a, b) => URGENT[a.order.status]! - URGENT[b.order.status]! || a.order.nr - b.order.nr);
}

export const ORDER_STEPS = ["mottatt", "gjores", "klar", "hentet"] as const;
export type OrderStep = (typeof ORDER_STEPS)[number];
export function orderStep(o: ShopOrderInfo): OrderStep {
  if (o.status === "klar" || o.status === "hentet") return o.status;
  return o.started ? "gjores" : "mottatt";
}

/** Kan kunden fortsatt gi stjerner, også etter at boblen er lukket? */
export function canRate(o: ShopOrderInfo, now: EpochMs): boolean {
  return o.status === "hentet" && !!o.feedback && o.feedback.stars === null && o.collectedAt !== null && now - o.collectedAt < FEEDBACK_MS;
}

export function readyOrders(bookings: readonly PortalBooking[]): PortalBooking[] {
  return followedOrders(bookings).filter((b) => b.order!.status === "klar");
}
