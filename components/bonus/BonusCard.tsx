"use client";
import { useClub } from "@/components/club/ClubContext";
import { ActionLink } from "@/components/ui/ActionLink";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconChevronRight, IconGift } from "@/components/ui/icons";
import { daysLeft, featured, nextPrize, progress, readyPrizes, stepsLeft, type Bonus, type BonusPackage } from "@/lib/domain/bonus";
import type { EpochMs } from "@/lib/domain/types";
import { useAccount, useBonus, useNow } from "@/lib/hooks/useServices";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { BonusRing } from "./parts";

/** «Siste dag», «12 dager igjen», eller ingenting når bonusen ikke har noen slutt. */
export function leftText(p: BonusPackage, now: EpochMs, t: Dictionary): string {
  const n = daysLeft(p, now);
  const s = t.live.bonus.left;
  return n === null ? "" : n === 0 ? s.last : n === 1 ? s.one : fmt(s.some, { n });
}

/** «2 igjen: 2 bøtter baller». Tom når alt er gjort. */
export function togoText(p: BonusPackage, t: Dictionary): string {
  const s = t.live.bonus.togo;
  const n = stepsLeft(p);
  const prize = nextPrize(p);
  if (n === 0) return "";
  return n === 1 ? (prize ? fmt(s.oneTo, { prize }) : s.one) : prize ? fmt(s.someTo, { n, prize }) : fmt(s.some, { n });
}

/** Linja under navnet: en premie som er klar, ellers den neste man kan få. */
function cardLine(b: Bonus, p: BonusPackage, t: Dictionary): string {
  const s = t.live.bonus.card;
  const prize = nextPrize(p);
  if (!b.joined) return prize ? fmt(s.join, { prize }) : s.joinPlain;
  const ready = readyPrizes(b);
  if (ready.length) return ready.length === 1 ? fmt(s.ready, { prize: ready[0]!.name }) : fmt(s.readyMany, { n: ready.length });
  return togoText(p, t) || (prize ? fmt(s.prize, { prize }) : s.all);
}

/** Kortet på forsiden: ringen «3 av 4», premien og dager igjen. Bare for bekreftede medlemmer i klubber som har bonus. */
export function useHomeBonus(): Bonus | null {
  const club = useClub();
  const bonus = useBonus(club.syntriq?.slug ?? "");
  if (!club.syntriq || bonus?.state !== "ready" || !bonus.data.member || !featured(bonus.data)) return null;
  return bonus.data;
}
export function BonusCard({ bonus }: { bonus: Bonus }) {
  const club = useClub();
  const t = useT();
  const s = t.live.bonus;
  const now = useNow();
  const p = featured(bonus)!;
  const { done, total } = progress(p);
  return (
    <ActionLink href={`/${club.slug}/bonus`} className="glass flex min-h-[58px] items-center gap-3 rounded-[22px] py-1.5 pr-3 pl-2 transition active:scale-[0.98]">
      <BonusBadge joined={bonus.joined} done={done} total={total} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline justify-between gap-2">
          <b className="truncate text-[15px] leading-tight font-semibold">{p.name || s.kind[p.kind]}</b>
          {now !== undefined && <span className="flex-none text-[12px] text-white/80">{leftText(p, now, t)}</span>}
        </span>
        <span className="truncate text-[13px] text-white/85">{cardLine(bonus, p, t)}</span>
      </span>
      <IconChevronRight size={16} strokeWidth={2} className="flex-none text-white/50" />
    </ActionLink>
  );
}

function BonusBadge({ joined, done, total }: { joined: boolean; done: number; total: number }) {
  const s = useT().live.bonus;
  if (joined) return <BonusRing done={done} total={total} size={46} label={fmt(s.ring, { done, total })} of={fmt(s.card.of, { n: total })} />;
  return <span aria-hidden className="grid h-[46px] w-[46px] flex-none place-items-center rounded-full bg-sg-signal text-sg-green-deep"><IconGift size={22} /></span>;
}

/** Raden på Meg. Testkundene viser den også før man er logget inn, så man finner den. */
export function BonusRow() {
  const club = useClub();
  const t = useT();
  const s = t.live.bonus;
  const account = useAccount();
  const bonus = useBonus(club.syntriq!.slug);
  const out = account === null && club.test === true;
  if (!out && bonus?.state !== "ready") return null;
  const b = bonus?.state === "ready" ? bonus.data : null;
  const p = b && featured(b);
  const { done, total } = p ? progress(p) : { done: 0, total: 0 };
  const ready = b ? readyPrizes(b).length : 0;
  return (
    <GlassCard className="px-3.5">
      <GlassRow href={`/${club.slug}/bonus`} icon={IconGift} title={s.row} sub={!b ? s.rowOut : !b.joined ? s.rowJoin : ready > 1 ? fmt(s.card.readyMany, { n: ready }) : ready === 1 ? fmt(s.card.ready, { prize: readyPrizes(b)[0]!.name }) : p ? [s.kind[p.kind], togoText(p, t) || fmt(s.count, { done, need: total })].join(" · ") : s.lead} last />
    </GlassCard>
  );
}
