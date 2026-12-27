"use client";
import { useEffect, useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { IconCheck } from "@/components/ui/icons";
import { LoadGate, useLoad } from "@/components/live/parts";
import { PillButton } from "@/components/ui/PillButton";
import type { Quiz, QuizResult } from "@/lib/domain/bonus";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { Overlay } from "./parts";

/** Quizen, ett spørsmål om gangen. Serveren retter, og fasiten kommer først når man har bestått. */
export function QuizOverlay({ id, onClose }: { id: string; onClose: () => void }) {
  const slug = useClub().syntriq!.slug;
  const t = useT();
  const [loaded, reload] = useLoad(id, () => getServices().bonus.quiz(slug, id));
  return (
    <Overlay label={loaded.state === "ready" ? loaded.data.name : t.live.bonus.title} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-[22px] leading-tight font-bold">{loaded.state === "ready" ? loaded.data.name : ""}</h2>
        <PillButton variant="glass" onClick={onClose}>{t.live.bonus.quiz.close}</PillButton>
      </div>
      <LoadGate of={loaded} retry={reload}>{(quiz) => <Questions id={id} quiz={quiz} onClose={onClose} />}</LoadGate>
    </Overlay>
  );
}

function Questions({ id, quiz, onClose }: { id: string; quiz: Quiz; onClose: () => void }) {
  const slug = useClub().syntriq!.slug;
  const t = useT();
  const s = t.live.bonus.quiz;
  const [answers, setAnswers] = useState<readonly number[]>([]);
  const [at, setAt] = useState(0);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), [at, result]);
  const total = quiz.questions.length;
  const last = at === total - 1;

  async function next() {
    if (!last) return setAt(at + 1);
    setBusy(true);
    setError(null);
    try {
      const r = await getServices().bonus.answer(slug, id, answers);
      if (r === "wait") setError(s.wait);
      else setResult(r);
    } catch {
      setError(t.live.offline);
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        <div className="flex flex-col items-center gap-2 pt-4 text-center">
          {result.passed && <span className="ck-pop grid h-[72px] w-[72px] place-items-center rounded-full bg-sg-signal text-sg-green-deep"><IconCheck size={36} strokeWidth={2.6} /></span>}
          <h3 ref={heading} tabIndex={-1} className="m-0 text-[30px] font-bold outline-none">{result.passed ? s.passed : s.failed}</h3>
          <p className="m-0 text-[15px] text-muted">{fmt(s.score, { right: result.right, total })} {!result.passed && fmt(s.retry, { need: result.need })}</p>
        </div>
        {result.key.map((k, i) => (
          <div key={i} className="glass flex flex-col gap-1 rounded-[18px] p-4">
            <b className="text-[15px] font-semibold">{quiz.questions[i]?.text}</b>
            <span className="text-[14px] text-sg-signal-soft">{fmt(s.right, { answer: quiz.questions[i]?.answers[k.right] ?? "" })}</span>
            {k.why && <span className="text-[14px] text-muted">{k.why}</span>}
          </div>
        ))}
        {result.passed ? (
          <PillButton variant="green" size="lg" onClick={onClose}>{s.close}</PillButton>
        ) : (
          <PillButton
            size="lg"
            className="self-center"
            onClick={() => {
              setAnswers([]);
              setAt(0);
              setResult(null);
            }}
          >
            {s.again}
          </PillButton>
        )}
      </div>
    );
  }
  const q = quiz.questions[at]!;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div aria-hidden className="flex gap-1.5">
        {quiz.questions.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < at ? "bg-sg-signal" : i === at ? "bg-white" : "bg-white/20"}`} />)}
      </div>
      <span className="text-[13px] text-muted">{fmt(s.question, { n: at + 1, total })} · {fmt(s.need, { need: quiz.need })}</span>
      <h3 ref={heading} tabIndex={-1} className="m-0 text-[24px] leading-tight font-semibold outline-none">{q.text}</h3>
      <div role="radiogroup" aria-label={q.text} className="flex flex-1 flex-col gap-2.5">
        {q.answers.map((a, i) => {
          const on = answers[at] === i;
          return (
            <button key={i} type="button" role="radio" aria-checked={on} onClick={() => setAnswers([...answers.slice(0, at), i])} className={`flex min-h-[58px] items-center rounded-[18px] px-4 py-3 text-left text-[16px] font-semibold ${on ? "bg-white text-on-white" : "glass"}`}>
              {a}
            </button>
          );
        })}
      </div>
      {error && <p role="alert" className="m-0 text-[14px]">{error}</p>}
      <PillButton variant="green" size="lg" disabled={answers[at] === undefined || busy} onClick={() => void next()}>{busy ? s.sending : last ? s.send : s.next}</PillButton>
    </div>
  );
}
