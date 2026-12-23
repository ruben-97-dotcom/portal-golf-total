"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ClubLogo } from "@/components/club/ClubLogo";
import { bookingWhen } from "@/components/live/parts";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconChevronRight, IconUser } from "@/components/ui/icons";
import { PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { splitBookings, type PortalBooking } from "@/lib/domain/portal";
import type { ClubConfig } from "@/lib/domain/types";
import { useAccount, useNow, useSelectedClub } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { HomeShell } from "./HomeShell";

type Row = { club: ClubConfig; booking: PortalBooking };

/** Det kommende hos alle klubbene man har booket hos, kontoen, og klubbene man sier man er medlem i. */
export function MyPage() {
  const t = useT();
  const s = t.front.me;
  const now = useNow();
  const account = useAccount();
  const selected = useSelectedClub();
  const [rows, setRows] = useState<Row[] | "failed" | undefined>();
  const clubs = getServices().clubs.list();
  const connected = clubs.filter((c) => c.syntriq);
  const mine = clubs.filter((c) => c.slug === selected || (c.syntriq && account?.clubs?.includes(c.syntriq.slug)));

  useEffect(() => {
    let on = true;
    const { portal, clubs: repo } = getServices();
    Promise.all(repo.list().filter((c) => c.syntriq).map(async (club) => ((await portal.mine(club.syntriq!.slug)) ?? []).map((booking) => ({ club, booking }))))
      .then((r) => on && setRows(r.flat()))
      .catch(() => on && setRows("failed"));
    return () => {
      on = false;
    };
  }, []);

  const upcoming = !Array.isArray(rows) || now === undefined ? [] : splitBookings(rows.map((r) => r.booking), now).upcoming.map((b) => rows.find((r) => r.booking === b)!);
  const home = connected.find((c) => c.slug === selected) ?? connected[0];
  return (
    <HomeShell title={t.nav.me} lead={s.lead}>
      <SectionHeader title={s.upcoming} />
      {rows === undefined || now === undefined ? (
        <div className="glass h-[76px] animate-pulse rounded-[22px]" aria-busy />
      ) : rows === "failed" ? (
        <GlassCard className="p-4 text-[14px]">{t.live.offline}</GlassCard>
      ) : upcoming.length === 0 ? (
        <GlassCard className="flex flex-col items-start gap-3 p-4 text-[14px] text-muted">
          {s.none}
          <PillLink href="/spill" variant="green">{s.find}</PillLink>
        </GlassCard>
      ) : (
        upcoming.map(({ club, booking }) => (
          <Link key={booking.id} href={`/${club.slug}/meg/bookinger`} className="glass flex min-h-[76px] items-center gap-3.5 rounded-[22px] p-2.5 pr-4 active:opacity-80">
            <ClubLogo club={club} size={52} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="truncate text-[16px] font-semibold">{booking.order?.lines.length ? fmt(t.live.butikk.orderNr, { n: booking.order.nr }) : booking.title}</b>
              <span className="truncate text-[13px] text-muted">{[bookingWhen(booking, now, t.common), club.name].filter(Boolean).join(" · ")}</span>
            </span>
            <IconChevronRight size={18} className="flex-none text-white/50" />
          </Link>
        ))
      )}
      {home && (
        <GlassCard className="mt-2 px-3.5">
          <GlassRow href={account ? `/${home.slug}/meg` : `/${home.slug}/logg-inn`} icon={IconUser} title={account ? account.name || account.email : s.signIn} sub={account ? s.account : s.signInSub} last />
        </GlassCard>
      )}
      {mine.length > 0 && (
        <>
          <SectionHeader title={s.clubs} className="mt-3" />
          {mine.map((c) => (
            <Link key={c.slug} href={`/${c.slug}`} className="glass flex min-h-[68px] items-center gap-3.5 rounded-[22px] p-2.5 pr-4 active:opacity-80">
              <ClubLogo club={c} size={48} />
              <b className="min-w-0 flex-1 truncate text-[16px] font-semibold">{c.name}</b>
              <IconChevronRight size={18} className="flex-none text-white/50" />
            </Link>
          ))}
        </>
      )}
    </HomeShell>
  );
}
