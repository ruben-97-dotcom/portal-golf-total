"use client";
import Link from "next/link";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconExternal, IconLock } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import type { OfferAccess } from "@/lib/domain/membership";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";

/**
 * Øverst i butikken for alle som ikke er medlem i klubben (lib/domain/membership.ts): prisene vises, men bare
 * medlemmer kan kjøpe. Ikke innlogget: «Logg inn med Vipps». Gjest: lenke til klubbens side om medlemskap.
 * Ikke i gull: gull er bare for selve salget av pakker og klippekort.
 */
export function MembersOnlyCard({ access, className = "" }: { access: Exclude<OfferAccess, "member">; className?: string }) {
  const club = useClub();
  const t = useT();
  const m = t.membersOnly;
  const [busy, setBusy] = useState(false);
  const signIn = async () => {
    setBusy(true);
    try {
      await getServices().auth.signInWithVipps(club.slug);
    } finally {
      setBusy(false);
    }
  };
  return (
    <GlassCard className={`flex flex-col gap-3 p-4 ${className}`}>
      <span className="flex items-center gap-3">
        <span aria-hidden className="grid h-10 w-10 flex-none place-items-center rounded-full bg-white/12">
          <IconLock size={18} strokeWidth={2} />
        </span>
        <b className="text-[17px] font-semibold">{m.title}</b>
      </span>
      <p className="m-0 text-[14px] leading-[1.4] text-muted">{fmt(access === "signedOut" ? m.signedOut : m.guest, { club: club.shortName })}</p>
      {access === "signedOut" ? (
        <PillButton variant="vipps" onClick={signIn} disabled={busy} className="self-start">
          {t.common.signInVipps}
        </PillButton>
      ) : (
        <a href={club.website} target="_blank" rel="noopener noreferrer" className="glass inline-flex min-h-11 items-center gap-2 self-start rounded-full px-4 text-[14px] font-bold">
          {m.becomeMember}
          <IconExternal size={14} />
        </a>
      )}
    </GlassCard>
  );
}

/**
 * I stedet for «Kjøp» på et tilbud for den som ikke er medlem i klubben. Med `href` går den til butikken, der
 * kortet øverst forklarer hvorfor og lar dem logge inn.
 */
export function MembersOnlyBadge({ href }: { href?: string }) {
  const t = useT();
  const cls = "glass inline-flex min-h-[46px] items-center gap-1.5 rounded-full px-4 text-[13px] font-bold";
  const body = (
    <>
      <IconLock size={14} strokeWidth={2.2} />
      {t.membersOnly.badge}
    </>
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}
