/** Formatering av tid og tall for visning. Tar alltid `now` inn – aldri Date.now() her. */
import type { EpochMs } from "@/lib/domain/types";
import { fmt } from "@/lib/i18n";

const time = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit" });
const date = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short" });

const longDate = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric" });

/** «2. mars 2027». */
export const formatLongDate = (t: EpochMs): string => longDate.format(new Date(t));

/** «2027-01-12» → «12. januar 2027». */
export const formatIsoDay = (day: string): string => formatLongDate(Date.parse(`${day}T12:00:00Z`));

export function formatTime(t: EpochMs): string {
  return time.format(new Date(t));
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** «I dag 07:00», «I går 14:10», ellers «2. des.». */
export function formatWhen(t: EpochMs, now: EpochMs, labels: { today: string; yesterday: string }): string {
  const d = new Date(t);
  const n = new Date(now);
  if (sameDay(d, n)) return `${labels.today} ${formatTime(t)}`;
  const y = new Date(now - 86_400_000);
  if (sameDay(d, y)) return `${labels.yesterday} ${formatTime(t)}`;
  return date.format(d);
}

/** «I dag», «I morgen», ellers kort ukedag («Tor»). */
export function formatDay(t: EpochMs, now: EpochMs, labels: { today: string; tomorrow: string; weekdays: readonly string[] }): string {
  const d = new Date(t);
  if (sameDay(d, new Date(now))) return labels.today;
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (sameDay(d, tomorrow)) return labels.tomorrow;
  return labels.weekdays[d.getDay()] ?? "";
}

/** Dato: «I dag», «I morgen», ellers «Fre 8. jan». */
export function formatDate(
  d: Date,
  now: EpochMs,
  labels: { today: string; tomorrow: string; weekdays: readonly string[]; monthsShort: readonly string[] },
): string {
  const rel = formatDay(d.getTime(), now, { ...labels, weekdays: [] });
  if (rel) return rel;
  return `${labels.weekdays[d.getDay()]} ${d.getDate()}. ${labels.monthsShort[d.getMonth()]}`;
}

/** Tid igjen: «om 5 t 15 min», «om 2 t», «om 40 min», «nå». Avrunder opp til hele minutter. */
export function formatCountdown(
  ms: number,
  labels: { inNow: string; inMinutes: string; inHours: string; inHoursMinutes: string },
): string {
  const total = Math.ceil(ms / 60_000);
  if (total <= 0) return labels.inNow;
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return fmt(labels.inMinutes, { m });
  return m === 0 ? fmt(labels.inHours, { h }) : fmt(labels.inHoursMinutes, { h, m });
}

/** «300 kr», «2 500 kr», «0,83 kr» (tusenskille med mellomrom, komma som desimaltegn). */
export function formatKr(nok: number, decimals = 0): string {
  const n = new Intl.NumberFormat("nb-NO", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: true }).format(nok);
  return `${n.replace(/[  ]/g, " ").replace("−", "-")} kr`;
}

/** Pris med ører bare når det er noen: «49 kr», «49,90 kr». */
export function formatPrice(nok: number): string {
  return formatKr(nok, Math.round(nok * 100) % 100 ? 2 : 0);
}

export const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
