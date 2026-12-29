/**
 * Booking, kurs og baller mot Syntriq-portalen. Funksjonene står i supabase/syntriq/. Bookingene går inn i de samme
 * listene som bookingene fra klubbens nettside, så klubben ser alt på ett sted og ingenting kan dobbeltbookes.
 *
 * Telefonen beholder en hemmelig nøkkel per booking (for å se og avbestille den). Ingen konto trengs.
 */
import { BookingRejected, parsePayment, parsePaymentMode, isoDate, osloTime, parseBalls, parseBooking, parseCartDay, parseCourses, parseTimeResources, type Contact, type PaymentMode, type PortalBooking, type TimeKind, type TimeResource } from "@/lib/domain/portal";
import type { ShopPackage } from "@/lib/domain/packages";
import { NO_TRAINING, parseTraining, type Exercise, type Training } from "@/lib/domain/training";
import { CLOSED_SHOP, duringRound, parseShop, type ShopOrder, type ShopPlace } from "@/lib/domain/shop";
import { parseTournaments, type GolferInfo, type Tournament } from "@/lib/domain/tournaments";
import type { ClubConfig } from "@/lib/domain/types";
import type { Clock, PaymentStart, PortalService } from "../types";
import { PortalUnavailable, type PayApi, type Rpc } from "./syntriqClient";

export interface KeyValue {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export const browserStorage: KeyValue = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      // Blokkert lagring: bookingen ligger hos klubben, men vises ikke under Meg neste gang.
    }
  },
};

export interface Receipt {
  id: string;
  nokkel: string;
}

export class SyntriqPortalService implements PortalService {
  /** Kalles når noe er booket på telefonen, så det kan legges i kontoen. */
  onBooked: () => void = () => {};
  /** Økten til et bekreftet medlem i klubben, ellers undefined. Sendes bare med kjøp i butikken, for medlemsprisen og pakkene. */
  memberKey: (slug: string) => string | undefined = () => undefined;
  /** Klubbene i appen, så turneringene får navn, sted og riktig side. */
  clubs: () => readonly ClubConfig[] = () => [];
  private listeners = new Set<() => void>();
  subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }

  constructor(
    private rpc: Rpc,
    private clock: Clock,
    private storage: KeyValue = browserStorage,
    private payApi: PayApi = async () => ({}),
    /** Der betalingen sender folk tilbake: denne siden, eller webadressen når dette er mobilappen. */
    private webOrigin: () => string = () => window.location.origin,
    private trainingApi: PayApi = async () => ({}),
    /** Kan betalingen vises inne i appen? Ikke i mobilappen, og ikke i telefonrammen på PC (Vipps må ut av rammen). */
    private canEmbed: () => boolean = () => window.top === window && !("Capacitor" in window),
  ) {}

  private json<T>(key: string, fallback: T): T {
    try {
      return (JSON.parse(this.storage.get(key) ?? "null") as T | null) ?? fallback;
    } catch {
      return fallback;
    }
  }

  contact(): Contact {
    return { name: "", phone: "", email: "", ...this.json<Partial<Contact>>("clubkey.kontakt", {}) };
  }
  setContact(c: Contact) {
    this.storage.set("clubkey.kontakt", JSON.stringify(c));
  }
  forgetContact() {
    this.storage.set("clubkey.kontakt", "null");
  }

  /** Følger bryteren «Clubkey-appen» i admin-portalen: er den av, har klubben ingenting å booke her. */
  private async whenOn<T>(slug: string, load: Promise<T>, off: T): Promise<T> {
    // Begge starter samtidig. `load` får en tom catch, så en feil der ikke blir ubehandlet når klubben er av.
    load.catch(() => {});
    const club = (await this.rpc("public_clubkey_klubb", { p_slug: slug })) as { aktiv?: boolean } | null;
    return club?.aktiv === true ? load : off;
  }

  async times(slug: string, kind: TimeKind) {
    return this.whenOn(slug, this.rpc("public_get_golf_modul", { p_slug: slug, p_modul: "sim" }).then((r) => parseTimeResources(r, kind)), []);
  }
  async carts(slug: string, date: string) {
    return this.whenOn(slug, this.rpc("public_clubkey_golfbil", { p_slug: slug, p_dato: date }).then(parseCartDay), null);
  }
  async courses(slug: string) {
    const today = isoDate(new Date(this.clock.now()));
    return this.whenOn(slug, this.rpc("public_get_courses", { p_slug: slug }).then((r) => parseCourses(r, today)), []);
  }
  async balls(slug: string) {
    return parseBalls(await this.rpc("public_clubkey_baller", { p_slug: slug }));
  }

  receipts(slug: string) {
    return this.json<Receipt[]>(`clubkey.bookinger.${slug}`, []);
  }
  setReceipts(slug: string, list: Receipt[]) {
    this.storage.set(`clubkey.bookinger.${slug}`, JSON.stringify(list.slice(-100)));
  }
  /** Husker nøkkelen til det som nettopp ble kjøpt. Brukes også av AI-treneren. */
  remember(slug: string, r: { id?: unknown; nokkel?: unknown }) {
    if (typeof r.id !== "string" || typeof r.nokkel !== "string") return;
    this.setReceipts(slug, [...this.receipts(slug), { id: r.id, nokkel: r.nokkel }]);
    this.onBooked();
    this.listeners.forEach((cb) => cb());
  }

  private async order(slug: string, fn: string, args: object, contact?: Contact): Promise<PortalBooking> {
    const r = (await this.rpc(fn, { p_slug: slug, ...args })) as { ok?: boolean; error?: string; id?: string; nokkel?: string } | null;
    if (!r?.ok) throw r?.error ? new BookingRejected(r.error) : new PortalUnavailable(fn);
    this.remember(slug, r);
    if (contact) this.setContact(contact);
    return parseBooking(r);
  }

  bookTime(slug: string, resource: TimeResource, date: string, startMin: number, c: Contact) {
    const from = osloTime(date, startMin);
    return this.order(
      slug,
      "public_clubkey_book_tid",
      { p_post_id: resource.id, p_navn: c.name, p_epost: c.email, p_telefon: c.phone, p_starter: new Date(from).toISOString(), p_slutter: new Date(from + resource.slotMin * 60_000).toISOString() },
      c,
    );
  }
  bookCart(slug: string, date: string, start: string, holes: number, c: Contact) {
    return this.order(slug, "public_clubkey_book_golfbil_hull", { p_dato: date, p_start: start, p_hull: holes, p_navn: c.name, p_telefon: c.phone, p_epost: c.email }, c);
  }
  bookCourse(slug: string, courseId: string, c: Contact) {
    return this.order(slug, "public_clubkey_book_kurs", { p_kurs_id: courseId, p_navn: c.name, p_telefon: c.phone, p_epost: c.email }, c);
  }
  async tournaments() {
    const clubs = this.clubs().filter((c) => c.syntriq);
    try {
      return parseTournaments(await this.rpc("public_golf_turneringer", { p_slugs: clubs.map((c) => c.syntriq!.slug) }), clubs);
    } catch (e) {
      // Portalen har ikke påmelding ennå. Det er det samme som ingen turneringer.
      if (e instanceof PortalUnavailable && e.message.endsWith(": 404")) return [];
      throw e;
    }
  }
  joinTournament(t: Tournament, priceNok: number, g: GolferInfo, c: Contact) {
    const okt = this.memberKey(t.portalSlug);
    const golfer = { hcp: g.hcp.trim(), ...(okt ? { okt } : { hjemmeklubb: g.homeClub.trim(), medlemsnr: g.memberNo.trim() }) };
    return this.order(t.portalSlug, "public_golf_turnering_meld_paa", { p_turnering: t.id, p: { kilde: "app", navn: c.name, telefon: c.phone, epost: c.email, pris_ore: Math.round(priceNok * 100), ...golfer } }, c);
  }
  buyBalls(slug: string, productId: string) {
    return this.order(slug, "public_clubkey_testkjop_baller", { p_produkt_id: productId });
  }

  async mine(slug: string): Promise<PortalBooking[] | null> {
    const keys = this.receipts(slug);
    if (!keys.length) return [];
    const r = (await this.rpc("public_clubkey_mine", { p_slug: slug, p_nokler: keys })) as { ok?: boolean; bestillinger?: unknown[] } | null;
    if (!r?.ok) return this.whenOn(slug, Promise.reject(new PortalUnavailable("public_clubkey_mine")), null);
    return (r.bestillinger ?? []).map(parseBooking);
  }
  keyOf(slug: string, id: string) {
    return this.receipts(slug).find((k) => k.id === id)?.nokkel ?? "";
  }
  async cancel(slug: string, { id, payment, credit }: PortalBooking) {
    const nokkel = this.keyOf(slug, id);
    if (payment === "betalt" && !credit) return void (await this.payCall({ action: "avbestill", slug, bestilling: id, nokkel }));
    const r = (await this.rpc(credit ? "public_clubkey_avbestill_tilgode" : "public_clubkey_avbestill", { p_slug: slug, p_id: id, p_nokkel: nokkel })) as { ok?: boolean; error?: string } | null;
    if (!r?.ok) throw r?.error ? new BookingRejected(r.error) : new PortalUnavailable("avbestill");
  }

  /** Øvelsene og svingvideoene proen har delt. Bare den som har booket en protime på telefonen, kan ha noe her (og testklubbene, som har et eksempel). */
  async training(slug: string, example = false): Promise<Training> {
    const nokler = this.receipts(slug);
    if (!nokler.length && !example) return NO_TRAINING;
    const r = await this.trainingApi({ fn: "mine", slug, nokler });
    if (r.ok === true) return parseTraining(r);
    if (r.feil !== undefined) throw new PortalUnavailable("ovelser");
    return NO_TRAINING;
  }
  async trained(slug: string, e: Exercise) {
    const r = await this.trainingApi({ fn: "trent", slug, nokler: this.receipts(slug), elev: e.studentId, ovelse: e.id });
    if (r.ok !== true) throw new PortalUnavailable("ovelser");
  }

  async paymentMode(slug: string): Promise<PaymentMode> {
    return parsePaymentMode(await this.rpc("public_clubkey_klubb", { p_slug: slug }));
  }
  private async payCall(body: object) {
    const r = await this.payApi(body);
    if (r.ok !== true) throw typeof r.error === "string" ? new BookingRejected(r.error) : new PortalUnavailable("betaling");
    return r;
  }
  private started(r: Record<string, unknown>): PaymentStart {
    // Bare Stripe sin egen side, uansett hva serveren svarer.
    const url = typeof r.url === "string" && r.url.startsWith("https://checkout.stripe.com/") ? r.url : null;
    const e = (r.innebygd ?? {}) as Record<string, unknown>;
    const is = (v: unknown, start: RegExp): v is string => typeof v === "string" && start.test(v);
    const embedded = !url && is(e.hemmelighet, /^cs_/) && is(e.nokkel, /^pk_(test|live)_/) && is(e.konto, /^acct_/) ? { clientSecret: e.hemmelighet, publicKey: e.nokkel, account: e.konto } : null;
    if (typeof r.betaling_id !== "string" || (!url && !embedded && r.status === "venter")) throw new PortalUnavailable("betaling");
    return { id: r.betaling_id, url, embedded };
  }
  async pay(slug: string, id: string, returnPath: string) {
    return this.started(await this.payCall({ action: "start", slug, bestilling: id, nokkel: this.keyOf(slug, id), retur: this.webOrigin() + returnPath }));
  }
  async payBalls(slug: string, productId: string, returnPath: string) {
    const r = await this.payCall({ action: "baller", slug, produkt: productId, retur: this.webOrigin() + returnPath });
    this.remember(slug, r);
    return this.started(r);
  }
  async payPackage(slug: string, pack: Pick<ShopPackage, "id" | "priceNok" | "version">, startNow: boolean, returnPath: string) {
    const r = await this.payCall({ action: "pakke", slug, pakke: pack.id, belop_ore: Math.round(pack.priceNok * 100), versjon: pack.version, straks: startNow, okt: this.memberKey(slug), retur: this.webOrigin() + returnPath });
    this.remember(slug, r);
    return this.started(r);
  }
  async paymentStatus(paymentId: string) {
    const r = await this.payCall({ action: "status", betaling: paymentId });
    const status = parsePayment(r.status) ?? "venter";
    // Boblen og listene skal vise det med en gang, ikke ved neste runde.
    if (status !== "venter") this.listeners.forEach((cb) => cb());
    return { status, bookingId: String(r.bestilling_id ?? "") };
  }

  async shop(slug: string, place: ShopPlace = "clubkey") {
    try {
      const shop = parseShop(await this.rpc("public_clubkey_butikk", { p_slug: slug, ...(place === "clubkey" ? {} : { p_sted: place }) }));
      return place === "safegolf" ? duringRound(shop) : shop;
    } catch (e) {
      // Portalen har ikke butikken ennå. Det er det samme som stengt, ikke «får ikke kontakt».
      if (e instanceof PortalUnavailable && e.message.endsWith(": 404")) return CLOSED_SHOP;
      throw e;
    }
  }
  private shopLines(o: ShopOrder) {
    return { linjer: o.lines.map((l) => ({ id: l.id, antall: l.qty })), belop: Math.round(o.totalNok * 100), hentes: o.pickupAt === null ? null : new Date(o.pickupAt).toISOString() };
  }
  orderShop(slug: string, o: ShopOrder, c: Contact) {
    const { linjer, belop, hentes } = this.shopLines(o);
    const okt = this.memberKey(slug);
    return this.order(slug, "public_clubkey_butikk_bestill", { p_linjer: linjer, p_belop_ore: belop, p_anledning: o.occasion, p_hentes: hentes, p_navn: c.name, p_telefon: c.phone, p_epost: c.email, ...(okt ? { p_okt: okt } : {}), ...(o.place === "clubkey" ? {} : { p_sted: o.place }) }, c);
  }
  async payShop(slug: string, o: ShopOrder, c: Contact, returnPath: string) {
    const { linjer, belop, hentes } = this.shopLines(o);
    const r = await this.payApi({ action: "butikk", slug, linjer, belop_ore: belop, anledning: o.occasion, hentes, navn: c.name, telefon: c.phone, epost: c.email, okt: this.memberKey(slug), retur: this.webOrigin() + returnPath, ...(o.place === "clubkey" ? {} : { sted: o.place, innebygd: this.canEmbed() }) });
    // Også når betalingen ikke lot seg åpne: bestillingen finnes, og kan betales under Bookinger.
    this.remember(slug, r);
    if (r.ok !== true) throw typeof r.error === "string" ? new BookingRejected(r.error) : new PortalUnavailable("betaling");
    this.setContact(c);
    return this.started(r);
  }
  async changePickup(slug: string, id: string, at: number | null) {
    const r = (await this.rpc("public_clubkey_butikk_hentetid", { p_slug: slug, p_id: id, p_nokkel: this.keyOf(slug, id), p_hentes: at === null ? null : new Date(at).toISOString() })) as { ok?: boolean; error?: string } | null;
    if (!r?.ok) throw r?.error ? new BookingRejected(r.error) : new PortalUnavailable("hentetid");
    this.listeners.forEach((cb) => cb());
  }
  async orderFeedback(slug: string, id: string, stars: number | null, comment: string) {
    const r = (await this.rpc("public_clubkey_butikk_tilbakemelding", { p_slug: slug, p_id: id, p_nokkel: this.keyOf(slug, id), p_stjerner: stars, p_kommentar: comment.trim() || null })) as { ok?: boolean; error?: string } | null;
    if (!r?.ok) throw r?.error ? new BookingRejected(r.error) : new PortalUnavailable("tilbakemelding");
    this.listeners.forEach((cb) => cb());
  }
  async releaseShop(slug: string, id: string) {
    const nokkel = this.keyOf(slug, id);
    if (!nokkel) return null;
    return parsePayment((await this.payApi({ action: "avbryt", slug, bestilling: id, nokkel })).status);
  }
}
