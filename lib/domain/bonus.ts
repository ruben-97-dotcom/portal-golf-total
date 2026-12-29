/**
 * Bonusene i klubben (portalen kaller det Klubbonus, medlemmene ser bare navnet på hver bonus): startbonus, månedsbonus og sesongbonus hos klubber som er koblet til portalen. Det skal føles som en bonus for å bruke
 * klubben, aldri som noe man må. Serveren teller og deler ut premiene (supabase/syntriq/clubkey-maal-2026-12-26.sql); her tolkes bare svaret.
 *
 * SafeGolf: ingenting her kjenner posisjoner, og det skal det aldri gjøre (goalsPrivacy.test.ts).
 */
import type { ClubConfig, EpochMs } from "./types";

export type BonusKind = "start" | "month" | "campaign" | "season";
export type StepStatus = "idle" | "going" | "waiting" | "done";
export type StepType = "baller" | "simulator" | "golfbil" | "protime" | "kurs" | "kurs_protime" | "butikk" | "innsjekk" | "quiz" | "pakker" | "runde";

export interface BonusStep {
  id: string;
  name: string;
  text: string;
  type: StepType;
  need: number;
  done: number;
  status: StepStatus;
  quiz: string | null;
  prize: string;
  /** Alle premiene for denne er delt ut, og man har ikke fått den selv. */
  gone: boolean;
}
export interface BonusPackage {
  id: string;
  kind: BonusKind;
  name: string;
  text: string;
  badge: string;
  /** Siste dag, «2027-01-31». null = ingen slutt (velkomstbonusen). */
  to: string | null;
  prize: string;
  gone: boolean;
  partial: { need: number; prize: string; gone: boolean } | null;
  steps: readonly BonusStep[];
}
export interface BonusPrize {
  id: string;
  name: string;
  type: "baller" | "simulator" | "protime" | "annet";
  amount: number;
  left: number;
  expiresAt: EpochMs;
  usedAt: EpochMs | null;
  status: "ready" | "used" | "expired";
  /** Klubben har trukket den tilbake. */
  revoked: boolean;
  /** 1 = mandag. null = alle dager. */
  weekdays: readonly number[] | null;
  from: string | null;
  until: string | null;
  /** Koden til ballmaskinen, eller det QR-koden inneholder. Bare når premien kan brukes. */
  code: string | null;
}
/** Dager der det man gjør, ikke teller, for eksempel ved banearbeid. */
export interface BlockedDays {
  /** «2027-01-31», begge dager med. */
  from: string;
  to: string;
  why: string;
  /** null = alt. */
  types: readonly StepType[] | null;
}
/** Golfrundene, som krever et eget ja. Klubben ser dem aldri. */
export interface BonusRounds {
  /** Teksten man svarer på. Endres den, må man svare på nytt. */
  version: number;
  consent: boolean;
  list: readonly { id: string; day: string; hour: number; holes: number; course: string }[];
}
export interface Bonus {
  /** Klubben har bekreftet medlemskapet. */
  member: boolean;
  /** Man har selv slått det på. */
  joined: boolean;
  packages: readonly BonusPackage[];
  badges: readonly string[];
  prizes: readonly BonusPrize[];
  blocked: readonly BlockedDays[];
  /** null når klubben ikke har utfordringer med runder. */
  rounds: BonusRounds | null;
}

const KINDS: Record<string, BonusKind> = { start: "start", maaned: "month", kampanje: "campaign", sesong: "season" };
const STATUS: Record<string, StepStatus> = { ikke_startet: "idle", i_gang: "going", venter: "waiting", fullfort: "done" };
const TYPES: readonly StepType[] = ["baller", "simulator", "golfbil", "protime", "kurs", "kurs_protime", "butikk", "innsjekk", "quiz", "pakker", "runde"];
const DAY = /^\d{4}-\d\d-\d\d$/;
const PRIZES = ["baller", "simulator", "protime", "annet"] as const;

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const rows = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter((x): x is Raw => !!x && typeof x === "object") : []);
const clock = (v: unknown) => /^\d\d:\d\d/.exec(str(v))?.[0] ?? null;
const at = (v: unknown): EpochMs | null => {
  const t = Date.parse(str(v));
  return Number.isNaN(t) ? null : t;
};

const roundsOf = (v: unknown): BonusRounds | null => {
  const r = v as Raw | null;
  if (!r || typeof r !== "object" || num(r.versjon) < 1) return null;
  return {
    version: num(r.versjon),
    consent: r.samtykke === true,
    list: rows(r.liste).flatMap((x) => (DAY.test(str(x.dag)) ? [{ id: str(x.id), day: str(x.dag), hour: num(x.time), holes: num(x.hull), course: str(x.bane) }] : [])),
  };
};

/** null når klubben ikke har Klubbonus. */
export function parseBonus(raw: unknown): Bonus | null {
  const r = raw as Raw | null;
  if (!r || typeof r !== "object" || r.aktiv !== true) return null;
  return {
    member: r.medlem === true,
    joined: r.med === true,
    badges: Array.isArray(r.merker) ? r.merker.filter((m): m is string => typeof m === "string") : [],
    packages: rows(r.pakker).flatMap((p): BonusPackage[] => {
      const kind = KINDS[str(p.type)];
      const steps = rows(p.maal).flatMap((m): BonusStep[] => {
        const type = TYPES.find((t) => t === m.type);
        if (!type) return [];
        const need = Math.max(1, num(m.antall));
        return [{ id: str(m.id), name: str(m.navn), text: str(m.beskrivelse), type, need, done: Math.min(need, num(m.gjort)), status: STATUS[str(m.status)] ?? "idle", quiz: str(m.quiz) || null, prize: str(m.premie), gone: m.premie_tom === true }];
      });
      if (!kind || steps.length === 0) return [];
      return [{ id: str(p.id), kind, name: str(p.navn), text: str(p.beskrivelse), badge: str(p.merke), to: DAY.test(str(p.til)) ? str(p.til) : null, prize: str(p.hovedpremie), gone: p.hovedpremie_tom === true, partial: num(p.delkrav) > 0 && str(p.delpremie) ? { need: num(p.delkrav), prize: str(p.delpremie), gone: p.delpremie_tom === true } : null, steps }];
    }),
    blocked: rows(r.sperret).flatMap((b): BlockedDays[] => {
      const [from, to] = [str(b.fra), str(b.til)];
      const types = Array.isArray(b.typer) ? TYPES.filter((t) => (b.typer as unknown[]).includes(t)) : null;
      return DAY.test(from) && DAY.test(to) ? [{ from, to, why: str(b.grunn), types }] : [];
    }),
    rounds: roundsOf(r.runder),
    prizes: rows(r.premier).map((p) => ({
      id: str(p.id),
      name: str(p.navn),
      type: PRIZES.find((t) => t === p.type) ?? "annet",
      amount: num(p.antall),
      left: num(p.rest),
      expiresAt: at(p.utloper) ?? 0,
      usedAt: at(p.brukt),
      status: p.status === "tilgjengelig" ? "ready" : p.status === "brukt" ? "used" : "expired",
      revoked: p.status === "sperret",
      weekdays: Array.isArray(p.ukedager) && p.ukedager.length ? p.ukedager.filter((d): d is number => typeof d === "number") : null,
      from: clock(p.fra_kl),
      until: clock(p.til_kl),
      code: str(p.kode) || null,
    })),
  };
}

export const progress = (p: BonusPackage) => ({ done: p.steps.filter((s) => s.status === "done").length, total: p.steps.length });
const complete = (p: BonusPackage) => progress(p).done === p.steps.length;

/** Dagen i Norge, «2027-01-31». */
const osloDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit" });
/** Hele dager etter i dag: 0 = siste dag. null når bonusen ikke har noen slutt. */
export function daysLeft(p: BonusPackage, now: EpochMs): number | null {
  if (!p.to) return null;
  return Math.max(0, Math.round((Date.parse(p.to) - Date.parse(osloDay.format(new Date(now)))) / 86_400_000));
}

/** Premien man er på vei mot: delpremien først, så hovedpremien, ellers premien på det neste man kan gjøre. */
export function nextPrize(p: BonusPackage): string {
  const { done } = progress(p);
  if (p.partial && done < p.partial.need) return p.partial.gone ? "" : p.partial.prize;
  if (p.gone) return "";
  return p.prize || p.steps.find((s) => s.prize && !s.gone && s.status !== "done")?.prize || p.partial?.prize || p.steps.find((s) => s.prize && !s.gone)?.prize || "";
}

/** Sperrede dager som gjelder noe i denne bonusen, mens den varer. */
export const blockedFor = (p: BonusPackage, b: Bonus): BlockedDays[] =>
  b.blocked.filter((x) => (!p.to || x.from <= p.to) && p.steps.some((s) => s.status !== "done" && s.type !== "pakker" && (!x.types || x.types.includes(s.type) || (s.type === "kurs_protime" && x.types.some((t) => t === "kurs" || t === "protime")))));

/** Hvor mye som gjenstår til den premien `nextPrize` viser. 0 når alt er gjort. */
export function stepsLeft(p: BonusPackage): number {
  const { done, total } = progress(p);
  return p.partial && done < p.partial.need ? p.partial.need - done : total - done;
}

const ORDER: readonly BonusKind[] = ["start", "month", "campaign", "season"];
/** Bonusen på forsiden og den som vises først på siden: den første som ikke er ferdig, i rekkefølgen velkomst, måned, kampanje, sesong. */
export function featured(b: Bonus): BonusPackage | null {
  const list = [...b.packages].sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind));
  return list.find((p) => !complete(p)) ?? list[0] ?? null;
}
/** Kortene på forsiden: ett for hver bonus, i rekkefølgen start, måned, kampanje, sesong. Den som ikke er ferdig, går foran en ferdig av samme slag. */
export const homeBonuses = (b: Bonus): BonusPackage[] =>
  ORDER.flatMap((k) => {
    const same = b.packages.filter((p) => p.kind === k);
    const p = same.find((x) => !complete(x)) ?? same[0];
    return p ? [p] : [];
  });
/** Alle bonusene på oversikten, i samme rekkefølge som kortene. */
export const allBonuses = (b: Bonus): BonusPackage[] => ORDER.flatMap((k) => b.packages.filter((p) => p.kind === k));
/** Hvor langt man er kommet i alt. */
export const totalProgress = (b: Bonus) => ({ done: b.packages.reduce((n, p) => n + progress(p).done, 0), total: b.packages.reduce((n, p) => n + p.steps.length, 0) });
/** Kortet på forsiden åpner siden med sin bonus utfoldet. */
export const bonusHash = (k: BonusKind) => `#vis=${k}`;
export const kindFromHash = (hash: string): BonusKind | null => ORDER.find((k) => bonusHash(k) === hash) ?? null;
export const readyPrizes = (b: Bonus) => b.prizes.filter((p) => p.status === "ready");

/** Hvor knappen på en aktivitet fører. null når det ikke er noe å trykke på: den er ferdig, eller det siste som trengs, venter alt. */
export type StepAction = { go: "link"; href: string } | { go: "scan" } | { go: "quiz"; quiz: string } | { go: "month" } | { go: "consent" };
export function stepAction(s: BonusStep, club: ClubConfig, rounds: BonusRounds | null = null): StepAction | null {
  if (s.status === "done" || (s.status === "waiting" && s.need - s.done <= 1)) return null;
  const root = `/${club.slug}`;
  const m = club.features.modules;
  const link = (path: string, on: boolean): StepAction | null => (on ? { go: "link", href: root + path } : null);
  switch (s.type) {
    case "baller":
      return link("/baller", m.ballmaskin);
    case "simulator":
    case "golfbil":
    case "protime":
      return link(`/book/${s.type}`, m[s.type]);
    case "kurs":
      return link("/kurs", m.kurs);
    case "kurs_protime":
      return link("/kurs", m.kurs) ?? link("/book/protime", m.protime);
    case "butikk":
      return link("/butikk", true);
    case "innsjekk":
      return { go: "scan" };
    case "quiz":
      return s.quiz ? { go: "quiz", quiz: s.quiz } : null;
    case "pakker":
      return { go: "month" };
    // Har man sagt ja, er det ikke noe mer å gjøre her.
    case "runde":
      return rounds && !rounds.consent ? { go: "consent" } : null;
    default:
      return null;
  }
}

/** Det som er nytt siden sist man så på siden: aktivitetene som hukes av med en animasjon, og premiene man får beskjed om. */
export const finishedIds = (b: Bonus): string[] => [...b.packages.flatMap((p) => p.steps.filter((s) => s.status === "done").map((s) => s.id)), ...readyPrizes(b).map((p) => p.id)];

/* ---------------------------------------------------------------- kupong */

/** Premier man henter hos klubben ved å vise en kode. Bøttene tastes på ballmaskinen, og simulatoren brukes i bookingen. */
/** En protime som er delvis brukt til en booking, kan bare brukes opp ved booking. */
export const isCoupon = (p: BonusPrize) => p.status === "ready" && (p.type !== "protime" || p.left === p.amount) && p.type !== "baller" && p.type !== "simulator";
/** Koden som gjelder nå, eller hvorfor det ikke er noen. `later`: ikke i dag, eller ikke på denne tiden. */
export type Coupon = { code: string; seconds: number } | "used" | "expired" | "later" | "gone";
export function parseCoupon(raw: unknown): Coupon | null {
  const r = raw as Raw | null;
  if (r?.ok !== true) return r?.feil === "ugyldig" ? "gone" : null;
  if (r.status === "tilgjengelig") return /^ck1:[0-9a-f]{32}:[0-9a-f]{20}$/.test(str(r.kode)) ? { code: str(r.kode), seconds: Math.min(30, Math.max(1, num(r.sekunder))) } : null;
  return r.status === "brukt" ? "used" : r.status === "utlopt" ? "expired" : r.status === "ikke_naa" ? "later" : r.status === "sperret" ? "gone" : null;
}

/* ---------------------------------------------------------------- innsjekk */

/** Det QR-koden på skjermen i klubbhuset inneholder. Koden ligger etter #, så den aldri sendes til en server med adressen. */
export const checkInLink = (origin: string, clubSlug: string, code: string) => `${origin}/${clubSlug}/bonus#sjekkinn=${code}`;
export const checkInCode = (hash: string): string | null => /^#?sjekkinn=([0-9a-f]{20})$/.exec(hash)?.[1] ?? null;
/** `other`: en kode fra en annen klubb. null: ikke en kode for innsjekk. */
export function readCheckIn(text: string, clubSlug: string): { code: string } | "other" | null {
  try {
    const u = new URL(text);
    const code = checkInCode(u.hash);
    if (!code) return null;
    return u.pathname === `/${clubSlug}/bonus` ? { code } : "other";
  } catch {
    return null;
  }
}
/** `new`: talt med nå. `already`: man var innom tidligere i dag. */
export type CheckIn = "new" | "already" | "old" | "notJoined" | "wait";
export function parseCheckIn(raw: unknown): CheckIn | null {
  const r = raw as Raw | null;
  if (r?.ok === true) return typeof r.ny === "boolean" ? (r.ny ? "new" : "already") : null;
  return r?.feil === "gammel" ? "old" : r?.feil === "ikke_med" ? "notJoined" : r?.feil === "vent" ? "wait" : null;
}

/** Skjermen i klubbhuset. */
export interface CheckInScreen {
  club: string;
  /** Portalens navn på klubben. */
  slug: string;
  code: string;
  /** Til neste kode. */
  seconds: number;
}
export function parseCheckInScreen(raw: unknown): CheckInScreen | null {
  const r = raw as Raw | null;
  if (r?.ok !== true || !/^[0-9a-f]{20}$/.test(str(r.kode))) return null;
  return { club: str(r.klubb), slug: str(r.slug), code: str(r.kode), seconds: Math.min(30, Math.max(1, num(r.sekunder))) };
}
/** Koden godtas i halvannet minutt. Etter dette uten nett skjules den, så ingen skanner en kode som ikke virker. */
export const CODE_LIVES_MS = 60_000;

/* ---------------------------------------------------------------- quiz */

export interface Quiz {
  name: string;
  need: number;
  questions: readonly { text: string; answers: readonly string[] }[];
}
export function parseQuiz(raw: unknown): Quiz | null {
  const r = raw as Raw | null;
  if (r?.ok !== true) return null;
  const questions = rows(r.sporsmal).map((q) => ({ text: str(q.tekst), answers: (Array.isArray(q.svar) ? q.svar : []).map(str) }));
  return questions.length ? { name: str(r.navn), need: num(r.krav), questions } : null;
}
export interface QuizResult {
  passed: boolean;
  right: number;
  need: number;
  /** Bare når man besto. */
  key: readonly { right: number; why: string }[];
}
export function parseQuizResult(raw: unknown): QuizResult | "wait" | null {
  const r = raw as Raw | null;
  if (r?.feil === "vent") return "wait";
  if (r?.ok !== true) return null;
  return { passed: r.bestatt === true, right: num(r.riktige), need: num(r.krav), key: rows(r.fasit).map((f) => ({ right: num(f.riktig), why: str(f.forklaring) })) };
}
