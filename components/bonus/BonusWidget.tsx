"use client";
import { useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { ActionLink } from "@/components/ui/ActionLink";
import { IconBag, IconBalls, IconCart, IconCheck, IconCoach, IconFlag, IconGift, IconGroup, IconPin, IconScreen, IconStar } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { homeBonuses, nextPrize, progress, stepsLeft, type Bonus, type BonusPackage, type StepType } from "@/lib/domain/bonus";
import { useBonus, useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { demoBonus } from "@/lib/preview/demoData";
import { leftText } from "./BonusCard";
import { BonusRing } from "./parts";

const ICON: Record<StepType, typeof IconGift> = {
  baller: IconBalls, simulator: IconScreen, golfbil: IconCart, protime: IconCoach, kurs: IconGroup, kurs_protime: IconCoach,
  butikk: IconBag, innsjekk: IconPin, quiz: IconStar, pakker: IconGift, runde: IconFlag,
};

/**
 * Bonusene under Book på forsiden: startbonus, månedsbonus og sesongbonus som kort man blar mellom. Overskriften er navnet på den man ser.
 * Foreløpig bare hos testkundene. Har klubben ingen bonus ennå, eller er man ikke logget inn, vises et eksempel som er merket.
 */
export function BonusWidget() {
  const club = useClub();
  const s = useT().live.bonus;
  const now = useNow();
  const state = useBonus(club.syntriq?.slug ?? "");
  const [at, setAt] = useState(0);
  const strip = useRef<HTMLUListElement>(null);
  if (now === undefined) return <div aria-hidden className="h-[186px]" />;

  const real = state?.state === "ready" && state.data.packages.length > 0 ? state.data : null;
  const bonus: Bonus = real ?? demoBonus(now);
  const list = homeBonuses(bonus);
  const show = (i: number) => {
    const el = strip.current;
    const card = el?.children[i] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <section aria-labelledby="bonus" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <SectionHeader id="bonus" title={s.kind[(list[at] ?? list[0]!).kind]} size={19} />
          {!real && <span className="flex-none rounded-full bg-white/14 px-2 py-0.5 text-[11px] font-semibold text-white/90">{s.example}</span>}
        </span>
        {list.length > 1 && (
          <div role="group" aria-label={s.tabs} className="flex flex-none rounded-full bg-white/10 p-[3px]">
            {list.map((p, i) => (
              <button key={p.id} type="button" aria-pressed={i === at} onClick={() => show(i)} className="relative min-h-[30px] rounded-full px-3 text-[13px] font-semibold text-white/80 transition-colors before:absolute before:-inset-y-2 before:inset-x-0 aria-pressed:bg-white aria-pressed:text-on-white">
                {s.tab[p.kind]}
              </button>
            ))}
          </div>
        )}
      </div>
      <ul
        ref={strip}
        onScroll={(e) => {
          const el = e.currentTarget;
          // Kortene er litt smalere enn raden, så det siste når aldri helt fram til kanten.
          const max = el.scrollWidth - el.clientWidth;
          setAt(max > 0 ? Math.round((el.scrollLeft / max) * (list.length - 1)) : 0);
        }}
        className="no-scrollbar relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4"
      >
        {list.map((p) => (
          <li key={p.id} className={`shrink-0 snap-start ${list.length > 1 ? "w-[calc(100%-26px)]" : "w-full"}`}>
            <Goal bonus={bonus} p={p} now={now} href={`/${club.slug}/bonus`} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Goal({ bonus, p, now, href }: { bonus: Bonus; p: BonusPackage; now: number; href: string }) {
  const t = useT();
  const s = t.live.bonus;
  const { done, total } = progress(p);
  const prize = nextPrize(p);
  const all = done === total;
  const steps = p.steps.slice(0, 5);
  const n = stepsLeft(p);
  return (
    <ActionLink href={href} className="glass flex h-full flex-col gap-3 rounded-[24px] p-3.5 transition active:scale-[0.98]">
      <span className="flex items-center gap-3.5">
        <BonusRing done={done} total={total} size={62} label={fmt(s.ring, { done, total })} of={fmt(s.card.of, { n: total })} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline justify-between gap-2">
            <b className="truncate text-[17px] leading-tight font-semibold">{all ? s.completed : n === 1 ? s.togo.one : fmt(s.togo.some, { n })}</b>
            <span className="flex-none text-[12px] text-white/80">{leftText(p, now, t)}</span>
          </span>
          <span className="flex items-center gap-1.5 text-[13px] text-white/90">
            <IconGift size={15} className="flex-none text-sg-signal-soft" />
            <span className="truncate">{prize || (bonus.joined ? s.lead : s.card.joinPlain)}</span>
          </span>
        </span>
      </span>
      <span aria-hidden className="flex items-start gap-1.5">
        {steps.map((step) => {
          const Icon = step.status === "done" ? IconCheck : ICON[step.type];
          return (
            <span key={step.id} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className={`grid h-9 w-9 place-items-center rounded-full ${step.status === "done" ? "bg-sg-signal text-sg-green-deep" : step.status === "idle" ? "bg-white/12 text-white/85" : "bg-white/12 text-white ring-2 ring-sg-signal/70"}`}>
                <Icon size={17} strokeWidth={step.status === "done" ? 3 : 2} />
              </span>
              <span className="w-full truncate text-center text-[11px] text-white/85">{s.step[step.type]}</span>
              {step.need > 1 && <span className="-mt-0.5 text-[11px] font-semibold tabular">{fmt(s.count, { done: step.done, need: step.need })}</span>}
            </span>
          );
        })}
      </span>
    </ActionLink>
  );
}
