"use client";
import { useT } from "@/lib/i18n/useT";
import { SafeGolfLogo } from "./SafeGolfLogo";

/** Merket «SafeGolf-klubb» på klubbforsiden. I SafeGolf sitt eget uttrykk: banegrønn, signalgrønn, Sora. */
export function SafeGolfBadge() {
  const t = useT();
  return (
    <div
      className="inline-flex items-center gap-3 rounded-2xl bg-sg-forest py-2 pr-4 pl-3 font-sora text-sg-paper"
      title={t.club.safegolfClubLong}
    >
      <SafeGolfLogo variant="negativ" height={16} />
      <span className="h-4 w-px bg-sg-paper/30" aria-hidden />
      <span className="text-[13px] font-semibold tracking-tight">{t.club.safegolfClub}</span>
      <span className="h-2 w-2 rounded-full bg-sg-signal" aria-hidden />
    </div>
  );
}
