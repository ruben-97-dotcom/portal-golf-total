/**
 * Banestatus: fra det klubben har satt, til det medlemmet ser øverst på klubbforsiden.
 */
import type { CourseConditions, CourseLevel } from "./types";

export type CourseFlag = "winterGreens" | "trolleyBan" | "cartBan" | "work";

export interface CourseSummary {
  level: CourseLevel;
  /** Begrensningene som gjelder, i fast rekkefølge. Tom når banen er stengt (da gjelder ingenting annet). */
  flags: CourseFlag[];
  workOnHoles: number[];
}

/**
 * Stengt bane er stengt, uansett hva annet som er satt. Åpen med vintergreener, tralleforbud,
 * golfbilforbud eller banearbeid er «åpen med begrensninger». Ellers åpen.
 */
export function summarizeCourse(c: CourseConditions): CourseSummary {
  const holes = [...new Set(c.workOnHoles)].filter((h) => Number.isInteger(h) && h > 0).sort((a, b) => a - b);
  if (!c.open) return { level: "closed", flags: [], workOnHoles: [] };
  const flags: CourseFlag[] = [];
  if (c.winterGreens) flags.push("winterGreens");
  if (c.trolleyBan) flags.push("trolleyBan");
  if (c.cartBan) flags.push("cartBan");
  if (holes.length) flags.push("work");
  return { level: flags.length ? "restricted" : "open", flags, workOnHoles: holes };
}

/** «4», «4 og 7», «4, 7 og 12». */
export function formatHoleList(holes: readonly (number | string)[], and = "og"): string {
  if (holes.length <= 1) return holes.join("");
  return `${holes.slice(0, -1).join(", ")} ${and} ${holes[holes.length - 1]}`;
}

/** Golfbiler kan ikke brukes: banen er stengt eller klubben har satt golfbilforbud. */
export function cartsAllowed(c: CourseConditions): boolean {
  return c.open && !c.cartBan;
}

export type CourseDetail = "summerGreens" | "winterGreens" | "cartsAllowed" | "cartBan" | "trolleyBan" | "work";

/**
 * Detaljlinja under overskriften på forsiden: «Sommergreener · golfbil tillatt · …».
 * Greener og golfbil står alltid når banen er åpen; tralleforbud og banearbeid bare når de gjelder.
 * Stengt bane har ingen detaljer (klubbens merknad vises i stedet).
 */
export function courseDetails(c: CourseConditions): CourseDetail[] {
  const s = summarizeCourse(c);
  if (s.level === "closed") return [];
  const out: CourseDetail[] = [c.winterGreens ? "winterGreens" : "summerGreens", c.cartBan ? "cartBan" : "cartsAllowed"];
  if (c.trolleyBan) out.push("trolleyBan");
  if (s.workOnHoles.length) out.push("work");
  return out;
}
