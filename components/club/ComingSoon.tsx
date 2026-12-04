"use client";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { Card } from "@/components/ui/Card";
import { IconKey } from "@/components/ui/icons";
import { PrimaryLink } from "@/components/ui/PrimaryButton";
import { useClub } from "./ClubContext";

/** Plassholder for moduler som bygges i en senere fase. */
export function ComingSoon({ phase }: { phase: number }) {
  const club = useClub();
  const t = useT();
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <Card as="div" className="p-6 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-navy-tint text-navy-ink">
          <IconKey size={28} />
        </span>
        <h2 className="mt-4 text-[22px] font-extrabold tight">{t.coming.title}</h2>
        <p className="mt-2 text-ink-2">{fmt(t.coming.text, { phase })}</p>
        <PrimaryLink href={`/${club.slug}`} className="mt-6">
          {t.coming.backHome}
        </PrimaryLink>
      </Card>
    </div>
  );
}
