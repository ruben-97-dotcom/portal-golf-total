/** Det proen deler med eleven: øvelser med video, svingvideo med tegning, hva man jobber med nå, og notatene til eleven. Aldri de interne notatene. */
import { LIMITS } from "./coach";
import { isMovement, type Movement } from "./movement";
import type { EpochMs } from "./types";

export type ShapeKind = "strek" | "sirkel" | "pil" | "fri";
/** En figur proen har tegnet på videoen. Punktene er andeler av bildet (0–1), så de ligger riktig på alle skjermer. */
export interface Shape {
  kind: ShapeKind;
  /** 0 gul, 1 rød, 2 grønn, 3 hvit. */
  color: number;
  points: [number, number][];
}

export interface Exercise {
  id: string;
  studentId: string;
  pro: string;
  title: string;
  text: string;
  amount: string;
  message: string;
  video: string | null;
  /** Bevegelsen proen har valgt: vises i 3D, og treneren i kameraet kan følge den. */
  movement: Movement | null;
  /** Så mange gode forsøk før treneren går videre. */
  goal: number;
  timesTrained: number;
  doneToday: boolean;
}
export interface SwingVideo {
  id: string;
  pro: string;
  text: string;
  video: string | null;
  shapes: Shape[];
  /** Sekundet i videoen proen tegnet på. */
  at: number;
  date: EpochMs | null;
}
/** Et notat proen har skrevet til eleven. De interne notatene ligger et annet sted i portalen og kommer aldri hit. */
export interface ProNote {
  id: string;
  pro: string;
  text: string;
  date: EpochMs | null;
}
export interface Training {
  notes: ProNote[];
  focus: { pro: string; text: string }[];
  exercises: Exercise[];
  swings: SwingVideo[];
}

export const NO_TRAINING: Training = { notes: [], focus: [], exercises: [], swings: [] };
export const hasTraining = (t: Training) => t.notes.length + t.focus.length + t.exercises.length + t.swings.length > 0;

const obj = (v: unknown): Record<string, unknown> => (v !== null && typeof v === "object" ? (v as Record<string, unknown>) : {});
const list = (v: unknown) => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const video = (v: unknown) => (/^https?:\/\//.test(str(v)) ? str(v) : null);
const KINDS: readonly string[] = ["strek", "sirkel", "pil", "fri"];

function parseShape(s: Record<string, unknown>): Shape[] {
  const points = (Array.isArray(s.p) ? s.p : []).filter((p): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && n >= 0 && n <= 1));
  if (!KINDS.includes(str(s.f)) || points.length < 2) return [];
  return [{ kind: s.f as ShapeKind, color: [0, 1, 2, 3].includes(num(s.c)) ? num(s.c) : 0, points }];
}

export function parseTraining(raw: unknown): Training {
  const t = obj(raw);
  return {
    notes: list(t.notater).filter((n) => str(n.tekst)).map((n) => ({ id: str(n.id), pro: str(n.pro), text: str(n.tekst), date: Date.parse(str(n.tid)) || null })),
    focus: list(t.fokus).map((f) => ({ pro: str(f.pro), text: str(f.tekst) })),
    exercises: list(t.ovelser).map((o) => ({
      id: str(o.id), studentId: str(o.elev), pro: str(o.pro), title: str(o.tittel), text: str(o.tekst), amount: str(o.mengde), message: str(o.beskjed),
      video: video(o.url), movement: isMovement(o.bevegelse) ? o.bevegelse : null, goal: Math.min(Math.max(Math.round(num(o.gode)), 0), 30) || LIMITS.goal, timesTrained: num(o.trent), doneToday: o.i_dag === true,
    })),
    swings: list(t.svinger).map((s) => ({
      id: str(s.id), pro: str(s.pro), text: str(s.tekst), video: video(s.url), at: num(s.tidspunkt), date: Date.parse(str(s.tid)) || null,
      shapes: list(s.tegning).flatMap(parseShape),
    })),
  };
}

/** Figuren som SVG i et bilde på w × h: en ellipse, eller en bane. Likt som i proens side (portal-syntriq: protimer.js). */
export function shapePath(s: Shape, w: number, h: number): { ellipse: { cx: number; cy: number; rx: number; ry: number } } | { d: string } {
  const p = s.points.map(([x, y]): [number, number] => [x * w, y * h]);
  const a = p[0] ?? [0, 0];
  const b = p[p.length - 1] ?? a;
  if (s.kind === "sirkel") return { ellipse: { cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, rx: Math.abs(a[0] - b[0]) / 2, ry: Math.abs(a[1] - b[1]) / 2 } };
  let d = "M" + (s.kind === "fri" ? p : [a, b]).map((q) => q.join(" ")).join("L");
  if (s.kind === "pil") {
    const v = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const l = strokeWidth(w, h) * 5;
    for (const turn of [2.6, -2.6]) d += `M${b[0]} ${b[1]}L${b[0] + l * Math.cos(v + turn)} ${b[1] + l * Math.sin(v + turn)}`;
  }
  return { d };
}
export const strokeWidth = (w: number, h: number) => Math.max(w, h) / 130;
