"use client";
import { useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCalendar, IconCheck } from "@/components/ui/icons";
import { addDays, clockMin } from "@/lib/domain/booking";
import { formatDate, formatKr } from "@/lib/format";
import { useNow } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getDemoProBooking, type DemoProBooking } from "@/lib/preview/demoData";
import { useClub } from "./ClubContext";
import { ProCard } from "./ProtimePage";
import { Screen } from "./Screen";

/**
 * Protimen er booket: grønn hake, proen med portrett, når, hvor, lengde, fokus og betalt.
 * FORHÅNDSVISNING MED DEMODATA: bookingen er ikke lagret (lib/preview/demoData.ts).
 */
export function ProBookedPage() {
  const club = useClub();
  const t = useT();
  const s = t.proBooked;
  const now = useNow();
  useStatusBar("--ck-bg", "light");
  const lesson = club.proLessons?.[0] ?? { min: 30, priceNok: 500 };
  const [b] = useState<DemoProBooking>(
    () => getDemoProBooking() ?? { dayOffset: 1, startMin: 10 * 60, durMin: lesson.min, proId: club.pros?.[0]?.id ?? "", focus: [], priceNok: lesson.priceNok },
  );
  const pro = club.pros?.find((p) => p.id === b.proId);
  const day = now === undefined ? "" : formatDate(addDays(new Date(now), b.dayOffset), now, t.common);

  function addToCalendar() {
    if (now === undefined) return;
    const start = addDays(new Date(now), b.dayOffset);
    start.setMinutes(b.startMin);
    const stop = new Date(start.getTime() + b.durMin * 60_000);
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Clubkey//NO",
      "BEGIN:VEVENT",
      `UID:protime-${stamp(start)}-${club.slug}@clubkey.no`,
      `DTSTAMP:${stamp(new Date(now))}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(stop)}`,
      `SUMMARY:${t.protime.title}${pro ? ` · ${pro.name}` : ""} · ${club.name}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "protime.ics";
    a.click();
  }

  return (
    <Screen image={club.images.protime}>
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
        {pro && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold tracking-[0.08em] text-white/60 uppercase">{s.with}</span>
            <div className="w-[160px]">
              <ProCard pro={pro} on={false} aria={pro.name} />
            </div>
          </div>
        )}
        <GlassCard className="flex flex-col gap-2.5 p-4 text-[14px]">
          <Row label={s.when} value={`${day} ${clockMin(b.startMin)}`} />
          <Row label={s.where} value={fmt(s.whereValue, { club: club.shortName })} />
          <Row label={s.length} value={fmt(s.lengthValue, { min: b.durMin })} />
          {b.focus.length > 0 && <Row label={s.focus} value={b.focus.join(", ")} />}
          <Row label={s.paid} value={formatKr(b.priceNok)} />
        </GlassCard>
        <button type="button" onClick={addToCalendar} className="glass flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] text-[14px] font-semibold">
          <IconCalendar size={18} />
          {s.calendar}
        </button>
      </main>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{label}</span>
      <b className="text-right font-semibold">{value}</b>
    </div>
  );
}
