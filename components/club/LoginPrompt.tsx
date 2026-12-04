"use client";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";

/** Kortet for utloggede på forsiden: innlogging trengs bare for booking og kreditter. Starter Vipps-innloggingen. */
export function LoginPrompt() {
  const club = useClub();
  const t = useT();
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    try {
      await getServices().auth.signInWithVipps(club.slug);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card aria-labelledby="logg-inn" className="p-5">
      <h2 id="logg-inn" className="text-[20px] leading-tight font-extrabold tight">{t.home.loginPrompt.title}</h2>
      <p className="mt-2 text-[15px] leading-snug text-ink-2">{t.home.loginPrompt.text}</p>
      <PrimaryButton onClick={signIn} disabled={busy} className="mt-5 w-full">
        {busy ? t.common.loading : t.home.loginPrompt.button}
      </PrimaryButton>
    </Card>
  );
}
