"use client";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { PillButton } from "@/components/ui/PillButton";
import { stillsToSend, type Clip, type Shot } from "@/lib/domain/aiTrainer";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { StepTitle, StillStrip } from "./parts";

/** Nøyaktig de bildene som sendes, og et eget ja før de sendes. */
export function ReviewStep({ shot, clips, error, onSend }: { shot: Shot; clips: Clip[]; error: string | null; onSend: () => void }) {
  const s = useT().live.aiTrainer;
  // Ved et nytt forsøk er det de samme bildene man alt har sagt ja til.
  const [agreed, setAgreed] = useState(error !== null);
  const stills = stillsToSend(shot, clips);
  return (
    <>
      {error && <p role="alert" className="m-0 rounded-[18px] border border-warn/55 bg-white/10 px-4 py-3 text-[14px]">{error}</p>}
      <StepTitle step={3} title={s.reviewTitle}>{fmt(s.reviewText, { n: stills.length })}</StepTitle>
      <StillStrip stills={stills} />
      <GlassCard className="flex flex-col gap-3 p-4 text-[14px]">
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {s.sendFacts.map((f) => <li key={f} className="flex gap-2"><span aria-hidden className="text-sg-signal">●</span>{f}</li>)}
        </ul>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-divider pt-3 text-[15px] font-semibold">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="h-6 w-6 flex-none accent-sg-signal" />
          {s.agree}
        </label>
      </GlassCard>
      <PillButton variant="green" size="lg" disabled={!agreed || stills.length < 3} onClick={onSend}>{error ? s.sendAgain : s.send}</PillButton>
    </>
  );
}
