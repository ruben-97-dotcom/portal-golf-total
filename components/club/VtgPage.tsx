"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck, IconPin } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { clockMin } from "@/lib/domain/booking";
import { nextCourses } from "@/lib/domain/courses";
import { formatDate, formatKr } from "@/lib/format";
import { useNow } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_VTG, demoSeatsLeft, setDemoCourseSignup } from "@/lib/preview/demoData";
import { Fact } from "./BookingParts";
import { useClub } from "./ClubContext";
import { MODULE_ICON } from "./moduleLinks";
import { ProCard } from "./ProtimePage";
import { Screen } from "./Screen";

const COURSES = 6;

/**
 * VTG-kurs (Veien til Golf): velg et kurs i sesongen, hvem du er (priskategori), se kursholderen og hva som er med,
 * og betal med Vipps. Ingen konto trengs: navn og telefon kommer fra Vipps-betalingen.
 * Prisene, stedet og innholdet står i klubbkonfigurasjonen (fra nettsiden); datoene og plassene er DEMODATA.
 */
export function VtgPage() {
  const club = useClub();
  const t = useT();
  const v = t.vtg;
  const router = useRouter();
  const now = useNow();
  useStatusBar("--ck-bg", "light");

  const vtg = club.vtg ?? DEMO_VTG;
  const teacher = club.pros?.[0];
  const [idx, setIdx] = useState<number | null>(null);
  const [priceIdx, setPriceIdx] = useState(0);
  const price = vtg.prices[priceIdx]!;
  const courses = now === undefined ? [] : nextCourses(new Date(now), vtg.schedule, COURSES);
  const firstOpen = courses.findIndex((_, i) => demoSeatsLeft(i, vtg.capacity) > 0);
  const sel = idx ?? (firstOpen >= 0 ? firstOpen : null);
  const hours = vtg.schedule.durMin / 60;
  const time = fmt(v.time, { from: clockMin(vtg.schedule.startMin), to: clockMin(vtg.schedule.startMin + vtg.schedule.durMin) });
  const dates = (c: Date[]) => (now === undefined ? "" : c.map((d) => formatDate(d, now, t.common)).join(c.length === 2 ? ` ${v.and} ` : ", "));

  function pay() {
    if (sel === null) return;
    const c = courses[sel]!;
    setDemoCourseSignup({ sessions: c.map((d) => d.getTime()), durMin: vtg.schedule.durMin, label: price.label, priceNok: price.priceNok });
    router.push(`/${club.slug}/kurs/bekreftet`);
  }

  return (
    <Screen bottom="sticky" background={false}>
      <div className="relative h-[300px]">
        <ClubPhoto src={club.images.kurs} icon={MODULE_ICON.kurs} className="absolute inset-0 h-full w-full" iconSize={48} />
        <div aria-hidden className="absolute inset-0" style={{ background: "var(--ck-hero-overlay)" }} />
        <div className="absolute inset-x-4 flex items-center justify-between" style={{ top: "calc(16px + env(safe-area-inset-top))" }}>
          <BackButton href={`/${club.slug}/book`} />
          <DemoBadge tone="onPhoto" />
        </div>
        <div className="photo-text absolute right-[18px] bottom-3 left-[18px] flex flex-col gap-1.5">
          <span className="flex gap-1.5">
            <Chip tone="green">{v.chips.vtg}</Chip>
            <Chip>{v.chips.beginner}</Chip>
          </span>
          <h1 className="m-0 text-[40px] leading-none font-bold headline">{v.title}</h1>
          <span className="text-[13px] text-muted">{v.lead}</span>
        </div>
      </div>

      <main className="mt-3 flex flex-col gap-3 px-4">
        <div className="grid grid-cols-3 gap-2">
          <Fact label={v.from} value={formatKr(Math.min(...vtg.prices.map((p) => p.priceNok)))} />
          <Fact label={v.format} value={fmt(v.formatValue, { n: vtg.schedule.sessions, h: hours })} />
          <Fact label={v.seats} value={fmt(v.seatsValue, { n: vtg.capacity })} />
        </div>
        <p className="m-0 text-[14px] leading-relaxed text-white/85">{v.intro}</p>

        <SectionHeader title={v.pick} size={18} aside={courses[0] ? fmt(v.pickSub, { year: courses[0][0]!.getFullYear() }) : undefined} className="mt-1" />
        <div role="radiogroup" aria-label={v.pick} className="flex flex-col gap-2">
          {now === undefined && <div className="glass h-[260px] rounded-[20px]" aria-busy />}
          {courses.map((c, i) => {
            const left = demoSeatsLeft(i, vtg.capacity);
            const on = i === sel;
            const leftText = left === 0 ? v.full : left === 1 ? v.oneLeft : fmt(v.left, { n: left });
            return (
              <button
                key={c[0]!.getTime()}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={left === 0}
                aria-label={fmt(v.sessionsAria, { dates: dates(c), left: leftText })}
                onClick={() => setIdx(i)}
                className={`flex min-h-[64px] items-center gap-3 rounded-[18px] px-4 py-3 text-left ${
                  on ? "bg-white text-on-white" : left === 0 ? "border border-white/6 bg-white/4 text-white/35" : "glass"
                }`}
              >
                <span className={`grid h-6 w-6 flex-none place-items-center rounded-full border-2 ${on ? "border-on-white" : "border-white/40"}`}>
                  {on && <span className="h-3 w-3 rounded-full bg-on-white" />}
                </span>
                <span className="flex flex-1 flex-col">
                  <b className="text-[15px] font-semibold">{dates(c)}</b>
                  <span className={`text-[12px] ${on ? "text-on-white-muted" : "text-white/70"}`}>{time}</span>
                </span>
                <span
                  className={`flex-none rounded-full px-2.5 py-1 text-[12px] font-bold ${
                    left === 0 ? "" : on ? "bg-sg-signal text-sg-green-deep" : left <= 2 ? "bg-warn/20 text-warn" : "bg-sg-signal/18 text-sg-signal-soft"
                  }`}
                >
                  {leftText}
                </span>
              </button>
            );
          })}
        </div>

        {vtg.prices.length > 1 && (
          <>
            <SectionHeader title={v.who} size={18} className="mt-1" />
            <div role="radiogroup" aria-label={v.who} className="flex flex-col gap-2">
              {vtg.prices.map((p, i) => {
                const on = i === priceIdx;
                return (
                  <button
                    key={p.label}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPriceIdx(i)}
                    className={`flex min-h-[56px] items-center justify-between gap-3 rounded-[18px] px-4 py-2.5 text-left ${on ? "bg-white text-on-white" : "glass"}`}
                  >
                    <span className="flex flex-col">
                      <b className="text-[15px] font-semibold">{p.label}</b>
                      {p.note && <span className={`text-[12px] ${on ? "text-on-white-muted" : "text-white/70"}`}>{p.note}</span>}
                    </span>
                    <b className="text-[17px] font-bold tabular">{formatKr(p.priceNok)}</b>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {teacher && (
          <>
            <SectionHeader title={v.teacher} size={18} className="mt-1" />
            <div className="glass flex items-center gap-3 rounded-[20px] p-2 pr-4">
              <div className="w-[88px] flex-none">
                <ProCard pro={teacher} on={false} aria={teacher.name} compact />
              </div>
              <span className="flex flex-col">
                <b className="text-[16px] font-semibold">{teacher.name}</b>
                <span className="text-[13px] text-white/75">{fmt(v.teacherSub, { role: teacher.role })}</span>
              </span>
            </div>
          </>
        )}

        <SectionHeader title={v.includes} size={18} className="mt-1" />
        <GlassCard as="section" className="flex flex-col gap-2.5 p-3.5">
          {vtg.includes.map((x) => (
            <div key={x} className="flex items-start gap-2.5 text-[14px]">
              <span className="mt-0.5 grid h-[22px] w-[22px] flex-none place-items-center rounded-full bg-sg-signal/18 text-sg-signal-soft">
                <IconCheck size={13} strokeWidth={2.8} />
              </span>
              {x}
            </div>
          ))}
          <div className="flex items-center gap-2.5 border-t border-white/10 pt-2.5 text-[14px]">
            <IconPin size={18} className="flex-none text-white/70" />
            <span>
              <span className="text-white/70">{v.where}: </span>
              {vtg.place}
            </span>
          </div>
        </GlassCard>
        <p className="m-0 text-[12px] leading-relaxed text-white/80">
          {v.noAccount} {v.terms}
        </p>
      </main>

      <StickyActionBar
        summary={
          <>
            <span className="truncate text-[12px] text-white/80">{sel === null || !courses[sel] ? " " : fmt(v.summary, { dates: dates(courses[sel]!), label: price.label })}</span>
            <b className="text-[20px] font-bold">{formatKr(price.priceNok)}</b>
          </>
        }
        action={
          <button
            type="button"
            onClick={pay}
            disabled={sel === null}
            className="inline-flex min-h-[54px] flex-none items-center rounded-full bg-vipps px-5 text-[16px] font-bold text-on-vipps transition active:scale-[0.97] disabled:opacity-60"
          >
            {sel === null ? v.pickCourse : v.pay}
          </button>
        }
      />
    </Screen>
  );
}

