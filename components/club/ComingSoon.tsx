"use client";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconKey } from "@/components/ui/icons";
import { PillLink } from "@/components/ui/PillButton";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

/** Plassholder for moduler som bygges i en senere fase. */
export function ComingSoon({ phase }: { phase: number }) {
  const club = useClub();
  const t = useT();
  return (
    <div className="px-4">
      <GlassCard className="flex flex-col items-center rounded-[26px] p-6 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-[16px] bg-glass-soft">
          <IconKey size={28} />
        </span>
        <h2 className="mt-4 text-[22px] font-semibold tight">{t.coming.title}</h2>
        <p className="mt-2 text-[14px] text-muted">{fmt(t.coming.text, { phase })}</p>
        <PillLink href={`/${club.slug}`} variant="green" size="lg" className="mt-6">
          {t.coming.backHome}
        </PillLink>
      </GlassCard>
    </div>
  );
}
