"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconBell, IconCheck, IconPin, IconScreen } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { createPoseReader, type PoseReader } from "@/lib/coach/pose";
import { Voice } from "@/lib/coach/voice";
import { addTry, judge, mainFault, NO_SCORE, placement, SwingWatcher, toBody, type Fault, type Landmark, type Placement, type Score, type Verdict } from "@/lib/domain/coach";
import type { Movement } from "@/lib/domain/movement";
import type { Exercise } from "@/lib/domain/training";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { ExerciseStage } from "./ExerciseStage";

type CoachExercise = Exercise & { movement: Movement };
type Phase = "setup" | "loading" | "intro" | "work" | "tip" | "passed" | "finished" | "blocked" | "failed";
const STEP_ICONS = [IconScreen, IconBell, IconPin];
/** Strekene mellom leddene som tegnes over kamerabildet. */
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]] as const;
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function drawBody(canvas: HTMLCanvasElement, video: HTMLVideoElement, p: Landmark[] | undefined, headLine: number | null, colour: string) {
  if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
  if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
  const g = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  if (!p) return;
  g.lineCap = "round";
  g.strokeStyle = g.fillStyle = css(colour);
  g.lineWidth = Math.max(w, h) / 140;
  const ok = (i: number) => (p[i]?.visibility ?? 1) > 0.4;
  g.beginPath();
  for (const [a, b] of BONES) {
    if (!ok(a) || !ok(b)) continue;
    g.moveTo(p[a]!.x * w, p[a]!.y * h);
    g.lineTo(p[b]!.x * w, p[b]!.y * h);
  }
  g.stroke();
  if (headLine === null) return;
  // Høyden hodet hadde ved ballen.
  g.lineWidth /= 2;
  g.setLineDash([w / 40, w / 60]);
  g.beginPath();
  g.moveTo(0, headLine * h);
  g.lineTo(w, headLine * h);
  g.stroke();
  g.setLineDash([]);
}

/**
 * Treningen med telefonen på et stativ: viser øvelsen i 3D, ser svingene gjennom kameraet, sier fra i headsettet og går
 * videre når det er nok gode. Bildet blir på telefonen (coachPrivacy.test.ts).
 */
export function CoachSession({ list, onClose }: { list: Exercise[]; onClose: () => void }) {
  const club = useClub();
  const { training } = useT().live;
  const s = training.coach;
  const items = list.filter((e): e is CoachExercise => e.movement !== null);
  const [phase, setPhase] = useState<Phase>("setup");
  const [i, setI] = useState(0);
  const [scores, setScores] = useState<Record<number, Score>>({});
  const [message, setMessage] = useState("");
  const [last, setLast] = useState<Verdict | null>(null);
  const [fault, setFault] = useState<Fault | null>(null);
  const [muted, setMuted] = useState(false);
  const [front, setFront] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const voice = useRef<Voice | null>(null);
  const reader = useRef<PoseReader | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const awake = useRef<{ release(): Promise<void> } | null>(null);
  const closed = useRef(false);
  const e = items[i];
  const score = scores[i] ?? NO_SCORE;

  const say = useCallback((text: string) => {
    setMessage(text);
    return voice.current!.say(text);
  }, []);
  const stopCamera = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  useEffect(() => {
    closed.current = false;
    voice.current = new Voice();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      closed.current = true;
      document.body.style.overflow = before;
      voice.current?.close();
      reader.current?.close();
      reader.current = null;
      stopCamera();
      void awake.current?.release();
    };
  }, [stopCamera]);
  useEffect(() => heading.current?.focus({ preventScroll: true }), [phase, i]);
  useEffect(() => {
    if (voice.current) voice.current.muted = muted;
    if (muted) voice.current?.quiet();
  }, [muted]);

  const openCamera = useCallback(async (user: boolean) => {
    stopCamera();
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: user ? "user" : "environment", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } }, audio: false });
    if (closed.current) return void s.getTracks().forEach((t) => t.stop());
    stream.current = s;
    if (video.current) {
      video.current.srcObject = s;
      await video.current.play().catch(() => {});
    }
  }, [stopCamera]);

  async function start() {
    voice.current!.unlock();
    setPhase("loading");
    try {
      await openCamera(front);
    } catch {
      if (!closed.current) setPhase("blocked");
      return;
    }
    try {
      reader.current ??= await createPoseReader();
    } catch {
      stopCamera();
      if (!closed.current) setPhase("failed");
      return;
    }
    if (closed.current) return reader.current.close();
    // Telefonen skal ikke gå i dvale på stativet.
    awake.current = await navigator.wakeLock?.request("screen").catch(() => null) ?? null;
    setPhase("intro");
  }
  function flip() {
    setFront(!front);
    openCamera(!front).catch(() => setPhase("blocked"));
  }

  // Det som sies mellom svingene. Treneren venter til den er ferdig med å snakke.
  useEffect(() => {
    if (!e || !["intro", "tip", "passed", "finished"].includes(phase)) return;
    let live = true;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const tip = s.tips[e.movement];
    void (async () => {
      if (phase === "intro") {
        await Promise.all([say(`${fmt(s.intro, { title: e.title, tip })} ${fmt(s.goal, { n: e.goal })}`), wait(6000)]);
        if (live) setPhase("work");
      } else if (phase === "tip") {
        await Promise.all([say(fmt(s.again, { tip })), wait(5000)]);
        if (live) setPhase("work");
      } else if (phase === "passed") {
        voice.current!.chime("done");
        await wait(700);
        if (!live) return;
        await Promise.all([say(i < items.length - 1 ? `${s.passed} ${s.next}` : s.passed), wait(2500)]);
        if (live) next();
      } else {
        stopCamera();
        await say(s.finishedSay);
      }
    })();
    return () => {
      live = false;
    };
    // `next` og lista endrer seg ikke mens treningen pågår.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, i]);

  function next() {
    setLast(null);
    setMessage("");
    if (i < items.length - 1) {
      setI(i + 1);
      setPhase("intro");
    } else setPhase("finished");
  }
  function passed(exercise: Exercise) {
    // Bare at øvelsen er gjort. Det kameraet målte, blir her. En øvelse fra AI-treneren har ingen pro å si fra til.
    if (exercise.studentId) getServices().portal.trained(club.syntriq!.slug, exercise).catch(() => {});
    setPhase("passed");
  }

  // Kameraet: ett bilde om gangen, så lenge man trener.
  useEffect(() => {
    if (phase !== "work" || !e) return;
    const watcher = new SwingWatcher(e.movement);
    const head = e.movement === "hoyde" || e.movement === "putt";
    let live = true;
    let frame = 0;
    let now = score;
    let row = 0;
    let line: number | null = null;
    let place: Placement = "ok";
    let placeFrom = 0;
    let told = 0;
    let greeted = false;
    let seen = -1;
    setMessage(s.still);
    const loop = () => {
      if (!live) return;
      frame = requestAnimationFrame(loop);
      const v = video.current;
      if (!v || !reader.current || v.readyState < 2 || v.currentTime === seen) return;
      seen = v.currentTime;
      const t = performance.now();
      const p = reader.current.read(v, t);
      const where = placement(p);
      if (overlay.current) drawBody(overlay.current, v, p, head ? line : null, where === "ok" ? "--sg-signal" : "--ck-warn");
      if (where !== place) {
        place = where;
        placeFrom = t;
      }
      if (where !== "ok") {
        // Et øyeblikk uten treff er vanlig midt i svingen. Først når det varer, hjelper vi med plasseringen.
        if (t - placeFrom > 1500 && t - told > 7000) {
          told = t;
          void say(s.place[where]);
        }
        return;
      }
      const body = toBody(p!, v.videoWidth / v.videoHeight, t);
      const event = body && watcher.see(body);
      if (!event) return;
      if (event.type === "ready") {
        line = (p![7]!.y + p![8]!.y) / 2;
        voice.current!.chime("ready");
        if (!greeted) void say(s.ready);
        else setMessage(s.ready);
        greeted = true;
        return;
      }
      line = null;
      const verdict = judge(e.movement, event.swing);
      now = addTry(now, verdict);
      setScores((all) => ({ ...all, [i]: now }));
      setLast(verdict);
      if (verdict === "good") {
        row = 0;
        if (now.good >= e.goal) return passed(e);
        voice.current!.chime("good");
        const praise = s.good[e.movement];
        const left = e.goal - now.good;
        void say(`${praise[now.good % praise.length]} ${left === 1 ? s.leftOne : fmt(s.left, { n: left })}`);
      } else {
        voice.current!.chime("again");
        if (++row >= 3) {
          setFault(verdict);
          return setPhase("tip");
        }
        void say(s.fault[verdict]);
      }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
    // Stillingen leses når øvelsen starter eller fortsetter, og telles videre her.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, i]);

  const onCamera = phase === "work" || phase === "passed";
  const skipped = list.length - items.length;
  return (
    <div role="dialog" aria-modal aria-label={s.title} onKeyDown={(k) => k.key === "Escape" && onClose()} className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-bg" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      {/* Kameraet er på hele tiden, men vises bare når man svinger. */}
      <div className={`absolute inset-0 overflow-hidden ${onCamera ? "" : "invisible"}`} aria-hidden>
        <video ref={video} muted playsInline autoPlay className={`absolute inset-0 h-full w-full object-cover ${front ? "-scale-x-100" : ""}`} />
        <canvas ref={overlay} className={`absolute inset-0 h-full w-full object-cover ${front ? "-scale-x-100" : ""}`} />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0.6),transparent_24%,transparent_52%,rgba(0,0,0,0.85))]" />
      </div>

      <div className="relative flex min-h-full flex-1 flex-col gap-4 px-4 pt-3 pb-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[14px] font-semibold tabular">{e && !["setup", "finished", "blocked", "failed"].includes(phase) ? fmt(s.step, { n: i + 1, total: items.length }) : ""}</span>
          <PillButton variant="glass" onClick={onClose}>{s.close}</PillButton>
        </div>

        {phase === "setup" && (
          <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-3">
            <h2 ref={heading} tabIndex={-1} className="m-0 text-[32px] leading-tight font-bold outline-none">{s.title}</h2>
            <p className="m-0 mb-1 text-[16px] text-muted">{s.lead}</p>
            {s.steps.map((step, n) => {
              const Icon = STEP_ICONS[n]!;
              return (
                <GlassCard key={step.title} className="flex items-start gap-3.5 p-4">
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-sg-signal text-sg-green-deep"><Icon size={22} /></span>
                  <span className="flex flex-col gap-0.5">
                    <b className="text-[16px] font-semibold">{step.title}</b>
                    <span className="text-[14px] text-muted">{step.text}</span>
                    {n === 1 && (
                      <PillButton size="sm" variant="glass" className="mt-2 min-h-11 self-start" onClick={() => {
                        voice.current!.unlock();
                        voice.current!.chime("good");
                        void voice.current!.say(s.testText);
                      }}>{s.test}</PillButton>
                    )}
                    {n === 1 && !Voice.speaks && <span className="mt-1 text-[13px] text-muted">{s.noVoice}</span>}
                  </span>
                </GlassCard>
              );
            })}
            {skipped > 0 && <p className="m-0 text-[13px] text-muted">{skipped === 1 ? s.skippedOne : fmt(s.skipped, { n: skipped })}</p>}
            <div className="mt-auto flex flex-col gap-2 pt-2">
              <PillButton variant="green" size="lg" onClick={() => void start()}>{s.start}</PillButton>
              <p className="m-0 text-center text-[13px] text-muted">{s.privacy} {s.estimate}</p>
            </div>
          </div>
        )}

        {phase === "loading" && <p role="status" className="m-auto text-[20px] font-semibold">{s.loading}</p>}

        {(phase === "blocked" || phase === "failed") && (
          <div className="m-auto flex max-w-[420px] flex-col items-center gap-4 text-center">
            <p role="alert" className="m-0 text-[17px]">{phase === "blocked" ? s.blocked : s.failed}</p>
            <PillButton onClick={() => void start()}>{s.retry}</PillButton>
          </div>
        )}

        {(phase === "intro" || phase === "tip") && e && (
          <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col gap-3">
            <h2 ref={heading} tabIndex={-1} className="m-0 text-[34px] leading-tight font-bold outline-none">{e.title}</h2>
            <p role="status" className="m-0 text-[20px] leading-snug font-semibold text-sg-signal-soft">{phase === "tip" && fault ? s.fault[fault] : s.tips[e.movement]}</p>
            <ExerciseStage key={phase} movement={e.movement} card className="-mx-4 min-h-[320px] flex-1" />
            <PillButton variant="glass" onClick={() => {
              voice.current!.quiet();
              setPhase("work");
            }}>{training.skip}</PillButton>
          </div>
        )}

        {onCamera && e && (
          <>
            <h2 ref={heading} tabIndex={-1} className="m-0 text-[24px] leading-tight font-bold outline-none">{e.title}</h2>
            <div className="mt-auto flex flex-col gap-3">
              <p role="status" className={`m-0 text-[32px] leading-tight font-bold ${last === "good" ? "text-sg-signal-soft" : last ? "text-warn" : ""}`}>{message}</p>
              <div className="flex items-end justify-between gap-4">
                <span className="flex items-baseline gap-2" aria-label={fmt(s.count, { n: score.good, total: e.goal })}>
                  <b key={score.good} className="text-[88px] leading-[0.85] font-bold tabular">{score.good}</b>
                  <span className="text-[26px] font-semibold text-muted tabular">/ {e.goal}</span>
                </span>
                <span aria-hidden className="flex flex-wrap justify-end gap-1.5">
                  {Array.from({ length: e.goal }, (_, n) => (
                    <span key={n} className={`h-4 w-4 rounded-full ${n < score.good ? "bg-sg-signal" : "bg-white/25"}`} />
                  ))}
                </span>
              </div>
              <div className="flex gap-2">
                <PillButton variant="glass" className="flex-1 !px-2" onClick={() => setMuted(!muted)}>{muted ? s.unmute : s.mute}</PillButton>
                <PillButton variant="glass" className="flex-1 !px-2" onClick={flip}>{s.flip}</PillButton>
                <PillButton variant="glass" className="flex-1 !px-2" onClick={next}>{s.skip}</PillButton>
              </div>
            </div>
          </>
        )}

        {phase === "finished" && (
          <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-3">
            <span className="mt-4 grid h-[72px] w-[72px] place-items-center self-center rounded-full bg-sg-signal text-sg-green-deep"><IconCheck size={36} strokeWidth={2.6} /></span>
            <h2 ref={heading} tabIndex={-1} className="m-0 mb-2 text-center text-[32px] font-bold outline-none">{s.finished}</h2>
            {items.map((x, n) => {
              const r = scores[n] ?? NO_SCORE;
              const most = mainFault(r);
              return (
                <GlassCard key={x.studentId + x.id} className="flex flex-col gap-2 p-4">
                  <span className="flex items-baseline justify-between gap-3">
                    <b className="text-[17px] font-semibold">{x.title}</b>
                    <span className="flex-none text-[14px] text-muted tabular">{r.tries ? fmt(s.result, { good: r.good, tries: r.tries }) : s.notTried}</span>
                  </span>
                  {r.tries > 0 && (
                    <>
                      <span aria-hidden className="h-2 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-sg-signal" style={{ width: `${(100 * r.good) / r.tries}%` }} /></span>
                      <span className="text-[14px] text-muted">{most ? fmt(s.most, { fault: s.faultShort[most] }) : s.all}</span>
                    </>
                  )}
                </GlassCard>
              );
            })}
            <p className="m-0 text-[13px] text-muted">{s.estimate}</p>
            <PillButton size="lg" className="mt-auto" onClick={onClose}>{s.close}</PillButton>
          </div>
        )}
      </div>
    </div>
  );
}
