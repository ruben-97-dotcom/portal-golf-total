"use client";
import { endsSoon, type WalletItem } from "@/lib/domain/wallet";
import { minutesText } from "@/lib/duration";
import { formatLongDate } from "@/lib/format";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { usableWhen } from "@/lib/usableWhen";
import { bucketsText } from "./WalletCard";

/** Hvor det kommer fra, hvor mye som er igjen, og når det går ut. Det som brukes først, står øverst. */
export function Lots({ items }: { items: readonly WalletItem[] }) {
  const t = useT();
  const s = t.live.lommebok;
  const now = useNow();
  const sorted = [...items].sort((a, b) => Number(b.free) - Number(a.free) || a.expiresAt - b.expiresAt);
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {sorted.map((i) => {
        const text = (n: number) => (i.kind === "balls" ? bucketsText(n, t) : minutesText(n, t));
        const when = usableWhen(i, t);
        const soon = now !== undefined && endsSoon(i.expiresAt, now);
        return (
          <li key={i.id} className="flex items-start justify-between gap-3 border-t border-divider py-2.5 last:pb-0">
            <span className="flex min-w-0 flex-col">
              <span className="flex flex-wrap items-center gap-x-2">
                <b className="text-[15px] font-semibold">{i.name}</b>
                <span className={`rounded-full px-2 text-[12px] font-bold ${i.free ? "bg-sg-signal text-sg-green-deep" : "bg-glass-soft"}`}>{i.free ? s.free : s.bought}</span>
              </span>
              <span className={`text-[13px] ${soon ? "font-semibold text-gold-text" : "text-muted"}`}>{fmt(s.until, { date: formatLongDate(i.expiresAt - 1) })}</span>
              {when && <span className="text-[13px] text-muted">{when}</span>}
            </span>
            <span className="flex-none text-right text-[13px] text-muted">{i.left === i.total ? text(i.left) : i.kind === "balls" ? fmt(s.leftOf, { left: i.left, total: i.total }) : fmt(s.left, { left: text(i.left), total: text(i.total) })}</span>
          </li>
        );
      })}
    </ul>
  );
}
