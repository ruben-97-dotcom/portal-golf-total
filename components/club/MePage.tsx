"use client";
import { useState } from "react";
import { useAuth, useTheme } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import type { ThemeChoice } from "@/lib/services/types";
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
        <section className="rounded-3xl bg-surface p-5 shadow-card">
          {session === undefined ? (
            <div className="h-28 animate-pulse rounded-2xl bg-surface-2" />
          ) : session ? (
            <>
              <p className="text-xl font-bold tight">
                {session.profile.firstName} {session.profile.lastName}
              </p>
              <p className="mt-1 text-ink-2">{session.profile.phone}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {session.profile.memberships.map((slug) => (
                  <li key={slug} className="rounded-full bg-club-soft px-3 py-1.5 text-sm font-semibold text-club-ink">
                    {fmt(t.me.memberOf, { club: services.clubs.get(slug)?.shortName ?? slug })}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => services.auth.signOut()} className="mt-5 h-14 w-full rounded-2xl border border-line font-semibold">
                {t.me.signOut}
              </button>
            </>
          ) : (
            <>
              <p className="text-xl font-bold tight">{t.me.signedOut}</p>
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
        </section>

        <section className="rounded-3xl bg-surface p-5 shadow-card">
          <h2 className="label">{t.me.theme}</h2>
          <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label={t.me.theme}>
            {themes.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={theme === o.id}
                onClick={() => services.preferences.setTheme(o.id)}
                className={`h-14 rounded-2xl border text-[15px] font-semibold ${
                  theme === o.id ? "border-club bg-club text-on-club" : "border-line text-ink-2"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
