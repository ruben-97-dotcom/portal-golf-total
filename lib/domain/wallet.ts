/**
 * Lommeboka: rangebøtter, simulatortid og protimer man har til gode. Kjøpt i en pakke, eller fått som bonus.
 * Serveren regner ut saldoen og bestemmer hva som trekkes (det gratis først, så det som går ut først). Her tolkes bare svaret.
 */
import { dayOf } from "./packages";
import type { EpochMs } from "./types";

export type WalletKind = "balls" | "simulator" | "lesson";
/** Bøtter regnes i antall, tid i minutter. */
export interface WalletItem {
  id: string;
  kind: WalletKind;
  name: string;
  /** Fått som bonus, ikke kjøpt. */
  free: boolean;
  /** Kjøpet det hører til. null for bonus. */
  packId: string | null;
  left: number;
  total: number;
  /** Midnatt etter den siste dagen for det som er kjøpt. */
  expiresAt: EpochMs;
  productId: string | null;
  bucketName: string;
  balls: number;
  /** Når tiden kan brukes. 1 = mandag, null = alle dager. */
  weekdays: readonly number[] | null;
  from: string | null;
  until: string | null;
}
/** Koden til ballmaskinen for en bøtte man har hentet. */
export interface BucketCode {
  code: string;
  productId: string;
  bucketName: string;
  balls: number;
  expiresAt: EpochMs;
}
export interface WalletUse {
  kind: WalletKind;
  amount: number;
  title: string;
  at: EpochMs;
}
/** Penger man har bedt om tilbake for en pakke. `sent`: på vei fra Stripe. */
export interface WalletRefund {
  packId: string;
  name: string;
  amountNok: number;
  state: "asked" | "sent" | "paid" | "declined";
  message: string;
}
/** Det man får tilbake hvis man ber om det nå. `instant`: angret i tide, og klubben trenger ikke svare. */
export interface RefundQuote {
  amountNok: number;
  priceNok: number;
  parts: { kind: WalletKind; left: number; total: number }[];
  instant: boolean;
}
export interface Wallet {
  /** Klubben har en ballmaskin som er koblet til. */
  machine: boolean;
  items: WalletItem[];
  codes: BucketCode[];
  refunds: WalletRefund[];
  /** Siste dag hver pakke kan angres. Er fristen ute, står den ikke her. */
  regretUntil: ReadonlyMap<string, string>;
  used: WalletUse[];
}
/** Dekker det man har, hele timen? */
export interface WalletFit {
  enough: boolean;
  have: number;
  need: number;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown) => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const clock = (v: unknown) => (/^\d\d:\d\d/.test(str(v)) ? str(v).slice(0, 5) : null);
const KIND: Record<string, WalletKind> = { baller: "balls", simulator: "simulator", protime: "lesson" };

export function parseBucketCode(raw: unknown): BucketCode | null {
  const k = obj(raw);
  const expiresAt = Date.parse(str(k.utloper));
  return str(k.kode) && !Number.isNaN(expiresAt) ? { code: str(k.kode), productId: str(k.produkt_id), bucketName: str(k.botte), balls: num(k.baller), expiresAt } : null;
}

const REFUND: Record<string, WalletRefund["state"]> = { bedt: "asked", sendt: "sent", betalt: "paid", avslatt: "declined" };
export function parseRefundQuote(raw: unknown): RefundQuote | null {
  const r = obj(raw);
  const parts = list(r.innhold).flatMap((x) => (KIND[str(x.type)] ? [{ kind: KIND[str(x.type)]!, left: num(x.rest), total: num(x.antall) }] : []));
  return r.ok === true && num(r.belop_ore) > 0 ? { amountNok: num(r.belop_ore) / 100, priceNok: num(r.pris_ore) / 100, parts, instant: r.straks === true } : null;
}

/** null når klubben ikke har lommebok. */
export function parseWallet(raw: unknown): Wallet | null {
  const r = obj(raw);
  if (r.paa !== true) return null;
  return {
    machine: r.maskin === true,
    items: list(r.poster).flatMap((p) => {
      const [kind, expiresAt] = [KIND[str(p.type)], Date.parse(str(p.utloper))];
      if (!kind || Number.isNaN(expiresAt) || num(p.rest) <= 0) return [];
      return [{
        id: `${str(p.kilde)}-${str(p.id)}-${kind}`, kind, name: str(p.navn), free: p.kilde === "bonus", packId: p.kilde === "pakke" ? str(p.id) : null, left: num(p.rest), total: num(p.antall), expiresAt,
        productId: str(p.produkt_id) || null, bucketName: str(p.botte), balls: num(p.baller),
        weekdays: Array.isArray(p.ukedager) && p.ukedager.length ? p.ukedager.filter((d): d is number => typeof d === "number") : null, from: clock(p.fra), until: clock(p.til),
      }];
    }),
    refunds: list(r.refusjoner).flatMap((x) => {
      const state = REFUND[str(x.status)];
      return state ? [{ packId: str(x.kjop), name: str(x.navn), amountNok: num(x.belop_ore) / 100, state, message: str(x.melding) }] : [];
    }),
    regretUntil: new Map(list(r.angre).flatMap((x) => (dayOf(x.til) ? [[str(x.kjop), dayOf(x.til)!] as const] : []))),
    codes: list(r.koder).flatMap((k) => parseBucketCode(k) ?? []),
    used: list(r.brukt).flatMap((u) => {
      const [kind, at] = [KIND[str(u.type)], Date.parse(str(u.tid))];
      return kind && !Number.isNaN(at) ? [{ kind, amount: num(u.antall), title: str(u.tittel), at }] : [];
    }),
  };
}

export function parseFit(raw: unknown): WalletFit {
  const f = obj(raw);
  return { enough: f.nok === true, have: num(f.har), need: num(f.trengs) };
}

export const itemsOf = (w: Wallet, kind: WalletKind) => w.items.filter((i) => i.kind === kind);
export const sum = (items: readonly WalletItem[]) => items.reduce((n, i) => n + i.left, 0);
/** Tidspunktet det første av dem går ut. */
export const firstExpiry = (items: readonly WalletItem[]): EpochMs | null => (items.length ? Math.min(...items.map((i) => i.expiresAt)) : null);

/** Går det ut så snart at man bør få vite det? */
export const SOON_MS = 14 * 24 * 3_600_000;
export const endsSoon = (expiresAt: EpochMs, now: EpochMs) => expiresAt - now <= SOON_MS;

export interface Buckets {
  productId: string;
  name: string;
  balls: number;
  left: number;
  items: WalletItem[];
}
/** Bøttene samlet per størrelse. */
export function bucketsOf(w: Wallet): Buckets[] {
  const by = new Map<string, Buckets>();
  for (const i of itemsOf(w, "balls")) {
    const id = i.productId ?? "";
    const b = by.get(id) ?? { productId: id, name: i.bucketName || i.name, balls: i.balls, left: 0, items: [] };
    by.set(id, { ...b, left: b.left + i.left, items: [...b.items, i] });
  }
  return [...by.values()];
}

export interface Pack {
  id: string;
  name: string;
  expiresAt: EpochMs;
  regretUntil: string | null;
}
/** Pakkene man har kjøpt og ikke brukt opp. En pakke kan ligge i lommeboka på tre steder. */
export function packsOf(w: Wallet): Pack[] {
  const by = new Map<string, Pack>();
  for (const i of w.items) if (i.packId) by.set(i.packId, { id: i.packId, name: i.name, expiresAt: i.expiresAt, regretUntil: w.regretUntil.get(i.packId) ?? null });
  return [...by.values()].sort((a, b) => a.expiresAt - b.expiresAt);
}
