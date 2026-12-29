/**
 * Kontoen mot serverfunksjonen clubkey-konto. Egen klient, adskilt fra den anonyme i syntriqClient.ts som SafeGolf bruker.
 *
 * Telefonen beholder økten og nøklene til bookingene. `sync` legger nye bookinger i kontoen og henter dem som er gjort
 * på andre telefoner. Uten nett eller konto virker bookingene på telefonen som før.
 */
import { contactEmail, isConfirmedMember, parseAccount, type Account, type AccountProvider } from "@/lib/domain/account";
import { BookingRejected, type Contact } from "@/lib/domain/portal";
import { NO_PACKAGES, parsePackages } from "@/lib/domain/packages";
import { parseBag, type TrackmanData } from "@/lib/domain/trackman";
import type { AccountService } from "../types";
import { alreadyThere, browserPasskeys, wasDismissed, type PasskeyDevice } from "./passkey";
import { PortalUnavailable } from "./syntriqClient";
import { browserStorage, type KeyValue, type Receipt } from "./syntriqPortal";

/** Det kontoen trenger fra bookingene på telefonen. */
export interface ReceiptBook {
  receipts(slug: string): Receipt[];
  setReceipts(slug: string, list: Receipt[]): void;
  contact(): Contact;
  setContact(c: Contact): void;
  forgetContact(): void;
}
export type AccountApi = (body: object) => Promise<{ status: number; body: Record<string, unknown> }>;

export function createAccountApi(url: string, key: string, doFetch: typeof fetch = (...a) => fetch(...a)): AccountApi {
  return async (body) => {
    try {
      const res = await doFetch(`${url}/functions/v1/clubkey-konto`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: key },
        body: JSON.stringify(body),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      });
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    } catch {
      throw new PortalUnavailable("konto");
    }
  };
}

interface Saved {
  okt: string;
  profil: unknown;
  /** Bookingene som ligger trygt i kontoen. */
  synket: string[];
  /** Når TrackMan-tallene i kontoen sist ble endret, hvis telefonen har de samme. */
  trackman?: number;
}
/** TrackMan-tallene på telefonen (lib/hooks/useTrackman.ts). */
export interface NumberStore {
  read(): TrackmanData | null;
  write(d: TrackmanData | null): void;
}
const KEY = "clubkey.konto";
const PROOF = "clubkey.konto.bevis";
/** «1» når Face ID eller fingeravtrykk er slått på her. Blir stående når man logger ut. */
const QUICK = "clubkey.konto.hurtig";

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

export class SyntriqAccountService implements AccountService {
  private listeners = new Set<() => void>();
  private cache: { raw: string | null; value: Account | null } | undefined;
  private finishing: Promise<Account> | null = null;
  /** Teller klubbvalgene, så en gammel synk ikke skriver over et nytt valg. */
  private choices = 0;
  /** Settes i lib/services/index.ts. */
  numbers?: NumberStore;

  constructor(
    private api: AccountApi,
    private book: ReceiptBook,
    /** Klubbene som er koblet til portalen (portalens navn). */
    private portalSlugs: () => string[],
    private storage: KeyValue = browserStorage,
    private origin: () => string = () => window.location.origin,
    /** I mobilappen kommer man ikke tilbake fra nettleseren ennå, så der er innloggingen skjult. */
    private available: () => boolean = () => !("Capacitor" in window),
    /** Portalens navn på en klubb i Clubkey, når den er koblet til. */
    private portalSlug: (club: string) => string | undefined = (club) => club,
    private device: PasskeyDevice = browserPasskeys,
  ) {}

  private saved(): Saved | null {
    try {
      const s = JSON.parse(this.storage.get(KEY) ?? "null") as Saved | null;
      return s?.okt ? s : null;
    } catch {
      return null;
    }
  }
  private save(s: Saved | null) {
    this.storage.set(KEY, JSON.stringify(s));
    this.listeners.forEach((l) => l());
  }
  snapshot(): Account | null {
    const raw = this.storage.get(KEY);
    if (!this.cache || this.cache.raw !== raw) this.cache = { raw, value: parseAccount(this.saved()?.profil) };
    return this.cache.value;
  }
  subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }

  private async call(body: object): Promise<Record<string, unknown>> {
    const { status, body: r } = await this.api(body);
    if (r.ok === true) return r;
    // Økten er utløpt eller kontoen slettet på en annen telefon. Bookingene på telefonen beholdes.
    if (status === 401 && (body as { okt?: string }).okt === this.saved()?.okt) this.save(null);
    throw typeof r.error === "string" ? new BookingRejected(r.error) : new PortalUnavailable("konto");
  }

  private asking: Promise<Record<string, unknown>> | null = null;
  private status() {
    return (this.asking ??= this.call({ action: "status" }).catch(() => ({}) as Record<string, unknown>).finally(() => (this.asking = null)));
  }

  async providers(): Promise<AccountProvider[]> {
    if (!this.available()) return [];
    const r = await this.status();
    return (Array.isArray(r.leverandorer) ? r.leverandorer : []).filter((p): p is AccountProvider => p === "apple" || p === "google");
  }

  async start(provider: AccountProvider, returnPath: string): Promise<string> {
    const proof = hex(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(proof))));
    const r = await this.call({ action: "start", leverandor: provider, retur: this.origin() + returnPath, utfordring: challenge });
    const url = typeof r.url === "string" ? r.url : "";
    // Bare Apples og Googles egne sider, uansett hva serveren svarer.
    if (!/^https:\/\/(accounts\.google\.com|appleid\.apple\.com)\//.test(url)) throw new PortalUnavailable("konto");
    this.storage.set(PROOF, proof);
    return url;
  }

  finish(code: string): Promise<Account> {
    return (this.finishing ??= this.exchange(code).finally(() => (this.finishing = null)));
  }
  private async exchange(code: string): Promise<Account> {
    const proof = this.storage.get(PROOF) ?? "";
    this.storage.set(PROOF, "");
    return this.enter(await this.call({ action: "fullfor", kode: code, bevis: proof }));
  }

  async quickLogin() {
    const ready = this.available() && (await this.device.available()) && (await this.status()).passnokkel === true;
    return { ready, known: this.storage.get(QUICK) === "1" };
  }
  async addQuickLogin(): Promise<boolean> {
    const okt = this.saved()?.okt;
    if (!okt) return false;
    const r = await this.call({ action: "passnokkel_start", side: this.origin(), okt });
    try {
      const key = await this.device.create({ challenge: String(r.utfordring), rp: String(r.rp), userId: String(r.konto), userName: String(r.navn), exclude: r.nokler as string[] });
      await this.call({ action: "passnokkel_ny", okt, ...key });
    } catch (e) {
      if (wasDismissed(e)) return false;
      if (!alreadyThere(e)) throw e;
    }
    this.storage.set(QUICK, "1");
    return true;
  }
  async quickSignIn(): Promise<Account | null> {
    const r = await this.call({ action: "passnokkel_start", side: this.origin() });
    let answer: Record<string, unknown>;
    try {
      answer = await this.device.get({ challenge: String(r.utfordring), rp: String(r.rp) });
    } catch (e) {
      if (wasDismissed(e)) return null;
      throw e;
    }
    const account = await this.enter(await this.call({ action: "passnokkel_inn", ...answer }));
    this.storage.set(QUICK, "1");
    return account;
  }

  private async enter(r: Record<string, unknown>): Promise<Account> {
    const account = parseAccount(r.profil);
    if (!account || typeof r.okt !== "string") throw new PortalUnavailable("konto");
    this.save({ okt: r.okt, profil: r.profil, synket: [] });
    const c = this.book.contact();
    if (!c.name) this.book.setContact({ ...c, name: account.name, email: c.email || contactEmail(account) });
    await this.sync();
    return account;
  }

  async sync(): Promise<void> {
    const s = this.saved();
    if (!s) return;
    const mine = this.portalSlugs().flatMap((slug) => this.book.receipts(slug).map((r) => ({ slug, ...r })));
    const choices = this.choices;
    let r: Record<string, unknown>;
    try {
      r = await this.call({ action: "synk", okt: s.okt, bookinger: mine.filter((b) => !s.synket.includes(b.id)) });
    } catch {
      return; // Prøves igjen neste gang. Bookingene ligger på telefonen så lenge.
    }
    // Logget man ut mens vi ventet, skal ingenting legges tilbake.
    if (this.saved()?.okt !== s.okt) return;
    const list = (Array.isArray(r.bookinger) ? r.bookinger : []) as { slug: string; id: string; nokkel: string }[];
    for (const slug of this.portalSlugs()) {
      const theirs = list.filter((b) => b.slug === slug).map(({ id, nokkel }) => ({ id, nokkel }));
      // Leses på nytt: noe kan være booket mens vi ventet.
      const local = this.book.receipts(slug);
      this.book.setReceipts(slug, [...theirs.filter((b) => !local.some((l) => l.id === b.id)), ...local]);
    }
    this.save({ ...this.saved()!, profil: this.choices === choices ? r.profil : this.saved()!.profil, synket: list.map((b) => b.id) });
    await this.askClubs(r.profil);
    await this.syncNumbers();
  }

  /** TrackMan-tallene: det nyeste av telefonen og kontoen gjelder begge steder. Serveren avgjør. */
  private async syncNumbers() {
    const s = this.saved();
    if (!s || !this.numbers) return;
    const mine = this.numbers.read();
    let r: Record<string, unknown>;
    try {
      r = await this.call({ action: "trackman", okt: s.okt, ...(mine && mine.at !== s.trackman ? { koller: mine.bag, endret: mine.at } : {}) });
    } catch {
      return; // Tallene ligger på telefonen så lenge.
    }
    const now = this.saved();
    // Logget ut, eller endret tallene mens vi ventet: da tas det neste gang.
    if (now?.okt !== s.okt || this.numbers.read()?.at !== mine?.at || typeof r.endret !== "number") return;
    this.save({ ...now, trackman: r.endret });
    if (r.endret !== mine?.at) this.numbers.write({ bag: parseBag(r.koller), at: r.endret });
  }

  /** Er en klubb koblet til etter at man valgte den, har den ikke fått forespørselen. Da sendes valget på nytt. */
  private async askClubs(profil: unknown) {
    const a = parseAccount(profil);
    // Uten `medlemskap` kjenner ikke portalen til forespørslene ennå.
    if (!a?.clubs || !Array.isArray((profil as { medlemskap?: unknown }).medlemskap)) return;
    const key = JSON.stringify(a.clubs);
    if (this.asked === key || !this.connected(a.clubs).some((slug) => !a.memberships[slug])) return;
    this.asked = key; // én gang per gang appen åpnes: klubben kan være slått av i portalen
    await this.setClubs(a.clubs).catch(() => {});
  }
  private asked = "";
  private connected = (clubs: readonly string[]) => clubs.flatMap((c) => this.portalSlug(c) ?? []);

  /** Økten, bare når klubben har bekreftet medlemskapet. Brukes til medlemspris i butikken. */
  memberKey(portalSlug: string): string | undefined {
    return isConfirmedMember(this.snapshot(), portalSlug) ? this.saved()?.okt : undefined;
  }

  sessionId(): string | undefined {
    return this.saved()?.okt;
  }
  /** Klubbonus (syntriqBonus.ts). Sender aldri noe om hvem man er: serveren finner personen fra økten. */
  async bonus(portalSlug: string, handling: string, data?: object): Promise<unknown> {
    const okt = this.sessionId();
    return okt === undefined ? null : (await this.call({ action: "bonus", okt, klubb: portalSlug, handling, ...(data ? { data } : {}) })).bonus;
  }

  /** Lommeboka (syntriqWallet.ts). Serveren finner personen fra økten. */
  async wallet(portalSlug: string, action: string, data?: object): Promise<unknown> {
    const okt = this.sessionId();
    return okt === undefined ? null : (await this.call({ ...data, action, okt, klubb: portalSlug })).svar;
  }

  async packages(portalSlug: string) {
    if (!this.available()) return NO_PACKAGES;
    const okt = this.sessionId();
    return parsePackages((await this.call({ action: "pakker", klubb: portalSlug, ...(okt ? { okt } : {}) })).pakker);
  }

  async setClubs(clubs: readonly string[]): Promise<void> {
    const s = this.saved();
    if (!s) return;
    this.choices++;
    const r = await this.call({ action: "klubber", okt: s.okt, klubber: clubs, portal: this.connected(clubs) });
    const now = this.saved();
    if (now?.okt === s.okt) this.save({ ...now, profil: r.profil });
  }

  /** Fjerner kontoen og bookingene i den fra telefonen. Bookinger som ikke er kommet inn i kontoen, blir igjen her. */
  async signOut(): Promise<void> {
    await this.sync();
    const s = this.saved();
    if (!s) return;
    this.save(null);
    for (const slug of this.portalSlugs()) this.book.setReceipts(slug, this.book.receipts(slug).filter((r) => !s.synket.includes(r.id)));
    this.book.forgetContact();
    // Tallene ligger i kontoen. Er de ikke kommet dit, blir de igjen her.
    if (s.trackman !== undefined && this.numbers?.read()?.at === s.trackman) this.numbers.write(null);
    await this.api({ action: "loggut", okt: s.okt }).catch(() => {});
  }

  /** Bookingene står hos klubben, og nøklene blir på denne telefonen, så de fortsatt kan avbestilles. */
  async remove(): Promise<void> {
    const s = this.saved();
    if (!s) return;
    await this.call({ action: "slett", okt: s.okt });
    this.storage.set(QUICK, "");
    this.save(null);
  }
}
