"use client";
import { Card } from "@/components/ui/Card";
import type { UpcomingBooking } from "@/lib/domain/types";
import { formatCountdown, formatDay, formatTime } from "@/lib/format";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

/** Medlemmets neste booking: når, hva og koden. Vises bare når medlemmet har en booking. */
export function NextBookingCard({ booking }: { booking: UpcomingBooking | null | undefined }) {
  const t = useT();
  const now = useNow();
  if (!booking || now === undefined) return null;

  const when = `${formatDay(booking.startsAt, now, t.common)} · ${formatCountdown(booking.startsAt - now, t.common)}`;
  const type = booking.module === "scooter" ? t.modules.scooter.title : t.home.tiles[booking.module];

  return (
    <Card className="rounded-[26px] p-5" aria-label={`${type} ${formatTime(booking.startsAt)}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-bold tracking-[0.12em] text-brass-text uppercase">{when}</p>
        <span className="rounded-full bg-navy-tint px-3 py-1 text-[13px] font-bold text-navy-ink">{type}</span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[44px] leading-none font-extrabold tight tabular">{formatTime(booking.startsAt)}</p>
          <p className="mt-2 truncate text-[15px] text-ink-2">{fmt(t.home.booking.duration, { name: booking.resourceName, min: booking.durationMin })}</p>
        </div>
        {booking.code && (
          <div className="shrink-0 text-right">
            <p className="text-[12px] font-bold tracking-[0.1em] text-ink-2 uppercase">{t.home.booking.code}</p>
            <p className="mt-1 text-[26px] leading-none font-extrabold tracking-[0.18em] tabular">{booking.code}</p>
          </div>
        )}
      </div>
    </Card>
  );
}
