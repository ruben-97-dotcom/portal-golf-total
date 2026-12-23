/**
 * Anonym posisjonsdeling mot SafeGolf. Reglene står i lib/domain/anonymousPosition.ts.
 * IKKE importer innlogging, kontakt eller booking her, og ikke lagre nøkkelen noe sted.
 */
import { buildPing, parseOverview, PING_EVERY_MS, shareExpired, type PositionFix, type SafeGolfOverview } from "@/lib/domain/anonymousPosition";
import type { EpochMs } from "@/lib/domain/types";
import type { Clock, SafeGolfService, ShareState } from "../types";
import type { Rpc } from "./syntriqClient";

/** Posisjonen fra telefonen. Egen kilde, så Capacitor (og klokkene) kan bytte den ut. */
export interface PositionSource {
  watch(onFix: (fix: PositionFix) => void, onError: (denied: boolean) => void): () => void;
}

export const browserPosition: PositionSource = {
  watch(onFix, onError) {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      onError(false);
      return () => {};
    }
    const id = navigator.geolocation.watchPosition(
      (p) => onFix({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy }),
      (e) => onError(e.code === e.PERMISSION_DENIED),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  },
};

interface Round {
  key: string;
  startedAt: EpochMs;
  lastSentAt: EpochMs;
  unwatch: () => void;
}

export class SyntriqSafeGolfService implements SafeGolfService {
  private state: ShareState = "off";
  private round: Round | null = null;
  private listeners = new Set<() => void>();

  constructor(
    private rpc: Rpc,
    private clock: Clock,
    private position: PositionSource = browserPosition,
    private newKey: () => string = () => crypto.randomUUID(),
  ) {
    if (typeof window !== "undefined") window.addEventListener("pagehide", () => void this.stop());
  }

  snapshot() {
    return this.state;
  }
  /** Bare mens punktet vises på banen. Borte med en gang man stopper. */
  roundKey() {
    return this.state === "on" ? (this.round?.key ?? null) : null;
  }
  subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }
  private set(state: ShareState) {
    this.state = state;
    this.listeners.forEach((l) => l());
  }

  /** Klubbens SafeGolf-id, eller null når klubben ikke har SafeGolf. */
  private async clubId(slug: string): Promise<string | null> {
    const r = (await this.rpc("public_clubkey_klubb", { p_slug: slug })) as { safegolf_klubb?: string | null } | null;
    return r?.safegolf_klubb ?? null;
  }

  async overview(slug: string): Promise<SafeGolfOverview | null> {
    const id = await this.clubId(slug);
    return id ? parseOverview(await this.rpc("sg_app_kart", { p_tenant: id })) : null;
  }

  async start(slug: string): Promise<void> {
    if (this.round || this.state === "starting") return;
    this.set("starting");
    let club: string | null;
    try {
      club = await this.clubId(slug);
    } catch {
      return this.set("error");
    }
    // Trykket man «Stopp» mens vi ventet, skal ingenting starte.
    if (this.snapshot() !== "starting") return;
    if (!club) return this.set("error");
    const now = this.clock.now();
    const round: Round = { key: this.newKey(), startedAt: now, lastSentAt: -Infinity, unwatch: () => {} };
    this.round = round;
    const safegolfClub = club;
    const unwatch = this.position.watch(
      (fix) => void this.send(round, safegolfClub, fix),
      (denied) => {
        if (this.round === round && denied) void this.stop("denied");
        else if (this.round === round && this.state === "starting") this.set("error");
      },
    );
    if (this.round === round) round.unwatch = unwatch;
    else unwatch();
  }

  private async send(round: Round, club: string, fix: PositionFix) {
    const now = this.clock.now();
    if (this.round !== round || now - round.lastSentAt < PING_EVERY_MS) return;
    if (shareExpired(round.startedAt, now)) return void this.stop();
    round.lastSentAt = now;
    let next: ShareState;
    try {
      const r = (await this.rpc("sg_app_ping", buildPing(round.key, club, fix))) as { ok?: boolean; reason?: string } | null;
      next = r?.ok ? "on" : r?.reason === "utenfor_banen" ? "outside" : "error";
    } catch {
      next = "error";
    }
    if (this.round === round) this.set(next);
    // Stoppet mens punktet var underveis: slett det som nettopp kom frem.
    else await this.erase(round.key);
  }

  private async erase(key: string) {
    try {
      await this.rpc("sg_player_stop", { p_session: key }, { keepalive: true });
    } catch {
      // Uten nett kan vi ikke slette nå. Punktet skjules på serveren etter tre minutter og ryddes bort.
    }
  }

  async stop(state: ShareState = "off"): Promise<void> {
    const round = this.round;
    this.round = null;
    if (round || this.state !== "off") this.set(state);
    if (!round) return;
    round.unwatch();
    await this.erase(round.key);
  }
}
