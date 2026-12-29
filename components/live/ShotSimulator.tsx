"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SKY_ICON, Slider, useDrag } from "@/components/game/parts";
import { swingClub } from "@/components/game/swing-data";
import { useCover } from "@/components/game/useCover";
import { useCourseScene, type World } from "@/components/game/useCourseScene";
import { useClub } from "@/components/club/ClubContext";
import { IconAbove, IconChevronDown, IconChevronLeft, IconDirection } from "@/components/ui/icons";
import { CALM, conditionsNow, windFor, type Conditions } from "@/lib/domain/course/conditions";
import { aroundPin, bearing, distance, move, pinPosition, wrapAngle, type CourseHole, type Point } from "@/lib/domain/course/course";
import { suggest } from "@/lib/domain/course/plan";
import { canHitFrom, realPin, toCourse } from "@/lib/domain/course/place";
import { gameBag, playShot, spreadFor, type ClubId, type GameClub, type ShotResult } from "@/lib/domain/course/shot";
import type { LatLng } from "@/lib/domain/types";
import { allowedPosition, positionOnce } from "@/lib/hooks/positionOnce";
import { useWeather } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { useTrackman } from "@/lib/hooks/useTrackman";
import { readSavedFigure } from "@/lib/game/saved";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

const CARD = "bg-sg-paper-card text-sg-green shadow-card";
type From = { kind: "tee"; n: number } | { kind: "here" | "ball" };

/**
 * «Simuler slag» i SafeGolf: velg kølle, sikt, og se slaget gå fra der du står, med dine egne lengder i været som er nå.
 * Bruker 3D-motoren fra banespillet, i SafeGolf sitt uttrykk, som et lag over hullet. Alt skjer på telefonen: posisjonen leses
 * bare her, ligger i minnet og sendes ikke noe sted. Laget kjenner verken hvem som slår eller den anonyme delingen
 * (test i lib/domain/anonymousPosition.test.ts).
 */
export function ShotSimulator({ hole, flag, onClose }: { hole: number; flag: LatLng | null; onClose: () => void }) {
  const club = useClub();
  const t = useT();
  const s = t.live.shot;
  const id = club.course3d!;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [edge, setEdge] = useState("--sg-green");
  const live = useWeather(club.location);
  const conditions = useMemo(() => (live ? conditionsNow(live) : CALM), [live]);
  const bag = useTrackman()?.bag;
  const clubs = useMemo(() => gameBag(bag ?? {}), [bag]);
  const { world, failed, attempt, retry } = useCourseScene(id, canvas, conditions, setEdge);
  useStatusBar(edge, "light", true);
  const target = world?.course.head.holes.find((h) => h.n === hole);

  return (
    <div role="dialog" aria-modal aria-label={s.title} className="absolute inset-0 z-30 touch-none overflow-hidden overscroll-none font-sora text-sg-text select-none">
      <canvas key={attempt} ref={canvas} aria-hidden className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${world ? "opacity-100" : "opacity-0"}`} />
      {world && target ? (
        <Play {...world} id={id} hole={target} pin={realPin(id, world.course, target, flag)} clubs={clubs} own={Boolean(bag && Object.keys(bag).length)} conditions={conditions} onClose={onClose} />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center" aria-live="polite">
          {failed || world ? (
            <>
              <p className="m-0 text-[19px] font-bold">{t.game.failed}</p>
              <p className="m-0 text-[14px] text-sg-text-muted">{t.game.failedText}</p>
              <button type="button" onClick={retry} className="min-h-[50px] rounded-full bg-sg-signal px-6 text-[16px] font-bold text-sg-green-deep">{t.game.retry}</button>
            </>
          ) : (
            <>
              <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-white/20 border-t-sg-signal" />
              <p className="m-0 text-[16px]">{s.loading}</p>
            </>
          )}
          <button type="button" onClick={onClose} className="min-h-11 px-4 text-[15px] font-semibold text-sg-signal-soft">{s.back}</button>
        </div>
      )}
    </div>
  );
}

function Play({ course, scene, id, hole, pin: real, clubs, own, conditions, onClose }: World & { id: string; hole: CourseHole; pin: Point | null; clubs: readonly GameClub[]; own: boolean; conditions: Conditions; onClose: () => void }) {
  const t = useT();
  const s = t.live.shot;
  const g = t.game;
  // Laget lages på nytt for hvert hull, så flagget står stille mens man slår.
  const [pin] = useState(() => real ?? pinPosition(course, hole));
  const [from, setFrom] = useState<From>({ kind: "tee", n: 0 });
  const [ball, setBall] = useState<Point>(() => hole.tee[0] ?? hole.line[0]!);
  const best = useCallback((p: Point) => suggest(course, hole, p, pin, clubs, conditions), [course, hole, pin, clubs, conditions]);
  const [aim, setAim] = useState<{ club: ClubId; dir: number; power: number }>(() => best(ball));
  const [phase, setPhase] = useState<"aim" | "flying" | "done">("aim");
  const [result, setResult] = useState<ShotResult | null>(null);
  const [above, setAbove] = useState(false);
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const label = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const club = clubs.find((c) => c.id === aim.club) ?? clubs[0]!;

  const stand = useCallback(
    (p: Point, kind: From) => {
      setBall(p);
      setFrom(kind);
      setAim(best(p));
      setPhase("aim");
      setResult(null);
      scene.clearTrail();
      scene.setView({ kind: "player", from: p, dir: bearing(p, pin), putt: false }, true);
    },
    [best, scene, pin],
  );
  const here = useCallback(
    async (asked: boolean) => {
      if (asked) setNote(s.locating);
      const at = await positionOnce();
      const p = at && toCourse(id, at);
      if (p && canHitFrom(course, hole, pin, p)) {
        stand(p, { kind: "here" });
        setNote(null);
      } else if (asked) setNote(p ? fmt(s.notHere, { n: hole.n }) : s.noPosition);
    },
    [id, course, hole, pin, stand, s],
  );
  // Har telefonen alt fått lov, starter man der man står. Ellers spør vi først når man velger det selv.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void allowedPosition().then((ok) => void (ok && here(false)));
  }, [here]);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(timer);
  }, [note]);

  // Snittslaget, og området ballen som regel havner i.
  const expected = useMemo(() => {
    const base = { from: ball, dir: aim.dir, club, power: aim.power, conditions };
    const shot = playShot(course, { ...base, cup: pin });
    const spread = spreadFor(club.id, course.surfaceAt(ball[0], ball[1]));
    const zone = Array.from({ length: 14 }, (_, i): Point => {
      const a = (i / 14) * Math.PI * 2;
      return playShot(course, { ...base, trees: false, offset: { angle: Math.sin(a) * spread.angle * 1.3, length: Math.cos(a) * spread.length * 1.3 } }).rest;
    });
    return { shot, zone: shot.tree ? null : zone };
  }, [course, ball, pin, aim, club, conditions]);

  useEffect(() => {
    scene.setHole({ tees: hole.tee, tee: 0, pin });
    scene.setView({ kind: "player", from: hole.tee[0] ?? hole.line[0]!, dir: bearing(hole.tee[0] ?? hole.line[0]!, pin), putt: false }, true);
    return () => {
      scene.onFrame = null;
    };
  }, [scene, hole, pin]);
  useCover(scene, bar, panel, phase);
  useEffect(() => {
    if (phase !== "aim") return;
    scene.setBall(ball);
    scene.setAim({ path: expected.shot.path, zone: expected.zone });
    scene.setFigure(readSavedFigure());
    scene.setGolfer({ at: ball, dir: aim.dir, putt: false, club: swingClub(aim.club) });
    const { landing, rest } = expected.shot;
    if (above) scene.setView({ kind: "above", from: ball, to: distance(ball, rest) > distance(ball, pin) ? rest : pin, show: [landing, rest, ...aroundPin(pin)] });
    else scene.setView({ kind: "player", from: ball, dir: aim.dir, putt: false, high: true, show: [landing, rest, pin] });
  }, [scene, phase, ball, aim, expected, above, pin]);
  const left = distance(phase === "done" && result ? result.rest : ball, pin);
  useEffect(() => {
    scene.onFrame = () => {
      const el = label.current;
      if (!el) return;
      const p = phase === "flying" ? null : scene.toScreen(pin, Math.max(2.5, left / 30));
      el.style.opacity = p ? "1" : "0";
      if (p) el.style.transform = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    };
  }, [scene, pin, left, phase]);
  // Den valgte køllen holdes synlig i raden.
  useEffect(() => {
    const r = row.current;
    const el = r?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (r && el) r.scrollTo({ left: el.offsetLeft - (r.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
  }, [aim.club, phase]);

  const drag = useDrag((dx) => phase === "aim" && setAim((a) => ({ ...a, dir: a.dir + dx * (above ? 0.0022 : 0.0011) })));

  function hit() {
    const r = expected.shot;
    const on = course.surfaceAt(r.landing[0], r.landing[1]);
    setPhase("flying");
    setNote(null);
    setAbove(false);
    scene.setView({ kind: "player", from: ball, dir: aim.dir, putt: false });
    scene.hit({ path: r.path, step: r.step, landAt: r.landAt, dir: aim.dir, putt: false, power: aim.power, splash: r.end === "out" || on === "road" ? null : on === "water" ? "water" : on === "bunker" ? "sand" : "grass" }, () => {
      setResult(r);
      setPhase("done");
      // Hele slaget ovenfra: hvor ballen gikk, og hvor den ble liggende.
      scene.clearTrail();
      scene.setGolfer(null);
      scene.setAim({ path: r.path, zone: Array.from({ length: 24 }, (_, i) => move(r.rest, (i / 24) * Math.PI * 2, Math.max(2, r.carry / 45))) });
      scene.setView({ kind: "above", from: ball, to: r.rest, show: [r.landing, r.rest, ...(distance(r.rest, pin) < 60 ? aroundPin(pin) : [])] });
    });
  }
  const again = () => {
    scene.clearTrail();
    setResult(null);
    setPhase("aim");
    scene.setView({ kind: "player", from: ball, dir: aim.dir, putt: false }, true);
  };

  const shown = result ?? expected.shot;
  const holed = shown.end === "holed";
  const lost = shown.end === "water" || shown.end === "out";
  const wind = windFor(conditions, aim.dir);
  const Sky = SKY_ICON[conditions.symbol];
  const total = distance(ball, shown.rest);
  const side = Math.round(Math.sin(wrapAngle(bearing(ball, shown.rest) - aim.dir)) * total);
  const lieText = holed ? s.holed : fmt(s.landed, { lie: g.lies[shown.surface] });
  const warning = shown.tree ? (result ? s.treeHit : g.treeAhead) : result ? null : shown.end === "water" ? g.waterAhead : shown.end === "out" ? g.outAhead : null;
  const detail = [warning ?? (result ? lieText : s.expected), Math.abs(side) >= 2 && !holed ? fmt(side < 0 ? s.sideLeft : s.sideRight, { n: Math.abs(side) }) : ""].filter(Boolean).join(" · ");
  const fromText = from.kind === "tee" ? fmt(s.tee, { n: course.head.tees[from.n] ?? from.n + 1 }) : from.kind === "here" ? s.here : s.ball;
  const facts: [string, number | null][] = [
    [s.carry, shown.end === "out" ? null : Math.round(shown.carry)],
    [s.total, lost ? null : Math.round(total)],
    [s.left, lost ? null : holed ? 0 : Math.round(distance(shown.rest, pin))],
  ];

  return (
    <>
      <div className="absolute inset-0 touch-none" {...drag} onClick={() => phase === "flying" && scene.skip()} />
      <div ref={label} aria-hidden className="pointer-events-none absolute top-0 left-0 rounded-full bg-white px-2.5 py-1 text-[13px] font-bold text-sg-green tabular opacity-0 shadow-card">
        {fmt(g.meters, { n: Math.round(left) })}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto flex max-w-xl flex-col gap-2 px-3" style={{ paddingTop: "calc(12px + var(--top))" }}>
        <div ref={bar} className="flex items-center gap-2">
          <button type="button" aria-label={s.back} onClick={onClose} className={`pointer-events-auto grid h-12 w-12 flex-none place-items-center rounded-full ${CARD}`}>
            <IconChevronLeft size={20} strokeWidth={2.4} />
          </button>
          <button type="button" disabled={phase === "flying"} onClick={() => setPicking(true)} className={`pointer-events-auto flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 rounded-full px-4 text-left ${CARD}`}>
            <span className="flex min-w-0 flex-col leading-tight">
              <b className="text-[16px] font-bold whitespace-nowrap">{fmt(g.hole, { n: hole.n })}</b>
              <span className="text-[12px] text-sg-paper-muted">{fmt(g.par, { n: hole.par })}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1 text-right">
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="text-[12px] text-sg-paper-muted">{s.from}</span>
                <b className="truncate text-[14px] font-bold">{fromText}</b>
              </span>
              <IconChevronDown size={16} />
            </span>
          </button>
          <span role="img" aria-label={`${g.weather}: ${t.weather.symbols[conditions.symbol]}. ${fmt(g.windMs, { n: conditions.wind })}`} className={`flex min-h-12 flex-none items-center gap-2 rounded-full px-3 ${CARD}`}>
            <Sky size={22} />
            <span className="flex flex-col text-[12px] leading-tight font-semibold tabular">
              <span>{fmt(t.weather.temperature, { n: conditions.temperature })}</span>
              <span className="flex items-center gap-0.5">
                {/* Pilen viser vinden sett fra slaget: opp er medvind. */}
                <IconDirection size={12} style={{ transform: `rotate(${Math.atan2(wind.right, wind.tail)}rad)` }} />
                {fmt(g.windMs, { n: conditions.wind })}
              </span>
            </span>
          </span>
        </div>
        {phase === "aim" && (
          <button type="button" aria-label={g.viewAbove} aria-pressed={above} onClick={() => setAbove((v) => !v)} className={`pointer-events-auto flex h-[54px] w-[66px] flex-col items-center justify-center gap-0.5 self-end rounded-[18px] shadow-card ${above ? "bg-sg-green text-sg-text" : "bg-sg-paper-card text-sg-green"}`}>
            <IconAbove size={20} />
            <span className="text-[11px] leading-none font-semibold">{g.short.above}</span>
          </button>
        )}
        {note && <p role="status" className={`m-0 self-center rounded-[18px] px-4 py-2.5 text-center text-[14px] font-semibold ${CARD}`}>{note}</p>}
      </div>

      {phase === "flying" ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center" style={{ paddingBottom: "calc(28px + var(--bottom))" }}>
          <button type="button" onClick={() => scene.skip()} className={`pointer-events-auto min-h-12 rounded-full px-6 text-[15px] font-semibold ${CARD}`}>{g.skip}</button>
        </div>
      ) : (
        <section ref={panel} className={`absolute inset-x-0 bottom-0 mx-auto flex max-w-xl flex-col gap-3 rounded-t-[26px] pt-4 bg-sg-paper-card text-sg-green`} style={{ paddingBottom: "calc(14px + var(--bottom))" }}>
          <dl className="m-0 grid grid-cols-3 px-4 text-center" aria-live="polite">
            {facts.map(([name, m]) => (
              <div key={name} className="flex flex-col-reverse">
                <dt className="text-[12px] font-semibold text-sg-paper-muted">{name}</dt>
                <dd className="m-0 text-[27px] leading-none font-bold tabular">{m === null ? "–" : fmt(g.meters, { n: m })}</dd>
              </div>
            ))}
          </dl>
          <p className={`m-0 px-4 text-center text-[13px] font-semibold ${warning || (result && lost) ? "text-sg-paper-warn" : "text-sg-paper-muted"}`}>{detail}</p>
          {phase === "aim" ? (
            <>
              <div ref={row} className="no-scrollbar relative flex touch-pan-x gap-2 overflow-x-auto overscroll-contain px-4" role="group" aria-label={g.clubs}>
                {clubs.map((c) => {
                  const on = c.id === aim.club;
                  return (
                    <button key={c.id} type="button" aria-pressed={on} onClick={() => setAim((a) => ({ ...a, club: c.id, power: 1 }))} className={`flex min-h-[54px] min-w-[74px] flex-none flex-col items-center justify-center rounded-[16px] px-3 ${on ? "bg-sg-green text-sg-text" : "bg-sg-paper-sunk"}`}>
                      <b className="text-[14px] font-bold whitespace-nowrap">{t.live.trackman.clubs[c.id]}</b>
                      <span className={`text-[12px] tabular ${on ? "text-sg-text-muted" : "text-sg-paper-muted"}`}>{fmt(g.meters, { n: Math.round(c.carry) })}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-end gap-3 px-4">
                <div className="sg-paper min-w-0 flex-1 !bg-transparent">
                  <Slider label={g.power} text={aim.power >= 0.995 ? g.full : fmt(g.percent, { n: Math.round(aim.power * 100) })} value={Math.round(aim.power * 100)} min={20} max={100} step={1} onChange={(v) => setAim((a) => ({ ...a, power: v / 100 }))} />
                </div>
                <button type="button" onClick={hit} className="min-h-[56px] min-w-[116px] rounded-full bg-sg-signal text-[19px] font-bold text-sg-green-deep">{g.hit}</button>
              </div>
              <p className="m-0 px-4 text-center text-[11px] leading-snug text-sg-paper-muted">{own ? s.estimate : s.noNumbers}</p>
            </>
          ) : (
            <div className="flex flex-col gap-2 px-4">
              <button type="button" onClick={again} className="min-h-[54px] rounded-full bg-sg-signal text-[17px] font-bold text-sg-green-deep">{s.again}</button>
              {result && !lost && canHitFrom(course, hole, pin, result.rest) && (
                <button type="button" onClick={() => stand(result.rest, { kind: "ball" })} className="min-h-[50px] rounded-full bg-sg-paper-sunk text-[15px] font-semibold">{s.next}</button>
              )}
              <p className="m-0 text-center text-[11px] leading-snug text-sg-paper-muted">{real ? s.yourFlag : s.gameFlag}</p>
            </div>
          )}
        </section>
      )}

      {picking && (
        <div className="absolute inset-0 z-10 flex items-end bg-black/50" onClick={(e) => e.target === e.currentTarget && setPicking(false)}>
          <div role="dialog" aria-modal aria-label={s.pickFrom} className="mx-auto flex w-full max-w-xl flex-col gap-2 rounded-t-[26px] bg-sg-paper-card p-5 text-sg-green" style={{ paddingBottom: "calc(20px + var(--bottom))" }}>
            <h2 className="m-0 mb-1 text-[20px] font-bold">{s.pickFrom}</h2>
            <Pick on={from.kind === "here"} title={s.here} sub={s.hereSub} onClick={() => (setPicking(false), void here(true))} />
            {hole.tee.map((p, i) =>
              // Noen tee deler samme sted. Da vises bare den første.
              hole.tee.findIndex((q) => q[0] === p[0] && q[1] === p[1]) !== i ? null : (
                <Pick key={i} on={from.kind === "tee" && from.n === i} title={fmt(s.tee, { n: course.head.tees[i] ?? i + 1 })} sub={fmt(g.meters, { n: hole.length[i] ?? Math.round(distance(p, pin)) })} onClick={() => (setPicking(false), stand(p, { kind: "tee", n: i }))} />
              ),
            )}
            <button type="button" onClick={() => setPicking(false)} className="min-h-[50px] rounded-full text-[15px] font-semibold">{g.close}</button>
          </div>
        </div>
      )}
    </>
  );
}

function Pick({ on, title, sub, onClick }: { on: boolean; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`flex min-h-[56px] flex-col justify-center rounded-[18px] px-4 py-2 text-left ${on ? "bg-sg-green text-sg-text" : "bg-sg-paper-sunk"}`}>
      <b className="text-[16px] font-bold">{title}</b>
      <span className={`text-[12px] ${on ? "text-sg-text-muted" : "text-sg-paper-muted"}`}>{sub}</span>
    </button>
  );
}
