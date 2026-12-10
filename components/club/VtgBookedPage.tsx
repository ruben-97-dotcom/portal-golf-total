"use client";
import { useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCalendar, IconCheck } from "@/components/ui/icons";
import { clockMin } from "@/lib/domain/booking";
import { formatDate, formatKr } from "@/lib/format";
import { useNow } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { useT } from "@/lib/i18n/useT";
import { getDemoCourseSignup, type DemoCourseSignup } from "@/lib/preview/demoData";
import { useClub } from "./ClubContext";
import { Screen } from "./Screen";

/**
 * Påmeldt VTG-kurs: grønn hake, samlingene, hva du gjør før kurset, betalt, og alle samlingene i kalenderen.
 * FORHÅNDSVISNING MED DEMODATA: påmeldingen er ikke lagret (lib/preview/demoData.ts).
 */
export function VtgBookedPage() {
  const club = useClub();
  const t = useT();
  const s = t.vtgBooked;
  const now = useNow();
  useStatusBar("--ck-bg", "light");
  const [b] = useState<DemoCourseSignup | null>(() => getDemoCourseSignup());

  function addToCalendar() {
    if (now === undefined || !b) return;
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const events = b.sessions.flatMap((ms, i) => [
      "BEGIN:VEVENT",
      `UID:vtg-${ms}-${i}-${club.slug}@clubkey.no`,
      `DTSTAMP:${stamp(new Date(now))}`,
      `DTSTART:${stamp(new Date(ms))}`,
      `DTEND:${stamp(new Date(ms + b.durMin * 60_000))}`,
      `SUMMARY:${t.vtg.title} ${i + 1}/${b.sessions.length} · ${club.name}`,
      "END:VEVENT",
    ]);
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clubkey//NO", ...events, "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "vtg-kurs.ics";
    a.click();
  }

  return (
    <Screen image={club.images.kurs}>
      <div className="flex items-center justify-between px-4" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
        <BackButton href={`/${club.slug}/book`} label={t.common.close} />
        <DemoBadge tone="onPhoto" />
      </div>
      <main className="mt-[22px] flex flex-col gap-3.5 px-4">
        <span className="grid h-[72px] w-[72px] place-items-center self-center rounded-full bg-sg-signal text-sg-green-deep shadow-sg-check">
          <IconCheck size={34} strokeWidth={2.8} />
        </span>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="m-0 text-[32px] font-bold headline">{s.title}</h1>
          <span className="text-[14px] text-muted">{s.receipt}</span>
        </div>
        {b && now !== undefined && (
          <GlassCard className="flex flex-col gap-2.5 p-4 text-[14px]">
            <b className="text-[15px] font-semibold">{s.sessions}</b>
            {b.sessions.map((ms, i) => (
              <div key={ms} className="flex justify-between gap-3">
                <span className="text-muted">
                  {i + 1}. {formatDate(new Date(ms), now, t.common)}
                </span>
                <b className="font-semibold tabular">
                  {clockMin(new Date(ms).getHours() * 60 + new Date(ms).getMinutes())}–
                  {clockMin(new Date(ms).getHours() * 60 + new Date(ms).getMinutes() + b.durMin)}
                </b>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-white/10 pt-2.5">
              <span className="text-muted">
                {s.paid} · {b.label}
              </span>
              <b className="font-semibold">{formatKr(b.priceNok)}</b>
            </div>
          </GlassCard>
        )}
        <GlassCard className="flex flex-col gap-2.5 p-4 text-[14px]">
          <b className="text-[15px] font-semibold">{s.before}</b>
          {s.beforeSteps.map((x, i) => (
            <div key={x} className="flex items-start gap-2.5">
              <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-sg-signal/18 text-[12px] font-bold text-sg-signal-soft">{i + 1}</span>
              {x}
            </div>
          ))}
        </GlassCard>
        {b && (
          <button type="button" onClick={addToCalendar} className="glass flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] text-[14px] font-semibold">
            <IconCalendar size={18} />
            {s.calendar}
          </button>
        )}
      </main>
    </Screen>
  );
}
