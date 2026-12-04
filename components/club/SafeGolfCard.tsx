"use client";
import Link from "next/link";
import { SafeGolfLogo } from "@/components/brand/SafeGolfLogo";
import { IconArrowRight } from "@/components/ui/icons";
import type { SafeGolfLive } from "@/lib/domain/types";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

/**
 * SafeGolf-kortet på forsiden, i SafeGolf sitt eget uttrykk (banegrønt, signalgrønt, Sora) – ikke Clubkey sitt.
 * Vises bare for klubber med SafeGolf. Tallene er antall, aldri personer.
 */
export function SafeGolfCard({ live }: { live: SafeGolfLive | null | undefined }) {
  const club = useClub();
  const t = useT();
  const stats = live
    ? [
        { n: live.camerasLive, label: t.safegolf.cameras },
        { n: live.holesWithPeople, label: t.safegolf.holes },
        { n: live.greenkeepersOut, label: t.safegolf.greenkeepers },
      ]
    : null;

  return (
    <section aria-labelledby="safegolf-kort" className="rounded-[22px] border border-sg-border bg-sg-green p-5 font-sora text-sg-paper">
      <div className="flex items-center justify-between gap-3">
        <SafeGolfLogo variant="negativ" height={22} />
        <span className="rounded-full border border-sg-border px-3 py-1 text-[11px] font-semibold tracking-[0.14em] whitespace-nowrap text-sg-pill-text uppercase">
          {t.safegolf.pill}
        </span>
      </div>
      <h2 id="safegolf-kort" className="mt-5 text-[24px] leading-tight font-bold tracking-[-0.02em]">
        {t.safegolf.cardTitle}
      </h2>
      <p className="mt-2 text-[15px] leading-snug text-sg-text-muted">{t.safegolf.cardText}</p>

      {stats ? (
        <ul className="mt-5 grid grid-cols-3 gap-2">
          {stats.map((s) => (
            <li key={s.label} className="rounded-[18px] border border-sg-border bg-sg-surface px-3 pt-2.5 pb-3">
              <span className="block text-[22px] leading-tight font-bold tabular">{s.n}</span>
              <span className="mt-1 block text-[12px] leading-tight text-sg-text-muted">{s.label}</span>
            </li>
          ))}
        </ul>
      ) : live === undefined ? (
        <div className="mt-5 h-[76px] animate-pulse rounded-[18px] bg-sg-surface" aria-busy />
      ) : null}

      <Link
        href={`/${club.slug}/safegolf`}
        className="mt-5 flex h-14 items-center justify-between rounded-2xl bg-sg-signal pr-1.5 pl-5 text-[17px] font-bold text-sg-green-deep transition active:scale-[0.99]"
      >
        {t.safegolf.open}
        <span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-sg-green-deep text-sg-signal">
          <IconArrowRight size={20} />
        </span>
      </Link>
    </section>
  );
}
