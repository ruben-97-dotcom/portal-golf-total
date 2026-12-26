"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconCourse, IconFlag, IconSearch } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { NORWAY_COURSES } from "@/config/norway/courses";
import { progress, searchCourses, type NorwayCourse, type Played } from "@/lib/domain/courseMap";
import { scratch, seen, unscratch, usePlayedCourses } from "@/lib/hooks/usePlayedCourses";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { NorwayMap, type Focus } from "./NorwayMap";
import { LivePage } from "./parts";

const MAX_HITS = 12;

/** Inngangen på Meg, både i klubben og på forsiden. */
export function CourseMapRow({ clubSlug }: { clubSlug: string }) {
  const s = useT().live.courseMap;
  const n = usePlayedCourses()?.length ?? 0;
  return (
    <GlassCard className="px-3.5">
      <GlassRow href={`/${clubSlug}/meg/baner`} icon={IconFlag} title={s.row} sub={n === 0 ? s.rowNone : fmt(s.rowSome, { n, total: NORWAY_COURSES.length })} last />
    </GlassCard>
  );
}

/** Meg → Mine baner: skrapekartet. Alt ligger bare på telefonen (lib/hooks/usePlayedCourses.ts). */
export function CourseMapPage() {
  const club = useClub();
  const t = useT();
  const s = t.live.courseMap;
  const stored = usePlayedCourses();
  const played = useMemo(() => stored ?? [], [stored]);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<Focus>(null);
  const [animate, setAnimate] = useState<ReadonlySet<string>>(new Set());
  const [fresh, setFresh] = useState<NorwayCourse[]>([]);
  const [query, setQuery] = useState("");
  const top = useRef<HTMLDivElement>(null);

  // Skrapt i SafeGolf siden sist: vis dem frem én gang.
  useEffect(() => {
    const ids = (stored ?? []).filter((p) => p.fresh).map((p) => p.id);
    if (ids.length === 0) return;
    const list = NORWAY_COURSES.filter((c) => ids.includes(c.id));
    setAnimate((a) => new Set([...a, ...ids]));
    setFresh(list);
    setFocus({ courses: list });
    seen();
  }, [stored]);

  const show = useCallback((courses: readonly NorwayCourse[], id: string | null) => {
    setSelected(id);
    setFocus({ courses });
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);
  const total = progress(NORWAY_COURSES, played);
  const course = NORWAY_COURSES.find((c) => c.id === selected);
  const hits = searchCourses(NORWAY_COURSES, query);
  const mine = [...played].sort((a, b) => b.at - a.at).flatMap((p) => NORWAY_COURSES.find((c) => c.id === p.id) ?? []);
  const row = (c: NorwayCourse, i: number, list: NorwayCourse[]) => (
    <GlassRow key={c.id} icon={played.some((p) => p.id === c.id) ? IconFlag : IconCourse} title={c.name} sub={c.region} onClick={() => show([c], c.id)} last={i === list.length - 1} />
  );
  return (
    <LivePage title={s.title} lead={s.lead} back={`/${club.slug}/meg`} bottom="nav">
      <div ref={top} className="flex scroll-mt-4 flex-col gap-3">
        <div className="flex flex-col gap-2 px-1">
          <p className="m-0 flex items-baseline gap-2">
            <b className="text-[34px] leading-none font-bold tabular">{total.played}</b>
            <span className="text-[15px] text-muted">{fmt(s.count, { total: total.total })}</span>
          </p>
          <Bar of={total} label={fmt(s.progress, { n: total.played, total: total.total })} />
        </div>
        {fresh.length > 0 && (
          <GlassCard className="flex flex-col gap-1 p-4">
            <b role="status" className="text-[17px] font-semibold">{s.fresh}</b>
            {fresh.map((c) => <span key={c.id} className="text-[14px] text-muted">{fmt(s.freshSub, { name: c.name })}</span>)}
          </GlassCard>
        )}
        <NorwayMap played={played} animate={animate} selected={selected} focus={focus} onSelect={setSelected}>
          {course && (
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
          )}
        </NorwayMap>
        <p className="m-0 px-1 text-[13px] text-muted">{s.hint}</p>
      </div>

      <label className="mt-2 flex h-[50px] items-center gap-2.5 rounded-full border border-glass-border bg-glass px-4">
        <IconSearch size={18} className="flex-none text-muted" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={s.search} aria-label={s.search} className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
      </label>
      {query.trim() && (
        <>
          <p role="status" className="m-0 px-1 text-[13px] text-muted">{hits.length === 0 ? s.noResults : `${fmt(s.results, { n: hits.length })}${hits.length > MAX_HITS ? `. ${s.more}` : ""}`}</p>
          {hits.length > 0 && <GlassCard className="px-3.5">{hits.slice(0, MAX_HITS).map(row)}</GlassCard>}
        </>
      )}

      <SectionHeader title={s.regions} className="mt-2" />
      <GlassCard className="px-3.5">
        {total.regions.map((r, i) => (
          <button key={r.region} type="button" onClick={() => show(NORWAY_COURSES.filter((c) => c.region === r.region), null)} className={`flex min-h-[58px] w-full flex-col justify-center gap-1.5 text-left ${i === total.regions.length - 1 ? "" : "border-b border-divider"}`}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold">{r.region}</span>
              <span className="text-[13px] text-muted tabular">{r.played} / {r.total}</span>
            </span>
            <Bar of={r} />
          </button>
        ))}
      </GlassCard>

      {mine.length > 0 && (
        <>
          <SectionHeader title={s.mine} className="mt-2" />
          <GlassCard className="px-3.5">{mine.map(row)}</GlassCard>
        </>
      )}
      <p className="m-0 mt-1 px-1 text-[13px] text-muted">{s.how}</p>
      <p className="m-0 px-1 text-[12px] text-muted">
        {s.source}{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">{s.sourceLink}</a>
      </p>
    </LivePage>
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
    <article className="flex flex-col gap-3 rounded-[20px] border border-glass-border bg-bg p-3.5">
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
