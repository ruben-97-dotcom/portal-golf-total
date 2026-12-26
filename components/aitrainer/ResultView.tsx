"use client";
import { useState } from "react";
import { CoachSession } from "@/components/training/CoachSession";
import { ExerciseStage } from "@/components/training/ExerciseStage";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import type { Still, Tip } from "@/lib/domain/aiTrainer";
import { LIMITS } from "@/lib/domain/coach";
import type { Exercise } from "@/lib/domain/training";
import type { SavedAnalysis } from "@/lib/hooks/useAiHistory";
import { useT } from "@/lib/i18n/useT";
import { StillImage } from "./parts";

const exercise = (t: Tip, i: number): Exercise => ({ id: `ai-${i}`, studentId: "", pro: "", title: t.drill || t.title, text: t.steps.join("\n"), amount: t.amount, message: "", video: null, movement: t.movement, goal: LIMITS.goal, timesTrained: 0, doneToday: false });

/** Rådene. `stills` er bildene fra denne gangen, og finnes ikke når man åpner et gammelt svar. */
export function ResultView({ saved, stills }: { saved: SavedAnalysis; stills: Still[] }) {
  const club = useClub();
  const s = useT().live.aiTrainer;
  const r = saved.result;
  const [train, setTrain] = useState<Exercise | null>(null);
  return (
    <>
      <p className="m-0 text-[21px] leading-snug font-semibold">{r.summary}</p>
      {r.sure === "lav" && <p className="glass m-0 rounded-[18px] px-4 py-3 text-[14px] text-warn">{s.unsure}</p>}
      {r.good.length > 0 && (
        <GlassCard className="flex flex-col gap-2 p-4">
          <h2 className="m-0 text-[17px] font-semibold">{s.good}</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[15px]">
            {r.good.map((g) => <li key={g} className="flex gap-2.5"><IconCheck size={18} strokeWidth={2.6} className="mt-0.5 flex-none text-sg-signal" />{g}</li>)}
          </ul>
        </GlassCard>
      )}
      {r.tips.map((t, i) => {
        const still = t.still === null ? undefined : stills[t.still];
        return (
          <GlassCard key={i} as="article" className="flex flex-col gap-3 overflow-hidden p-4">
            <span className="flex items-center gap-3">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-sg-signal text-[17px] font-bold text-sg-green-deep tabular">{i + 1}</span>
              <h2 className="m-0 text-[22px] leading-tight font-semibold">{t.title}</h2>
            </span>
            {still && <span className="self-center overflow-hidden rounded-[16px] [&_img]:max-h-[380px] [&_img]:w-auto"><StillImage still={still} focus={t.focus} /></span>}
            <Part label={s.sees} text={t.sees} />
            <Part label={s.does} text={t.does} strong />
            {(t.drill || t.steps.length > 0) && (
              <div className="flex flex-col gap-2 border-t border-divider pt-3">
                <span className="flex items-baseline justify-between gap-3"><b className="text-[17px] font-semibold">{t.drill}</b><span className="flex-none text-[13px] text-muted">{t.amount}</span></span>
                {t.movement && <ExerciseStage movement={t.movement} card className="-mx-4 h-[330px]" />}
                <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-[15px]">
                  {t.steps.map((x, n) => <li key={n} className="flex gap-2.5"><b className="w-4 flex-none text-sg-signal-soft tabular">{n + 1}</b>{x}</li>)}
                </ol>
                {t.movement && <PillButton variant="green" className="mt-1" onClick={() => setTrain(exercise(t, i))}>{s.withCamera}</PillButton>}
              </div>
            )}
          </GlassCard>
        );
      })}
      {r.nextFilm && <GlassCard className="flex flex-col gap-1 p-4 text-[14px]"><b className="text-[15px] font-semibold">{s.nextFilm}</b><span className="text-muted">{r.nextFilm}</span></GlassCard>}
      <GlassCard className="flex flex-col items-start gap-3 p-4 text-[14px]">
        <span className="text-muted">{s.disclaimer}</span>
        {club.features.modules.protime && <PillLink href={`/${club.slug}/book/protime`} variant="glass">{s.bookPro}</PillLink>}
      </GlassCard>
      {train && <CoachSession list={[train]} onClose={() => setTrain(null)} />}
    </>
  );
}
const Part = ({ label, text, strong = false }: { label: string; text: string; strong?: boolean }) =>
  text ? <div><h3 className="m-0 text-[13px] font-semibold text-sg-signal-soft">{label}</h3><p className={`m-0 text-[15px] ${strong ? "font-semibold" : ""}`}>{text}</p></div> : null;
