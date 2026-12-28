"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { Segmented } from "@/components/club/BookingParts";
import { PillButton } from "@/components/ui/PillButton";
import { assetUrl } from "@/lib/assetUrl";
import { FIGURES } from "@/lib/domain/course/figure";
import type { Course } from "@/lib/domain/course/course";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import type { RoundSettings } from "./GamePage";
import { teeCss } from "./palette";
import { HolePicker, Sheet } from "./parts";

/** Før runden: spilleren, utslagssted, første hull, og om slagene skal variere. */
export function GameSetup({ course, settings, onSettings, onStart, onClose }: { course: Course; settings: RoundSettings; onSettings: (s: RoundSettings) => void; onStart: (hole: number) => void; onClose: () => void }) {
  const t = useT().game;
  const [hole, setHole] = useState(1);
  const { holes, tees } = course.head;
  return (
    <Sheet title={t.setup} onClose={onClose} footer={<PillButton variant="green" size="lg" onClick={() => onStart(hole)}>{fmt(t.start, { n: hole })}</PillButton>}>
      <section>
        <p className="m-0 mb-1.5 text-[13px] text-muted">{t.figure}</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t.figure}>
          {FIGURES.map((id) => {
            const on = id === settings.figure;
            return (
              <button key={id} type="button" role="radio" aria-checked={on} onClick={() => onSettings({ ...settings, figure: id })} className={`flex flex-col items-center overflow-hidden rounded-[18px] pt-2 transition active:scale-[0.97] ${on ? "bg-white text-on-white" : "bg-glass"}`}>
                <img src={assetUrl(`/bane3d/spiller/${id}.webp`)} alt="" width={300} height={360} className="h-[124px] w-full object-contain object-bottom" />
                <span className="pt-1 pb-2 text-[15px] font-semibold">{t.figures[id]}</span>
              </button>
            );
          })}
        </div>
      </section>
      <section>
        <p className="m-0 mb-1.5 text-[13px] text-muted">{t.from}</p>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t.from}>
          {tees.map((name, i) => {
            const on = i === settings.tee;
            return (
              <button key={name} type="button" role="radio" aria-checked={on} onClick={() => onSettings({ ...settings, tee: i })} className={`flex min-h-16 flex-col items-center justify-center rounded-[16px] ${on ? "bg-white text-on-white" : "bg-glass"}`}>
                <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <i className="h-3 w-3 rounded-full border border-black/30" style={{ background: teeCss(i) }} />
                  {fmt(t.tee, { n: name })}
                </span>
                <span className={`text-[12px] tabular ${on ? "text-on-white-muted" : "text-muted"}`}>{fmt(t.teeMeters, { n: holes.reduce((s, h) => s + (h.length[i] ?? 0), 0) })}</span>
              </button>
            );
          })}
        </div>
      </section>
      <section>
        <p className="m-0 mb-1.5 text-[13px] text-muted">{t.variation}</p>
        <Segmented label={t.variation} options={[{ title: t.real, sub: t.realSub }, { title: t.perfect, sub: t.perfectSub }]} value={settings.vary ? 0 : 1} onChange={(i) => onSettings({ ...settings, vary: i === 0 })} />
      </section>
      <section>
        <p className="m-0 mb-1.5 text-[13px] text-muted">{t.startHole}</p>
        <HolePicker holes={holes} value={hole} onPick={setHole} />
      </section>
    </Sheet>
  );
}
