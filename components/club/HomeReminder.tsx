"use client";
import { IconBag } from "@/components/ui/icons";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

/**
 * Klubbens påminnelse på forsiden (ClubConfig.homeReminder), f.eks. «Husk å registrere deg i proshopen før du går
 * ut og spiller». Et lite glasskort mellom været og SafeGolf-boksen. Klubber uten påminnelse ser ingenting.
 */
export function HomeReminder() {
  const club = useClub();
  const t = useT();
  if (!club.homeReminder) return null;
  return (
    <p role="note" className="glass m-0 flex min-h-[34px] items-center gap-2 rounded-full py-1.5 pr-3.5 pl-1.5 text-[13px] leading-tight font-medium">
      <span aria-hidden className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-warn text-on-white">
        <IconBag size={13} strokeWidth={2.4} />
      </span>
      <span>{t.home.reminders[club.homeReminder]}</span>
    </p>
  );
}
