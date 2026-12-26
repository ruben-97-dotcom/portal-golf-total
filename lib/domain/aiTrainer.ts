/**
 * AI-treneren: valgene kunden gjør, hvilke bilder som tas ut av videoen, og hva som sendes. Ren logikk, ingen nett.
 * Nøklene (slag, vinkel, fase, svar) er de samme som i portalen (portal-syntriq: api/_lib/ai-trener-handler.js).
 */
import type { Landmark } from "./coach";
import { isMovement, type Movement } from "./movement";

export const SHOTS = ["jern", "driver", "wedge", "chip", "bunker", "putt"] as const;
export type Shot = (typeof SHOTS)[number];
export const ANGLES = ["forfra", "langs", "mot"] as const;
export type Angle = (typeof ANGLES)[number];
export const PHASES = ["oppstilling", "halvveis_opp", "topp", "halvveis_ned", "treff", "gjennom", "avslutning"] as const;
export type Phase = (typeof PHASES)[number];

export const HANDS = ["hoyre", "venstre"] as const;
export const LEVELS = ["ny", "over36", "h18", "h9", "under9"] as const;
export type Goal = "lengde" | "retning" | "treff" | "jevnhet" | "lengdekontroll";
export type Problem = "topper" | "duffer" | "hoyre" | "venstre" | "slice" | "hook" | "lav" | "hoy" | "kort" | "langt" | "haltaa" | "ujevnt" | "blirliggende" | "overgreen" | "skyver" | "drar" | "kortputt" | "vetikke";

const FULL: Problem[] = ["slice", "hook", "topper", "duffer", "haltaa", "kort", "ujevnt", "vetikke"];
/** Spørsmålene som passer til slaget. Aldri noe om smerter eller helse. */
export const QUESTIONS: Record<Shot, { goals: Goal[]; problems: Problem[] }> = {
  jern: { goals: ["treff", "retning", "lengde", "jevnhet"], problems: FULL },
  driver: { goals: ["lengde", "retning", "treff", "jevnhet"], problems: ["slice", "hook", "topper", "lav", "hoy", "haltaa", "ujevnt", "vetikke"] },
  wedge: { goals: ["lengdekontroll", "treff", "retning", "jevnhet"], problems: ["duffer", "topper", "kort", "langt", "hoyre", "venstre", "ujevnt", "vetikke"] },
  chip: { goals: ["lengdekontroll", "treff", "jevnhet"], problems: ["duffer", "topper", "kort", "langt", "ujevnt", "vetikke"] },
  bunker: { goals: ["treff", "lengdekontroll", "jevnhet"], problems: ["blirliggende", "overgreen", "duffer", "kort", "ujevnt", "vetikke"] },
  putt: { goals: ["lengdekontroll", "retning", "jevnhet"], problems: ["skyver", "drar", "kort", "langt", "kortputt", "ujevnt", "vetikke"] },
};
/** Vinkelen som viser mest for slaget, først. */
export const bestAngles = (s: Shot): Angle[] => (s === "putt" ? ["forfra", "mot", "langs"] : ["langs", "forfra", "mot"]);

export interface Answers {
  hand: (typeof HANDS)[number];
  level: (typeof LEVELS)[number] | null;
  goals: Goal[];
  problems: Problem[];
  text: string;
}
export const NO_ANSWERS: Answers = { hand: "hoyre", level: null, goals: [], problems: [], text: "" };
export const TEXT_MAX = 300;
/** Bytter man slag, forsvinner svarene som ikke passer lenger. */
export function forShot(a: Answers, s: Shot): Answers {
  const q = QUESTIONS[s];
  return { ...a, goals: a.goals.filter((g) => q.goals.includes(g)), problems: a.problems.filter((p) => q.problems.includes(p)) };
}

/* ---------------------------------------------------------------- bildene fra videoen */

export const CLIP_MAX_S = 30;
export const CLIPS_MAX = 3;
interface Point {
  x: number;
  y: number;
}
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** Kroppen i ett bilde: alt er andel av bildet (0–1), unntatt det `aspect` retter opp i avstandene. */
export interface Seen {
  t: number;
  hands: Point;
  box: Box;
}

/** null når kroppen ikke synes godt nok. Slakkere enn treneren i kameraet: her er bildet ofte uskarpt midt i svingen. */
export function see(p: Landmark[] | undefined, t: number): Seen | null {
  if (!p || p.length < 33) return null;
  const v = (i: number) => p[i]!.visibility ?? 1;
  if (![11, 12, 23, 24].every((i) => v(i) > 0.4)) return null;
  const [l, r] = [p[15]!, p[16]!];
  const hands = Math.min(v(15), v(16)) > 0.4 ? { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 } : v(15) > v(16) ? l : r;
  const xs = p.map((q) => q.x);
  const ys = p.map((q) => q.y);
  return { t, hands: { x: hands.x, y: hands.y }, box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } };
}

/** Hvor tett det letes gjennom videoen, i sekunder. */
export const scanStep = (duration: number) => Math.min(Math.max(duration / 180, 1 / 30), 0.1);

export interface SwingTimes {
  start: number;
  /** Halvveis opp og halvveis ned, målt på hvor hendene er. */
  up: number;
  top: number;
  down: number;
  hit: number;
  end: number;
  /** Høyeste fart på hendene, i kroppslengder i sekundet. Skiller slaget fra en prøvesving. */
  speed: number;
}

/**
 * Finner svingene ut fra hendene: størst fart er rundt treffet, før det er hendene et øyeblikk nesten i ro (toppen), og før det
 * igjen helt i ro (oppstillingen). Tidene er anslag. Sortert etter når de skjer.
 */
export function findSwings(seen: Seen[], aspect: number): SwingTimes[] {
  if (seen.length < 8) return [];
  const heights = seen.map((s) => s.box.y1 - s.box.y0).sort((a, b) => a - b);
  const size = Math.max(heights[Math.floor(heights.length / 2)]!, 0.05);
  const dist = (a: Point, b: Point) => Math.hypot((a.x - b.x) * aspect, a.y - b.y) / size;
  const raw = seen.map((s, i) => {
    const [a, b] = [seen[Math.max(i - 1, 0)]!, seen[Math.min(i + 1, seen.length - 1)]!];
    return b.t > a.t ? dist(a.hands, b.hands) / (b.t - a.t) : 0;
  });
  const speed = raw.map((v, i) => (v + (raw[i - 1] ?? v) + (raw[i + 1] ?? v)) / 3);
  const max = Math.max(...speed);
  // Under dette er det ingen sving, bare en som står og vipper.
  if (max < 0.25) return [];
  const found: SwingTimes[] = [];
  const free = speed.map(() => true);
  for (;;) {
    let peak = -1;
    speed.forEach((v, i) => free[i] && v > max * 0.55 && (peak < 0 || v > speed[peak]!) && (peak = i));
    if (peak < 0 || found.length === 6) break;
    const fast = speed[peak]!;
    // Bakover til toppen: der hendene er lengst fra treffet, før de igjen er på vei mot ballen.
    const from = (i: number) => dist(seen[i]!.hands, seen[peak]!.hands);
    let top = peak;
    for (let i = peak - 1; i >= 0 && from(i) > from(top) * 0.5; i--) if (from(i) > from(top)) top = i;
    // Videre bakover til de er i ro.
    let start = Math.max(top - 1, 0);
    const lowest = Math.min(...speed.slice(0, Math.max(top, 1)));
    const quiet = Math.max(fast * 0.05, lowest * 1.2);
    while (start > 0 && !(speed[start]! <= quiet && dist(seen[start]!.hands, seen[top]!.hands) > 0.08)) start--;
    let end = peak;
    while (end < seen.length - 1 && (speed[end]! > fast * 0.12 || seen[end]!.t - seen[peak]!.t < 0.15)) end++;
    // Treffet: der hendene er nærmest der de var ved ballen.
    let hit = peak;
    for (let i = top + 1; i <= end && seen[i]!.t <= seen[peak]!.t + 0.35 * (seen[peak]!.t - seen[top]!.t) + 0.05; i++) if (dist(seen[i]!.hands, seen[start]!.hands) < dist(seen[hit]!.hands, seen[start]!.hands)) hit = i;
    for (let i = start; i <= Math.max(end, peak); i++) free[i] = false;
    if (top < hit && dist(seen[start]!.hands, seen[top]!.hands) > 0.06) {
      const reach = dist(seen[start]!.hands, seen[top]!.hands);
      const half = (i: number, step: number) => {
        while (seen[i + step] && dist(seen[i]!.hands, seen[start]!.hands) > reach * 0.55) i += step;
        return seen[i]!.t;
      };
      found.push({ start: seen[start]!.t, up: half(top, -1), top: seen[top]!.t, down: Math.min(half(top, 1), seen[hit]!.t), hit: seen[hit]!.t, end: seen[end]!.t, speed: fast });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** Slaget er som regel den raskeste svingen. Ved likt den siste: prøvesvingen kommer først. */
export const mainSwing = (s: SwingTimes[]) => s.reduce((best, x, i) => (x.speed >= s[best]!.speed * 0.97 ? i : best), 0);

/** Baksvingen delt på nedsvingen. Et forhold, så det stemmer også i sakte film. */
export const tempoOf = (s: SwingTimes) => Math.round(((s.top - s.start) / Math.max(s.hit - s.top, 0.02)) * 10) / 10;

/** Fasene som sendes. Flere vinkler gir færre bilder av hver, så det aldri blir mer enn 15. */
export function phasesFor(shot: Shot, clips: number): Phase[] {
  const short: Phase[] = ["oppstilling", "topp", "treff", "gjennom", "avslutning"];
  if (shot === "putt" || shot === "chip") return short;
  return clips >= 3 ? ["oppstilling", "topp", "halvveis_ned", "treff", "avslutning"] : [...PHASES];
}
export function phaseTime(s: SwingTimes, p: Phase): number {
  const between = (a: number, b: number, f: number) => a + (b - a) * f;
  return {
    oppstilling: s.start, halvveis_opp: s.up, topp: s.top, halvveis_ned: s.down,
    treff: s.hit, gjennom: Math.min(between(s.top, s.hit, 1.45), between(s.hit, s.end, 0.6)), avslutning: s.end,
  }[p];
}

/** Utsnittet rundt spilleren, likt i hele svingen: plass til køllen, og folk i bakgrunnen blir borte. Andel av bildet. */
export function cropOf(seen: Seen[], aspect: number): Box {
  const all = seen.map((s) => s.box);
  const h = Math.max(...all.map((b) => b.y1 - b.y0));
  const side = (h * 0.55) / aspect;
  return {
    x0: Math.max(Math.min(...all.map((b) => b.x0)) - side, 0), x1: Math.min(Math.max(...all.map((b) => b.x1)) + side, 1),
    y0: Math.max(Math.min(...all.map((b) => b.y0)) - h * 0.4, 0), y1: Math.min(Math.max(...all.map((b) => b.y1)) + h * 0.14, 1),
  };
}

/** Sirkelen som sladdes: hele hodet, også når det er snudd bort. `r` er andel av bildehøyden. */
export function faceOf(p: Landmark[], aspect: number): Point & { r: number } {
  const face = p.slice(0, 11);
  const c = { x: face.reduce((a, q) => a + q.x, 0) / face.length, y: face.reduce((a, q) => a + q.y, 0) / face.length };
  const wide = Math.max(...face.map((q) => Math.hypot((q.x - c.x) * aspect, q.y - c.y)));
  const shoulders = Math.abs((p[11]!.y + p[12]!.y) / 2 - (p[27]!.y + p[28]!.y) / 2);
  return { ...c, r: Math.max(wide * 1.5, shoulders * 0.115) };
}

export type Focus = "hode" | "skuldre" | "hender" | "hofter" | "knaer" | "fotter";
const FOCUS: Record<Focus, number[]> = { hode: [7, 8], skuldre: [11, 12], hender: [15, 16], hofter: [23, 24], knaer: [25, 26], fotter: [27, 28] };
/** Der ringen tegnes på bildet, i andel av utsnittet. */
export function focusPoints(p: Landmark[], crop: Box): Record<Focus, Point> {
  const at = (ids: number[]) => ({
    x: (ids.reduce((a, i) => a + p[i]!.x, 0) / ids.length - crop.x0) / (crop.x1 - crop.x0),
    y: (ids.reduce((a, i) => a + p[i]!.y, 0) / ids.length - crop.y0) / (crop.y1 - crop.y0),
  });
  return Object.fromEntries(Object.entries(FOCUS).map(([k, ids]) => [k, at(ids)])) as Record<Focus, Point>;
}

/** Ett bilde, slik det sendes: utsnitt, med sladdet ansikt. `focus` blir på telefonen. */
export interface Still {
  angle: Angle;
  phase: Phase;
  /** JPEG i base64, uten «data:». */
  jpeg: string;
  focus: Record<Focus, Point>;
}
export interface Clip {
  id: string;
  angle: Angle;
  stills: Still[];
  tempo: number;
}

/* ---------------------------------------------------------------- det som sendes */

/** Bildene som blir med når alle vinklene er filmet. Nummeret i listen er det rådene viser til. */
export function stillsToSend(shot: Shot, clips: Clip[]): Still[] {
  const phases = phasesFor(shot, clips.length);
  return clips.flatMap((c) => c.stills.filter((s) => phases.includes(s.phase)));
}

/** Nøyaktig dette sendes til analysen. Aldri videoen, navn, e-post, konto eller sted. Voktet av aiTrainer.test.ts. */
export function analysisBody(id: string, shot: Shot, a: Answers, clips: Clip[]) {
  const main = clips.find((c) => c.tempo > 0);
  return {
    id,
    slag: shot,
    svar: { haand: a.hand, nivaa: a.level, maal: a.goals, problem: a.problems, tekst: a.text.trim().slice(0, TEXT_MAX) },
    maal: { tempo: main?.tempo ?? null },
    bilder: stillsToSend(shot, clips).map((s) => ({ vinkel: s.angle, fase: s.phase, data: s.jpeg })),
  };
}
export type AnalysisBody = ReturnType<typeof analysisBody>;

export interface Tip {
  title: string;
  sees: string;
  does: string;
  drill: string;
  steps: string[];
  amount: string;
  /** Plassen i bildene som ble sendt, eller null. */
  still: number | null;
  focus: Focus | null;
  movement: Movement | null;
}
export type Analysis =
  | { ok: true; summary: string; good: string[]; tips: Tip[]; sure: "lav" | "middels" | "hoy"; nextFilm: string }
  /** Bildene var ikke gode nok. Da er analysen ikke brukt. */
  | { ok: false; why: string };
export type AnalysisError = "ingen" | "fullt" | "pagar" | "forsok" | "ugyldig" | "nede";
export class AnalysisFailed extends Error {
  constructor(readonly reason: AnalysisError) {
    super(reason);
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const strings = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
export function parseAnalysis(raw: unknown): Analysis {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (r.ok !== true) {
    const why = str(r.feil) as AnalysisError;
    throw new AnalysisFailed(["ingen", "fullt", "pagar", "forsok", "ugyldig"].includes(why) ? why : "nede");
  }
  if (r.kan_vurdere !== true) return { ok: false, why: str(r.hvorfor_ikke) };
  const tips = (Array.isArray(r.tips) ? (r.tips as Record<string, unknown>[]) : []).map((t): Tip => ({
    title: str(t.tittel), sees: str(t.ser), does: str(t.gjor), drill: str(t.ovelse), steps: strings(t.steg), amount: str(t.mengde),
    still: typeof t.bilde === "number" && t.bilde > 0 ? t.bilde - 1 : null, focus: Object.hasOwn(FOCUS, str(t.fokus)) ? (t.fokus as Focus) : null, movement: isMovement(t.bevegelse) ? t.bevegelse : null,
  }));
  if (!tips.length) throw new AnalysisFailed("nede");
  return { ok: true, summary: str(r.oppsummering), good: strings(r.bra), tips, sure: r.sikkerhet === "lav" || r.sikkerhet === "hoy" ? r.sikkerhet : "middels", nextFilm: str(r.neste_film) };
}

/* ---------------------------------------------------------------- kjøpet */

export interface AiTrainerInfo {
  open: boolean;
  /** Testkunde uten Stripe: kjøpet er gratis og later som. */
  test: boolean;
  priceNok: number;
  subNok: number;
  subCount: number;
  left: number;
  sub: { active: boolean; ending: boolean; failed: boolean; priceNok: number; count: number; until: number | null } | null;
}
export const AI_CLOSED: AiTrainerInfo = { open: false, test: false, priceNok: 0, subNok: 0, subCount: 0, left: 0, sub: null };
export function parseAiInfo(raw: unknown): AiTrainerInfo {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (r.ok !== true) return AI_CLOSED;
  const kr = (v: unknown) => (Number(v) || 0) / 100;
  const a = r.abo as Record<string, unknown> | null | undefined;
  return {
    open: r.apen === true, test: r.test === true, priceNok: kr(r.pris_ore), subNok: kr(r.abo_pris_ore), subCount: Number(r.abo_antall) || 0, left: Number(r.igjen) || 0,
    sub: a ? { active: a.status === "aktiv", ending: a.status === "sagt_opp", failed: a.status === "feilet", priceNok: kr(a.pris_ore), count: Number(a.antall) || 0, until: Date.parse(str(a.til)) || null } : null,
  };
}
/** Raden på Meg vises når klubben selger det, eller når man har noe igjen etter at klubben sluttet. */
export const showsAiTrainer = (i: AiTrainerInfo) => i.open || i.left > 0 || i.sub !== null;
