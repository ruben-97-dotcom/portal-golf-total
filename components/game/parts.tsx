"use client";
import type { ComponentType, CSSProperties, PointerEvent, ReactNode } from "react";
import { useRef } from "react";
import { IconClose, IconCloud, IconRain, IconSnow, IconSunCloud, IconSunFilled } from "@/components/ui/icons";
import { totalScore, type Scores } from "@/lib/domain/course/round";
import type { CourseHole } from "@/lib/domain/course/course";
import type { WeatherSymbol } from "@/lib/domain/weather";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

export const SKY_ICON: Record<WeatherSymbol, ComponentType<{ size?: number }>> = { sun: IconSunFilled, partly: IconSunCloud, cloud: IconCloud, rain: IconRain, snow: IconSnow };

/** Mørk, frostet flate som er lesbar over både himmel og gress. */
export const PANEL = "border border-tabbar-border bg-tabbar shadow-tabbar blur-bar";

export function RoundButton({ label, onClick, pressed, children }: { label: string; onClick: () => void; pressed?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick} className={`pointer-events-auto grid h-12 w-12 place-items-center rounded-full transition active:scale-95 ${pressed ? "bg-white text-on-white" : `${PANEL} text-white`}`}>
      {children}
    </button>
  );
}

/** Verktøyknappene til høyre: ikon med et kort ord under. */
export function ToolButton({ label, short, onClick, pressed, children }: { label: string; short: string; onClick: () => void; pressed?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick} className={`pointer-events-auto flex h-[54px] w-[62px] flex-col items-center justify-center gap-0.5 rounded-[18px] transition active:scale-95 ${pressed ? "bg-white text-on-white" : `${PANEL} text-white`}`}>
      {children}
      <span className="text-[11px] leading-none font-semibold">{short}</span>
    </button>
  );
}

/** Ark som kommer opp nedenfra, over 3D-bildet. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose?: () => void; children: ReactNode; footer?: ReactNode }) {
  const t = useT().game;
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end" role="dialog" aria-modal aria-label={title}>
      {onClose ? <button type="button" aria-label={t.close} onClick={onClose} className="min-h-0 flex-1" /> : <div className="flex-1" />}
      <div className="mx-auto flex max-h-[82dvh] w-full max-w-xl animate-rise flex-col rounded-t-[28px] border-t border-tabbar-border bg-sticky blur-bar">
        <div className="flex items-center justify-between gap-3 pt-4 pr-3 pb-2 pl-5">
          <h2 className="m-0 text-[21px] leading-tight font-bold">{title}</h2>
          {onClose && (
            <button type="button" aria-label={t.close} onClick={onClose} className="grid h-11 w-11 flex-none place-items-center rounded-full bg-glass">
              <IconClose size={18} />
            </button>
          )}
        </div>
        <div className="no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-4">{children}</div>
        <div className="flex flex-col gap-2 px-5" style={{ paddingBottom: "calc(16px + env(safe-area-inset-bottom))" }}>
          {footer}
        </div>
      </div>
    </div>
  );
}

/** Glider med stor trykkflate. Verdien står over. */
export function Slider({ label, text, value, min, max, step, onChange }: { label: string; text: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const at = ((value - min) / (max - min)) * 100;
  return (
    <label className="flex flex-col gap-0.5">
      <span className="flex items-baseline justify-between text-[13px]">
        <span className="text-muted">{label}</span>
        <b className="text-[15px] font-semibold tabular">{text}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} className="ck-slider" style={{ "--at": `${at}%` } as CSSProperties} />
    </label>
  );
}

/** Dra med fingeren over 3D-bildet. */
export function useDrag(onMove: (dx: number, dy: number) => void) {
  const last = useRef<{ id: number; x: number; y: number } | null>(null);
  const end = (e: PointerEvent) => {
    if (last.current?.id === e.pointerId) last.current = null;
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      if (last.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      last.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: PointerEvent) => {
      const l = last.current;
      if (l?.id !== e.pointerId) return;
      onMove(e.clientX - l.x, e.clientY - l.y);
      last.current = { id: l.id, x: e.clientX, y: e.clientY };
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

/** Tallene i en rad man kan velge blant: hullene. */
export function HolePicker({ holes, value, scores, onPick }: { holes: readonly CourseHole[]; value: number; scores?: Scores; onPick: (n: number) => void }) {
  const t = useT().game;
  return (
    <div className="grid grid-cols-6 gap-2">
      {holes.map((h) => (
        <button key={h.n} type="button" aria-pressed={h.n === value} aria-label={fmt(t.hole, { n: h.n })} onClick={() => onPick(h.n)} className={`flex min-h-12 flex-col items-center justify-center rounded-[14px] ${h.n === value ? "bg-white text-on-white" : "bg-glass"}`}>
          <b className="text-[17px] leading-none font-semibold tabular">{h.n}</b>
          <span className={`mt-1 text-[11px] leading-none ${h.n === value ? "text-on-white-muted" : "text-muted"}`}>{scores?.[h.n] !== undefined ? fmt(t.strokes, { n: scores[h.n]! }) : fmt(t.par, { n: h.par })}</span>
        </button>
      ))}
    </div>
  );
}

export function useToPar() {
  const t = useT().game.toPar;
  return (d: number) => (d === 0 ? t.even : fmt(d > 0 ? t.over : t.under, { n: Math.abs(d) }));
}

export function ScoreCard({ holes, scores }: { holes: readonly CourseHole[]; scores: Scores }) {
  const t = useT().game;
  const toPar = useToPar();
  const total = totalScore(holes, scores);
  const half = (from: number, to: number) => (
    <table className="w-full border-separate border-spacing-0 text-center text-[14px] tabular">
      <tbody>
        <tr className="text-muted">
          <th scope="row" className="w-12 py-1 text-left text-[12px] font-normal">{fmt(t.hole, { n: "" }).trim()}</th>
          {holes.slice(from, to).map((h) => <td key={h.n} className="py-1">{h.n}</td>)}
        </tr>
        <tr className="text-muted">
          <th scope="row" className="py-1 text-left text-[12px] font-normal">{fmt(t.par, { n: "" }).trim()}</th>
          {holes.slice(from, to).map((h) => <td key={h.n} className="py-1">{h.par}</td>)}
        </tr>
        <tr className="text-[17px] font-semibold">
          <th scope="row" className="py-1.5 text-left text-[12px] font-normal text-muted">{fmt(t.strokes, { n: "" }).trim()}</th>
          {holes.slice(from, to).map((h) => {
            const s = scores[h.n];
            const under = s !== undefined && s < h.par;
            return <td key={h.n} className={`py-1.5 ${under ? "text-sg-signal-soft" : s !== undefined && s > h.par + 1 ? "text-caution" : ""}`}>{s ?? "·"}</td>;
          })}
        </tr>
      </tbody>
    </table>
  );
  return (
    <div className="flex flex-col gap-3">
      {half(0, 9)}
      <hr className="m-0 border-0 border-t border-divider" />
      {half(9, 18)}
      <p className="m-0 flex items-baseline justify-between border-t border-divider pt-3">
        <span className="text-[14px] text-muted">{`${t.total}, ${fmt(t.outOf, { n: total.played })}`}</span>
        <b className="text-[19px] font-bold tabular">{total.played ? `${fmt(t.strokes, { n: total.strokes })} (${toPar(total.toPar)})` : "–"}</b>
      </p>
    </div>
  );
}
