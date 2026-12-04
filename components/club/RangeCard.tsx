"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconBalls } from "@/components/ui/icons";
import { ListCard } from "@/components/ui/ListCard";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { useAuth, useToday } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";
import { moduleHref } from "./moduleLinks";

/**
 * Rangeballer på forsiden: bilde, «Til ballmaskinen på rangen» (eller saldoen når medlemmet er logget inn) og «Kjøp».
 * Kreditter krever innlogging: uten innlogging logger «Kjøp» inn først og går så videre til kjøpet.
 * Ingen beløpsknapper på forsiden.
 */
export function RangeCard() {
  const club = useClub();
  const t = useT();
  const router = useRouter();
  const session = useAuth();
  const today = useToday(club.slug);
  const [busy, setBusy] = useState(false);
  if (!club.features.modules.ballmaskin) return null;

  const href = moduleHref(club, "ballmaskin").href;
  const balance = today?.modules.ballmaskin;
  const sub = session && balance?.kind === "balance" ? fmt(t.home.range.balance, { nok: balance.nok }) : t.home.range.sub;

  async function signInThenBuy() {
    setBusy(true);
    try {
      await getServices().auth.signInWithVipps(club.slug);
      router.push(href);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ListCard
      image={club.images.ballmaskin}
      icon={IconBalls}
      title={t.home.range.title}
      sub={sub}
      action={
        session ? (
          <PillLink href={href} size="md">
            {t.home.range.buy}
          </PillLink>
        ) : (
          <PillButton size="md" onClick={signInThenBuy} disabled={busy || session === undefined}>
            {t.home.range.buy}
          </PillButton>
        )
      }
    />
  );
}
