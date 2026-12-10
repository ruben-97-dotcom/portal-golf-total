"use client";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconChevronLeft, IconChevronRight } from "@/components/ui/icons";
import { addDays, daysBetween, lastBookableDay, monthGrid } from "@/lib/domain/booking";
import type { EpochMs } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

/**
 * Kalender til booking: én måned om gangen (mandag først), med piler til neste måned. Man kan velge fra i dag til
 * siste dag i neste måned (lib/domain/booking.ts). `value` er antall dager fra i dag.
 */
export function DatePicker({ now, value, onChange }: { now: EpochMs; value: number; onChange: (offset: number) => void }) {
  const t = useT();
  const s = t.simulator;
  const today = new Date(now);
  const maxOffset = daysBetween(today, lastBookableDay(today));
  const selected = addDays(today, value);
  const [view, setView] = useState({ y: selected.getFullYear(), m: selected.getMonth() });
  const monthIndex = (y: number, m: number) => y * 12 + m;
  const canPrev = monthIndex(view.y, view.m) > monthIndex(today.getFullYear(), today.getMonth());
  const last = addDays(today, maxOffset);
  const canNext = monthIndex(view.y, view.m) < monthIndex(last.getFullYear(), last.getMonth());
  const step = (d: number) => setView(({ y, m }) => ({ y: y + Math.floor((m + d) / 12), m: (m + d + 12) % 12 }));
  // Mandag først: «Man» … «Søn».
  const weekdays = [...t.common.weekdays.slice(1), t.common.weekdays[0]!];

  return (
    <GlassCard className="flex flex-col gap-1.5 p-3">
      <div className="flex items-center justify-between">
        <MonthButton label={s.prevMonth} disabled={!canPrev} onClick={() => step(-1)}>
          <IconChevronLeft size={18} strokeWidth={2.4} />
        </MonthButton>
        <b className="text-[16px] font-semibold" aria-live="polite">
          {t.common.months[view.m]} {view.y}
        </b>
        <MonthButton label={s.nextMonth} disabled={!canNext} onClick={() => step(1)}>
          <IconChevronRight size={18} strokeWidth={2.4} />
        </MonthButton>
      </div>
      <div aria-hidden className="grid grid-cols-7 text-center text-[11px] font-semibold text-white/60">
        {weekdays.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div role="radiogroup" aria-label={s.pickDay} className="grid grid-cols-7 gap-y-1">
        {monthGrid(view.y, view.m)
          .flat()
          .map((d, i) => {
            if (!d) return <span key={`x${i}`} />;
            const offset = daysBetween(today, d);
            const ok = offset >= 0 && offset <= maxOffset;
            const on = offset === value;
            const isToday = offset === 0;
            const label = formatDate(d, now, t.common);
            return (
              <button
                key={d.getTime()}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!ok}
                aria-label={ok ? `${label} ${d.getDate()}.` : fmt(s.dayUnavailable, { date: `${d.getDate()}.` })}
                onClick={() => onChange(offset)}
                className="grid h-11 place-items-center"
              >
                <span
                  className={`grid h-10 w-10 place-items-center rounded-full text-[15px] tabular ${
                    on ? "bg-white font-bold text-on-white" : !ok ? "text-white/25" : isToday ? "border border-sg-signal font-semibold" : "font-medium"
                  }`}
                >
                  {d.getDate()}
                </span>
              </button>
            );
          })}
      </div>
    </GlassCard>
  );
}

function MonthButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 disabled:opacity-30">
      {children}
    </button>
  );
}
