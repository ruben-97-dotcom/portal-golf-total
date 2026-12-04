"use client";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { IconArrowUpRight, IconChevronRight, IconCourse } from "@/components/ui/icons";
import { LinkRow } from "@/components/ui/LinkRow";
import { PillButton } from "@/components/ui/PillButton";
import { useAuth, useTheme, useToday } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import type { ThemeChoice } from "@/lib/services/types";
import { useClub } from "./ClubContext";
import { CourseStatusCard } from "./CourseStatusCard";
import { MessageList } from "./MessageList";
import { MODULE_ICON, moduleHref } from "./moduleLinks";
import { NextBookingCard } from "./NextBookingCard";
import { PageHeader } from "./PageHeader";

/**
 * Meg: innlogging (mock Vipps), neste booking, tema, og «Klubben» (banestatus, Meld fra, meldinger, om klubben og
 * kreditering av været). Bookinger, kreditter og kvitteringer kommer i fase 8.
 */
export function MePage() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const theme = useTheme();
  const today = useToday(club.slug);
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
    { id: "light", label: t.me.themeLight },
    { id: "dark", label: t.me.themeDark },
    { id: "auto", label: t.me.themeAuto },
  ];
  const address = [club.address.street, [club.address.postalCode, club.address.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <>
      <PageHeader title={t.me.title} />
      <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
        <Card className="p-5">
          {session === undefined ? (
            <div className="h-28 animate-pulse rounded-[14px] bg-surface" />
          ) : session ? (
            <>
              <p className="text-[22px] font-extrabold tight">
                {session.profile.firstName} {session.profile.lastName}
              </p>
              <p className="mt-1 text-muted">{session.profile.phone}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {session.profile.memberships.map((slug) => (
                  <li key={slug} className="rounded-full bg-surface px-3 py-1.5 text-sm font-bold">
                    {fmt(t.me.memberOf, { club: services.clubs.get(slug)?.shortName ?? slug })}
                  </li>
                ))}
              </ul>
              <PillButton variant="soft" onClick={() => services.auth.signOut()} className="mt-5 w-full !bg-surface">
                {t.me.signOut}
              </PillButton>
            </>
          ) : (
            <>
              <p className="text-[22px] font-extrabold tight">{t.me.signedOut}</p>
              <p className="mt-2 text-muted">{t.me.signedOutText}</p>
              <PillButton onClick={signIn} disabled={busy} className="mt-5 w-full">
                {busy ? t.common.loading : t.me.signIn}
              </PillButton>
            </>
          )}
        </Card>

        {session && <NextBookingCard booking={today?.nextBooking} />}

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
                className={`h-12 rounded-full text-[14px] font-bold ${theme === o.id ? "bg-ink text-on-ink" : "bg-surface text-muted"}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </Card>

        <section aria-labelledby="klubben" className="space-y-3 pt-4">
          <h2 id="klubben" className="px-1 text-[18px] font-extrabold tight">{t.me.clubSection}</h2>
          <CourseStatusCard />
          <Card className="px-4 py-1">
            <LinkRow href="/?velg=1" icon={IconCourse} title={t.me.switchClub} sub={club.name} trailing={<IconChevronRight size={18} />} onDark />
            {club.features.modules.feilmelding && (
              <LinkRow
                href={moduleHref(club, "feilmelding").href}
                icon={MODULE_ICON.feilmelding}
                title={t.modules.feilmelding.title}
                sub={t.modules.feilmelding.sub}
                trailing={<IconChevronRight size={18} />}
                divider
                onDark
              />
            )}
          </Card>
          <MessageList />
          <Card className="p-5">
            <h3 className="label">{t.home.aboutClub}</h3>
            <p className="mt-2 text-[17px] font-bold">{club.name}</p>
            <p className="mt-0.5 text-[15px] text-muted">{address}</p>
            <a href={club.website} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex h-11 items-center gap-1.5 font-semibold text-accent">
              {t.club.website}
              <IconArrowUpRight size={18} />
            </a>
            <p className="mt-1 text-[13px] text-muted">{t.weather.credit}</p>
          </Card>
        </section>
      </main>
    </>
  );
}
