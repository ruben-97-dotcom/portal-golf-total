"use client";
import { Card } from "@/components/ui/Card";
import type { UpcomingBooking } from "@/lib/domain/types";
import { formatCountdown, formatDay, formatTime } from "@/lib/format";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

/** Medlemmets neste booking: når (stort klokkeslett), hva, og koden i en oransje boks. Bare når det finnes en booking. */
export function NextBookingCard({ booking }: { booking: UpcomingBooking | null | undefined }) {
  const t = useT();
  const now = useNow();
  if (!booking || now === undefined) return null;

  const when = `${formatDay(booking.startsAt, now, t.common)} · ${formatCountdown(booking.startsAt - now, t.common)}`;
  const type = booking.module === "scooter" ? t.modules.scooter.title : t.home.tiles[booking.module];

  return (
    <Card className="flex items-center gap-4 p-5" aria-label={`${type} ${formatTime(booking.startsAt)}`}>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold text-accent-text">{when}</p>
        <p className="mt-1 font-numbers text-[56px] leading-[0.95] font-bold tabular">{formatTime(booking.startsAt)}</p>
        <p className="mt-1.5 truncate text-[15px] text-ink-2">{fmt(t.home.booking.duration, { name: booking.resourceName, min: booking.durationMin })}</p>
      </div>
      {booking.code && (
        <div className="shrink-0 rounded-[16px] bg-accent px-4 pt-2.5 pb-3 text-center text-on-accent">
          <p className="text-[11px] font-bold tracking-[0.14em] uppercase">{t.home.booking.code}</p>
          <p className="mt-0.5 font-numbers text-[32px] leading-none font-bold tracking-[0.06em] tabular">{booking.code}</p>
        </div>
      )}
    </Card>
  );
}
