"use client";
import Link from "next/link";
import { useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCalendar, IconCheck, IconGroup, IconPlus } from "@/components/ui/icons";
import { useNow } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { formatKr } from "@/lib/format";
import { DEMO_SIMULATOR, getDemoBooking, type DemoBooking } from "@/lib/preview/demoData";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";
import { Screen } from "./Screen";

const pad = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;

/**
 * Booking bekreftet: grønn hake, dørkoden stort, sammendrag, kalender og invitasjon, og mersalg til rommet.
 * FORHÅNDSVISNING MED DEMODATA: dørkoden og bookingen er oppdiktet (lib/preview/demoData.ts), ingenting er lagret.
 */
export function BookedPage() {
  const club = useClub();
  const t = useT();
  const now = useNow();
  useStatusBar("--ck-bg", "light");
  const [b] = useState<DemoBooking>(
    () => getDemoBooking() ?? { dayOffset: 0, hour: 19, durationMin: 60, sim: Math.min(2, club.facts.simulators || 1), players: 2, payWithClip: true, priceNok: 300, upsell: false },
  );
  const s = t.booked;
  const sim = fmt(t.simulator.simName, { n: b.sim });
  const end = b.hour + b.durationMin / 60;
  const day = b.dayOffset === 0 ? t.common.today : now === undefined ? "" : t.common.weekdays[new Date(now + b.dayOffset * 86_400_000).getDay()]!;
  const opens = b.hour * 60 - DEMO_SIMULATOR.doorOpensMin;
  const clips = Math.ceil(b.durationMin / 60);

  function addToCalendar() {
    if (now === undefined) return;
    const start = new Date(now);
    start.setDate(start.getDate() + b.dayOffset);
    start.setHours(Math.floor(b.hour), (b.hour % 1) * 60, 0, 0);
    const stop = new Date(start.getTime() + b.durationMin * 60_000);
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Clubkey//NO",
      "BEGIN:VEVENT",
      `UID:${stamp(start)}-${club.slug}@clubkey.no`,
      `DTSTAMP:${stamp(new Date(now))}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(stop)}`,
      `SUMMARY:${sim} · ${club.name}`,
      `LOCATION:${fmt(s.whereValue, { sim })}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "simulator.ics";
    a.click();
  }

  async function invite() {
    const text = `${sim} · ${day} ${pad(b.hour)}–${pad(end)} · ${club.name}`;
    if (navigator.share) await navigator.share({ title: club.name, text }).catch(() => {});
    else await navigator.clipboard?.writeText(text).catch(() => {});
  }

  return (
    <Screen image={club.images.simulator}>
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
        <div className="flex flex-col items-center gap-1 rounded-[22px] bg-sg-signal p-4 text-sg-green-deep">
          <span className="text-[12px] font-bold tracking-[0.12em] uppercase">{s.code}</span>
          <span className="text-[44px] leading-none font-bold tracking-[0.14em] tabular">{DEMO_SIMULATOR.doorCode}</span>
          <span className="text-[12px] opacity-80">{fmt(s.validFrom, { time: `${String(Math.floor(opens / 60)).padStart(2, "0")}:${String(opens % 60).padStart(2, "0")}` })}</span>
        </div>
        <GlassCard className="flex flex-col gap-2.5 p-4 text-[14px]">
          <Row label={s.when} value={`${day} ${pad(b.hour)}–${pad(end)}`} />
          <Row label={s.where} value={fmt(s.whereValue, { sim })} />
          <Row label={s.players} value={String(b.players)} />
          <Row label={s.paid} value={b.payWithClip ? fmt(s.paidClips, { n: DEMO_SIMULATOR.clipsLeft - clips }) : formatKr(b.priceNok)} />
        </GlassCard>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={addToCalendar} className="glass flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] text-[14px] font-semibold">
            <IconCalendar size={18} />
            {s.calendar}
          </button>
          <button type="button" onClick={invite} className="glass flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] text-[14px] font-semibold">
            <IconGroup size={18} />
            {s.invite}
          </button>
        </div>
        {club.features.modules.butikk && !b.upsell && (
          <Link href={moduleHref(club, "butikk").href} className="glass flex items-center gap-3 rounded-[22px] p-2.5">
            <ClubPhoto src={club.images.butikk} icon={MODULE_ICON.butikk} className="h-[52px] w-[52px] flex-none rounded-[14px]" iconSize={22} />
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="text-[14px] font-semibold">{s.upsell}</b>
              <span className="truncate text-[12px] text-muted">{fmt(t.simulator.upsellSub, { price: formatKr(DEMO_SIMULATOR.upsellNok) })}</span>
            </span>
            <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-white text-on-white">
              <IconPlus size={15} />
            </span>
          </Link>
        )}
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
