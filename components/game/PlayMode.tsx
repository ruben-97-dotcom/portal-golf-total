"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconAbove, IconBulb, IconChevronDown, IconChevronLeft, IconChevronRight, IconDirection, IconFly, IconScoreCard } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { windFor, WIND_FROM_DEG, type Conditions } from "@/lib/domain/course/conditions";
import { aroundPin, distance, move, type Course, type CourseHole, type Point } from "@/lib/domain/course/course";
import { aimOffset, CHIP_FROM, greenGrid } from "@/lib/domain/course/green";
import { holeFacts, planHole, startingChip, startingPutt, suggest, type PlanStep } from "@/lib/domain/course/plan";
import { afterShot, MAX_STROKES, scoreName, startHole, totalScore, type Scores, type ShotEvent } from "@/lib/domain/course/round";
import { playPutt, playShot, PUTT_MAX, spreadFor, type ClubId, type GameClub, type ShotResult } from "@/lib/domain/course/shot";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import type { RoundSettings } from "./GamePage";
import { HoleMap } from "./HoleMap";
import { HolePicker, PANEL, RoundButton, ScoreCard, Sheet, SKY_ICON, Slider, ToolButton, useDrag, useToPar } from "./parts";
import type { CourseScene } from "./scene";
import { swingClub } from "./swing-data";
import { useCover } from "./useCover";

interface Aim {
  club: ClubId | "putter";
  dir: number;
  power: number;
  /** Hvor langt putten ruller på flatt. */
  roll: number;
}
type Open = "clubs" | "plan" | "card" | "holes" | null;
const PUTT_FROM = 22;
/** Forklaringen av rutenettet vises én gang. */
let toldGreen = false;
/** En ring på bakken: der man sikter, eller der chippen lander. */
const ring = (at: Point, r: number): Point[] => Array.from({ length: 24 }, (_, i) => move(at, (i / 24) * Math.PI * 2, r));

/** Spill ett hull: sikt, velg kølle, slå, og se hvor ballen havner. */
export function PlayMode({ course, scene, id, hole, settings, clubs, conditions, scores, paused, onScores, onHole, onExit, onWeather }: {
  course: Course;
  scene: CourseScene;
  id: string;
  hole: CourseHole;
  settings: RoundSettings;
  clubs: readonly GameClub[];
  conditions: Conditions;
  scores: Scores;
  paused: boolean;
  onScores: (s: Scores, nextHole: number) => void;
  onHole: (n: number) => void;
  onExit: () => void;
  onWeather: () => void;
}) {
  const t = useT();
  const s = t.game;
  const toPar = useToPar();
  const [state, setState] = useState(() => startHole(course, hole, settings.tee));
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"player" | "above" | "hole">("player");
  const [open, setOpen] = useState<Open>(null);
  const [note, setNote] = useState<string | null>(null);
  const [last, setLast] = useState<ShotEvent>(null);
  const label = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useCover(scene, bar, panel, [busy, view, open, paused, state.done].join());
  const { ball, pin } = state;
  const lie = course.surfaceAt(ball[0], ball[1]);
  const green = lie === "green";
  const left = distance(ball, pin);
  /** Nær greenen må spilleren selv lese helningen: farten er satt omtrent, og kurven vises ikke. */
  const near = green || left < CHIP_FROM;

  const best = useCallback((): Aim => {
    const c = conditionsRef.current;
    if (green) {
      const p = startingPutt(course, ball, pin);
      return { club: "putter", dir: p.dir, power: 1, roll: p.length };
    }
    if (left < CHIP_FROM) return { ...startingChip(course, hole, ball, pin, clubsRef.current, c), roll: startingPutt(course, ball, pin).length };
    const x = suggest(course, hole, ball, pin, clubsRef.current, c);
    return { club: x.club, dir: x.dir, power: x.power, roll: Math.min(left * 1.1, PUTT_MAX) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course, hole, ball, pin, green, left]);
  const conditionsRef = useRef(conditions);
  conditionsRef.current = conditions;
  const clubsRef = useRef(clubs);
  clubsRef.current = clubs;
  const [aim, setAim] = useState<Aim>(best);
  const putting = aim.club === "putter";
  const club = clubs.find((c) => c.id === aim.club) ?? clubs[clubs.length - 1]!;

  // Ny ballplass gir nytt forslag.
  const at = useRef(ball);
  useEffect(() => {
    if (at.current === ball) return;
    at.current = ball;
    setAim(best());
  }, [ball, best]);

  const expected = useMemo(() => {
    if (putting) {
      // Bare siktet, rett fram: hvor ballen tar veien, må man lese av greenen.
      const to = move(ball, aim.dir, left);
      const line = Array.from({ length: 21 }, (_, i) => move(ball, aim.dir, (left * i) / 20)).map(([x, z]) => ({ x, y: course.heightAt(x, z), z }));
      return { path: line, zone: ring(to, 0.11), shot: null };
    }
    const base = { from: ball, dir: aim.dir, club, power: aim.power, conditions };
    const shot = playShot(course, { ...base, cup: pin });
    if (near) return { path: shot.path.slice(0, shot.landAt + 1), zone: ring(shot.landing, 0.6), shot };
    const spread = spreadFor(club.id, lie);
    const zone: Point[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      zone.push(playShot(course, { ...base, trees: false, offset: { angle: Math.sin(a) * spread.angle * 1.3, length: Math.cos(a) * spread.length * 1.3 } }).rest);
    }
    return { path: shot.path, zone: settings.vary && !shot.tree ? zone : null, shot };
  }, [course, ball, pin, aim, club, conditions, lie, putting, near, left, settings.vary]);

  /* --- scenen */
  useEffect(() => {
    scene.setHole({ tees: hole.tee, tee: settings.tee, pin });
    return () => {
      scene.skip();
      scene.setHole(null);
      scene.setBall(null);
      scene.setGolfer(null);
      scene.setAim(null);
      scene.setPlan(null);
      scene.setGrid(null);
      scene.clearTrail();
      scene.onFrame = null;
    };
  }, [scene, hole, settings.tee, pin]);
  useEffect(() => scene.setGrid(near && !state.done ? greenGrid(course, hole, ball, pin) : null), [scene, course, hole, ball, pin, near, state.done]);
  useEffect(() => {
    if (busy) return;
    scene.setBall(state.done ? null : ball);
    scene.setAim(state.done || view === "hole" ? null : { path: expected.path, zone: expected.zone, flat: putting });
    scene.setGolfer(state.done ? null : { at: ball, dir: aim.dir, putt: putting, club: aim.club === "putter" ? "short" : swingClub(aim.club) });
    if (view === "hole") scene.setView({ kind: "hole", line: [state.tee, ...hole.line.slice(1)] });
    else if (view === "above") scene.setView({ kind: "above", from: ball, to: !near && expected.shot && distance(ball, expected.shot.rest) > left ? expected.shot.rest : pin, low: near, show: near ? [pin] : [...aroundPin(pin), ...(expected.shot ? [expected.shot.landing, expected.shot.rest] : [])] });
    else scene.setView({ kind: "player", from: ball, dir: aim.dir, putt: putting, show: [pin] });
  }, [scene, busy, state.done, state.tee, ball, aim, expected, view, putting, near, hole, left, pin]);
  const firstView = useRef(true);
  useEffect(() => {
    if (!firstView.current) return;
    firstView.current = false;
    scene.setView({ kind: "player", from: ball, dir: aim.dir, putt: putting }, true);
  }, [scene, ball, aim.dir, putting]);
  useEffect(() => {
    scene.onFrame = () => {
      const el = label.current;
      if (el) {
        // Når man putter, står avstanden over panelet, og her ville den kommet i veien.
        const p = busy || state.done || putting ? null : scene.toScreen(pin, Math.max(2.5, left / 30));
        el.style.opacity = p ? "1" : "0";
        if (p) el.style.transform = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      }
      if (scene.tourDone) setView("player");
    };
  }, [scene, pin, left, busy, putting, state.done]);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 4500);
    return () => clearTimeout(id);
  }, [note]);

  const turn = (d: number) => {
    // Bildet dreier, så flagget kan komme bak beskjeden.
    setNote(null);
    setAim((a) => ({ ...a, dir: a.dir + d }));
  };
  const drag = useDrag((dx) => {
    if (!busy && !state.done && view !== "hole") turn(dx * (putting ? 0.0009 : view === "above" ? 0.0022 : 0.0011));
  });

  function hit() {
    if (busy || state.done) return;
    const random = settings.vary ? Math.random : undefined;
    const r: ShotResult = putting
      ? playPutt(course, { from: ball, dir: aim.dir, length: aim.roll, cup: pin, conditions, random })
      : playShot(course, { from: ball, dir: aim.dir, club, power: aim.power, conditions, random, cup: pin });
    const hits = course.surfaceAt(r.landing[0], r.landing[1]);
    setBusy(true);
    setNote(null);
    setView("player");
    scene.setView({ kind: "player", from: ball, dir: aim.dir, putt: putting });
    scene.hit(
      { path: r.path, step: r.step, landAt: r.landAt, dir: aim.dir, putt: putting, power: putting ? Math.min(aim.roll / 12, 1) : aim.power, splash: putting || r.end === "out" || hits === "road" ? null : hits === "water" ? "water" : hits === "bunker" ? "sand" : "grass" },
      () => {
        const next = afterShot(course, state, r);
        scene.clearTrail();
        setState(next.state);
        setLast(next.event);
        setBusy(false);
        if (next.state.done) onScores({ ...scores, [hole.n]: next.state.strokes }, hole.n === 18 ? 1 : hole.n + 1);
        const e = next.event;
        if (next.state.done && e !== "holed" && e !== "gimme") setNote(fmt(s.event.max, { n: MAX_STROKES }));
        else if (e === "water" || e === "out" || e === "tree") setNote(s.event[e]);
        else if (!putting && !next.state.done) {
          const told = toldGreen || (r.surface !== "green" && distance(r.rest, pin) >= CHIP_FROM);
          toldGreen ||= !told;
          setNote([fmt(s.result, { m: Math.round(distance(ball, r.rest)), lie: s.lies[r.surface] }), told ? "" : s.readGreen].filter(Boolean).join(". "));
        }
      },
    );
  }

  const wind = windFor(conditions, aim.dir);
  const Sky = SKY_ICON[conditions.symbol];
  const from = (Object.keys(WIND_FROM_DEG) as (keyof typeof WIND_FROM_DEG)[]).find((d) => WIND_FROM_DEG[d] === conditions.windFrom) ?? "N";
  const step = (d: number) => {
    const i = Math.min(Math.max(clubs.findIndex((c) => c.id === aim.club) + d, 0), clubs.length - 1);
    setAim((a) => ({ ...a, club: clubs[i]!.id, power: 1 }));
  };
  const r = expected.shot;
  const rise = Math.round((course.heightAt(pin[0], pin[1]) - course.heightAt(ball[0], ball[1])) * 100);
  const hint = putting
    ? `${fmt(s.toPin, { n: left.toFixed(1).replace(".", ",") })} · ${rise > 0 ? fmt(s.rise, { n: rise }) : rise < 0 ? fmt(s.fall, { n: -rise }) : s.level}`
    : !r ? "" : r.tree ? s.treeAhead : r.end === "water" ? s.waterAhead : r.end === "out" ? s.outAhead : near ? fmt(s.chipLands, { a: Math.round(r.carry) }) : `${fmt(s.lands, { a: Math.round(r.carry), b: Math.round(distance(ball, r.rest)) })} ${s.lies[r.surface]}`;
  const warn = r !== null && (r.tree || r.end === "water" || r.end === "out");
  const off = Math.round(aimOffset(ball, pin, aim.dir) * 100);
  const aimed = Math.abs(off) < 1 ? s.aimMiddle : fmt(off < 0 ? s.aimLeft : s.aimRight, { n: Math.abs(off) });
  const total = totalScore(course.head.holes, scores);

  return (
    <>
      <div className="absolute inset-0 touch-none" {...drag} onClick={() => busy && scene.skip()} />
      <div ref={label} aria-hidden className="pointer-events-none absolute top-0 left-0 rounded-full bg-white px-2.5 py-1 text-[13px] font-bold text-on-white tabular opacity-0 shadow-card">
        {fmt(s.meters, { n: left < 10 ? left.toFixed(1).replace(".", ",") : Math.round(left) })}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 px-3" style={{ paddingTop: "calc(12px + var(--top))" }}>
        <div ref={bar} className="flex items-center gap-2">
          <RoundButton label={s.toMenu} onClick={onExit}>
            <IconChevronLeft size={20} strokeWidth={2.2} />
          </RoundButton>
          <button type="button" disabled={busy} onClick={() => setOpen("holes")} className={`pointer-events-auto flex min-h-12 min-w-0 flex-1 items-center justify-between rounded-full px-4 text-left transition active:scale-[0.98] ${PANEL}`}>
            <span className="flex flex-col leading-tight">
              <b className="flex items-center gap-1 text-[16px] font-bold">
                {fmt(s.hole, { n: hole.n })}
                <IconChevronDown size={16} className="text-muted" />
                <span className="sr-only">{s.changeHole}</span>
              </b>
              <span className="text-[12px] text-muted tabular">{`${fmt(s.par, { n: hole.par })} · ${fmt(s.meters, { n: hole.length[settings.tee] ?? 0 })}`}</span>
            </span>
            <span className="flex flex-col text-right leading-tight">
              <b className="text-[16px] font-bold tabular">{state.done ? fmt(s.strokes, { n: state.strokes }) : fmt(s.shotNo, { n: Math.min(state.strokes + 1, MAX_STROKES) })}</b>
              <span className="text-[12px] text-muted">{s.lieNow[lie]}</span>
            </span>
          </button>
          <button type="button" onClick={onWeather} aria-label={`${s.weather}: ${t.weather.symbols[conditions.symbol]}. ${fmt(s.wind, { n: conditions.wind, dir: from })}`} className={`pointer-events-auto flex min-h-12 items-center gap-2 rounded-full px-3 ${PANEL}`}>
            <Sky size={22} />
            <span className="flex flex-col text-left text-[12px] leading-tight font-semibold tabular">
              <span>{fmt(t.weather.temperature, { n: conditions.temperature })}</span>
              <span className="flex items-center gap-0.5">
                {/* Pilen viser vinden sett fra slaget: opp er medvind. */}
                <IconDirection size={12} style={{ transform: `rotate(${Math.atan2(wind.right, wind.tail)}rad)` }} />
                {fmt(s.windMs, { n: conditions.wind })}
              </span>
            </span>
          </button>
        </div>
        <div className="flex items-start justify-between">
          {/* Til venstre for midten: midt i bildet ligger alltid siktelinja, hullet og flagget. */}
          <p role="status" className={note && !paused ? `m-0 w-fit max-w-[min(calc(50%-34px),260px)] animate-rise rounded-[16px] px-3 py-1.5 text-[13px] leading-snug font-semibold ${PANEL}` : "sr-only"}>
            {paused ? "" : note}
          </p>
          {!busy && !state.done && (
            <div className="ml-auto flex flex-col items-end gap-2">
              <ToolButton label={s.plan} short={s.short.plan} onClick={() => setOpen("plan")}><IconBulb size={20} /></ToolButton>
              <ToolButton label={s.viewAbove} short={s.short.above} pressed={view === "above"} onClick={() => setView(view === "above" ? "player" : "above")}><IconAbove size={20} /></ToolButton>
              <ToolButton label={s.fly} short={s.short.fly} pressed={view === "hole"} onClick={() => setView(view === "hole" ? "player" : "hole")}><IconFly size={20} /></ToolButton>
              <ToolButton label={s.card} short={s.short.card} onClick={() => setOpen("card")}><IconScoreCard size={20} /></ToolButton>
            </div>
          )}
        </div>
      </div>

      {busy ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center" style={{ paddingBottom: "calc(24px + var(--bottom))" }}>
          <button type="button" onClick={() => scene.skip()} className={`pointer-events-auto min-h-12 rounded-full px-6 text-[15px] font-semibold ${PANEL}`}>{s.skip}</button>
        </div>
      ) : (
        !state.done && view !== "hole" && open === null && !paused && (
          <div ref={panel} className="absolute inset-x-0 bottom-0 mx-auto flex max-w-xl flex-col gap-2 px-3" style={{ paddingBottom: "calc(12px + var(--bottom))" }}>
            <p className={`m-0 self-center rounded-full px-4 py-1.5 text-center text-[13px] font-semibold tabular ${PANEL} ${warn ? "text-caution" : ""}`}>{hint}</p>
            <div className={`flex flex-col gap-1 rounded-[26px] p-3 ${PANEL}`}>
              <div className="flex items-center gap-2">
                <button type="button" aria-label={s.prevClub} disabled={putting || aim.club === clubs[0]!.id} onClick={() => step(-1)} className="grid h-12 w-12 flex-none place-items-center rounded-full bg-glass disabled:opacity-30"><IconChevronLeft size={20} /></button>
                <button type="button" onClick={() => setOpen("clubs")} aria-label={s.clubs} className="flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center leading-tight">
                  <b className="text-[19px] font-bold">{putting ? s.putter : t.live.trackman.clubs[club.id]}</b>
                  <span className="text-[12px] text-muted tabular">{putting ? aimed : `${fmt(s.meters, { n: Math.round(club.carry) })} · ${s.aimHint}`}</span>
                </button>
                <button type="button" aria-label={s.nextClub} disabled={putting || aim.club === clubs[clubs.length - 1]!.id} onClick={() => step(1)} className="grid h-12 w-12 flex-none place-items-center rounded-full bg-glass disabled:opacity-30"><IconChevronRight size={20} /></button>
              </div>
              <div className="flex items-end gap-3">
                <div className="min-w-0 flex-1 px-1">
                  {putting ? (
                    <Slider label={s.puttLength} text={fmt(s.puttMeters, { n: aim.roll.toFixed(1).replace(".", ",") })} value={aim.roll} min={0.3} max={Math.min(PUTT_MAX, Math.max(4, Math.ceil(left * 2)))} step={0.1} onChange={(roll) => setAim((a) => ({ ...a, roll }))} />
                  ) : (
                    <Slider label={s.power} text={aim.power >= 0.995 ? s.full : fmt(s.percent, { n: Math.round(aim.power * 100) })} value={Math.round(aim.power * 100)} min={15} max={100} step={1} onChange={(v) => setAim((a) => ({ ...a, power: v / 100 }))} />
                  )}
                </div>
                <PillButton variant="green" size="lg" className="mb-1 min-w-[108px] !text-[18px]" onClick={hit}>{putting ? s.putt : s.hit}</PillButton>
              </div>
            </div>
          </div>
        )
      )}

      {open === "clubs" && (
        <Sheet title={s.clubs} onClose={() => setOpen(null)} footer={<PillButton variant="white" onClick={() => (setAim(best()), setOpen(null))}>{near ? s.aimAtPin : s.useSuggested}</PillButton>}>
          <div className="grid grid-cols-2 gap-2">
            {[...(left < PUTT_FROM && lie !== "bunker" ? (["putter"] as const) : []), ...clubs.map((c) => c.id)].map((c) => {
              const on = c === aim.club;
              const g = clubs.find((x) => x.id === c);
              return (
                <button key={c} type="button" aria-pressed={on} onClick={() => (setAim((a) => ({ ...a, club: c, power: 1, roll: Math.min(left * 1.1, PUTT_MAX) })), setOpen(null))} className={`flex min-h-12 items-center justify-between rounded-[14px] px-3.5 ${on ? "bg-white text-on-white" : "bg-glass"}`}>
                  <span className="text-[15px] font-semibold">{g ? t.live.trackman.clubs[g.id] : s.putter}</span>
                  {g && <span className={`text-[14px] tabular ${on ? "text-on-white-muted" : "text-muted"}`}>{fmt(s.meters, { n: Math.round(g.carry) })}</span>}
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
      {open === "holes" && (
        <Sheet title={s.pickHole} onClose={() => setOpen(null)}>
          {state.strokes > 0 && !state.done && <p className="m-0 text-[14px] text-muted">{fmt(s.leaveHole, { n: hole.n })}</p>}
          <HolePicker holes={course.head.holes} value={hole.n} scores={scores} onPick={(n) => (n === hole.n ? setOpen(null) : onHole(n))} />
        </Sheet>
      )}
      {open === "plan" && <PlanSheet course={course} id={id} hole={hole} tee={state.tee} pin={pin} clubs={clubs} conditions={conditions} onClose={() => setOpen(null)} />}
      {open === "card" && (
        <Sheet title={s.card} onClose={() => setOpen(null)}>
          <ScoreCard holes={course.head.holes} scores={scores} />
        </Sheet>
      )}
      {state.done && !busy && open === null && !paused && (
        <Sheet
          title={last === "holed" || last === "gimme" ? s.score[scoreName(state.strokes, hole.par)] : s.score.more}
          footer={
            <>
              <PillButton variant="green" size="lg" onClick={() => (total.played === 18 ? setOpen("card") : onHole(hole.n === 18 ? 1 : hole.n + 1))}>{total.played === 18 ? s.finish : s.nextHole}</PillButton>
              <PillButton
                variant="glass"
                onClick={() => {
                  const { [hole.n]: _old, ...rest } = scores;
                  onScores(rest, hole.n);
                  setState(startHole(course, hole, settings.tee));
                }}
              >
                {s.replay}
              </PillButton>
              {total.played < 18 && <PillButton variant="glass" onClick={() => setOpen("holes")}>{s.pickHole}</PillButton>}
              {total.played === 18 && <PillButton variant="glass" onClick={() => (onScores({}, 1), onExit())}>{s.newRound}</PillButton>}
            </>
          }
        >
          <p className="m-0 text-[17px]">
            {`${fmt(s.hole, { n: hole.n })}: ${fmt(s.strokes, { n: state.strokes })} (${fmt(s.par, { n: hole.par }).toLowerCase()}). ${s.total}: ${toPar(total.toPar)}.`}
          </p>
          {last === "gimme" && <p className="m-0 text-[14px] text-muted">{s.withGimme}</p>}
        </Sheet>
      )}
    </>
  );
}

/** «Slik bør hullet spilles»: kartet, slagene og det man skal passe på. */
function PlanSheet({ course, id, hole, tee, pin, clubs, conditions, onClose }: { course: Course; id: string; hole: CourseHole; tee: Point; pin: Point; clubs: readonly GameClub[]; conditions: Conditions; onClose: () => void }) {
  const t = useT();
  const s = t.game;
  const [steps, setSteps] = useState<PlanStep[]>([]);
  const [ready, setReady] = useState(false);
  const facts = useMemo(() => holeFacts(course, hole, tee), [course, hole, tee]);
  useEffect(() => {
    const plan = planHole(course, hole, tee, pin, clubs, conditions);
    const found: PlanStep[] = [];
    let timer: ReturnType<typeof setTimeout>;
    setReady(false);
    // Ett slag om gangen, så arket kommer opp med en gang.
    const next = () => {
      const x = plan.next();
      if (x.done) return setReady(true);
      found.push(x.value);
      setSteps([...found]);
      timer = setTimeout(next, 16);
    };
    timer = setTimeout(next, 250);
    return () => clearTimeout(timer);
  }, [course, hole, tee, pin, clubs, conditions]);
  const height = facts.rise > 1 ? fmt(s.greenUp, { n: facts.rise }) : facts.rise < -1 ? fmt(s.greenDown, { n: -facts.rise }) : s.greenLevel;
  return (
    <Sheet title={`${fmt(s.hole, { n: hole.n })}: ${s.plan.toLowerCase()}`} onClose={onClose}>
      <p className="m-0 text-[14px] text-muted">{s.planLead}</p>
      <HoleMap course={course} id={id} hole={hole} tee={tee} pin={pin} steps={steps} label={s.plan} />
      <ol className="m-0 flex list-none flex-col gap-2.5 p-0" aria-busy={!ready}>
        {steps.map((x, i) => (
          <li key={i} className="flex items-center gap-3">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-white text-[15px] font-bold text-on-white">{i + 1}</span>
            <span className="flex flex-col leading-snug">
              <b className="text-[16px] font-semibold tabular">{fmt(x.power > 0.96 ? s.planStep : s.planPart, { club: t.live.trackman.clubs[x.club], p: Math.round(x.power * 20) * 5, m: Math.round(x.meters) })}</b>
              <span className="text-[13px] text-muted tabular">{fmt(x.surface === "green" ? s.planGreen : s.planLeft, { lie: s.lieNow[x.surface], n: Math.round(x.left) })}</span>
            </span>
          </li>
        ))}
        {!ready && <li className="text-[14px] text-muted">{s.planWait}</li>}
      </ol>
      <div className="border-t border-divider pt-3">
        <p className="m-0 text-[14px]">{`${s.shape[facts.shape]}, ${height}.`}</p>
        <h3 className="m-0 mt-3 mb-1 text-[15px] font-semibold">{s.hazards}</h3>
        {facts.hazards.length === 0 && <p className="m-0 text-[14px] text-muted">{s.noHazards}</p>}
        <ul className="m-0 flex list-none flex-col p-0 text-[14px]">
          {facts.hazards.map((h, i) => (
            <li key={i} className="flex min-h-8 items-center justify-between">
              <span>{s.hazard[h.kind][h.side]}</span>
              <span className="text-muted tabular">{h.from === h.to ? fmt(s.at, { n: h.from }) : fmt(s.between, { a: h.from, b: h.to })}</span>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
