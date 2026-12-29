"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck } from "@/components/ui/icons";
import { PillLink } from "@/components/ui/PillButton";
import { useT } from "@/lib/i18n/useT";
import { returnPath } from "@/lib/shopReturn";
import { LivePage, PickupNumber } from "./parts";
import { usePaymentResult } from "./usePaymentResult";

/**
 * Siden man kommer tilbake til etter Stripe: `/betaling?id=`. Adressen alene beviser ingenting. I mobilappen står denne
 * siden åpen mens man betaler i nettleseren. Betalte man fra butikken i SafeGolf, går man rett tilbake dit.
 */
export function PaymentPage() {
  const club = useClub();
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const cancelled = params.get("avbrutt") === "1";
  useEffect(() => {
    const back = returnPath(club.slug, id, cancelled);
    if (back) router.replace(back);
  }, [club.slug, id, cancelled, router]);
  return <Result id={id} cancelled={cancelled} />;
}

function Result({ id, cancelled }: { id: string; cancelled: boolean }) {
  const club = useClub();
  const s = useT().live;
  const { state, code, order, type, known } = usePaymentResult(club.syntriq!.slug, id, cancelled);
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
        {type === "pakke" && state === "betalt" && <p className="m-0 text-muted">{s.pakker.bought}</p>}
        {state === "betalt" && !known && <p className="m-0 text-muted">{s.pay.page.inApp}</p>}
      </GlassCard>
      {/* En bestilling i butikken følges i boblen, og står ikke i listen før den er hentet. */}
      {order ? <PillLink href={`/${club.slug}`}>{s.butikk.toHome}</PillLink> : type === "pakke" ? <PillLink href={`/${club.slug}/meg/lommebok`}>{s.pakker.seeMine}</PillLink> : <PillLink href={`/${club.slug}/meg/bookinger`}>{s.seeMine}</PillLink>}
    </LivePage>
  );
}
