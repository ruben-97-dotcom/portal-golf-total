/**
 * Treneren i kameraet: finner svingene i kroppspunktene fra telefonen, og sier om bevegelsen var som øvelsen ber om.
 * Ren regning. Bildet kommer aldri hit, og ingenting herfra lagres eller sendes (voktet av coachPrivacy.test.ts).
 *
 * Målene er anslag: ett kamera forfra, omtrent 30 bilder i sekundet. Derfor vurderes bare det som er stort nok til å ses
 * (tid, hodet, balanse), aldri køllevinkler. Grensene i LIMITS er valgt av oss og må prøves sammen med en pro.
 */
import type { Movement } from "./movement";

/** Et kroppspunkt i bildet (0–1), og hvor sikkert det er. Rekkefølgen er den MediaPipe bruker (33 punkter). */
export interface Landmark {
  x: number;
  y: number;
  visibility?: number;
}
type Point = { x: number; y: number };
/** Kroppen med y oppover. `leg` er lengden på beina, som gir målestokken til meter. */
export interface Body {
  t: number;
  head: Point;
  shoulders: Point;
  hips: Point;
  hands: Point;
  feet: Point;
  leg: number;
}
export const LIMITS = {
  /** Gode forsøk før neste øvelse, når proen ikke har valgt noe. */
  goal: 5,
  /** Korteste baksving i ms. Kortere er et rykk. Måles omtrent 0,1 s for kort, fordi starten er så rolig. */
  back: 650,
  /** Så mange ganger raskere ned enn opp er for mye. */
  rush: 5,
  /** Meter hodet kan løfte seg, senke seg og flytte seg. */
  lift: 0.06,
  dip: 0.1,
  puttHead: 0.07,
  puttHips: 0.09,
  /** Så lenge man skal stå stille i avslutningen, og hvor stille. */
  hold: 2000,
  still: 0.07,
} as const;
const LEG = 0.85;

const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export type Placement = "ok" | "nobody" | "back" | "closer";
/** Er hele kroppen i bildet, og stor nok til å måles? */
export function placement(p: Landmark[] | undefined): Placement {
  if (!p || p.length < 29) return "nobody";
  const seen = (i: number) => (p[i]!.visibility ?? 1) > 0.5 && p[i]!.x > 0 && p[i]!.x < 1 && p[i]!.y > 0 && p[i]!.y < 0.99;
  if (![11, 12, 23, 24].some(seen)) return "nobody";
  if (![7, 8].some(seen) || ![27, 28].every(seen) || ![11, 12, 23, 24].every(seen)) return "back";
  return mid(p[27]!, p[28]!).y - mid(p[7]!, p[8]!).y < 0.35 ? "closer" : "ok";
}

/** `aspect` er bredde delt på høyde. */
export function toBody(p: Landmark[], aspect: number, t: number): Body | null {
  if (placement(p) !== "ok") return null;
  const at = (i: number): Point => ({ x: p[i]!.x * aspect, y: 1 - p[i]!.y });
  const hips = mid(at(23), at(24));
  const feet = mid(at(27), at(28));
  // Den ene hånden er ofte skjult bak den andre. Da teller den som synes best.
  const [l, r] = [p[15]!.visibility ?? 1, p[16]!.visibility ?? 1];
  const hands = Math.min(l, r) > 0.4 ? mid(at(15), at(16)) : at(l > r ? 15 : 16);
  return { t, head: mid(at(7), at(8)), shoulders: mid(at(11), at(12)), hips, hands, feet, leg: Math.max(dist(hips, feet), 0.05) };
}

/** En ferdig sving. Tider i ms, avstander i meter fra oppstillingen til ballen er truffet. */
export interface Swing {
  back: number;
  down: number;
  lift: number;
  dip: number;
  headSway: number;
  hipSway: number;
  /** Hvor lenge man sto stille etterpå (bare «avslutning»). */
  held: number;
}
export type Verdict = "good" | "fastBack" | "rushed" | "lifted" | "dipped" | "head" | "hips" | "balance";
export type Fault = Exclude<Verdict, "good">;
export function judge(m: Movement, s: Swing): Verdict {
  if (m === "tempo") return s.back < LIMITS.back ? "fastBack" : s.back / Math.max(s.down, 1) > LIMITS.rush ? "rushed" : "good";
  if (m === "hoyde") return s.lift > LIMITS.lift ? "lifted" : s.dip > LIMITS.dip ? "dipped" : "good";
  if (m === "putt") return Math.max(s.headSway, s.lift, s.dip) > LIMITS.puttHead ? "head" : s.hipSway > LIMITS.puttHips ? "hips" : "good";
  return s.held >= LIMITS.hold ? "good" : "balance";
}

/** Kroppen i meter, med én fast målestokk. */
function inMetres(b: Body, leg: number): Body {
  const m = (q: Point): Point => ({ x: (q.x * LEG) / leg, y: (q.y * LEG) / leg });
  return { t: b.t, head: m(b.head), shoulders: m(b.shoulders), hips: m(b.hips), hands: m(b.hands), feet: m(b.feet), leg };
}
const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 1;

/** Armenes vinkel om skuldrene: 0 rett ned, pluss mot høyre i bildet. */
const angle = (b: Body) => Math.atan2(b.hands.x - b.shoulders.x, b.shoulders.y - b.hands.y);
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type CoachEvent = { type: "ready" } | { type: "swing"; swing: Swing };

/** Følger én person bilde for bilde. `see` svarer når man står klar, og når en sving er ferdig. */
export class SwingWatcher {
  private phase: "seek" | "ready" | "back" | "down" | "after" = "seek";
  private recent: Body[] = [];
  /** Lengden på beina i de siste bildene. Målestokken låses når man står klar: den varierer for mye fra bilde til bilde. */
  private legs: number[] = [];
  private lastSeen = 0;
  private base: Body | null = null;
  private side = 1;
  private started = 0;
  private top = { t: 0, a: 0 };
  private impact = 0;
  private last = { t: 0, a: 0 };
  private peak = { lift: 0, dip: 0, head: 0, hips: 0 };
  private stillFrom: Body | null = null;

  constructor(private readonly movement: Movement) {}

  get swinging(): boolean {
    return this.phase === "back" || this.phase === "down";
  }

  see(raw: Body): CoachEvent | null {
    const putt = this.movement === "putt";
    // Hull i bildene (noen gikk foran, appen lå i bakgrunnen): start på nytt.
    if (raw.t - this.lastSeen > 500) this.reset();
    this.lastSeen = raw.t;
    const leg = this.base?.leg ?? median((this.legs = [...this.legs.slice(-14), raw.leg]));
    const b = inMetres(raw, leg);
    this.recent = [...this.recent.filter((r) => b.t - r.t <= 450), raw];
    const base = this.base;
    if (base && dist(b.feet, base.feet) > 0.3) return this.reset();

    if (this.phase === "seek") {
      const first = this.recent[0]!;
      // Etter en putt står man ofte igjen med putteren fremme. Det er ikke en ny oppstilling.
      const low = b.hands.y < b.shoulders.y - 0.3 && Math.abs(angle(b)) < (putt ? 0.2 : 0.6);
      if (!low || !this.calm(b, 0.05) || b.t - first.t < 350) return null;
      this.base = b;
      this.phase = "ready";
      return { type: "ready" };
    }
    if (!base) return this.reset();
    let a = turn(angle(b) - angle(base)) * this.side;
    const before = this.last;
    this.last = { t: b.t, a };

    if (this.phase === "ready") {
      const away = Math.abs(a);
      if (away < (putt ? 0.035 : 0.08)) {
        // Fortsatt i ro: følg med på oppstillingen, så små justeringer ikke teller som feil. En rolig start er ikke ro.
        if (this.calm(b, 0.025) && b.t - this.recent[0]!.t >= 350) this.base = b;
        this.started = b.t;
        return null;
      }
      if (b.t - this.started > 1500) return this.reset();
      if (away < (putt ? 0.09 : 0.35)) return null;
      // Høyre- eller venstrehendt: baksvingen er alltid pluss.
      this.side = a < 0 ? -this.side : this.side;
      a = away;
      this.last = { t: b.t, a };
      this.top = { t: b.t, a };
      this.peak = { lift: 0, dip: 0, head: 0, hips: 0 };
      this.phase = "back";
    }
    if (this.swinging) {
      this.peak.lift = Math.max(this.peak.lift, b.head.y - base.head.y);
      this.peak.dip = Math.max(this.peak.dip, base.head.y - b.head.y);
      this.peak.head = Math.max(this.peak.head, Math.abs(b.head.x - base.head.x));
      this.peak.hips = Math.max(this.peak.hips, Math.abs(b.hips.x - base.hips.x));
      if (b.t - this.started > 4000) return this.reset();
    }
    if (this.phase === "back") {
      if (a > this.top.a) this.top = { t: b.t, a };
      // Små prøvebevegelser er ikke en sving.
      else if (a < 0.05 && this.top.a < (putt ? 0.1 : 0.7)) return this.reset();
      else if (this.top.a - a > (putt ? 0.03 : 0.2) && this.top.a >= (putt ? 0.1 : 0.7)) this.phase = "down";
      return null;
    }
    if (this.phase === "down") {
      if (a > 0) return null;
      // Ballen treffes mellom to bilder.
      const k = before.a > a ? before.a / (before.a - a) : 1;
      this.impact = before.t + (b.t - before.t) * Math.min(Math.max(k, 0), 1);
      this.phase = "after";
      this.stillFrom = null;
      return null;
    }
    // Etter treffet: vent til svingen er ferdig, og se om man står i ro.
    const since = b.t - this.impact;
    if (this.movement !== "avslutning") return since > 700 ? this.finish(0) : null;
    if (since < 500) return null;
    const from = this.stillFrom;
    if (!from || dist(from.hips, b.hips) > LIMITS.still || dist(from.head, b.head) > LIMITS.still) {
      if (from && since > 3500) return this.finish(b.t - from.t);
      this.stillFrom = b;
      return null;
    }
    // Senker man armene, er man ferdig å holde.
    const lowered = b.hands.y < b.shoulders.y - 0.35;
    const held = b.t - from.t;
    return held >= LIMITS.hold || lowered || since > 6000 ? this.finish(held) : null;
  }

  /** Har man stått i ro det siste halve sekundet? */
  private calm(b: Body, limit: number): boolean {
    return this.recent.map((r) => inMetres(r, b.leg)).every((r) => dist(r.hands, b.hands) < limit && dist(r.hips, b.hips) < limit && dist(r.head, b.head) < limit);
  }
  private finish(held: number): CoachEvent {
    const p = this.peak;
    const swing: Swing = { back: this.top.t - this.started, down: this.impact - this.top.t, lift: p.lift, dip: p.dip, headSway: p.head, hipSway: p.hips, held };
    this.reset();
    return { type: "swing", swing };
  }
  private reset(): null {
    this.phase = "seek";
    this.recent = [];
    this.legs = [];
    this.base = null;
    this.side = 1;
    return null;
  }
}

export interface Score {
  good: number;
  tries: number;
  /** Rådene som er gitt, for oppsummeringen. */
  faults: Partial<Record<Fault, number>>;
}
export const NO_SCORE: Score = { good: 0, tries: 0, faults: {} };
export function addTry(s: Score, v: Verdict): Score {
  return { good: s.good + (v === "good" ? 1 : 0), tries: s.tries + 1, faults: v === "good" ? s.faults : { ...s.faults, [v]: (s.faults[v] ?? 0) + 1 } };
}
/** Det rådet som kom oftest. */
export const mainFault = (s: Score): Fault | null =>
  (Object.entries(s.faults) as [Fault, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
