"use client";
import { useState } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { Card } from "@/components/ui/Card";
import { IconArrowUpRight, IconChevronRight, IconCoffee } from "@/components/ui/icons";
import { ImageBanner } from "@/components/ui/ImageBanner";
import { RowCard } from "@/components/ui/RowCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { summarizeCourse } from "@/lib/domain/courseStatus";
import { useCourseConditions, useToday } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";
import { CourseStatusCard } from "./CourseStatusCard";
import { HomeHero } from "./HomeHero";
import { MessageList } from "./MessageList";
import { MODULE_ICON, moduleHref } from "./moduleLinks";
import { ModuleTiles, StartTimeRow, TILE_MODULES } from "./ModuleTiles";
import { NextBookingCard } from "./NextBookingCard";
import { SafeGolfCard } from "./SafeGolfCard";

type Tab = "today" | "book" | "club";
const BOOK_TILES = ["simulator", "golfbil", "protime", "scooter"] as const;

/**
 * Klubbforsiden: flyfoto, SafeGolf-kortet (bare SafeGolf-klubber), neste booking, fanene «I dag · Book · Klubben»
 * og innholdet under. Banestatus, meldinger og «Meld fra» ligger under «Klubben»; banestatusen vises også
 * under «I dag» når banen har begrensninger.
 */
export function ClubHome() {
  const club = useClub();
  const t = useT();
  const [tab, setTab] = useState<Tab>("today");
  const today = useToday(club.slug);
  const conditions = useCourseConditions(club.slug);

  const hasSafeGolf = club.features.safegolf;
  const booking = today?.nextBooking;
  const restricted = conditions ? summarizeCourse(conditions).level !== "open" : false;
  // Første kort overlapper toppen. Uten SafeGolf og uten booking er det banestatusen.
  const courseOnTop = tab !== "club" && (restricted || (!hasSafeGolf && today !== undefined && !booking));

  const tabs = [
    { id: "today", label: t.home.tabs.today },
    { id: "book", label: t.home.tabs.book },
    { id: "club", label: t.home.tabs.club },
  ] as const;

  const address = [club.address.street, [club.address.postalCode, club.address.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <>
      <HomeHero />
      <main className="relative mx-auto -mt-[88px] max-w-xl space-y-4 px-4 pb-8">
        {hasSafeGolf && <SafeGolfCard live={today === undefined ? undefined : today.safegolf} />}
        <NextBookingCard booking={booking} />
        {courseOnTop && <CourseStatusCard />}

        <div className="pt-1">
          <SegmentedControl options={tabs} value={tab} onChange={setTab} label={t.home.tabsLabel} idPrefix="forside" />
        </div>

        <div id="forside-panel" role="tabpanel" aria-labelledby={`forside-tab-${tab}`} className="space-y-4">
          {tab === "today" && (
            <>
              <ModuleTiles only={TILE_MODULES} />
              <StartTimeRow />
              {club.features.modules.butikk && (
                <ImageBanner
                  href={moduleHref(club, "butikk").href}
                  image={club.images.butikk}
                  icon={IconCoffee}
                  title={t.home.order.title}
                  sub={t.home.order.sub}
                  label={t.home.order.cta}
                />
              )}
            </>
          )}

          {tab === "book" && (
            <>
              <ModuleTiles only={BOOK_TILES} />
              <StartTimeRow />
            </>
          )}

          {tab === "club" && (
            <>
              <CourseStatusCard />
              {club.features.modules.feilmelding && (
                <RowCard
                  href={moduleHref(club, "feilmelding").href}
                  image={undefined}
                  icon={MODULE_ICON.feilmelding}
                  title={t.modules.feilmelding.title}
                  sub={t.modules.feilmelding.sub}
                  trailing={<IconChevronRight size={20} />}
                />
              )}
              <section aria-labelledby="meldinger" className="space-y-3">
                <h2 id="meldinger" className="label px-1 pt-2">{t.club.messages}</h2>
                <MessageList />
              </section>
              <Card className="p-5">
                <h2 className="label">{t.home.aboutClub}</h2>
                <p className="mt-2 text-[17px] font-bold">{club.name}</p>
                <p className="mt-0.5 text-[15px] text-ink-2">{address}</p>
                <a
                  href={club.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex h-11 items-center gap-1.5 font-bold text-navy-ink"
                >
                  {t.club.website}
                  <IconArrowUpRight size={18} />
                </a>
              </Card>
            </>
          )}
        </div>

        <footer className="flex items-center justify-center gap-2 pt-6 pb-2 text-[14px] text-ink-2">
          {t.app.deliveredBy}
          <ClubkeyLogo height={18} />
        </footer>
      </main>
    </>
  );
}
