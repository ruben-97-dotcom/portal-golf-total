"use client";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { Card } from "@/components/ui/Card";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { IconArrowUpRight, IconChevronRight } from "@/components/ui/icons";
import { RowCard } from "@/components/ui/RowCard";
import { summarizeCourse } from "@/lib/domain/courseStatus";
import { useAuth, useCourseConditions, useToday } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";
import { CourseStatusCard } from "./CourseStatusCard";
import { HomeHero } from "./HomeHero";
import { LoginPrompt } from "./LoginPrompt";
import { MessageList } from "./MessageList";
import { MODULE_ICON, moduleHref } from "./moduleLinks";
import { HomeStats, HomeTiles, StartTimeRow } from "./ModuleTiles";
import { NextBookingCard } from "./NextBookingCard";
import { SafeGolfCard } from "./SafeGolfCard";

/**
 * Klubbforsiden, ovenfra: flyfotoet med klubbnavnet og banestatus, SafeGolf-kortet (bare SafeGolf-klubber),
 * innlogging eller neste booking, tre tall, «Book og kjøp», startid i GolfBox, og «Klubben»
 * (Meld fra, meldinger, om klubben). Er banen begrenset eller stengt, står hele banestatusen rett under toppen.
 */
export function ClubHome() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const conditions = useCourseConditions(club.slug);
  const today = useToday(club.slug);
  const courseNotOpen = conditions ? summarizeCourse(conditions).level !== "open" : false;

  const address = [club.address.street, [club.address.postalCode, club.address.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <>
      <HomeHero />
      <main className="mx-auto max-w-xl space-y-3 px-4 pb-8">
        {courseNotOpen && <CourseStatusCard />}
        {club.features.safegolf && <SafeGolfCard live={today === undefined ? undefined : today.safegolf} />}
        {session === null && <LoginPrompt />}
        {session && <NextBookingCard booking={today?.nextBooking} />}
        <HomeStats />

        <div className="pt-4">
          <HomeTiles />
        </div>
        <StartTimeRow />

        <section aria-labelledby="klubben" className="space-y-3 pt-5">
          <h2 id="klubben" className="px-1 text-[20px] font-bold tight">{t.home.clubSection}</h2>
          {!courseNotOpen && <CourseStatusCard />}
          {club.features.modules.feilmelding && (
            <RowCard
              href={moduleHref(club, "feilmelding").href}
              icon={MODULE_ICON.feilmelding}
              title={t.modules.feilmelding.title}
              sub={t.modules.feilmelding.sub}
              trailing={<IconChevronRight size={20} />}
            />
          )}
          <MessageList />
          <Card className="p-5">
            <h3 className="label">{t.home.aboutClub}</h3>
            <p className="mt-2 text-[17px] font-bold">{club.name}</p>
            <p className="mt-0.5 text-[15px] text-ink-2">{address}</p>
            <a
              href={club.website}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex h-11 items-center gap-1.5 font-bold text-accent-text"
            >
              {t.club.website}
              <IconArrowUpRight size={18} />
            </a>
          </Card>
        </section>

        <footer className="flex flex-col items-center gap-3 pt-8 pb-2">
          <p className="flex items-center gap-2 text-[14px] text-ink-2">
            {t.app.deliveredBy}
            <ClubkeyLogo height={18} />
          </p>
          <DemoBadge />
        </footer>
      </main>
    </>
  );
}
