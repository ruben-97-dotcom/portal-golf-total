"use client";
import { PillButton } from "@/components/ui/PillButton";
import { HANDS, LEVELS, QUESTIONS, TEXT_MAX, type Answers, type Shot } from "@/lib/domain/aiTrainer";
import { useT } from "@/lib/i18n/useT";
import { Choices, StepTitle } from "./parts";

export function QuestionsStep({ shot, value: a, onChange, onNext }: { shot: Shot; value: Answers; onChange: (a: Answers) => void; onNext: () => void }) {
  const s = useT().live.aiTrainer;
  const q = QUESTIONS[shot];
  return (
    <>
      <StepTitle step={2} title={s.askTitle}>{s.askText}</StepTitle>
      <Choices label={s.hand} options={HANDS} names={s.hands} value={[a.hand]} onChange={([hand]) => onChange({ ...a, hand: hand! })} />
      <Choices label={s.level} options={LEVELS} names={s.levels} value={a.level ? [a.level] : []} onChange={([level]) => onChange({ ...a, level: level! })} />
      <Choices label={s.goal} multi options={q.goals} names={s.goals} value={a.goals} onChange={(goals) => onChange({ ...a, goals })} />
      <Choices label={s.problem} multi options={q.problems} names={s.problemNames} value={a.problems} onChange={(problems) => onChange({ ...a, problems })} />
      <label className="flex flex-col gap-2 text-[17px] font-semibold">
        {s.more}
        <textarea value={a.text} maxLength={TEXT_MAX} rows={3} placeholder={s.moreHint} onChange={(e) => onChange({ ...a, text: e.target.value })} className="rounded-[14px] border border-white/16 bg-white/10 px-3.5 py-3 text-[16px] font-normal text-white outline-none placeholder:text-muted focus:border-sg-signal" />
      </label>
      <p className="m-0 text-[13px] text-muted">{s.moreNote}</p>
      <PillButton variant="green" size="lg" onClick={onNext}>{s.next}</PillButton>
    </>
  );
}
