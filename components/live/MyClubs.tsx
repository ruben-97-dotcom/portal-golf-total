"use client";
import Link from "next/link";
import { ClubLogo } from "@/components/club/ClubLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconChevronRight, IconCourse } from "@/components/ui/icons";
import { PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { memberClubs } from "@/lib/domain/account";
import { useAccount } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useProviders } from "./AccountParts";

/**
 * Alle klubbene man har sagt at man er medlem i, med det klubben har svart. Et trykk åpner klubben. Brukes på begge
 * Meg-sidene. `current` er klubben man står i, `loginSlug` klubben valget endres fra.
 */
export function MyClubs({ loginSlug, current }: { loginSlug: string; current?: string }) {
  const s = useT().live.account;
  const account = useAccount();
  const providers = useProviders();
  if (account === undefined || (account === null && !providers?.length)) return null;
  const { list, other } = memberClubs(getServices().clubs.list(), account);
  const empty = list.length === 0 && !other;
  return (
    <section aria-labelledby="mine-klubber" className="mt-2 flex flex-col gap-2.5">
      <SectionHeader id="mine-klubber" title={s.myClubs} />
      {empty && <GlassCard className="p-4 text-[14px] text-muted">{account === null ? s.myClubsSignedOut : account.clubs ? s.notMemberShort : s.notAnswered}</GlassCard>}
      {list.map(({ club, status }) => (
        <Link key={club.slug} href={`/${club.slug}`} className="glass flex min-h-[68px] items-center gap-3.5 rounded-[22px] p-2.5 pr-4 active:opacity-80">
          <ClubLogo club={club} size={48} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="text-[16px] leading-tight font-semibold">{club.name}</b>
            {status && <span className={`text-[13px] ${status === "bekreftet" ? "text-sg-signal-soft" : "text-muted"}`}>{s.status[status]}</span>}
            {club.slug === current && <span className="text-[12px] text-muted">{s.here}</span>}
          </span>
          <IconChevronRight size={18} className="flex-none text-white/50" />
        </Link>
      ))}
      {other && (
        <GlassCard className="flex min-h-[68px] items-center gap-3.5 p-2.5 pr-4">
          <span className="grid h-12 w-12 flex-none place-items-center rounded-[14px] bg-glass-soft"><IconCourse size={22} /></span>
          <span className="text-[16px] font-semibold">{s.otherClubShort}</span>
        </GlassCard>
      )}
      {account && <PillLink href={`/${loginSlug}/logg-inn`} variant="glass" size="sm" className="!min-h-11 self-start">{account.clubs ? s.changeClubs : s.choose}</PillLink>}
    </section>
  );
}
