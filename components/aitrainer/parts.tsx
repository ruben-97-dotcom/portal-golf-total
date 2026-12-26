"use client";
import type { ReactNode } from "react";
import type { Angle, Focus, Shot, Still } from "@/lib/domain/aiTrainer";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

/** Ballbanen til hvert slag: høy, lav, kort, ut av sanden eller rett langs greenen. */
const FLIGHT: Record<Shot, string> = {
  jern: "M8 50 Q44 -10 92 50", driver: "M8 50 Q58 2 114 50", wedge: "M22 50 Q50 -26 80 50", chip: "M22 50 Q36 26 52 50 L92 50", bunker: "M24 52 Q46 -14 76 46", putt: "M14 50 L94 50",
};
export function ShotArt({ shot }: { shot: Shot }) {
  const end = { jern: 92, driver: 114, wedge: 80, chip: 92, bunker: 76, putt: 94 }[shot];
  return (
    <svg viewBox="0 0 120 60" aria-hidden className="h-[60px] w-full">
      <path d={shot === "bunker" ? "M4 52 Q24 62 44 52 L116 46" : "M4 52 L116 52"} fill="none" className="stroke-white/35" strokeWidth="2" strokeLinecap="round" />
      <path d={FLIGHT[shot]} fill="none" className="stroke-sg-signal" strokeWidth="3" strokeLinecap="round" strokeDasharray={shot === "putt" ? "1 7" : undefined} />
      {(shot === "putt" || shot === "chip") && <path d={`M${end + 6} 52 V22 L${end + 20} 28 L${end + 6} 34`} fill="none" className="stroke-white" strokeWidth="2" strokeLinejoin="round" />}
      <circle cx={end} cy={shot === "bunker" ? 45 : 49} r="4" className="fill-white" />
    </svg>
  );
}

/** Sett ovenfra: hvor telefonen står, hvor spilleren står, og hvor ballen går. */
export function AngleMap({ angle }: { angle: Angle }) {
  const phone = { forfra: [60, 82, -90], langs: [14, 40, 0], mot: [106, 40, 180] }[angle] as [number, number, number];
  return (
    <svg viewBox="0 0 120 96" aria-hidden className="h-[96px] w-full">
      <path d="M50 40 H100" className="stroke-white/45" strokeWidth="2" strokeDasharray="4 5" />
      {angle !== "mot" && <path d="M96 35 L102 40 L96 45" fill="none" className="stroke-white/45" strokeWidth="2" />}
      <g transform={`translate(${phone[0]} ${phone[1]}) rotate(${phone[2]})`}>
        <path d="M4 0 L34 -15 V15 Z" className="fill-sg-signal/25" />
        <rect x="-4" y="-9" width="8" height="18" rx="2.5" className="fill-sg-signal" />
      </g>
      <ellipse cx="58" cy="20" rx="13" ry="7" className="fill-white/80" />
      <circle cx="58" cy="21" r="5.5" className="fill-white stroke-bg" strokeWidth="1.5" />
      <path d="M58 27 L58 37" className="stroke-white/80" strokeWidth="2" />
      <circle cx="59" cy="40" r="3" className="fill-white" />
    </svg>
  );
}

export function StillImage({ still, focus, className = "" }: { still: Still; focus?: Focus | null; className?: string }) {
  const s = useT().live.aiTrainer;
  const at = focus ? still.focus[focus] : null;
  const inside = at && at.x > 0 && at.x < 1 && at.y > 0 && at.y < 1;
  return (
    <span className={`relative block ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/jpeg;base64,${still.jpeg}`} alt={fmt(s.stillAlt, { phase: s.phases[still.phase], angle: s.angles[still.angle].name })} className="block h-full w-full" />
      {inside && <span aria-hidden className="absolute aspect-square w-[30%] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-sg-signal shadow-[0_0_0_2px_rgba(0,0,0,0.45)]" style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }} />}
    </span>
  );
}

/** Bildene på rad, som sendes eller er tatt ut av filmen. */
export function StillStrip({ stills }: { stills: Still[] }) {
  const s = useT().live.aiTrainer;
  return (
    <ul className="-mx-4 my-0 flex list-none snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" tabIndex={0} aria-label={s.stills}>
      {stills.map((x, i) => (
        <li key={i} className="flex-none snap-start">
          <span className="block h-[190px] overflow-hidden rounded-[14px] bg-black [&_img]:h-[190px] [&_img]:w-auto"><StillImage still={x} /></span>
          <span className="mt-1 block text-[12px] text-muted">{s.phases[x.phase]}</span>
        </li>
      ))}
    </ul>
  );
}

/** Valg man kan trykke på. Flere kan være valgt når `multi`. */
export function Choices<T extends string>({ label, options, names, value, onChange, multi = false }: { label: string; options: readonly T[]; names: Record<T, string>; value: T[]; onChange: (v: T[]) => void; multi?: boolean }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="p-0 pb-2 text-[17px] font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button key={o} type="button" aria-pressed={on} onClick={() => onChange(multi ? (on ? value.filter((v) => v !== o) : [...value, o]) : [o])} className={`min-h-11 rounded-full px-4 text-[14px] font-semibold ${on ? "bg-sg-signal text-sg-green-deep" : "glass"}`}>
              {names[o]}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function StepTitle({ step, title, children }: { step?: number; title: string; children?: ReactNode }) {
  const s = useT().live.aiTrainer;
  return (
    <div className="flex flex-col gap-1">
      {step && <span className="text-[13px] font-semibold text-sg-signal-soft tabular">{fmt(s.step, { n: step, total: 3 })}</span>}
      <h2 className="m-0 text-[24px] leading-tight font-semibold">{title}</h2>
      {children && <p className="m-0 text-[14px] text-muted">{children}</p>}
    </div>
  );
}
