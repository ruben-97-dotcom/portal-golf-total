/**
 * Lommeboka mot portalen, gjennom kontoen (clubkey-konto): personen finnes alltid fra økten, og serveren avgjør alt som trekkes.
 * Ingenting lagres på telefonen.
 */
import { parseBucketCode, parseFit, parseRefundQuote, parseWallet, type BucketCode, type RefundQuote, type WalletFit } from "@/lib/domain/wallet";
import { osloTime, type TimeResource } from "@/lib/domain/portal";
import type { Clock, WalletService, WalletState } from "../types";
import { PortalUnavailable } from "./syntriqClient";

/** Det lommeboka trenger av kontoen og bookingene. */
export interface WalletAccount {
  subscribe(cb: () => void): () => void;
  sessionId(): string | undefined;
  /** null når man ikke er logget inn. */
  wallet(slug: string, action: "lommebok" | "tilgode_tid" | "tilgode_betal" | "tilgode_botte" | "pakke_refusjon", data?: object): Promise<unknown>;
}
export interface WalletBookings {
  /** Nøkkelen til en booking gjort på telefonen, tom når den ikke er her. */
  keyOf(slug: string, bookingId: string): string;
  /** Får serveren til å gjøre ferdig en betaling eller refusjon hos Stripe. */
  paymentStatus(paymentId: string): Promise<unknown>;
}

const OFF: WalletState = { state: "off" };
const FRESH_MS = 60_000;

export class SyntriqWalletService implements WalletService {
  private listeners = new Set<() => void>();
  private cache = new Map<string, { value: WalletState; at: number }>();
  private who: string | undefined;
  private runs = new Map<string, number>();

  constructor(
    private account: WalletAccount,
    private bookings: WalletBookings,
    private clock: Clock,
  ) {
    account.subscribe(() => this.forgetOthers());
  }

  /** Logger man ut eller inn som en annen, skal ingenting av den forrige stå igjen. */
  private forgetOthers() {
    const now = this.account.sessionId();
    if (now === this.who) return;
    this.who = now;
    this.runs.clear();
    this.cache.clear();
    this.tell();
  }
  private tell() {
    this.listeners.forEach((l) => l());
  }
  private put(slug: string, value: WalletState) {
    this.cache.set(slug, { value, at: this.clock.now() });
    this.tell();
  }

  snapshot(slug: string): WalletState | undefined {
    return this.account.sessionId() === undefined ? OFF : this.cache.get(slug)?.value;
  }
  subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }
  /** Noe er kjøpt, booket eller avbestilt: hent på nytt neste gang noen ser på det. */
  expire() {
    for (const c of this.cache.values()) c.at = -FRESH_MS;
  }

  async load(slug: string, force = false): Promise<void> {
    this.forgetOthers();
    if (this.who === undefined) return;
    const old = this.cache.get(slug);
    if (!force && old && old.value.state !== "error" && this.clock.now() - old.at < FRESH_MS) return;
    // Et gammelt svar, eller svaret til en som har logget ut, skal aldri skrive over noe nyere.
    const [run, who] = [(this.runs.get(slug) ?? 0) + 1, this.who];
    this.runs.set(slug, run);
    const current = () => this.runs.get(slug) === run && this.account.sessionId() === who;
    try {
      const wallet = parseWallet(await this.account.wallet(slug, "lommebok"));
      if (current()) this.put(slug, wallet ? { state: "ready", data: wallet } : OFF);
    } catch {
      // Har vi vist noe, er det bedre enn en feilmelding.
      if (current() && this.cache.get(slug)?.value.state !== "ready") this.put(slug, { state: "error" });
    }
  }

  async fits(slug: string, resource: TimeResource, date: string, startMin: number): Promise<WalletFit> {
    const from = osloTime(date, startMin);
    return parseFit(await this.account.wallet(slug, "tilgode_tid", { post: resource.id, starter: new Date(from).toISOString(), slutter: new Date(from + resource.slotMin * 60_000).toISOString() }));
  }
  async fitsBooking(slug: string, bookingId: string): Promise<WalletFit> {
    return parseFit(await this.account.wallet(slug, "tilgode_tid", { bestilling: bookingId, nokkel: this.bookings.keyOf(slug, bookingId) }));
  }
  async pay(slug: string, bookingId: string): Promise<void> {
    const r = (await this.account.wallet(slug, "tilgode_betal", { bestilling: bookingId, nokkel: this.bookings.keyOf(slug, bookingId) })) as { ok?: boolean } | null;
    this.expire();
    if (r?.ok !== true) throw new PortalUnavailable("tilgode");
    void this.load(slug, true);
  }
  async bucket(slug: string, productId: string): Promise<BucketCode> {
    const code = parseBucketCode(await this.account.wallet(slug, "tilgode_botte", { produkt: productId }));
    if (!code) throw new PortalUnavailable("tilgode");
    await this.load(slug, true);
    return code;
  }

  async refundQuote(slug: string, packId: string): Promise<RefundQuote> {
    const quote = parseRefundQuote(await this.account.wallet(slug, "pakke_refusjon", { kjop: packId, gjor: "se" }));
    if (!quote) throw new PortalUnavailable("refusjon");
    return quote;
  }
  async askRefund(slug: string, packId: string, amountNok: number): Promise<void> {
    const r = (await this.changeRefund(slug, { kjop: packId, gjor: "be", belop_ore: Math.round(amountNok * 100) })) as { betaling?: unknown };
    // Går den uten at klubben må svare, sendes den nå. Svikter det, tar serveren den selv innen et kvarter.
    if (typeof r.betaling === "string") await this.bookings.paymentStatus(r.betaling).catch(() => {});
    await this.load(slug, true);
  }
  async withdrawRefund(slug: string, packId: string): Promise<void> {
    await this.changeRefund(slug, { kjop: packId, gjor: "trekk" });
    await this.load(slug, true);
  }
  private async changeRefund(slug: string, data: object): Promise<object> {
    try {
      const r = (await this.account.wallet(slug, "pakke_refusjon", data)) as { ok?: boolean } | null;
      if (r?.ok !== true) throw new PortalUnavailable("refusjon");
      return r;
    } catch (e) {
      // Et nei betyr gjerne at klubben har svart, eller at noe er brukt.
      void this.load(slug, true);
      throw e;
    }
  }
}
