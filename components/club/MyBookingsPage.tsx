"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconClock, IconInfo, IconPlus } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { basketCount, basketLines, basketTotal, type Basket } from "@/lib/domain/basket";
import { canAddExtras, extrasDeadline } from "@/lib/domain/booking";
import type { EpochMs } from "@/lib/domain/types";
import { formatDay, formatKr, formatTime } from "@/lib/format";
import { useAuth, useNow, useToday } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_REFRESHMENTS, demoMoreBookings, getDemoBookingExtras, setDemoBookingExtras } from "@/lib/preview/demoData";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";
import { MODULE_ICON } from "./moduleLinks";
import { RefreshmentPicker } from "./RefreshmentPicker";
import { Screen } from "./Screen";

interface MyBooking {
  id: string;
  module: "simulator" | "golfbil" | "protime";
  startsAt: EpochMs;
  durationMin: number;
  resource: string;
  code?: string;
  holes?: number;
}

/**
 * Den innloggedes kommende bookinger: den neste fra TodayService og resten fra demodataen, sortert etter tid.
 * `undefined` før hydrering, `null` uten innlogging.
 */
export function useMyBookings(): { list: MyBooking[]; now: EpochMs } | null | undefined {
  const club = useClub();
  const session = useAuth();
  const today = useToday(club.slug);
  const now = useNow();
  if (session === undefined || now === undefined) return undefined;
  if (!session) return null;
  const list: MyBooking[] = [];
  const next = today?.nextBooking;
  if (next && (next.module === "simulator" || next.module === "golfbil" || next.module === "protime")) {
    list.push({ id: next.id, module: next.module, startsAt: next.startsAt, durationMin: next.durationMin, resource: next.resourceName, code: next.code ?? undefined });
  }
  const m = club.features.modules;
  list.push(...demoMoreBookings(now, { carts: m.golfbil && club.facts.carts > 0, pro: m.protime ? club.pros?.[0]?.name : undefined }));
  return { list: list.sort((a, b) => a.startsAt - b.startsAt), now };
}

const qtyOf = (lines: { qty: number }[]) => lines.reduce((n, l) => n + l.qty, 0);

function TopBar({ href, label }: { href: string; label: string }) {
  return (
    <div className="flex items-center justify-between px-4" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
      <BackButton href={href} label={label} />
      <DemoBadge tone="onPhoto" />
    </div>
  );
}

function SignInCard() {
  const club = useClub();
  const t = useT();
  return (
    <GlassCard className="flex flex-col gap-3 p-4">
      <b className="text-[17px] font-semibold">{t.me.signedOut}</b>
      <p className="m-0 text-[14px] text-muted">{t.me.signedOutText}</p>
      <PillButton variant="vipps" className="self-start" onClick={() => getServices().auth.signInWithVipps(club.slug)}>
        {t.common.signInVipps}
      </PillButton>
    </GlassCard>
  );
}

/**
 * Meg → Bookinger: en enkel oversikt over det man har booket fremover. Hver booking viser når, hva og koden.
 * Golfbilen har «Legg til mat og drikke» frem til 24 timer før start (lib/domain/booking.ts → canAddExtras); etter
 * det står det at det er for sent. FORHÅNDSVISNING MED DEMODATA: bookingene er oppdiktet (lib/preview/demoData.ts).
 */
export function MyBookingsPage() {
  const club = useClub();
  const t = useT();
  const b = t.myBookings;
  const data = useMyBookings();
  useStatusBar("--ck-bg", "light");

  return (
    <Screen image={club.images.golfbil ?? club.images.hero}>
      <TopBar href={`/${club.slug}/meg`} label={t.common.back} />
      <header className="mt-3 px-[18px]">
        <h1 className="m-0 text-[38px] leading-none font-bold headline">{b.title}</h1>
        <p className="mt-1 text-[14px] text-muted">{b.sub}</p>
      </header>
      <main className="mt-5 flex flex-col gap-3 px-4">
        {data === null && <SignInCard />}
        {data && data.list.length === 0 && <p className="text-[14px] text-muted">{b.empty}</p>}
        {data?.list.map((x) => <BookingCard key={x.id} booking={x} now={data.now} />)}
        {data && (
          <PillLink href={`/${club.slug}/book`} variant="glass" className="mt-1 self-start">
            {b.bookMore}
          </PillLink>
        )}
      </main>
    </Screen>
  );
}

function BookingCard({ booking: x, now }: { booking: MyBooking; now: EpochMs }) {
  const club = useClub();
  const t = useT();
  const b = t.myBookings;
  const Icon = MODULE_ICON[x.module];
  const extras = x.module === "golfbil" ? getDemoBookingExtras(x.id) : [];
  const open = canAddExtras(x.startsAt, now);
  const deadline = extrasDeadline(x.startsAt);
  const detail = [x.resource, x.holes ? fmt(b.holes, { n: x.holes }) : fmt(b.minutes, { n: x.durationMin })].join(" · ");

  return (
    <GlassCard as="article" className="flex flex-col gap-3 p-3.5">
      <div className="flex items-center gap-3">
        <span className="flex w-[68px] flex-none flex-col items-center rounded-[14px] bg-white/10 py-2">
          <span className="text-[11px] font-semibold text-muted">{formatDay(x.startsAt, now, t.common)}</span>
          <b className="text-[19px] leading-tight font-bold tabular">{formatTime(x.startsAt)}</b>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-[16px] font-semibold">
            <Icon size={17} />
            {t.home.cards[x.module]}
          </span>
          <span className="truncate text-[13px] text-muted">{detail}</span>
        </span>
        {x.code && (
          <span className="flex flex-none flex-col items-end">
            <span className="text-[11px] text-muted">{b.code}</span>
            <b className="text-[18px] font-bold tracking-[0.1em] tabular">{x.code}</b>
          </span>
        )}
      </div>

      {x.module === "golfbil" && (
        <div className="flex flex-col gap-2 border-t border-divider pt-3">
          {extras.length > 0 && (
            <span className="text-[13px] text-sg-signal-soft">
              {fmt(b.extrasLine, { n: qtyOf(extras), items: qtyOf(extras) === 1 ? b.item : b.items, sum: formatKr(extras.reduce((s, l) => s + l.sumNok, 0)) })}
            </span>
          )}
          {open ? (
            <>
              <PillLink href={`/${club.slug}/meg/bookinger/mat?id=${encodeURIComponent(x.id)}`} variant="white" size="sm" className="self-start">
                <IconPlus size={15} />
                {extras.length ? b.changeExtras : b.addExtras}
              </PillLink>
              <span className="flex items-center gap-1.5 text-[12px] text-muted">
                <IconClock size={13} />
                {fmt(b.deadline, { day: formatDay(deadline, now, t.common).toLocaleLowerCase("nb-NO"), time: formatTime(deadline) })}
              </span>
            </>
          ) : (
            <span className="flex items-start gap-2 text-[12px] leading-snug text-muted">
              <IconInfo size={14} className="mt-px flex-none" />
              {b.tooLate}
            </span>
          )}
        </div>
      )}
    </GlassCard>
  );
}

/**
 * Legg til mat og drikke på en golfbilbooking (`?id=`). Fristen er 24 timer før start; er det mindre igjen, står det
 * at det er for sent, og man kan ikke velge noe. Betales med Vipps og står i bilen når man kommer.
 * FORHÅNDSVISNING MED DEMODATA: varene lagres bare i minnet.
 */
export function BookingExtrasPage() {
  const club = useClub();
  const t = useT();
  const e = t.bookingExtras;
  const router = useRouter();
  const id = useSearchParams().get("id");
  const data = useMyBookings();
  useStatusBar("--ck-bg", "light");
  const booking = data?.list.find((x) => x.id === id && x.module === "golfbil");
  const [basket, setBasket] = useState<Basket>(() => {
    const init: Record<string, number> = {};
    for (const l of id ? getDemoBookingExtras(id) : []) {
      const item = DEMO_REFRESHMENTS.find((r) => r.name === l.name);
      if (item) init[item.id] = l.qty;
    }
    return init;
  });
  const back = `/${club.slug}/meg/bookinger`;
  const open = booking && data ? canAddExtras(booking.startsAt, data.now) : false;
  const count = basketCount(basket);
  const sum = basketTotal(basket, DEMO_REFRESHMENTS);
  const deadline = booking ? extrasDeadline(booking.startsAt) : 0;

  const save = () => {
    if (!booking) return;
    setDemoBookingExtras(booking.id, basketLines(basket, DEMO_REFRESHMENTS).map((l) => ({ name: l.item.name, qty: l.qty, sumNok: l.sumNok })));
    router.push(back);
  };

  return (
    <Screen image={club.images.golfbil ?? club.images.hero} bottom={open ? "sticky" : "nav"}>
      <TopBar href={back} label={e.back} />
      <header className="mt-3 px-[18px]">
        <h1 className="m-0 text-[38px] leading-none font-bold headline">{e.title}</h1>
        <p className="mt-1 text-[14px] text-muted">{e.sub}</p>
      </header>
      <main className="mt-5 flex flex-col gap-3 px-4">
        {data === null && <SignInCard />}
        {data && !booking && <p className="text-[14px] text-muted">{e.notFound}</p>}
        {data && booking && (
          <>
            <BookingCardSummary booking={booking} now={data.now} />
            <GlassCard className={`flex items-start gap-3 p-3.5 ${open ? "" : "ring-1 ring-warn"}`}>
              <span aria-hidden className={`grid h-8 w-8 flex-none place-items-center rounded-full ${open ? "bg-sg-signal/18 text-sg-signal-soft" : "bg-warn/20 text-warn"}`}>
                <IconClock size={16} />
              </span>
              <span className="flex flex-col gap-0.5">
                <b className="text-[15px] font-semibold">{open ? e.rule : e.closedTitle}</b>
                <span className="text-[13px] leading-snug text-muted">
                  {open ? fmt(e.deadline, { day: formatDay(deadline, data.now, t.common).toLocaleLowerCase("nb-NO"), time: formatTime(deadline) }) : `${e.rule} ${e.closedText}`}
                </span>
              </span>
            </GlassCard>
            {open && <RefreshmentPicker items={DEMO_REFRESHMENTS} basket={basket} onChange={setBasket} intro={e.intro} />}
            {!open && (
              <PillLink href={back} variant="white" className="self-start">
                {e.back}
              </PillLink>
            )}
          </>
        )}
      </main>
      {open && booking && data && (
        <StickyActionBar
          summary={
            <>
              <span className="truncate text-[12px] text-white/80">
                {count ? fmt(e.summary, { n: count, items: count === 1 ? t.myBookings.item : t.myBookings.items, day: formatDay(booking.startsAt, data.now, t.common).toLocaleLowerCase("nb-NO"), time: formatTime(booking.startsAt) }) : e.none}
              </span>
              <b className="text-[20px] font-bold tabular">{formatKr(sum)}</b>
            </>
          }
          action={
            <PillButton variant="vipps" size="lg" onClick={save} disabled={count === 0 && getDemoBookingExtras(booking.id).length === 0}>
              {e.pay}
            </PillButton>
          }
        />
      )}
    </Screen>
  );
}

/** Bookingen øverst på mat-og-drikke-siden: når, hvilken bil og hvor mange hull. */
function BookingCardSummary({ booking: x, now }: { booking: MyBooking; now: EpochMs }) {
  const t = useT();
  const Icon = MODULE_ICON[x.module];
  return (
    <GlassCard className="flex items-center gap-3 p-3.5">
      <span aria-hidden className="grid h-10 w-10 flex-none place-items-center rounded-full bg-white/12">
        <Icon size={19} />
      </span>
      <span className="flex min-w-0 flex-col">
        <b className="text-[15px] font-semibold">
          {formatDay(x.startsAt, now, t.common)} {formatTime(x.startsAt)}
        </b>
        <span className="truncate text-[13px] text-muted">
          {[x.resource, x.holes ? fmt(t.myBookings.holes, { n: x.holes }) : ""].filter(Boolean).join(" · ")}
        </span>
      </span>
    </GlassCard>
  );
}
