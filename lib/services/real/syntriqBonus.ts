/**
 * Klubbonus mot portalen, gjennom kontoen (clubkey-konto): personen finnes alltid fra økten, og serveren teller og deler ut premiene.
 * Ingenting lagres på telefonen. Kjenner aldri noe fra SafeGolf (goalsPrivacy.test.ts).
 */
import { parseBonus, parseCheckIn, parseCheckInScreen, parseCoupon, parseQuiz, parseQuizResult, type CheckIn, type CheckInScreen, type Coupon, type Quiz, type QuizResult } from "@/lib/domain/bonus";
import { BookingRejected } from "@/lib/domain/portal";
import type { BonusService, BonusState, CheckInScreenService, Clock } from "../types";
import { PortalUnavailable, type Rpc } from "./syntriqClient";
import { browserStorage, type KeyValue } from "./syntriqPortal";

/** Det bonusen trenger av kontoen. */
export interface BonusAccount {
  subscribe(cb: () => void): () => void;
  sync(): Promise<void>;
  /** Hvem som er logget inn, bare for å vite når svaret ikke gjelder lenger. */
  sessionId(): string | undefined;
  /** null når man ikke er logget inn. */
  bonus(slug: string, action: string, data?: object): Promise<unknown>;
}

const OFF: BonusState = { state: "off" };
const FRESH_MS = 60_000;

export class SyntriqBonusService implements BonusService {
  private listeners = new Set<() => void>();
  private cache = new Map<string, { value: BonusState; at: number }>();
  private who: string | undefined;
  private runs = new Map<string, number>();
  private loading = new Map<string, Promise<void>>();

  constructor(
    private account: BonusAccount,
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
    this.loading.clear();
    this.cache.clear();
    this.tell();
  }
  private tell() {
    this.listeners.forEach((l) => l());
  }
  private put(slug: string, value: BonusState) {
    this.cache.set(slug, { value, at: this.clock.now() });
    this.tell();
  }

  snapshot(slug: string): BonusState | undefined {
    return this.account.sessionId() === undefined ? OFF : this.cache.get(slug)?.value;
  }
  subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }
  /** Noe er booket eller avbestilt: hent på nytt neste gang noen ser på det. */
  expire() {
    for (const c of this.cache.values()) c.at = -FRESH_MS;
  }

  load(slug: string, force = false): Promise<void> {
    this.forgetOthers();
    if (this.who === undefined) return Promise.resolve();
    const old = this.cache.get(slug);
    if (!force && old && old.value.state !== "error" && this.clock.now() - old.at < FRESH_MS) return Promise.resolve();
    // Kortet på forsiden og raden på Meg spør samtidig: ett kall holder.
    const going = this.loading.get(slug) ?? this.fetch(slug).finally(() => this.loading.delete(slug));
    this.loading.set(slug, going);
    return going;
  }
  private async fetch(slug: string): Promise<void> {
    // Bookingene må inn i kontoen før de kan telles.
    await this.account.sync();
    await this.change(slug, "hent").catch(() => {
      // Har vi vist noe, er det bedre enn en feilmelding.
      if (this.cache.get(slug)?.value.state !== "ready") this.put(slug, { state: "error" });
    });
  }
  private async change(slug: string, action: "hent" | "bli_med" | "meld_av" | "samtykke" | "trekk_samtykke" | "slett_runder", data?: object) {
    // Et gammelt svar, eller svaret til en som har logget ut, skal aldri skrive over noe nyere.
    const [run, who] = [(this.runs.get(slug) ?? 0) + 1, this.account.sessionId()];
    this.runs.set(slug, run);
    const raw = await this.account.bonus(slug, action, data);
    if (this.runs.get(slug) !== run || this.account.sessionId() !== who) return;
    const r = raw as { ok?: boolean } | null;
    if (r?.ok !== true) throw new PortalUnavailable("bonus");
    const got = parseBonus(r);
    this.put(slug, got ? { state: "ready", data: got } : OFF);
  }
  join = (slug: string) => this.change(slug, "bli_med");
  leave = (slug: string) => this.change(slug, "meld_av");
  consent = async (slug: string, version: number) => {
    await this.change(slug, "samtykke", { versjon: version });
    // Er teksten blitt en annen i mellomtiden, er det ikke registrert noe ja.
    const now = this.cache.get(slug)?.value;
    if (now?.state !== "ready" || !now.data.rounds?.consent) throw new PortalUnavailable("samtykke");
  };
  withdraw = (slug: string) => this.change(slug, "trekk_samtykke");
  deleteRounds = (slug: string, id?: string) => this.change(slug, "slett_runder", id ? { id } : {});

  async checkIn(slug: string, code: string): Promise<CheckIn> {
    const r = parseCheckIn(await this.account.bonus(slug, "innsjekk", { kode: code }));
    if (!r) throw new PortalUnavailable("innsjekk");
    if (r === "new") await this.change(slug, "hent").catch(() => this.expire());
    return r;
  }
  async coupon(slug: string, id: string): Promise<Coupon> {
    const c = parseCoupon(await this.account.bonus(slug, "kupong", { kupong: id }));
    if (!c) throw new PortalUnavailable("kupong");
    // Utlevert, utløpt eller trukket tilbake: da skal den også flyttes i lista.
    if (c === "used" || c === "expired" || c === "gone") await this.change(slug, "hent").catch(() => this.expire());
    return c;
  }
  async quiz(slug: string, id: string): Promise<Quiz> {
    const q = parseQuiz(await this.account.bonus(slug, "quiz", { quiz: id }));
    if (!q) throw new PortalUnavailable("quiz");
    return q;
  }
  async answer(slug: string, id: string, answers: readonly number[]): Promise<QuizResult | "wait"> {
    const r = parseQuizResult(await this.account.bonus(slug, "svar", { quiz: id, svar: answers }));
    if (!r) throw new PortalUnavailable("quiz");
    if (r !== "wait" && r.passed) await this.change(slug, "hent").catch(() => this.expire());
    return r;
  }
}

const KEY = "clubkey.innsjekkskjerm";

/** Skjermen i klubbhuset. Nøkkelen ligger bare på skjermen, og klubben kan koble den fra når som helst. */
export class SyntriqCheckInScreenService implements CheckInScreenService {
  constructor(
    private rpc: Rpc,
    private storage: KeyValue = browserStorage,
  ) {}
  paired() {
    return !!this.storage.get(KEY);
  }
  async pair(code: string) {
    const r = (await this.rpc("public_innsjekk_koble", { p_kode: code })) as { ok?: boolean; error?: string; nokkel?: string } | null;
    if (!r?.ok || !r.nokkel) throw r?.error ? new BookingRejected(r.error) : new PortalUnavailable("koble");
    this.storage.set(KEY, r.nokkel);
  }
  async load(): Promise<CheckInScreen | null> {
    const r = (await this.rpc("public_innsjekk_skjerm", { p_nokkel: this.storage.get(KEY) ?? "" })) as { ukjent?: boolean } | null;
    if (r?.ukjent) {
      // Bare når portalen selv sier at skjermen er koblet fra. Dårlig nett rører aldri nøkkelen.
      this.storage.set(KEY, "");
      return null;
    }
    const screen = parseCheckInScreen(r);
    if (!screen) throw new PortalUnavailable("innsjekk");
    return screen;
  }
}
