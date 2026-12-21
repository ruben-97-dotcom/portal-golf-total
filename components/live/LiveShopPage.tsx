"use client";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconBag } from "@/components/ui/icons";
import { PillLink } from "@/components/ui/PillButton";
import { useT } from "@/lib/i18n/useT";
import { LivePage } from "./parts";

/** Butikken hos klubber koblet til portalen. TODO: salg via portalen. Til da: «Kommer snart», aldri demopriser. */
export function LiveShopPage() {
  const club = useClub();
  const s = useT().live.butikk;
  return (
    <LivePage title={s.title} lead={s.lead} back={`/${club.slug}`} bottom="nav">
      <GlassCard className="flex flex-col items-center rounded-[26px] p-6 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-[16px] bg-glass-soft">
          <IconBag size={28} />
        </span>
        <h2 className="mt-4 text-[22px] font-semibold tight">{s.soon}</h2>
        <p className="mt-2 text-[14px] text-muted">{s.soonText}</p>
        {club.features.modules.ballmaskin && (
          <PillLink href={`/${club.slug}/baller`} variant="green" size="lg" className="mt-6">
            {s.balls}
          </PillLink>
        )}
      </GlassCard>
    </LivePage>
  );
}
