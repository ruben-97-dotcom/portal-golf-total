"use client";
import Link from "next/link";
import { SafeGolfLight } from "@/components/brand/SafeGolfLight";
import { SafeGolfLogo } from "@/components/brand/SafeGolfLogo";
import { IconArrowRight } from "@/components/ui/icons";
import { useSharing, useToday } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

/**
 * SafeGolf-boksen på forsiden, i SafeGolf sitt eget uttrykk (mørkegrønt glass, signalgrønt, Sora) – ikke Clubkey sitt.
 * Vises bare for klubber med SafeGolf. «Jeg skal ut og spille» åpner SafeGolf. Antall kameraer er demodata til fase 7.
 */
/** `short`: uten undertekst, når klubben har en påminnelse over boksen (forsiden skal være én skjerm). */
export function SafeGolfCard({ short = false }: { short?: boolean } = {}) {
  const club = useClub();
  const t = useT();
  const today = useToday(club.slug);
  const sharing = useSharing();
  const live = today?.safegolf?.camerasLive;
  return (
    <section aria-label={t.safegolf.title} className={`${short ? "" : "mt-1 "}flex flex-col gap-3 rounded-[28px] border border-white/8 bg-sg-glass px-4 pt-[18px] pb-4 font-sora text-sg-text shadow-card blur-bar`}>
      <div className="flex items-center justify-between gap-3">
        <SafeGolfLogo variant="negativ" height={20} />
        {(sharing === "on" || sharing === "outside") && (
          <span className="rounded-full bg-sg-signal px-2.5 py-1 text-[11px] font-bold text-sg-green-deep">{t.live.safegolf.sharingChip}</span>
        )}
        {live !== undefined && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sg-signal-tint px-2.5 py-1 text-[11px] font-bold text-sg-signal-soft">
            <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-sg-signal shadow-sg-dot" />
            {fmt(t.safegolf.camerasLive, { n: live })}
          </span>
        )}
      </div>
      <div className="flex flex-col">
        <h2 className="m-0 text-[26px] leading-[1.1] font-bold tracking-[-0.02em]">{t.safegolf.cardTitle}</h2>
        {!short && <p className="mt-0.5 text-[14px] leading-[1.35] text-sg-text-muted">{t.safegolf.cardTextLong}</p>}
      </div>
      <Link
        href={`/${club.slug}/safegolf`}
        className="flex min-h-[58px] items-center gap-3 rounded-full bg-sg-signal pr-[7px] pl-5 text-[17px] font-bold text-sg-green-deep transition active:scale-[0.98]"
      >
        <SafeGolfLight height={26} />
        <span className="flex-1">{t.safegolf.cta}</span>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-sg-green-deep text-sg-signal">
          <IconArrowRight size={18} strokeWidth={2.4} />
        </span>
      </Link>
    </section>
  );
}
