"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { assetUrl } from "@/lib/assetUrl";
import { addDays, clockMin, lessonFits, lessonStarts } from "@/lib/domain/booking";
import type { ClubPro } from "@/lib/domain/types";
import { formatDate, formatKr } from "@/lib/format";
import { useAuth, useNow, useOfferAccess } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_OFFERS, demoProDay, setDemoProBooking } from "@/lib/preview/demoData";
import { getServices } from "@/lib/services";
import { Fact, Segmented } from "./BookingParts";
import { useClub } from "./ClubContext";
import { DatePicker } from "./DatePicker";
import { MODULE_ICON } from "./moduleLinks";
import { Screen } from "./Screen";

const PERIODS = [
  { id: "morning", from: 0, to: 12 * 60 },
  { id: "day", from: 12 * 60, to: 17 * 60 },
  { id: "evening", from: 17 * 60, to: 24 * 60 },
] as const;

/** Reserve når klubben ikke har lagt inn prisliste. */
const FALLBACK_LESSONS = [{ min: 30, priceNok: 500 }];

/**
 * Protime: velg pro (fra klubbens nettside, med portrett), dag, lengde, gjerne hva du vil jobbe med, og en ledig tid.
 * Proene og prisene står i klubbkonfigurasjonen; de ledige tidene er DEMODATA (lib/preview/demoData.ts) til
 * bookingmotoren kommer (fase 2). Å booke krever innlogging (Vipps).
 */
export function ProtimePage() {
  const club = useClub();
  const t = useT();
  const p = t.protime;
  const router = useRouter();
  const session = useAuth();
  const now = useNow();
  const member = useOfferAccess(club.slug) === "member";
  useStatusBar("--ck-bg", "light");

  const pros = club.pros ?? [];
  const lessons = club.proLessons?.length ? club.proLessons : FALLBACK_LESSONS;
  const [proIdx, setProIdx] = useState(0);
  const [day, setDay] = useState(0);
  const [lenIdx, setLenIdx] = useState(0);
  const [focus, setFocus] = useState<string[]>([]);
  const [start, setStart] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const pro = pros[proIdx];
  const lesson = lessons[lenIdx]!;

  const date = now === undefined ? null : addDays(new Date(now), day);
  const dayLabel = date && now !== undefined ? formatDate(date, now, t.common) : "";
  const proDay = date === null || !pro ? null : demoProDay(day, proIdx, date.getDay());
  const nowD = now === undefined ? null : new Date(now);
  const notBefore = nowD && day === 0 ? nowD.getHours() * 60 + nowD.getMinutes() + 60 : -Infinity;
  const starts = proDay ? lessonStarts(proDay.open, proDay.close) : [];
  const fits = (m: number) => proDay !== null && lessonFits(proDay.busy, m, lesson.min, proDay.close, notBefore);
  const bookable = starts.filter(fits);
  const sel = start !== null && bookable.includes(start) ? start : null;

  // Første gang: er dagen i dag forbi, gå til i morgen.
  const autoDay = useRef(false);
  useEffect(() => {
    if (now === undefined || autoDay.current) return;
    autoDay.current = true;
    if (day === 0 && bookable.length === 0) setDay(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now === undefined]);

  async function book() {
    if (sel === null || !pro) return;
    setBusy(true);
    try {
      if (!session) await getServices().auth.signInWithVipps(club.slug);
      setDemoProBooking({ dayOffset: day, startMin: sel, durMin: lesson.min, proId: pro.id, focus, priceNok: lesson.priceNok });
      router.push(`/${club.slug}/book/protime/bekreftet`);
    } finally {
      setBusy(false);
    }
  }

  const toggleFocus = (f: string) => setFocus((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));
  const first = pro?.name.split(" ")[0] ?? "";

  return (
    <Screen bottom="sticky" background={false}>
      <div className="relative h-[300px]">
        <ClubPhoto src={club.images.protime} icon={MODULE_ICON.protime} className="absolute inset-0 h-full w-full" iconSize={48} />
        <div aria-hidden className="absolute inset-0" style={{ background: "var(--ck-hero-overlay)" }} />
        <div className="absolute inset-x-4 flex items-center justify-between" style={{ top: "calc(16px + env(safe-area-inset-top))" }}>
          <BackButton href={`/${club.slug}/book`} />
          <DemoBadge tone="onPhoto" />
        </div>
        <div className="photo-text absolute right-[18px] bottom-3 left-[18px] flex flex-col gap-1.5">
          <span className="flex gap-1.5">
            <Chip tone="green">{p.chips.pga}</Chip>
            <Chip>{p.chips.oneToOne}</Chip>
          </span>
          <h1 className="m-0 text-[40px] leading-none font-bold headline">{p.title}</h1>
          <span className="text-[13px] text-muted">{fmt(p.place, { club: club.name })}</span>
        </div>
      </div>

      <main className="mt-3 flex flex-col gap-3 px-4">
        <div className="grid grid-cols-3 gap-2">
          <Fact label={p.from} value={formatKr(Math.min(...lessons.map((l) => l.priceNok)))} />
          <Fact label={p.length} value={lessons.map((l) => l.min).join(" / ") + " min"} />
          <Fact label={p.pros} value={fmt(p.prosValue, { n: pros.length })} />
        </div>

        {pros.length > 0 && (
          <>
            <SectionHeader title={p.pickPro} size={18} aside={p.pickProSub} className="mt-1" />
            <div role="radiogroup" aria-label={p.pickPro} className="grid grid-cols-2 gap-2.5">
              {pros.map((pr, i) => (
                <ProCard key={pr.id} pro={pr} on={i === proIdx} onPick={() => setProIdx(i)} aria={fmt(p.proAria, { name: pr.name, role: pr.role })} />
              ))}
            </div>
          </>
        )}

        <SectionHeader title={p.pickDay} size={18} aside={dayLabel} className="mt-1" />
        {now === undefined ? <div className="glass h-[330px] rounded-[22px]" aria-busy /> : <DatePicker now={now} value={day} onChange={setDay} />}

        {lessons.length > 1 && (
          <>
            <SectionHeader title={p.pickLength} size={18} className="mt-1" />
            <Segmented label={p.pickLength} value={lenIdx} onChange={setLenIdx} options={lessons.map((l) => ({ title: fmt(p.lengthOpt, { min: l.min }), sub: formatKr(l.priceNok) }))} />
          </>
        )}

        <SectionHeader title={p.slots} size={18} aside={pro ? fmt(p.slotsFor, { name: first }) : undefined} className="mt-1" />
        {now !== undefined && proDay === null && pro && <p className="glass m-0 rounded-[18px] px-4 py-3 text-[14px] text-muted">{fmt(p.off, { name: first })}</p>}
        {now !== undefined && proDay !== null && bookable.length === 0 && <p className="glass m-0 rounded-[18px] px-4 py-3 text-[14px] text-muted">{p.noneFree}</p>}
        {proDay !== null && (
          <div role="radiogroup" aria-label={p.slots} className="flex flex-col gap-3">
            {PERIODS.map((per) => {
              const list = starts.filter((m) => m >= per.from && m < per.to);
              if (!list.length) return null;
              return (
                <div key={per.id} className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold tracking-[0.08em] text-white/60 uppercase">{p.periods[per.id]}</span>
                  <div className="grid grid-cols-4 gap-2">
                    {list.map((m) => {
                      const free = now !== undefined && fits(m);
                      const on = free && m === sel;
                      return (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          disabled={!free}
                          aria-label={fmt(free ? p.slotAria : p.takenAria, { time: clockMin(m) })}
                          onClick={() => setStart(m)}
                          className={`h-[50px] rounded-[14px] text-[16px] font-bold tabular ${
                            on ? "bg-sg-signal text-sg-green-deep" : free ? "border border-white/16 bg-white/10" : "border border-white/6 bg-white/4 text-white/30 line-through"
                          }`}
                        >
                          {clockMin(m)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <SectionHeader title={p.focus} size={18} aside={p.focusSub} className="mt-1" />
        <div className="flex flex-wrap gap-2">
          {p.focusOptions.map((f) => {
            const on = focus.includes(f);
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                onClick={() => toggleFocus(f)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ${on ? "bg-white text-on-white" : "glass"}`}
              >
                {on && <IconCheck size={14} strokeWidth={2.8} />}
                {f}
              </button>
            );
          })}
        </div>

        {member && (
          <Link href={`/${club.slug}/butikk`} className="glass flex items-center justify-between gap-3 rounded-[18px] px-4 py-3 text-[13px]">
            <span>
              {p.tip} <b className="font-semibold">{fmt(p.tipStrong, { price: formatKr(DEMO_OFFERS.protime5.priceNok / 5) })}</b>
            </span>
            <span className="flex-none font-semibold text-sg-signal-soft">{p.tipLink}</span>
          </Link>
        )}

        <SectionHeader title={p.included} size={18} className="mt-1" />
        <GlassCard as="section" className="flex flex-col gap-3 p-3.5">
          {p.steps.map((step, i) => (
            <div key={step.title} className="flex items-start gap-3">
              <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-sg-signal/18 text-[13px] font-bold text-sg-signal-soft">{i + 1}</span>
              <span className="flex flex-col">
                <b className="text-[15px] font-semibold">{step.title}</b>
                <span className="text-[12px] text-white/80">{step.sub}</span>
              </span>
            </div>
          ))}
        </GlassCard>
        <p className="text-[12px] leading-relaxed text-white/80">{p.terms}</p>
      </main>

      <StickyActionBar
        summary={
          <>
            <span className="truncate text-[12px] text-white/80">{sel === null ? " " : fmt(p.summary, { day: dayLabel, time: clockMin(sel), name: first })}</span>
            <b className="text-[20px] font-bold">{formatKr(lesson.priceNok)}</b>
          </>
        }
        action={
          <button
            type="button"
            onClick={book}
            disabled={busy || sel === null || session === undefined}
            className="inline-flex min-h-[54px] flex-none items-center rounded-full bg-sg-signal px-6 text-[16px] font-bold text-sg-green-deep transition active:scale-[0.97] disabled:opacity-60"
          >
            {sel === null ? p.pickTime : fmt(p.bookAt, { time: clockMin(sel) })}
          </button>
        }
      />
    </Screen>
  );
}

/** Proen med portrett (eller initialer), navn og tittel. Valgt kort får grønn ring og hake. */
/** `compact`: bare portrettet (navnet står ved siden av). */
export function ProCard({ pro, on, onPick, aria, compact = false }: { pro: ClubPro; on: boolean; onPick?: () => void; aria: string; compact?: boolean }) {
  const initials = pro.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  const Tag = onPick ? "button" : "div";
  return (
    <Tag
      {...(onPick ? { type: "button" as const, role: "radio", "aria-checked": on, onClick: onPick, "aria-label": aria } : {})}
      className={`relative flex flex-col gap-2 rounded-[20px] text-left ${compact ? "" : "glass p-2"} ${on ? "ring-2 ring-sg-signal" : ""}`}
    >
      <span className="relative block aspect-square overflow-hidden rounded-[14px] bg-white/8">
        {pro.image ? (
          <img src={assetUrl(pro.image)} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center text-[34px] font-bold text-white/70">{initials}</span>
        )}
        {on && (
          <span className="absolute top-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full bg-sg-signal text-sg-green-deep">
            <IconCheck size={15} strokeWidth={3} />
          </span>
        )}
      </span>
      {!compact && (
        <span className="flex flex-col px-1 pb-1">
          <b className="text-[15px] leading-tight font-semibold">{pro.name}</b>
          <span className="text-[12px] text-white/75">{pro.role}</span>
        </span>
      )}
    </Tag>
  );
}
