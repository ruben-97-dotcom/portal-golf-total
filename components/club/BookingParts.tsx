import type { ReactNode } from "react";
import { GlassCard } from "@/components/ui/GlassCard";

/** Byggeklosser til bookingsidene (simulator, golfbil). */

/** 19 → «19:00», 20.5 → «20:30». */
export const pad = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <GlassCard className="flex flex-col rounded-[18px] px-3 py-2.5">
      <span className="text-[11px] text-white/80">{label}</span>
      <b className="text-[17px] font-semibold">{value}</b>
    </GlassCard>
  );
}

export function Legend({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-3 w-3 rounded-[4px] ${className}`} />
      {children}
    </span>
  );
}

/** Segmentert valg i glass (simulator, varighet): valgt segment hvitt. */
export function Segmented({ label, options, value, onChange }: { label: string; options: { title: string; sub: string }[]; value: number; onChange: (i: number) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="glass grid gap-1 rounded-[16px] p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o, i) => {
        const on = i === value;
        return (
          <button
            key={o.title}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(i)}
            className={`flex min-h-12 flex-col items-center justify-center rounded-[12px] px-1 py-1.5 ${on ? "bg-white text-on-white" : "text-white"}`}
          >
            <b className="text-[15px] font-semibold">{o.title}</b>
            <span className={`text-[11px] ${on ? "text-on-white-muted" : "text-white/80"}`}>{o.sub}</span>
          </button>
        );
      })}
    </div>
  );
}
