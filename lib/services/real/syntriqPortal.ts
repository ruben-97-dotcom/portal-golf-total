/**
 * Booking, kurs og baller mot Syntriq-portalen. Funksjonene står i supabase/syntriq/. Bookingene går inn i de samme
 * listene som bookingene fra klubbens nettside, så klubben ser alt på ett sted og ingenting kan dobbeltbookes.
 *
 * Telefonen beholder en hemmelig nøkkel per booking (for å se og avbestille den). Ingen konto trengs.
 */
import { BookingRejected, isoDate, osloTime, parseBalls, parseBooking, parseCartDay, parseCourses, parseTimeResources, type Contact, type PortalBooking, type TimeKind, type TimeResource } from "@/lib/domain/portal";
import type { Clock, PortalService } from "../types";
import { PortalUnavailable, type Rpc } from "./syntriqClient";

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

interface Receipt {
  id: string;
  nokkel: string;
}

export class SyntriqPortalService implements PortalService {
  constructor(
    private rpc: Rpc,
    private clock: Clock,
    private storage: KeyValue = browserStorage,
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
    return this.whenOn(slug, this.rpc("public_get_buggy_availability", { p_slug: slug, p_date: date }).then(parseCartDay), null);
  }
  async courses(slug: string) {
    const today = isoDate(new Date(this.clock.now()));
    return this.whenOn(slug, this.rpc("public_get_courses", { p_slug: slug }).then((r) => parseCourses(r, today)), []);
  }
  async balls(slug: string) {
    return parseBalls(await this.rpc("public_clubkey_baller", { p_slug: slug }));
  }

  private async order(slug: string, fn: string, args: object, contact?: Contact): Promise<PortalBooking> {
    const r = (await this.rpc(fn, { p_slug: slug, ...args })) as { ok?: boolean; error?: string; id?: string; nokkel?: string } | null;
    if (!r?.ok) throw r?.error ? new BookingRejected(r.error) : new PortalUnavailable(fn);
    const key = `clubkey.bookinger.${slug}`;
    if (r.id && r.nokkel) this.storage.set(key, JSON.stringify([...this.json<Receipt[]>(key, []), { id: r.id, nokkel: r.nokkel }].slice(-100)));
    if (contact) this.storage.set("clubkey.kontakt", JSON.stringify(contact));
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
  bookCart(slug: string, date: string, start: string, c: Contact) {
    return this.order(slug, "public_clubkey_book_golfbil", { p_dato: date, p_start: start, p_navn: c.name, p_telefon: c.phone, p_epost: c.email }, c);
  }
  bookCourse(slug: string, courseId: string, c: Contact) {
    return this.order(slug, "public_clubkey_book_kurs", { p_kurs_id: courseId, p_navn: c.name, p_telefon: c.phone, p_epost: c.email }, c);
  }
  buyBalls(slug: string, productId: string) {
    return this.order(slug, "public_clubkey_testkjop_baller", { p_produkt_id: productId });
  }

  async mine(slug: string): Promise<PortalBooking[] | null> {
    const keys = this.json<Receipt[]>(`clubkey.bookinger.${slug}`, []);
    if (!keys.length) return [];
    const r = (await this.rpc("public_clubkey_mine", { p_slug: slug, p_nokler: keys })) as { ok?: boolean; bestillinger?: unknown[] } | null;
    if (!r?.ok) return this.whenOn(slug, Promise.reject(new PortalUnavailable("public_clubkey_mine")), null);
    return (r.bestillinger ?? []).map(parseBooking);
  }
  async cancel(slug: string, id: string) {
    const nokkel = this.json<Receipt[]>(`clubkey.bookinger.${slug}`, []).find((k) => k.id === id)?.nokkel ?? "";
    const r = (await this.rpc("public_clubkey_avbestill", { p_slug: slug, p_id: id, p_nokkel: nokkel })) as { ok?: boolean; error?: string } | null;
    if (!r?.ok) throw r?.error ? new BookingRejected(r.error) : new PortalUnavailable("avbestill");
  }
}
