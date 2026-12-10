/**
 * Booking av timer (simulatoren): kalenderen og hvilke starttider som går. Rene funksjoner, ingen React.
 * Datoer regnes som lokale kalenderdager (ikke 24-timersblokker), så sommertid ikke flytter en dag.
 */

/** Antall kalenderdager fra `from` til `to` (lokal tid). 0 = samme dag. */
export function daysBetween(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b - a) / 86_400_000);
}

/** Datoen `offset` dager etter `from` (lokal tid, klokka nullstilt). */
export function addDays(from: Date, offset: number): Date {
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset);
}

/** Siste dag man kan booke: siste dag i neste måned. */
export function lastBookableDay(today: Date): Date {
  return new Date(today.getFullYear(), today.getMonth() + 2, 0);
}

/**
 * Månedsbildet i kalenderen: uker med mandag først, `null` for dagene utenfor måneden.
 * `month` er 0–11.
 */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // mandag = 0
  const cells: (Date | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1))];
  while (cells.length % 7) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Hele timer man kan starte på: fra åpning til siste time før stenging (06 og 23 → 06, 07 … 22). */
export function startHours(open: number, close: number): number[] {
  return Array.from({ length: Math.max(0, close - open) }, (_, i) => open + i);
}

/**
 * Om en booking som starter `start` og varer `durationMin` går: alle timene den bruker må være ledige, den må
 * slutte senest ved stenging, og i dag kan man ikke starte på en time som har begynt (`notBefore`).
 */
export function slotFits(free: readonly number[], start: number, durationMin: number, close: number, notBefore = -Infinity): boolean {
  if (start < notBefore) return false;
  const end = start + durationMin / 60;
  if (end > close) return false;
  for (let h = start; h < end; h++) if (!free.includes(Math.floor(h))) return false;
  return true;
}

/* ---------------------------------------------------------------- protimer: minutter fra midnatt */

/** Starttidene i en arbeidsdag, i minutter fra midnatt, med `stepMin` mellom (09:00, 09:30 …). */
export function lessonStarts(openMin: number, closeMin: number, stepMin = 30): number[] {
  const out: number[] = [];
  for (let m = openMin; m < closeMin; m += stepMin) out.push(m);
  return out;
}

/**
 * Om en protime på `durMin` minutter kan starte `startMin`: den må slutte senest `closeMin`, ikke overlappe noen
 * opptatt periode `[fra, til)`, og i dag ikke starte før `notBeforeMin`.
 */
export function lessonFits(busy: readonly (readonly [number, number])[], startMin: number, durMin: number, closeMin: number, notBeforeMin = -Infinity): boolean {
  if (startMin < notBeforeMin) return false;
  const end = startMin + durMin;
  if (end > closeMin) return false;
  return busy.every(([a, b]) => end <= a || startMin >= b);
}

/** 570 → «09:30». */
export function clockMin(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ mat og drikke i golfbilen */

/** Mat og drikke til golfbilen kan legges til eller endres inntil så lenge før starten. */
export const EXTRAS_CUTOFF_MS = 24 * 3_600_000;

/** Fristen for å legge til mat og drikke: 24 timer før starten. */
export function extrasDeadline(startsAt: number): number {
  return startsAt - EXTRAS_CUTOFF_MS;
}

/** Om man fortsatt kan legge til mat og drikke: bare til og med 24 timer før starten. */
export function canAddExtras(startsAt: number, now: number): boolean {
  return now <= extrasDeadline(startsAt);
}
