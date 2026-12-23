"use client";
import { useState } from "react";
import { PillButton } from "@/components/ui/PillButton";
import { BookingRejected, isoDate, osloTime, parseClock, type PortalBooking } from "@/lib/domain/portal";
import { earliestPickup, NOW_WINDOW_MS, pickupTooSoon, type Occasion, type ShopOrderInfo } from "@/lib/domain/shop";
import type { EpochMs } from "@/lib/domain/types";
import { formatTime } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";

type Texts = ReturnType<typeof useT>["live"]["butikk"];
const DAY = 24 * 3_600_000;

export const pickupChip = (on: boolean) => `flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[16px] px-3.5 text-left text-[14px] ${on ? "bg-white text-on-white" : "bg-white/10 text-white"}`;

/** Det som er skrevet i feltet, som tidspunkt. Til «nå» er det bare et klokkeslett: neste gang klokka er det. */
export function readPickup(value: string, occasion: Occasion, now: EpochMs): EpochMs | undefined {
  const [day = "", clock = ""] = occasion === "naa" ? [isoDate(new Date(now)), value] : value.split("T");
  const minutes = parseClock(clock.slice(0, 5));
  if (!day || minutes === null) return undefined;
  const at = osloTime(day, minutes);
  // Rett over midnatt. Ellers er et klokkeslett som er passert, en feil og ikke i morgen.
  return occasion === "naa" && at <= now && at + DAY - now <= NOW_WINDOW_MS ? at + DAY : at;
}

/** Hvorfor tiden ikke kan brukes, eller null. Databasen sjekker det samme. */
export function pickupProblem(at: EpochMs | null | undefined, occasion: Occasion, now: EpochMs, prepMin: number, s: Texts): string | null {
  if (at === null) return null;
  if (at === undefined) return s.pickupMissing;
  if (at <= now) return s.pickupPassed;
  if (pickupTooSoon(at, now, prepMin)) return fmt(s.pickupTooSoon, { time: formatTime(earliestPickup(now, prepMin)) });
  return occasion === "naa" && at > now + NOW_WINDOW_MS ? s.pickupTooFar : null;
}

export function PickupField({ value, occasion, now, onChange }: { value: string; occasion: Occasion; now: EpochMs; onChange: (v: string) => void }) {
  const s = useT().live.butikk;
  return (
    <label className="flex flex-col gap-1 text-left text-[13px] text-muted">
      {occasion === "naa" ? s.pickupClock : s.pickupTime}
      <input
        type={occasion === "naa" ? "time" : "datetime-local"}
        value={value}
        min={occasion === "naa" ? undefined : `${isoDate(new Date(now))}T00:00`}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full min-w-0 rounded-[14px] border border-white/16 bg-white/10 px-3.5 text-[16px] text-white outline-none focus:border-sg-signal"
      />
    </label>
  );
}

/** Endre når bestillingen hentes, til klubben har begynt på den. */
export function ChangePickup({ slug, booking: b, now }: { slug: string; booking: PortalBooking & { order: ShopOrderInfo }; now: EpochMs }) {
  const t = useT();
  const s = t.live.butikk;
  const o = b.order;
  const [open, setOpen] = useState(false);
  const [asap, setAsap] = useState(false);
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canAsap = !!o.change?.asap && o.pickupAt !== null;
  const earliest = earliestPickup(now, o.prepMin);

  async function save() {
    const clock = getServices().clock.now();
    const at = asap && canAsap ? null : readPickup(time, o.occasion, clock);
    const problem = pickupProblem(at, o.occasion, clock, o.prepMin, s);
    setError(problem);
    if (problem || at === undefined) return;
    setBusy(true);
    try {
      await getServices().portal.changePickup(slug, b.id, at);
      setOpen(false);
      setTime("");
      setAsap(false);
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.offline);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return <PillButton variant="glass" onClick={() => setOpen(true)}>{s.changePickup}</PillButton>;
  return (
    <div className="flex flex-col gap-2 rounded-[18px] bg-white/6 p-3 text-left text-[14px]">
      {canAsap && (
        <button type="button" aria-pressed={asap} onClick={() => { setAsap(true); setError(null); }} className={pickupChip(asap)}>
          <b className="font-semibold">{s.pickupAsap}</b>
          {o.prepMin > 0 && <span className="flex-none tabular">{fmt(s.about, { time: formatTime(earliest) })}</span>}
        </button>
      )}
      <PickupField value={time} occasion={o.occasion} now={now} onChange={(v) => { setTime(v); setAsap(false); setError(null); }} />
      {o.prepMin > 0 && <span className="text-[13px] text-muted">{fmt(s.prep, { n: o.prepMin, time: formatTime(earliest) })}</span>}
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      <PillButton disabled={busy} onClick={() => void save()}>{s.savePickup}</PillButton>
      <PillButton variant="glass" disabled={busy} onClick={() => setOpen(false)}>{s.keepPickup}</PillButton>
    </div>
  );
}
