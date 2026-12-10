"use client";
import { useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCalendar, IconCheck, IconGroup } from "@/components/ui/icons";
import { addDays } from "@/lib/domain/booking";
import { formatDate, formatKr } from "@/lib/format";
import { useNow } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_GOLFBIL, DEMO_SCOOTER, getDemoCartBooking, type DemoCartBooking, type VehicleKind } from "@/lib/preview/demoData";
import { pad } from "./BookingParts";
import { useClub } from "./ClubContext";
import { HomeReminder } from "./HomeReminder";
import { Screen } from "./Screen";

const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/**
 * Golfbilen er booket: grønn hake, koden til bilen stort, hvilken bil, når den skal leveres, og klubbens påminnelse.
 * FORHÅNDSVISNING MED DEMODATA: koden og bookingen er oppdiktet (lib/preview/demoData.ts), ingenting er lagret.
 */
export function GolfCartBookedPage({ kind = "golfbil" }: { kind?: VehicleKind }) {
  const club = useClub();
  const t = useT();
  const s = kind === "scooter" ? { ...t.cartBooked, ...t.scooterBooked } : t.cartBooked;
  const V = kind === "scooter" ? DEMO_SCOOTER : DEMO_GOLFBIL;
  const now = useNow();
  useStatusBar("--ck-bg", "light");
  const [b] = useState<DemoCartBooking>(() => (getDemoCartBooking()?.kind === kind ? getDemoCartBooking() : null) ?? { kind, dayOffset: 0, hour: 10, holes: 18, durationMin: 270, cartNok: 350, extras: [], priceNok: 350 });
  const day = now === undefined ? "" : formatDate(addDays(new Date(now), b.dayOffset), now, t.common);
  const opens = b.hour * 60 - V.codeOpensMin;
  const back = b.hour * 60 + b.durationMin;
  const holes = fmt(t.golfbil.holes, { n: b.holes });

  function addToCalendar() {
    if (now === undefined) return;
    const start = addDays(new Date(now), b.dayOffset);
    start.setHours(b.hour, 0, 0, 0);
    const stop = new Date(start.getTime() + b.durationMin * 60_000);
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Clubkey//NO",
      "BEGIN:VEVENT",
      `UID:${kind}-${stamp(start)}-${club.slug}@clubkey.no`,
      `DTSTAMP:${stamp(new Date(now))}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(stop)}`,
      `SUMMARY:${kind === "scooter" ? t.scooter.title : t.golfbil.title} · ${holes} · ${club.name}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = `${kind}.ics`;
    a.click();
  }

  async function share() {
    const text = `${kind === "scooter" ? t.scooter.title : t.golfbil.title} · ${day} ${pad(b.hour)} · ${holes} · ${club.name}`;
    if (navigator.share) await navigator.share({ title: club.name, text }).catch(() => {});
    else await navigator.clipboard?.writeText(text).catch(() => {});
  }

  return (
    <Screen image={club.images[kind]}>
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
          <span className="text-[44px] leading-none font-bold tracking-[0.14em] tabular">{V.code}</span>
          <span className="text-[12px] opacity-80">{fmt(s.validFrom, { time: clock(opens), day: day.toLocaleLowerCase("nb-NO") })}</span>
        </div>
        <HomeReminder />
        <GlassCard className="flex flex-col gap-2.5 p-4 text-[14px]">
          <Row label={s.when} value={`${day} ${pad(b.hour)}`} />
          <Row label={s.cart} value={fmt(s.cartValue, { n: V.cartNo })} />
          <Row label={s.round} value={holes} />
          <Row label={s.returnBy} value={clock(back)} />
          <Row label={s.paid} value={formatKr(b.priceNok)} />
        </GlassCard>
        {b.extras.length > 0 && (
          <GlassCard className="flex flex-col gap-2.5 p-4 text-[14px]">
            <b className="text-[15px] font-semibold">{s.extras}</b>
            {b.extras.map((x) => (
              <Row key={x.name} label={fmt(s.extraLine, { qty: x.qty, name: x.name })} value={formatKr(x.sumNok)} />
            ))}
            <Row label={s.cartPrice} value={formatKr(b.cartNok)} />
          </GlassCard>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={addToCalendar} className="glass flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] text-[14px] font-semibold">
            <IconCalendar size={18} />
            {s.calendar}
          </button>
          <button type="button" onClick={share} className="glass flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] text-[14px] font-semibold">
            <IconGroup size={18} />
            {s.share}
          </button>
        </div>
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
