"use client";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconCard } from "@/components/ui/icons";
import { itemsOf, sum, type Wallet } from "@/lib/domain/wallet";
import { minutesText } from "@/lib/duration";
import { useWallet } from "@/lib/hooks/useServices";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

export const bucketsText = (n: number, t: Dictionary) => (n === 1 ? t.live.lommebok.bucketsLine.one : fmt(t.live.lommebok.bucketsLine.some, { n }));

/** «5 bøtter · 3 timer simulator». Tom når det ikke er noe der. */
export function walletLine(w: Wallet, t: Dictionary): string {
  const s = t.live.lommebok;
  const [balls, sim, lesson] = [sum(itemsOf(w, "balls")), sum(itemsOf(w, "simulator")), sum(itemsOf(w, "lesson"))];
  return [balls > 0 && bucketsText(balls, t), sim > 0 && fmt(s.simulatorLine, { time: minutesText(sim, t) }), lesson > 0 && fmt(s.lessonLine, { time: minutesText(lesson, t) })].filter(Boolean).join(" · ");
}

/** Raden på Meg og i butikken. `filled`: bare når det er noe i den. */
export function WalletRow({ filled = false }: { filled?: boolean }) {
  const club = useClub();
  const t = useT();
  const s = t.live.lommebok;
  const wallet = useWallet(club);
  if (wallet?.state !== "ready") return null;
  const line = walletLine(wallet.data, t);
  if (filled && !line && wallet.data.codes.length === 0) return null;
  return (
    <GlassCard className="px-3.5">
      <GlassRow href={`/${club.slug}/meg/lommebok`} icon={IconCard} title={s.title} sub={line || s.row} last />
    </GlassCard>
  );
}
