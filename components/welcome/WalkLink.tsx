"use client";
import { useClub } from "@/components/club/ClubContext";
import { IconChevronRight, IconWalk } from "@/components/ui/icons";
import { useT } from "@/lib/i18n/useT";

/** Turmodus i SafeGolf. Åpnes som en egen side, uten noe om kontoen: bare hvilken klubb man kom fra. */
const WALK = "https://app.safegolf.no/tur?fra=clubkey&klubb=";

export function WalkLink() {
  const club = useClub();
  const s = useT().live.account.front;
  return (
    <a href={WALK + club.slug} target="_top" rel="noreferrer" className="glass flex min-h-[64px] items-center gap-3 rounded-[22px] py-2.5 pr-3 pl-2.5 transition active:scale-[0.98]">
      <span aria-hidden className="grid h-11 w-11 flex-none place-items-center rounded-full bg-sg-signal/20 text-sg-signal-soft">
        <IconWalk size={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[15px] leading-tight font-semibold">{s.walkTitle}</b>
        <span className="text-[13px] leading-snug text-white/85">{s.walkText}</span>
      </span>
      <IconChevronRight size={18} className="flex-none text-white/70" />
    </a>
  );
}
