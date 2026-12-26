"use client";
import { useEffect, useRef, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { PillButton } from "@/components/ui/PillButton";
import { ClipFailed, OpenClip, type ClipProblem } from "@/lib/aitrainer/clip";
import { bestAngles, CLIPS_MAX, type Angle, type Clip, type Shot } from "@/lib/domain/aiTrainer";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { AngleMap, StepTitle, StillStrip } from "./parts";

/** Film fra vinklene man vil. Svingen finnes på telefonen, og bare bildene tas vare på. */
export function FilmStep({ shot, clips, onClips, onNext }: { shot: Shot; clips: Clip[]; onClips: (c: Clip[]) => void; onNext: () => void }) {
  const s = useT().live.aiTrainer;
  const [busy, setBusy] = useState<{ angle: Angle; part: number } | null>(null);
  const [problem, setProblem] = useState<{ angle: Angle; reason: ClipProblem } | null>(null);
  // Klippet som er åpent, så man kan velge en annen sving i det.
  const open = useRef<{ clip: OpenClip; id: string; angle: Angle } | null>(null);
  const [choice, setChoice] = useState<{ angle: Angle; count: number; which: number } | null>(null);
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current++;
      open.current?.clip.close();
      open.current = null;
    },
    [],
  );
  const angles = bestAngles(shot);

  async function read(angle: Angle, file: File | undefined) {
    if (!file) return;
    const id = ++run.current;
    open.current?.clip.close();
    open.current = null;
    setChoice(null);
    setProblem(null);
    setBusy({ angle, part: 0 });
    try {
      const clip = await OpenClip.open(file, (part) => id === run.current && setBusy({ angle, part }), () => id !== run.current);
      if (id !== run.current) return clip.close();
      open.current = { clip, id: crypto.randomUUID(), angle };
      await take(clip.main);
      setChoice({ angle, count: clip.swings.length, which: clip.main });
    } catch (e) {
      if (id === run.current) setProblem({ angle, reason: e instanceof ClipFailed ? e.reason : "unreadable" });
    } finally {
      if (id === run.current) setBusy(null);
    }
  }
  async function take(which: number) {
    const o = open.current!;
    const next = await o.clip.stills(o.id, o.angle, shot, which);
    onClips([...clips.filter((c) => c.angle !== o.angle), next]);
  }

  return (
    <>
      <StepTitle step={1} title={s.filmTitle}>{s.filmText}</StepTitle>
      <GlassCard className="p-4">
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
          {s.filmTips.map((t) => <li key={t} className="flex gap-2"><span aria-hidden className="text-sg-signal">●</span>{t}</li>)}
        </ul>
      </GlassCard>
      {angles.map((a, n) => {
        const clip = clips.find((c) => c.angle === a);
        const working = busy?.angle === a;
        const full = !clip && clips.length >= CLIPS_MAX;
        return (
          <GlassCard key={a} as="section" className="flex flex-col gap-3 p-4">
            <div className="flex items-center gap-4">
              <span className="w-[120px] flex-none rounded-[14px] bg-black/25"><AngleMap angle={a} /></span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <b className="text-[17px] font-semibold">{s.angles[a].name}</b>
                <span className="text-[13px] text-muted">{s.angles[a].how}</span>
                {n === 0 && !clip && <span className="text-[13px] font-semibold text-sg-signal-soft">{s.startHere}</span>}
              </span>
            </div>
            {working ? (
              <div role="status" className="flex flex-col gap-2">
                <span className="text-[14px]">{s.finding}</span>
                <span className="block h-2 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-sg-signal transition-[width]" style={{ width: `${Math.round(busy.part * 100)}%` }} /></span>
              </div>
            ) : (
              <>
                {clip && <StillStrip stills={clip.stills} />}
                {clip && choice?.angle === a && choice.count > 1 && (
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    <span className="text-muted">{fmt(s.whichSwing, { n: choice.count })}</span>
                    {Array.from({ length: choice.count }, (_, i) => (
                      <button key={i} type="button" aria-pressed={choice.which === i} className="glass h-11 min-w-11 rounded-full font-semibold aria-pressed:bg-white aria-pressed:text-on-white" onClick={() => {
                        setChoice({ ...choice, which: i });
                        take(i).catch(() => setProblem({ angle: a, reason: "nobody" }));
                      }}>{i + 1}</button>
                    ))}
                  </div>
                )}
                {problem?.angle === a && <p role="alert" className="m-0 text-[14px] text-warn">{s.problems[problem.reason]}</p>}
                {!full && (
                  <div className="flex gap-2">
                    <Pick label={clip ? s.filmAgain : s.film} main={!clip} camera disabled={busy !== null} onFile={(f) => read(a, f)} />
                    <Pick label={s.pick} disabled={busy !== null} onFile={(f) => read(a, f)} />
                  </div>
                )}
              </>
            )}
          </GlassCard>
        );
      })}
      <p className="m-0 text-[13px] text-muted">{s.filmPrivacy}</p>
      <PillButton variant="green" size="lg" disabled={!clips.length || busy !== null} onClick={onNext}>{s.next}</PillButton>
    </>
  );
}

/** Kameraet på telefonen, eller en video man har fra før. */
function Pick({ label, camera = false, main = false, disabled, onFile }: { label: string; camera?: boolean; main?: boolean; disabled: boolean; onFile: (f: File | undefined) => void }) {
  return (
    <label className={`relative flex min-h-11 flex-1 items-center justify-center rounded-full px-3 text-center text-[15px] font-bold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-white ${main ? "bg-sg-signal text-sg-green-deep" : "glass"} ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      {label}
      <input type="file" accept="video/*" {...(camera ? { capture: "environment" as const } : {})} disabled={disabled} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => {
        onFile(e.target.files?.[0]);
        e.target.value = "";
      }} />
    </label>
  );
}
