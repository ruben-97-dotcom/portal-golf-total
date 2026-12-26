"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { FullScreen } from "@/components/ui/FullScreen";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconChevronLeft, IconChevronRight, IconClose, IconCourse, IconFlag, IconSearch } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { NORWAY_COURSES } from "@/config/norway/courses";
import { progress, searchCourses, type NorwayCourse, type Played, type Region } from "@/lib/domain/courseMap";
import { scratch, seen, unscratch, usePlayedCourses } from "@/lib/hooks/usePlayedCourses";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { NorwayMap, type MapControl } from "./NorwayMap";

const MAX_HITS = 12;
/** Flatene som ligger oppå kartet. Uten uskarphet: den må tegnes på nytt for hvert bilde når kartet flyttes. */
const FLOAT = "border border-tabbar-border bg-map-float shadow-tabbar";

/** Inngangen på Meg, både i klubben og på forsiden. */
export function CourseMapRow({ href }: { href: string }) {
  const s = useT().live.courseMap;
  const n = usePlayedCourses()?.length ?? 0;
  return (
    <GlassCard className="px-3.5">
      <GlassRow href={href} icon={IconFlag} title={s.row} sub={n === 0 ? s.rowNone : fmt(s.rowSome, { n, total: NORWAY_COURSES.length })} last />
    </GlassCard>
  );
}

/** Meg → Mine baner i klubben. */
export function CourseMapPage() {
  return <CourseMap back={`/${useClub().slug}/meg`} />;
}

/** Fra menyen på forsiden, eller fra Meg der (?fra=meg). Tilbake går dit man kom fra. */
export function FrontCourseMapPage() {
  return <CourseMap back={useSearchParams().get("fra") === "meg" ? "/meg" : "/?velg=1"} />;
}

/** Skrapekartet over hele skjermen, med alt annet oppå. Alt ligger bare på telefonen (lib/hooks/usePlayedCourses.ts). */
function CourseMap({ back }: { back: string }) {
  const t = useT();
  const s = t.live.courseMap;
  const stored = usePlayedCourses();
  const played = useMemo(() => stored ?? [], [stored]);
  const [selected, setSelected] = useState<string | null>(null);
  const [animate, setAnimate] = useState<ReadonlySet<string>>(new Set());
  const [fresh, setFresh] = useState<NorwayCourse[]>([]);
  const [query, setQuery] = useState("");
  const [area, setArea] = useState<Region | "all" | null>("all");
  const [list, setList] = useState(false);
  const map = useRef<MapControl>(null);
  useStatusBar("--ck-bg", "light");

  // Skrapt i SafeGolf siden sist: vis dem frem én gang.
  useEffect(() => {
    const ids = (stored ?? []).filter((p) => p.fresh).map((p) => p.id);
    if (ids.length === 0) return;
    const found = NORWAY_COURSES.filter((c) => ids.includes(c.id));
    setAnimate((a) => new Set([...a, ...ids]));
    setFresh(found);
    setArea(null);
    map.current?.show(found);
    seen();
  }, [stored]);

  const select = useCallback((id: string | null) => {
    setSelected(id);
    setFresh([]);
    (document.activeElement as HTMLElement | null)?.blur();
  }, []);
  const show = (c: NorwayCourse) => {
    setQuery("");
    setList(false);
    select(c.id);
    setArea(null);
    map.current?.show([c]);
  };
  const go = (region: Region | "all") => {
    setArea(region);
    select(null);
    map.current?.show(region === "all" ? [] : NORWAY_COURSES.filter((c) => c.region === region));
  };
  const total = progress(NORWAY_COURSES, played);
  const course = NORWAY_COURSES.find((c) => c.id === selected);
  const hits = searchCourses(NORWAY_COURSES, query);
  const mine = [...played].sort((a, b) => b.at - a.at).flatMap((p) => NORWAY_COURSES.find((c) => c.id === p.id) ?? []);
  const row = (c: NorwayCourse, i: number, of: NorwayCourse[]) => (
    <GlassRow key={c.id} icon={played.some((p) => p.id === c.id) ? IconFlag : IconCourse} title={c.name} sub={c.region} onClick={() => show(c)} last={i === of.length - 1} />
  );
  const areas = [{ region: "all" as const, name: s.whole, played: total.played, total: total.total }, ...total.regions.map((r) => ({ ...r, name: r.region }))];
  return (
    <FullScreen as="main" className="bg-bg">
      <h1 className="sr-only">{s.title}</h1>
      <NorwayMap control={map} played={played} animate={animate} selected={selected} onSelect={select} />

      <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto flex max-w-xl flex-col gap-2.5 *:pointer-events-auto" style={{ paddingTop: "calc(12px + var(--top))" }}>
        <div className="flex items-center gap-2 px-3">
          <Link href={back} aria-label={t.common.back} className={`grid h-12 w-12 flex-none place-items-center rounded-full ${FLOAT}`}>
            <IconChevronLeft size={20} strokeWidth={2.2} />
          </Link>
          <label className={`flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full px-4 focus-within:border-sg-signal ${FLOAT}`}>
            <IconSearch size={18} className="flex-none text-muted" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={s.search} aria-label={s.search} style={{ outline: "none" }} className="h-full min-w-0 flex-1 bg-transparent text-[16px] placeholder:text-muted [&::-webkit-search-cancel-button]:hidden" />
            {query && (
              <button type="button" aria-label={s.clear} onClick={() => setQuery("")} className="-mr-3 grid h-11 w-11 flex-none place-items-center">
                <IconClose size={16} />
              </button>
            )}
          </label>
        </div>
        {query.trim() ? (
          <div className={`mx-3 flex max-h-[46dvh] flex-col overflow-y-auto overscroll-contain rounded-[22px] px-3.5 py-1 ${FLOAT}`}>
            <p role="status" className="m-0 pt-2 text-[13px] text-muted">{hits.length === 0 ? s.noResults : hits.length === 1 ? s.oneResult : `${fmt(s.results, { n: hits.length })}${hits.length > MAX_HITS ? `. ${s.more}` : ""}`}</p>
            {hits.slice(0, MAX_HITS).map(row)}
          </div>
        ) : (
          <div role="group" aria-label={s.regions} className="no-scrollbar flex touch-pan-x gap-2 overflow-x-auto overscroll-contain px-3">
            {areas.map((a) => (
              <button key={a.name} type="button" aria-pressed={a.region === area} onClick={() => go(a.region)} className={`flex min-h-11 flex-none items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ${a.region === area ? "border border-white bg-white text-on-white" : FLOAT}`}>
                {a.name}
                <span className={`text-[12px] tabular ${a.region === area ? "text-on-white-muted" : "text-muted"}`}>{a.played}/{a.total}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex max-w-xl flex-col px-3 *:pointer-events-auto" style={{ paddingBottom: "calc(14px + var(--bottom))" }}>
        {/* Kilden må alltid stå på kartet. */}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="photo-text self-end px-1 py-1.5 text-[10px] text-muted">{s.sourceLink}</a>
        {course ? (
          <CourseCard
            key={course.id}
            course={course}
            played={played.find((p) => p.id === course.id)}
            onScratch={() => {
              setAnimate((a) => new Set([...a, course.id]));
              scratch(course.id, getServices().clock.now());
            }}
            onClose={() => setSelected(null)}
          />
        ) : (
          <button type="button" onClick={() => setList(true)} className={`flex w-full flex-col gap-2.5 rounded-[24px] p-4 text-left ${FLOAT}`}>
            {fresh.length > 0 && (
              <span role="status" className="flex flex-col text-[14px] text-muted">
                <b className="text-[17px] font-semibold text-text">{s.fresh}</b>
                {fresh.map((c) => <span key={c.id}>{fmt(s.freshSub, { name: c.name })}</span>)}
              </span>
            )}
            <span className="flex w-full items-center justify-between gap-3">
              <span className="flex items-baseline gap-2">
                <b className="text-[32px] leading-none font-bold tabular">{total.played}</b>
                <span className="text-[15px] text-muted">{fmt(s.count, { total: total.total })}</span>
              </span>
              <span className="flex flex-none items-center gap-1 text-[14px] font-semibold text-sg-signal-soft">
                {s.list}
                <IconChevronRight size={16} />
              </span>
            </span>
            <Bar of={total} label={fmt(s.progress, { n: total.played, total: total.total })} />
            {fresh.length === 0 && <span className="text-[13px] text-muted">{s.hint}</span>}
          </button>
        )}
      </div>

      {list && (
        <div className="absolute inset-0 z-10 flex flex-col justify-end bg-black/50" onClick={(e) => e.target === e.currentTarget && setList(false)}>
          <section role="dialog" aria-modal aria-label={s.title} className="mx-auto flex max-h-[80dvh] w-full max-w-xl animate-rise flex-col rounded-t-[28px] border-t border-tabbar-border bg-bg">
            <div className="flex items-center justify-between pt-4 pr-3 pb-1 pl-5">
              <h2 className="m-0 flex items-center gap-3 text-[24px] font-bold">{s.title} <DemoBadge /></h2>
              <button type="button" aria-label={s.close} onClick={() => setList(false)} className="grid h-11 w-11 place-items-center rounded-full bg-glass">
                <IconClose size={18} />
              </button>
            </div>
            <div className="no-scrollbar flex flex-col gap-3 overflow-y-auto overscroll-contain px-5" style={{ paddingBottom: "calc(24px + var(--bottom))" }}>
              {mine.length === 0 ? <p className="m-0 text-[15px] text-muted">{s.hint}</p> : <div>{mine.map(row)}</div>}
              <p className="m-0 text-[13px] text-muted">{s.how}</p>
              <p className="m-0 text-[12px] text-muted">
                {s.source}{" "}
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">{s.sourceLink}</a>
              </p>
            </div>
          </section>
        </div>
      )}
    </FullScreen>
  );
}

function Bar({ of, label }: { of: { played: number; total: number }; label?: string }) {
  const share = of.played === 0 ? 0 : Math.max(2, (of.played / of.total) * 100);
  return (
    <span {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} className="block h-1.5 w-full overflow-hidden rounded-full bg-white/16">
      <span className="block h-full rounded-full bg-sg-signal transition-[width] duration-700" style={{ width: `${share}%` }} />
    </span>
  );
}

function CourseCard({ course, played, onScratch, onClose }: { course: NorwayCourse; played: Played | undefined; onScratch: () => void; onClose: () => void }) {
  const t = useT();
  const s = t.live.courseMap;
  const day = played && new Date(played.at);
  return (
    <article className={`flex animate-rise flex-col gap-3 rounded-[24px] p-4 ${FLOAT}`}>
      <div>
        <h2 className="m-0 text-[19px] leading-tight font-semibold">{course.name}</h2>
        <p role="status" className="m-0 mt-1 text-[14px] text-muted">
          {course.region} · {day ? fmt(played.auto ? s.playedAuto : s.played, { date: `${day.getDate()}. ${t.common.monthsShort[day.getMonth()]} ${day.getFullYear()}` }) : s.notPlayed}
        </p>
      </div>
      <div className="flex gap-2">
        {played ? (
          <PillButton variant="glass" onClick={() => unscratch(course.id)} className="flex-1">{s.unscratch}</PillButton>
        ) : (
          <PillButton variant="green" onClick={onScratch} className="flex-1">{s.scratch}</PillButton>
        )}
        <PillButton variant="glass" onClick={onClose}>{s.close}</PillButton>
      </div>
    </article>
  );
}
