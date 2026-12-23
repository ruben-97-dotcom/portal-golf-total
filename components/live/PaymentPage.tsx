"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck } from "@/components/ui/icons";
import { PillLink } from "@/components/ui/PillButton";
import { BookingRejected, type PaymentStatus } from "@/lib/domain/portal";
import type { ShopOrderInfo } from "@/lib/domain/shop";
import { clearCart } from "@/lib/hooks/useCart";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { LivePage, PickupNumber } from "./parts";

const POLL_MS = 3000;
/** Stripe-siden er åpen i 35 minutter. */
const GIVE_UP_MS = 35 * 60_000;

/**
 * Siden man kommer tilbake til etter Stripe: `/betaling?id=`. Spør serveren til betalingen er avgjort (serveren spør
 * Stripe). Adressen alene beviser ingenting. I mobilappen står denne siden åpen mens man betaler i nettleseren.
 */
export function PaymentPage() {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const s = useT().live;
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const cancelled = params.get("avbrutt") === "1";
  const [state, setState] = useState<PaymentStatus | "checking" | "error">("checking");
  const [code, setCode] = useState<string | null>(null);
  const [order, setOrder] = useState<ShopOrderInfo | null>(null);
  const [known, setKnown] = useState(true);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let on = true;
    const portal = getServices().portal;
    const started = getServices().clock.now();
    async function check() {
      try {
        const got = await portal.paymentStatus(id);
        const bookingId = got.bookingId;
        let status = got.status;
        if (!on) return;
        // Man gikk tilbake uten å betale: slipp varene i butikken, så andre kan kjøpe dem.
        if (status === "venter" && cancelled) status = (await portal.releaseShop(slug, bookingId).catch(() => null)) ?? status;
        if (!on) return;
        setState(status === "venter" && cancelled ? "avbrutt" : status);
        if (status === "betalt") {
          const mine = (await portal.mine(slug).catch(() => null))?.find((b) => b.id === bookingId);
          if (!on) return;
          setKnown(!!mine);
          setCode(mine?.code ?? null);
          setOrder(mine?.order ?? null);
          if (mine?.type === "butikk") clearCart(slug);
        }
        if (status !== "venter" || cancelled) return;
      } catch (e) {
        if (!on) return;
        setState("error");
        if (e instanceof BookingRejected) return;
      }
      if (getServices().clock.now() - started < GIVE_UP_MS) timer = setTimeout(check, POLL_MS);
    }
    void check();
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [id, slug, cancelled]);

  const text = s.pay.page[state];
  return (
    <LivePage title={text.title} lead={club.name} back={`/${club.slug}`}>
      {state === "betalt" && (
        <span className="grid h-[72px] w-[72px] place-items-center self-center rounded-full bg-sg-signal text-sg-green-deep shadow-sg-check">
          <IconCheck size={34} strokeWidth={2.8} />
        </span>
      )}
      {code && (
        <div className="flex flex-col items-center gap-1 rounded-[22px] bg-sg-signal p-4 text-sg-green-deep">
          <span className="text-[13px] font-bold">{s.code}</span>
          <span className="text-[44px] leading-none font-bold tracking-[0.14em] tabular">{code}</span>
        </div>
      )}
      {order && <PickupNumber order={order} />}
      <GlassCard className="flex flex-col gap-2 p-4 text-[14px]">
        <p aria-live="polite" className="m-0">{text.text}</p>
        {order && <p className="m-0 text-muted">{s.butikk.follow}</p>}
        {state === "betalt" && !known && <p className="m-0 text-muted">{s.pay.page.inApp}</p>}
      </GlassCard>
      {/* En bestilling i butikken følges i boblen, og står ikke i listen før den er hentet. */}
      {order ? <PillLink href={`/${club.slug}`}>{s.butikk.toHome}</PillLink> : <PillLink href={`/${club.slug}/meg/bookinger`}>{s.seeMine}</PillLink>}
    </LivePage>
  );
}
