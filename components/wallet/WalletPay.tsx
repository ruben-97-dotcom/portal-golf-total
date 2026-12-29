"use client";
import { useEffect, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { useLoad } from "@/components/live/parts";
import { PillButton } from "@/components/ui/PillButton";
import { BookingRejected, canUseCredit, type PortalBooking, type TimeResource } from "@/lib/domain/portal";
import type { EpochMs } from "@/lib/domain/types";
import { itemsOf, type WalletFit } from "@/lib/domain/wallet";
import { minutesText } from "@/lib/duration";
import { formatKr } from "@/lib/format";
import { useWallet } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";

/** Betaling fra lommeboka. Klubben og bookingen får bare vite at timen er betalt med tilgodehavende. */

/** Dekker lommeboka timen man har valgt? null når man ikke har noe der, eller svaret ikke er her ennå. */
export function useFit(pick: { resource: TimeResource; date: string; startMin: number } | null): WalletFit | null {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const wallet = useWallet(club);
  const has = !!pick && pick.resource.priceNok > 0 && wallet?.state === "ready" && itemsOf(wallet.data, pick.resource.kind === "protime" ? "lesson" : "simulator").length > 0;
  const key = has ? `${pick.resource.id}.${pick.date}.${pick.startMin}` : "";
  const [fit, setFit] = useState<{ key: string; value: WalletFit | null }>({ key: "", value: null });
  useEffect(() => {
    if (!key || !pick) return;
    let on = true;
    getServices().wallet.fits(slug, pick.resource, pick.date, pick.startMin).then((value) => on && setFit({ key, value }), () => on && setFit({ key, value: null }));
    return () => {
      on = false;
    };
    // `key` er valget.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, key]);
  return key && fit.key === key ? fit.value : null;
}

/** Valget mellom lommeboka og vanlig betaling, når man booker. */
export function PayChoice({ fit, priceNok, credit, onChange }: { fit: WalletFit; priceNok: number; credit: boolean; onChange: (credit: boolean) => void }) {
  const t = useT();
  const s = t.live.lommebok.pay;
  if (!fit.enough) return fit.have > 0 ? <p className="glass m-0 rounded-[18px] px-4 py-3 text-[14px]">{fmt(s.short, { have: minutesText(fit.have, t), need: minutesText(fit.need, t) })}</p> : null;
  const option = (value: boolean, title: string, sub: string) => (
    <button type="button" role="radio" aria-checked={credit === value} onClick={() => onChange(value)} className={`glass flex min-h-[62px] items-center gap-3 rounded-[22px] px-4 py-2.5 text-left ${credit === value ? "!border-sg-signal bg-sg-signal/12" : ""}`}>
      <span aria-hidden className={`grid h-6 w-6 flex-none place-items-center rounded-full border-2 ${credit === value ? "border-sg-signal" : "border-white/40"}`}>{credit === value && <span className="h-3 w-3 rounded-full bg-sg-signal" />}</span>
      <span className="flex min-w-0 flex-col">
        <b className="text-[16px] font-semibold">{title}</b>
        <span className="text-[13px] text-muted">{sub}</span>
      </span>
    </button>
  );
  return (
    <div role="radiogroup" aria-label={s.title} className="flex flex-col gap-2">
      {option(true, s.credit, fmt(s.creditSub, { need: minutesText(fit.need, t) }))}
      {option(false, fmt(s.normal, { price: formatKr(priceNok) }), t.live.pay.after)}
    </div>
  );
}

/** Knappen på en booking som ikke er betalt, når lommeboka dekker den. */
export function WalletPayButton({ booking: b, now, onPaid }: { booking: PortalBooking; now: EpochMs; onPaid: () => void }) {
  const club = useClub();
  const wallet = useWallet(club);
  const time = wallet?.state === "ready" && wallet.data.items.some((i) => i.kind !== "balls");
  return time && canUseCredit(b, now) ? <PayFromWallet booking={b} onPaid={onPaid} /> : null;
}

function PayFromWallet({ booking: b, onPaid }: { booking: PortalBooking; onPaid: () => void }) {
  const slug = useClub().syntriq!.slug;
  const t = useT();
  const s = t.live.lommebok.pay;
  const [loaded] = useLoad(`${slug}.${b.id}`, () => getServices().wallet.fitsBooking(slug, b.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (loaded.state !== "ready" || !loaded.data.enough) return null;
  async function pay() {
    setBusy(true);
    setError(null);
    try {
      await getServices().wallet.pay(slug, b.id);
      onPaid();
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.offline);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-1.5">
      <PillButton size="lg" disabled={busy} onClick={pay}>{busy ? t.live.sending : s.credit}</PillButton>
      <span className="text-[12px] text-muted">{fmt(s.creditSub, { need: minutesText(loaded.data.need, t) })}</span>
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
    </div>
  );
}
