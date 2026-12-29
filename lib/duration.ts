import { fmt, type Dictionary } from "@/lib/i18n";

/** «45 min», «1 time», «3 timer», «1 t 30 min». */
export function minutesText(min: number, t: Dictionary): string {
  const s = t.live.lommebok;
  const [h, m] = [Math.floor(min / 60), min % 60];
  if (h === 0) return `${m} ${s.units.min}`;
  return m ? fmt(s.time, { h, m }) : `${h} ${h === 1 ? s.units.hour : s.units.hours}`;
}
