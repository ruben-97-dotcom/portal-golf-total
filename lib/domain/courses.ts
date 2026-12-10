/**
 * Kurs (VTG – Veien til Golf): når de neste kursene går. Rene funksjoner, ingen React.
 */

/** Hvordan et kurs går: antall samlinger, dager mellom dem, ukedag (0 = søndag), starttid og lengde i minutter. */
export interface CourseSchedule {
  sessions: number;
  /** Dager mellom samlingene (1 = lørdag og søndag, 7 = samme ukedag tre uker på rad). */
  spacingDays: number;
  weekday: number;
  startMin: number;
  durMin: number;
}

/** Sesongen for kurs ute: 1. april (måned 3) til 30. september. */
export const SEASON = { fromMonth: 3, toMonth: 8 } as const;

/** Første dag kurs kan starte: i dag i sesongen, ellers 1. april (i år før sesongen, neste år etter). */
export function seasonStart(today: Date): Date {
  const y = today.getFullYear();
  const m = today.getMonth();
  if (m < SEASON.fromMonth) return new Date(y, SEASON.fromMonth, 1);
  if (m > SEASON.toMonth) return new Date(y + 1, SEASON.fromMonth, 1);
  return new Date(y, m, today.getDate() + 1);
}

/**
 * De neste `count` kursene: hvert kurs er en liste med samlinger (startdato og -tid). Kursene starter på
 * `schedule.weekday` med `everyDays` dagers mellomrom fra sesongstart, og alle samlingene ligger i sesongen.
 */
export function nextCourses(today: Date, schedule: CourseSchedule, count: number, everyDays = 14): Date[][] {
  let d = seasonStart(today);
  while (d.getDay() !== schedule.weekday) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  const out: Date[][] = [];
  while (out.length < count) {
    const sessions = Array.from({ length: schedule.sessions }, (_, i) => {
      const s = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i * schedule.spacingDays);
      s.setMinutes(schedule.startMin);
      return s;
    });
    if (sessions[sessions.length - 1]!.getMonth() > SEASON.toMonth) {
      d = seasonStart(new Date(d.getFullYear(), SEASON.toMonth + 1, 1));
      while (d.getDay() !== schedule.weekday) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      continue;
    }
    out.push(sessions);
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + everyDays);
  }
  return out;
}
