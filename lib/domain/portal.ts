/**
 * Booking mot Syntriq-portalen: typene appen bruker, og de rene reglene (starttider, hva som er ledig, tolkning av
 * svarene). Portalen er fasiten; databasen avgjør alltid om en tid faktisk er ledig når man booker.
 */
import { clockMin } from "./booking";
import type { Occasion, ShopOrderInfo } from "./shop";
import type { CourseConditions, EpochMs } from "./types";

/** Den som booker. Klubben trenger dette for å nå folk. Sendes ALDRI sammen med en SafeGolf-posisjon. */
export interface Contact {
  name: string;
  phone: string;
  email: string;
}

/** Portalen sa nei, med en tekst som er skrevet for brukeren («Tiden er allerede tatt»). */
export class BookingRejected extends Error {}

export type TimeKind = "simulator" | "protime";

/** En simulator eller en trener man kan booke tid hos. */
export interface TimeResource {
  id: string;
  title: string;
  kind: TimeKind;
  priceNok: number;
  openMin: number;
  closeMin: number;
  slotMin: number;
  busy: { from: EpochMs; to: EpochMs }[];
}

export interface CartSlot {
  start: string;
  end: string;
  free: number;
}
/** 18 hull er klubbens vanlige leie. 9 hull finnes bare hos klubber som har satt leietid og pris for det. */
export interface CartOption {
  holes: number;
  minutes: number;
  priceNok: number;
  slots: CartSlot[];
}

export interface PortalCourse {
  id: string;
  title: string;
  description: string;
  date: string | null;
  schedule: string;
  priceNok: number | null;
  /** null = ingen grense. */
  seatsLeft: number | null;
  open: boolean;
}

export interface BallProduct {
  id: string;
  title: string;
  balls: number;
  priceNok: number;
}

export type PortalBookingType = "tid" | "golfbil" | "kurs" | "baller" | "butikk" | "pakke" | "turnering";
export type PortalBookingStatus = "bekreftet" | "venteliste" | "avbestilt" | "brukt";
export interface PortalBooking {
  id: string;
  type: PortalBookingType;
  title: string;
  startsAt: EpochMs | null;
  endsAt: EpochMs | null;
  priceNok: number | null;
  status: PortalBookingStatus;
  /** Koden til ballmaskinen, eller til turneringen i SafeGolf (fra tre timer før start). */
  code: string | null;
  payment: PaymentStatus | null;
  /** Klubben tar betalt i appen, og bookingen er ikke gjort opp. Databasen avgjør. */
  canPay: boolean;
  /** Betalt med noe man hadde til gode (lommeboka), ikke med penger. */
  credit: boolean;
  /** Bare for kjøp i butikken: hentenummeret og hvor langt klubben har kommet. */
  order: ShopOrderInfo | null;
}

export type PaymentStatus = "venter" | "betalt" | "avbrutt" | "refunderes" | "refundert";
/** Hvordan klubben tar betalt: i appen, testkjøp av baller (bare testkunden), eller på klubben. */
export type PaymentMode = "app" | "test" | "club";

/** Betalte bookinger kan avbestilles med full refusjon til 24 timer før. Samme frist som i databasen. */
export const REFUND_HOURS = 24;

/* ------------------------------------------------------------------ tid (portalen regner i norsk tid) */

const OSLO = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

function osloParts(t: EpochMs): { iso: string; min: number } {
  const p = Object.fromEntries(OSLO.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { iso: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

/** Dato og minutter etter midnatt i norsk tid → tidspunkt. Riktig over sommertid, uansett tidssone på telefonen. */
export function osloTime(iso: string, min: number): EpochMs {
  const wanted = Date.parse(`${iso}T00:00:00Z`) + min * 60_000;
  let t = wanted;
  for (let i = 0; i < 2; i++) {
    const got = osloParts(t);
    t += wanted - (Date.parse(`${got.iso}T00:00:00Z`) + got.min * 60_000);
  }
  return t;
}

/** En lokal kalenderdag → «2027-06-01». */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** «08:30» → 510. Ugyldig → null. */
export function parseClock(s: unknown): number | null {
  const m = typeof s === "string" ? /^(\d{1,2}):(\d{2})$/.exec(s) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/* ------------------------------------------------------------------ ledige tider */

/** Om økta som starter `startMin` er ledig hos ressursen: ikke passert og ikke overlapp med en booking. */
export function isFree(r: TimeResource, iso: string, startMin: number, now: EpochMs): boolean {
  const from = osloTime(iso, startMin);
  const to = from + r.slotMin * 60_000;
  return from > now && r.busy.every((b) => to <= b.from || from >= b.to);
}

export interface StartOption {
  min: number;
  label: string;
  /** Ressursene som er ledige på tiden, i klubbens rekkefølge. */
  free: string[];
}

/** Alle starttidene en dag på tvers av ressursene, med hvem som er ledig på hver. */
export function startOptions(resources: readonly TimeResource[], iso: string, now: EpochMs): StartOption[] {
  const byMin = new Map<number, string[]>();
  for (const r of resources) {
    for (let m = r.openMin; m + r.slotMin <= r.closeMin; m += r.slotMin) {
      const free = byMin.get(m) ?? [];
      if (isFree(r, iso, m, now)) free.push(r.id);
      byMin.set(m, free);
    }
  }
  return [...byMin].sort(([a], [b]) => a - b).map(([min, free]) => ({ min, label: clockMin(min), free }));
}

/** Hva som mangler i kontaktfeltene, eller null når alt er i orden. Samme krav som databasen stiller. */
export function contactProblem(c: Contact): "name" | "phone" | "email" | null {
  if (c.name.trim().length < 2) return "name";
  if (c.phone.replace(/\D/g, "").length < 8) return "phone";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email.trim())) return "email";
  return null;
}

/* ------------------------------------------------------------------ tolkning av svarene */

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number | null => (v === null || v === "" || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
const time = (v: unknown): EpochMs | null => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null);

/** `public_get_golf_modul(…, 'sim')` → simulatorene eller trenerne som kan bookes. */
export function parseTimeResources(raw: unknown, kind: TimeKind): TimeResource[] {
  const r = obj(raw);
  if (r.aktiv !== true) return [];
  return list(r.poster).flatMap((p) => {
    const d = obj(p.data);
    const isPro = d.slag === "instruktor";
    if (d.paamelding !== true || p.type !== "ressurs" || (kind === "protime" ? !isPro : d.slag !== "simulator")) return [];
    const slotMin = num(d.slot_min) ?? 60;
    if (slotMin <= 0) return [];
    return [
      {
        id: str(p.id),
        title: str(p.tittel),
        kind,
        priceNok: num(d.pris) ?? 0,
        openMin: parseClock(d.apner) ?? 0,
        closeMin: parseClock(d.stenger) || 1440,
        slotMin,
        busy: list(p.opptatt).flatMap((b) => {
          const from = time(b.starter);
          const to = time(b.slutter);
          return from === null || to === null ? [] : [{ from, to }];
        }),
      },
    ];
  });
}

/** Hva golfbilen kan leies for den dagen, færrest hull først. null når den ikke kan bookes i appen. */
export function parseCartDay(raw: unknown): CartOption[] | null {
  const r = obj(raw);
  const options = list(r.valg).map((v) => ({
    holes: num(v.hull) ?? 18,
    minutes: num(v.minutter) ?? 0,
    priceNok: num(v.pris) ?? 0,
    slots: list(v.slots).map((s) => ({ start: str(s.start), end: str(s.end), free: num(s.free) ?? 0 })),
  }));
  return r.enabled === true && options.length ? options.sort((a, b) => a.holes - b.holes) : null;
}

/** Kursene som ikke er gjennomført eller passert, neste først. `today` er «2027-04-01». */
export function parseCourses(raw: unknown, today: string): PortalCourse[] {
  return list(raw)
    .filter((c) => c.status !== "completed" && !(str(c.date_start) && (str(c.date_end) || str(c.date_start)) < today))
    .map((c) => {
      const cap = num(c.capacity) ?? 0;
      const seatsLeft = cap > 0 ? Math.max(0, cap - (num(c.enrolled) ?? 0)) : null;
      return {
        id: str(c.id),
        title: str(c.title),
        description: str(c.desc),
        date: str(c.date_start) || null,
        schedule: str(c.schedule),
        priceNok: num(c.price),
        seatsLeft,
        open: c.status !== "closed" && c.status !== "full" && seatsLeft !== 0,
      };
    })
    .sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"));
}

export function parseBalls(raw: unknown): BallProduct[] {
  return list(obj(raw).produkter).map((p) => ({ id: str(p.id), title: str(p.navn), balls: num(p.antall_baller) ?? 0, priceNok: (num(p.pris_ore) ?? 0) / 100 }));
}

const TYPES: readonly string[] = ["tid", "golfbil", "kurs", "baller", "butikk", "pakke", "turnering"];

const PAYMENTS: readonly string[] = ["venter", "betalt", "avbrutt", "refunderes", "refundert"];
export function parsePayment(raw: unknown): PaymentStatus | null {
  return PAYMENTS.includes(str(raw)) ? (raw as PaymentStatus) : null;
}

export function parsePaymentMode(raw: unknown): PaymentMode {
  const k = obj(raw);
  if (k.aktiv !== true) return "club";
  return k.betaling === true ? "app" : k.testbetaling === true ? "test" : "club";
}

const ORDER_STATUS: readonly string[] = ["venter", "ny", "klar", "hentet", "avbrutt"];
const OCCASION: readonly string[] = ["naa", "runden", "simulator"];

function parseOrder(raw: unknown): ShopOrderInfo | null {
  const o = obj(raw);
  const nr = num(o.nr);
  if (nr === null || !ORDER_STATUS.includes(str(o.status))) return null;
  return { nr, status: o.status as ShopOrderInfo["status"], occasion: (OCCASION.includes(str(o.anledning)) ? o.anledning : "naa") as Occasion, pickupAt: time(o.hentes), pickupPlace: str(o.hentested),
    readyAbout: time(o.klar_ca), prepMin: num(o.lagetid) ?? 0, change: o.kan_endre === true ? { asap: o.kan_naa === true } : null,
    lines: (Array.isArray(o.linjer) ? o.linjer : []).map(obj).map((l) => ({ name: str(l.navn), qty: num(l.antall) ?? 1, menu: str(l.meny) })),
    started: o.startet === true, placedAt: time(o.bestilt), collectedAt: time(o.hentet_tid),
    feedback: typeof o.lukket === "boolean" ? { closed: o.lukket, stars: num(o.stjerner) } : null };
}

export function parseBooking(raw: unknown): PortalBooking {
  const b = obj(raw);
  const ore = num(b.belop_ore);
  return {
    id: str(b.id),
    type: (TYPES.includes(str(b.type)) ? b.type : "tid") as PortalBookingType,
    title: str(b.tittel),
    startsAt: time(b.starter),
    endsAt: time(b.slutter),
    priceNok: ore === null ? null : ore / 100,
    status: b.status === "avbestilt" || b.status === "brukt" || b.status === "venteliste" ? b.status : "bekreftet",
    code: str(b.kode) || null,
    payment: parsePayment(b.betaling),
    canPay: b.kan_betales === true,
    credit: b.tilgode === true,
    order: parseOrder(b.ordre),
  };
}

/** Når bookingen gjelder: når maten hentes, eller når tiden starter. */
const bookingTime = (b: PortalBooking): EpochMs | null => b.order?.pickupAt ?? b.startsAt;

/** «Bookinger og kjøp»: det som kommer øverst (det nærmeste først), og det som har vært under (det nyeste først). */
export function splitBookings(list: readonly PortalBooking[], now: EpochMs): { upcoming: PortalBooking[]; past: PortalBooking[] } {
  const isPast = (b: PortalBooking) => {
    if (b.status === "avbestilt" || b.status === "brukt") return true;
    // Innholdet i en pakke ligger i butikken. Her står bare kjøpet.
    if (b.type === "pakke") return !b.canPay;
    if (b.order || b.startsAt === null) return false;
    // Kurs har bare en dag, så det gjelder hele dagen.
    return (b.endsAt ?? b.startsAt + (b.type === "kurs" ? 24 * 3_600_000 : 0)) <= now;
  };
  const wentAt = (b: PortalBooking) => b.order?.collectedAt ?? bookingTime(b) ?? b.order?.placedAt ?? 0;
  return {
    // Uten tidspunkt er det klart til bruk nå (baller, mat som hentes med en gang).
    upcoming: list.filter((b) => !isPast(b)).sort((a, b) => (bookingTime(a) ?? 0) - (bookingTime(b) ?? 0)),
    past: list.filter(isPast).sort((a, b) => wentAt(b) - wentAt(a)),
  };
}

/** Turneringer kan man melde seg av til påmeldingen stenger (databasen avgjør), men ikke når klubben har fått betalt. Simulator, protime og golfbil kan avbestilles i appen til de starter, betalte til 24 timer før. Kurs og baller ordnes med klubben. */
export function canCancel(b: PortalBooking, now: EpochMs): boolean {
  if (b.type === "turnering") return (b.status === "bekreftet" || b.status === "venteliste") && b.payment !== "betalt" && b.startsAt !== null && b.startsAt > now;
  if (b.status !== "bekreftet" || (b.type !== "tid" && b.type !== "golfbil") || b.startsAt === null) return false;
  return b.startsAt > now + (b.payment === "betalt" ? REFUND_HOURS * 3_600_000 : 0);
}

/** Kan timen betales fra lommeboka? Serveren avgjør om det er nok der. */
export function canUseCredit(b: PortalBooking, now: EpochMs): boolean {
  return b.type === "tid" && b.status === "bekreftet" && !!b.priceNok && b.startsAt !== null && b.startsAt > now && (b.payment === null || b.payment === "avbrutt" || b.payment === "venter");
}

/** Banestatus slik klubben setter den i portalen → banestatus i Clubkey. */
export function parseCourseStatus(raw: unknown): CourseConditions | null {
  const c = obj(raw);
  if (typeof c.open !== "boolean") return null;
  return {
    open: c.open && c.status !== "closed",
    winterGreens: c.greens === "vintergreener",
    trolleyBan: false,
    cartBan: c.buggy === false,
    workOnHoles: [],
    note: str(c.message).trim() || null,
    updatedAt: time(c.updated_at) ?? 0,
  };
}
