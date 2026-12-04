/** Formatering av tid og tall for visning. Tar alltid `now` inn – aldri Date.now() her. */
import type { EpochMs } from "@/lib/domain/types";

const time = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit" });
const date = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short" });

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
