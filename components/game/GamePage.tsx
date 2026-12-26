"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { IconCart, IconChevronLeft, IconFlag } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { CALM, conditionsNow, type Conditions } from "@/lib/domain/course/conditions";
import type { Course } from "@/lib/domain/course/course";
import { totalScore, type SavedRound, type Scores } from "@/lib/domain/course/round";
import { gameBag } from "@/lib/domain/course/shot";
import { loadCourse } from "@/lib/game/load";
import { readRound, saveRound } from "@/lib/game/saved";
import { useWeather } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { useTrackman } from "@/lib/hooks/useTrackman";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { CartMode } from "./CartMode";
import { GameSetup } from "./GameSetup";
import { PlayMode } from "./PlayMode";
import { PANEL, useToPar } from "./parts";
import type { CourseScene } from "./scene";
import { WeatherSheet } from "./WeatherSheet";

export interface RoundSettings {
  tee: number;
  /** Varierer slagene, som i virkeligheten? */
  vary: boolean;
}
type Mode = { kind: "menu" } | { kind: "setup" } | { kind: "play"; hole: number } | { kind: "cart"; hole: number };
interface World {
  course: Course;
  scene: CourseScene;
}

/**
 * Banespillet: banen i 3D, spilt med egne lengder fra Meg → TrackMan i været som er nå, eller fri kjøring i golfbil.
 * 3D-biblioteket og banen hentes først her, så resten av appen ikke blir tyngre.
 */
export function GamePage() {
  const club = useClub();
  const t = useT().game;
  const id = club.course3d!;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<Mode>({ kind: "menu" });
  const [settings, setSettings] = useState<RoundSettings>({ tee: 1, vary: true });
  const [scores, setScores] = useState<Scores>({});
  const [saved, setSaved] = useState<SavedRound | null>(null);
  const [own, setOwn] = useState<Conditions | null>(null);
  const [sheet, setSheet] = useState(false);
  const live = useWeather(club.location);
  const trackman = useTrackman();
  const clubs = useMemo(() => gameBag(trackman?.bag ?? {}), [trackman]);
  const conditions = useMemo(() => own ?? (live ? conditionsNow(live) : CALM), [own, live]);
  const first = useRef(conditions);
  first.current = conditions;
  useStatusBar("--ck-bg", "light");

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let gone = false;
    let scene: CourseScene | null = null;
    let watch: ResizeObserver | null = null;
    setFailed(false);
    const visible = () => (document.hidden ? scene?.stop() : scene?.start());
    void (async () => {
      try {
        const [{ CourseScene }, { course, images }] = await Promise.all([import("./scene"), loadCourse(id)]);
        if (gone) return;
        scene = new CourseScene(el, course, images);
        const fit = () => scene?.resize(el.clientWidth || 1, el.clientHeight || 1);
        fit();
        watch = new ResizeObserver(fit);
        watch.observe(el);
        scene.setConditions(first.current);
        scene.setView({ kind: "tour" }, true);
        scene.start();
        document.addEventListener("visibilitychange", visible);
        setSaved(readRound(club.slug, course.head.holes.length, course.head.tees.length));
        setWorld({ course, scene });
      } catch (e) {
        console.error(e);
        if (!gone) setFailed(true);
      }
    })();
    return () => {
      gone = true;
      watch?.disconnect();
      document.removeEventListener("visibilitychange", visible);
      scene?.dispose();
      setWorld(null);
    };
  }, [id, club.slug, attempt]);

  useEffect(() => world?.scene.setConditions(conditions), [world, conditions]);

  const toMenu = useCallback(() => {
    if (!world) return;
    world.scene.setView({ kind: "tour" }, true);
    setSaved(readRound(club.slug, world.course.head.holes.length, world.course.head.tees.length));
    setMode({ kind: "menu" });
  }, [world, club.slug]);

  const store = useCallback(
    (next: Scores, hole: number, tee: number) => {
      setScores(next);
      saveRound(club.slug, Object.keys(next).length ? { tee, hole, scores: next } : null);
    },
    [club.slug],
  );

  const weather = () => setSheet(true);
  return (
    <div className="fixed inset-0 z-40 h-dvh touch-none overflow-hidden overscroll-none bg-bg text-text select-none">
      <canvas key={attempt} ref={canvas} aria-label={t.title} className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${world ? "opacity-100" : "opacity-0"}`} />
      {!world && <Loading failed={failed} back={`/${club.slug}/info`} retry={() => setAttempt((n) => n + 1)} />}
      {world && (mode.kind === "menu" || mode.kind === "setup") && (
        <>
          {mode.kind === "menu" && <Menu
            saved={saved}
            course={world.course}
            clubs={clubs}
            ownNumbers={Object.keys(trackman?.bag ?? {}).length > 0}
            onPlay={() => setMode({ kind: "setup" })}
            onDrive={() => setMode({ kind: "cart", hole: 1 })}
            onResume={(r) => {
              setSettings((s) => ({ ...s, tee: r.tee }));
              setScores(r.scores);
              setMode({ kind: "play", hole: r.hole });
            }}
          />}
          {mode.kind === "setup" && (
            <GameSetup
              course={world.course}
              settings={settings}
              onSettings={setSettings}
              onClose={() => setMode({ kind: "menu" })}
              onStart={(hole) => {
                store({}, hole, settings.tee);
                setMode({ kind: "play", hole });
              }}
            />
          )}
        </>
      )}
      {world && mode.kind === "play" && (
        <PlayMode
          key={mode.hole}
          {...world}
          id={id}
          hole={world.course.hole(mode.hole)}
          settings={settings}
          clubs={clubs}
          conditions={conditions}
          scores={scores}
          paused={sheet}
          onScores={(s, next) => store(s, next, settings.tee)}
          onHole={(hole) => {
            store(scores, hole, settings.tee);
            setMode({ kind: "play", hole });
          }}
          onExit={toMenu}
          onWeather={weather}
        />
      )}
      {world && mode.kind === "cart" && <CartMode key="cart" {...world} id={id} start={mode.hole} tee={settings.tee} conditions={conditions} onExit={toMenu} onWeather={weather} onPlay={(hole) => setMode({ kind: "play", hole })} />}
      {sheet && <WeatherSheet now={live} value={conditions} own={own !== null} clubs={clubs} onChange={setOwn} onClose={() => setSheet(false)} />}
    </div>
  );
}

function Loading({ failed, back, retry }: { failed: boolean; back: string; retry: () => void }) {
  const t = useT().game;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center" aria-live="polite">
      {failed ? (
        <>
          <p className="m-0 text-[21px] font-bold">{t.failed}</p>
          <p className="m-0 text-[15px] text-muted">{t.failedText}</p>
          <PillButton variant="green" onClick={retry}>{t.retry}</PillButton>
        </>
      ) : (
        <>
          <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-white/20 border-t-sg-signal" />
          <p className="m-0 text-[16px]">{t.loading}</p>
        </>
      )}
      <Link href={back} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-sg-signal-soft">{t.back}</Link>
    </div>
  );
}

function Menu({ saved, course, clubs, ownNumbers, onPlay, onDrive, onResume }: { saved: SavedRound | null; course: Course; clubs: ReturnType<typeof gameBag>; ownNumbers: boolean; onPlay: () => void; onDrive: () => void; onResume: (r: SavedRound) => void }) {
  const club = useClub();
  const t = useT().game;
  const toPar = useToPar();
  const carry = (k: string) => Math.round(clubs.find((c) => c.id === k)?.carry ?? 0);
  return (
    <div className="absolute inset-0 flex flex-col justify-between">
      <div className="flex items-center justify-between px-4 pb-16" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))", background: "linear-gradient(180deg, rgba(0,0,0,.45), transparent)" }}>
        <Link href={`/${club.slug}/info`} aria-label={t.back} className={`grid h-12 w-12 place-items-center rounded-full ${PANEL}`}>
          <IconChevronLeft size={20} strokeWidth={2.2} />
        </Link>
        <DemoBadge tone="onPhoto" />
      </div>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pt-24" style={{ paddingBottom: "calc(14px + env(safe-area-inset-bottom))", background: "linear-gradient(180deg, transparent, rgba(10,15,12,.82) 38%)" }}>
        <h1 className="photo-text m-0 text-[38px] leading-none font-bold headline">{t.title}</h1>
        {saved && (
          <Choice icon={IconFlag} title={t.resume} sub={fmt(t.resumeSub, { n: saved.hole, score: toPar(totalScore(course.head.holes, saved.scores).toPar) })} onClick={() => onResume(saved)} main />
        )}
        <Choice icon={IconFlag} title={t.play} sub={t.playSub} onClick={onPlay} main={!saved} />
        <Choice icon={IconCart} title={t.drive} sub={t.driveSub} onClick={onDrive} />
        <p className="m-0 flex items-center justify-between gap-3 px-1 text-[13px]">
          <span>{ownNumbers ? fmt(t.ownNumbers, { d: carry("D"), i: carry("7i") }) : t.noNumbers}</span>
          <Link href={`/${club.slug}/meg/trackman?fra=spill`} className="inline-flex min-h-11 flex-none items-center font-semibold text-sg-signal-soft">{ownNumbers ? t.changeNumbers : t.addNumbers}</Link>
        </p>
        <p className="m-0 px-1 text-[10px] leading-snug text-faint">{t.credit}</p>
      </div>
    </div>
  );
}

function Choice({ icon: Icon, title, sub, onClick, main = false }: { icon: typeof IconFlag; title: string; sub: string; onClick: () => void; main?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-[76px] w-full items-center gap-4 rounded-[24px] px-4 py-3 text-left transition active:scale-[0.98] ${main ? "bg-sg-signal text-sg-green-deep" : "glass text-white"}`}>
      <Icon size={28} strokeWidth={2} />
      <span className="flex min-w-0 flex-col">
        <b className="text-[19px] leading-tight font-bold">{title}</b>
        <span className="text-[13px] leading-snug">{sub}</span>
      </span>
    </button>
  );
}
