import { fmt, type Dictionary } from "@/lib/i18n";

/** «Mandag til fredag, kl. 08:00–15:00». Tom når det kan brukes når som helst. Dagene er 1 = mandag. */
export function usableWhen({ weekdays, from, until }: { weekdays: readonly number[] | null; from: string | null; until: string | null }, t: Dictionary): string {
  const s = t.live.bonus;
  const d = weekdays ? [...weekdays].sort((a, b) => a - b) : [];
  const row = d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1]! + 1);
  const day = (n: number) => s.days[n - 1] ?? "";
  const days = !d.length || d.length === 7 ? "" : row ? fmt(s.to, { a: day(d[0]!), b: day(d.at(-1)!) }) : new Intl.ListFormat("nb-NO").format(d.map(day));
  const time = from && until ? fmt(s.prizes.between, { from, to: until }) : from ? fmt(s.prizes.from, { from }) : until ? fmt(s.prizes.before, { to: until }) : "";
  const all = [days, time].filter(Boolean).join(", ");
  return all && fmt(s.prizes.when, { when: all });
}
