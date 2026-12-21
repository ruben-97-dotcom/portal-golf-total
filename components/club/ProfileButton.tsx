"use client";
import Link from "next/link";
import { useState } from "react";
import { initialsOf } from "@/lib/domain/clubs";
import { IconUser } from "@/components/ui/icons";
import { useAuth } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";

/**
 * Knappen øverst til høyre: hvit rund knapp med initialene (til Meg) når medlemmet er logget inn, ellers en
 * glasspille «Logg inn» (Vipps, uten å forlate siden). Toppen er aldri personlig utover initialene.
 */
export function ProfileButton() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const [busy, setBusy] = useState(false);

  // Klubber som er koblet til portalen har ingen (simulert) innlogging: man booker med navn og telefon.
  if (club.syntriq) {
    return (
      <Link href={`/${club.slug}/meg`} aria-label={t.me.title} className="glass grid h-10 w-10 place-items-center rounded-full">
        <IconUser size={18} />
      </Link>
    );
  }
  if (session === undefined) return <span className="h-10 w-10" />;
  if (session) {
    return (
      <Link
        href={`/${club.slug}/meg`}
        aria-label={t.common.profile}
        className="grid h-10 w-10 place-items-center rounded-full bg-white text-[14px] font-extrabold text-on-white"
      >
        {initialsOf(session.profile.firstName, session.profile.lastName)}
      </Link>
    );
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await getServices().auth.signInWithVipps(club.slug);
        } finally {
          setBusy(false);
        }
      }}
      className="glass inline-flex min-h-[38px] items-center rounded-full px-4 text-[14px] font-semibold text-white disabled:opacity-60"
    >
      {t.common.signIn}
    </button>
  );
}
