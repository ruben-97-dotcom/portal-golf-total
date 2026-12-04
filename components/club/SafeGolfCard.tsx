"use client";
import Link from "next/link";
import { SafeGolfLight } from "@/components/brand/SafeGolfLight";
import { SafeGolfLogo } from "@/components/brand/SafeGolfLogo";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

/**
 * SafeGolf-kortet på forsiden, i SafeGolf sitt eget uttrykk (mørkegrønt, signalgrønt, Sora) – ikke Clubkey sitt.
 * Vises bare for klubber med SafeGolf. Hele kortet åpner SafeGolf.
 */
export function SafeGolfCard() {
  const club = useClub();
  const t = useT();
  return (
    <Link
      href={`/${club.slug}/safegolf`}
      className="flex items-center gap-3 rounded-[18px] bg-sg-green py-3 pr-3 pl-4 font-sora transition active:scale-[0.99]"
    >
      <span className="min-w-0 flex-1">
        <SafeGolfLogo variant="negativ" height={17} />
        <span className="mt-1.5 block text-[13px] leading-snug font-semibold text-sg-text-muted">{t.safegolf.cardText}</span>
      </span>
      <span className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-sg-signal pr-2.5 pl-4 text-[14px] font-bold text-sg-green-deep">
        {t.safegolf.openShort}
        <SafeGolfLight height={24} />
      </span>
    </Link>
  );
}
