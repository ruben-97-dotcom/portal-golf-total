"use client";
import { Card } from "@/components/ui/Card";
import type { UpcomingBooking } from "@/lib/domain/types";
import { formatCountdown, formatDay, formatTime } from "@/lib/format";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

/** Medlemmets neste booking: når, hva, og koden i en mørk boks. Bare når det finnes en booking. */
export function NextBookingCard({ booking }: { booking: UpcomingBooking | null | undefined }) {
  const t = useT();
  const now = useNow();
  if (!booking || now === undefined) return null;

  const when = `${formatDay(booking.startsAt, now, t.common)} · ${formatCountdown(booking.startsAt - now, t.common)}`;
  const type = t.home.cards[booking.module];

  return (
    <Card className="flex items-center gap-4 p-4" aria-label={`${type} ${formatTime(booking.startsAt)}`}>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-accent">{when}</p>
        <p className="mt-0.5 text-[40px] leading-[1.02] font-extrabold headline tabular">{formatTime(booking.startsAt)}</p>
        <p className="mt-1 truncate text-[14px] text-muted">{fmt(t.home.booking.duration, { name: booking.resourceName, min: booking.durationMin })}</p>
      </div>
      {booking.code && (
        <div className="shrink-0 rounded-[14px] bg-ink px-4 pt-2 pb-2.5 text-center text-on-ink">
          <p className="text-[11px] font-bold tracking-[0.12em] uppercase opacity-80">{t.home.booking.code}</p>
          <p className="mt-0.5 text-[26px] leading-none font-extrabold tracking-[0.08em] tabular">{booking.code}</p>
        </div>
      )}
    </Card>
  );
}
