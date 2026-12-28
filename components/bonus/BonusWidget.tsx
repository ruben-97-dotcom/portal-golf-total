"use client";
import { useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { ActionLink } from "@/components/ui/ActionLink";
import { IconCheck, IconChevronRight, IconGift } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { bonusHash, homeBonuses, progress, readyPrizes, totalProgress, type Bonus, type BonusPackage, type BonusStep } from "@/lib/domain/bonus";
import { useBonus, useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { demoBonus } from "@/lib/preview/demoData";
import { leftText, togoText } from "./BonusCard";
import { BonusRing, STEP_ICON } from "./parts";

/** Flere enn dette på ett kort blir en liste man må lete i. Resten står på bonussiden. */
const MAX = 6;

/**
 * Bonusene under Book på forsiden: ett kort for hver bonus (start, måned, kampanje, sesong) som man blar mellom, med alt som teller og hvor langt
 * man er kommet. Knappen under åpner hele oversikten. Foreløpig bare hos testkundene. Har klubben ingen bonus ennå, eller er man ikke logget inn,
 * vises et eksempel som er merket.
 */
export function BonusWidget() {
  const club = useClub();
  const s = useT().live.bonus;
  const now = useNow();
  const state = useBonus(club.syntriq?.slug ?? "");
  const [at, setAt] = useState(0);
  const strip = useRef<HTMLUListElement>(null);
  if (now === undefined) return <div aria-hidden className="h-[420px]" />;

  const real = state?.state === "ready" && state.data.packages.length > 0 ? state.data : null;
  const bonus: Bonus = real ?? demoBonus(now);
  const list = homeBonuses(bonus);
  const href = `/${club.slug}/bonus`;
  const ready = readyPrizes(bonus).length;
  const show = (i: number) => {
    const el = strip.current;
    const card = el?.children[i] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: card.offsetLeft - 16, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <section aria-labelledby="bonus" className="flex flex-col gap-2.5">
      <span className="flex items-center gap-2">
        <SectionHeader id="bonus" title={s.title} size={19} />
        {!real && <span className="flex-none rounded-full bg-white/14 px-2 py-0.5 text-[11px] font-semibold text-white/90">{s.example}</span>}
      </span>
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
            <Goal p={p} now={now} href={href + bonusHash(p.kind)} />
          </li>
        ))}
      </ul>
      {list.length > 1 && (
        <div role="group" aria-label={s.tabs} className="-my-1.5 flex justify-center">
          {list.map((p, i) => (
            <button key={p.id} type="button" aria-pressed={i === at} aria-label={fmt(s.show, { name: s.kind[p.kind] })} onClick={() => show(i)} className="grid h-8 min-w-8 place-items-center px-1">
              <span className={`h-2 rounded-full transition-all ${i === at ? "w-6 bg-white" : "w-2 bg-white/40"}`} />
            </button>
          ))}
        </div>
      )}
      <ActionLink href={href} className="glass flex min-h-[56px] items-center gap-3 rounded-[22px] py-2 pr-3.5 pl-3 transition active:scale-[0.98]">
        <span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-sg-signal text-sg-green-deep"><IconGift size={19} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-[15px] leading-tight font-semibold">{s.all.title}</b>
          <span className="truncate text-[13px] text-white/85">{[fmt(s.all.sub, totalProgress(bonus)), ready === 1 ? s.all.ready.one : ready ? fmt(s.all.ready.some, { n: ready }) : ""].filter(Boolean).join(" · ")}</span>
        </span>
        <IconChevronRight size={16} strokeWidth={2} className="flex-none text-white/60" />
      </ActionLink>
    </section>
  );
}

function Goal({ p, now, href }: { p: BonusPackage; now: number; href: string }) {
  const t = useT();
  const s = t.live.bonus;
  const { done, total } = progress(p);
  const steps = p.steps.slice(0, p.steps.length > MAX ? MAX - 1 : MAX);
  const left = leftText(p, now, t);
  return (
    <ActionLink href={href} className="glass flex h-full flex-col rounded-[24px] p-3.5 pb-2 transition active:scale-[0.99]">
      <span className="flex items-center gap-3.5">
        <BonusRing done={done} total={total} size={62} label={fmt(s.ring, { done, total })} of={fmt(s.card.of, { n: total })} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="text-[18px] leading-tight font-bold">{s.kind[p.kind]}</b>
          <span className="truncate text-[13px] leading-snug text-white/90">{togoText(p, t) || s.completed}</span>
          {left && <span className="text-[12.5px] leading-snug font-medium text-sg-signal-soft">{left}</span>}
        </span>
      </span>
      <ul className="mt-2 flex flex-col">
        {steps.map((x) => <Line key={x.id} of={x} />)}
        {p.steps.length > steps.length && <li className="border-t border-divider py-2 text-[13px] font-semibold text-white/85">{fmt(s.more, { n: p.steps.length - steps.length })}</li>}
      </ul>
    </ActionLink>
  );
}

/** Ett punkt: hva det er, og hvor langt man er kommet. */
function Line({ of: x }: { of: BonusStep }) {
  const s = useT().live.bonus;
  const Icon = STEP_ICON[x.type];
  const done = x.status === "done";
  return (
    <li className="flex min-h-[42px] items-center gap-2.5 border-t border-divider py-1.5">
      <span aria-hidden className={`grid h-[28px] w-[28px] flex-none place-items-center rounded-full ${done ? "bg-sg-signal text-sg-green-deep" : "bg-white/12"}`}>
        {done ? <IconCheck size={15} strokeWidth={3} /> : <Icon size={15} strokeWidth={2} />}
      </span>
      <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{x.name || s.step[x.type]}</span>
      {done ? (
        <span className="sr-only">{s.done}</span>
      ) : x.need > 1 ? (
        <span className="flex flex-none items-center gap-2 text-[13px] tabular">
          <span aria-hidden className="block h-1.5 w-12 overflow-hidden rounded-full bg-white/18"><span className="block h-full rounded-full bg-sg-signal" style={{ width: `${(100 * x.done) / x.need}%` }} /></span>
          {fmt(s.count, { done: x.done, need: x.need })}
        </span>
      ) : (
        x.status === "waiting" && <span className="flex-none text-[13px] text-white/85">{s.waiting}</span>
      )}
    </li>
  );
}
