"use client";
import { useState } from "react";
import { useAuth, useTheme } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import type { ThemeChoice } from "@/lib/services/types";
import { Card } from "@/components/ui/Card";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useClub } from "./ClubContext";
import { PageHeader } from "./PageHeader";

/** Meg. Fase 1: innlogging (mock Vipps) og tema. Bookinger, kreditter og kvitteringer kommer i fase 8. */
export function MePage() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const services = getServices();

  async function signIn() {
    setBusy(true);
    try {
      await services.auth.signInWithVipps(club.slug);
    } finally {
      setBusy(false);
    }
  }

  const themes: { id: ThemeChoice; label: string }[] = [
    { id: "auto", label: t.me.themeAuto },
    { id: "light", label: t.me.themeLight },
    { id: "dark", label: t.me.themeDark },
  ];

  return (
    <>
      <PageHeader title={t.me.title} />
      <main className="mx-auto max-w-xl space-y-6 px-4 py-6">
        <Card className="p-5">
          {session === undefined ? (
            <div className="h-28 animate-pulse rounded-2xl bg-surface-2" />
          ) : session ? (
            <>
              <p className="text-[22px] font-extrabold tight">
                {session.profile.firstName} {session.profile.lastName}
              </p>
              <p className="mt-1 text-ink-2">{session.profile.phone}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {session.profile.memberships.map((slug) => (
                  <li key={slug} className="rounded-full bg-navy-tint px-3 py-1.5 text-sm font-bold text-navy-ink">
                    {fmt(t.me.memberOf, { club: services.clubs.get(slug)?.shortName ?? slug })}
                  </li>
                ))}
              </ul>
              <PrimaryButton variant="secondary" onClick={() => services.auth.signOut()} className="mt-5 w-full">
                {t.me.signOut}
              </PrimaryButton>
            </>
          ) : (
            <>
              <p className="text-[22px] font-extrabold tight">{t.me.signedOut}</p>
              <p className="mt-2 text-ink-2">{t.me.signedOutText}</p>
              <button
                type="button"
                onClick={signIn}
                disabled={busy}
                className="mt-5 h-14 w-full rounded-2xl bg-vipps text-[19px] font-bold text-white disabled:opacity-60"
              >
                {busy ? t.common.loading : t.me.signIn}
              </button>
            </>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="label">{t.me.theme}</h2>
          <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label={t.me.theme}>
            {themes.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={theme === o.id}
                onClick={() => services.preferences.setTheme(o.id)}
                className={`h-14 rounded-2xl border text-[15px] font-bold ${
                  theme === o.id ? "border-navy bg-navy text-white dark:border-navy-ink dark:bg-navy-ink dark:text-navy-deep" : "border-line text-ink-2"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </Card>
      </main>
    </>
  );
}
