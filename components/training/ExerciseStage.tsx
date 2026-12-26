"use client";
import { useEffect, useRef, useState } from "react";
import type { MotionFrame, Movement } from "@/lib/domain/movement";
import { useT } from "@/lib/i18n/useT";
import type { Stage } from "./stage";

const PILL = "min-h-11 rounded-full px-4 text-[13px] font-semibold";
/** Ordet som vises stort oppå figuren mens den beveger seg: tellingen i tempo, sekundene i avslutningen. */
function bigWord(m: Movement, f: MotionFrame, one: string, two: string): string {
  if (m === "tempo") return f.cue === 0 && f.arms < -0.05 ? one : f.cue === 1 ? two : "";
  return m === "avslutning" && f.cue === 2 && f.hold > 0 ? String(Math.ceil(f.hold)) : "";
}

/**
 * Øvelsen i 3D. `card` er bare figuren og rådet som gjelder nå (i lista). Ellers er det knapper for riktig og feil,
 * vinkel, fart og pause, og man kan snu figuren med fingeren.
 */
export function ExerciseStage({ movement, card = false, wrong: showWrong = false, className = "" }: { movement: Movement; card?: boolean; wrong?: boolean; className?: string }) {
  const { training } = useT().live;
  const s = training.stage;
  const move = training.moves[movement];
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const drag = useRef<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [wrong, setWrong] = useState(showWrong);
  const [side, setSide] = useState(false);
  const [slow, setSlow] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const [cue, setCue] = useState(0);
  const [word, setWord] = useState("");

  // Bare det som er på skjermen får en 3D-flate: telefonen har plass til få av dem.
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setVisible(e!.isIntersecting), { rootMargin: "80px" });
    seen.observe(box.current!);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
    return () => seen.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let live = true;
    import("./stage").then(
      ({ Stage }) => {
        if (!live) return;
        try {
          stage.current = new Stage(canvas.current!, movement, (f) => {
            setCue(f.cue);
            setWord(bigWord(movement, f, s.one, s.two));
          });
          setState("ready");
        } catch {
          setState("failed");
        }
      },
      () => live && setState("failed"),
    );
    return () => {
      live = false;
      stage.current?.dispose();
      stage.current = null;
      setState("loading");
    };
  }, [visible, movement, s]);
  useEffect(() => {
    if (state === "ready") stage.current?.setWrong(wrong);
  }, [state, wrong]);
  useEffect(() => {
    if (state === "ready") stage.current?.setView(side ? "side" : "front");
  }, [state, side]);
  useEffect(() => {
    if (state !== "ready" || !stage.current) return;
    stage.current.slow = slow;
    stage.current.run(playing);
  }, [state, slow, playing]);

  return (
    <div className={`flex flex-col ${className}`}>
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden bg-[radial-gradient(circle_at_50%_35%,var(--coach-glow),var(--ck-bg)_78%)]">
        {/* En ny flate hver gang den kommer på skjermen: den gamle er gitt tilbake til telefonen. */}
        <canvas
          key={String(visible)}
          ref={canvas}
          role="img"
          aria-label={`${s.label}: ${move.cues.join(". ")}`}
          className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${state === "ready" ? "opacity-100" : "opacity-0"} ${card ? "" : "cursor-grab touch-pan-y"}`}
          onPointerDown={card ? undefined : (e) => {
            drag.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={card ? undefined : (e) => {
            if (drag.current === null) return;
            stage.current?.turn((e.clientX - drag.current) * 0.008);
            drag.current = e.clientX;
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        {state === "failed" && <p className="absolute inset-0 m-0 grid place-items-center p-6 text-center text-[14px] text-muted">{s.failed}</p>}
        <span aria-hidden className={`absolute right-4 bottom-3 font-bold tabular ${card ? "text-[44px]" : "text-[64px]"} leading-none ${wrong ? "text-coach-bad" : "text-sg-signal-soft"}`}>{word}</span>
        {!card && (
          <div className="absolute top-3 left-3 flex rounded-full bg-black/55 p-1" role="group">
            {[false, true].map((w) => (
              <button key={String(w)} type="button" aria-pressed={wrong === w} onClick={() => setWrong(w)} className={`${PILL} aria-pressed:bg-white aria-pressed:text-on-white`}>{w ? s.wrong : s.right}</button>
            ))}
          </div>
        )}
      </div>
      {!card && (
        <div className="flex gap-2 pt-3">
          <button type="button" className={`${PILL} glass flex-1`} onClick={() => setPlaying(!playing)}>{playing ? s.pause : s.play}</button>
          <button type="button" aria-pressed={slow} className={`${PILL} glass flex-1 aria-pressed:bg-white aria-pressed:text-on-white`} onClick={() => setSlow(!slow)}>{s.slow}</button>
          <button type="button" className={`${PILL} glass flex-1 whitespace-nowrap`} onClick={() => setSide(!side)}>{side ? s.front : s.side}</button>
        </div>
      )}
      <ol className={`m-0 flex list-none p-0 ${card ? "gap-1.5 px-4 pt-3" : "flex-col gap-1.5 pt-3"}`}>
        {card ? (
          <li className="min-h-[44px] text-[15px] leading-snug font-semibold text-sg-signal-soft">{move.cues[cue]}</li>
        ) : wrong ? (
          <li className="glass flex min-h-12 items-center rounded-[16px] px-4 text-[16px] font-semibold text-coach-bad">{move.wrong}</li>
        ) : (
          move.cues.map((c, i) => (
            <li key={c} className={`flex min-h-12 items-center gap-3 rounded-[16px] px-4 text-[16px] transition-colors ${i === cue ? "bg-sg-signal font-semibold text-sg-green-deep" : "glass"}`}>
              <b className="tabular">{i + 1}</b> {c}
            </li>
          ))
        )}
      </ol>
    </div>
  );
}
