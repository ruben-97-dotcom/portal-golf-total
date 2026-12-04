"use client";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { SafeGolfBadge } from "@/components/brand/SafeGolfBadge";
import { useT } from "@/lib/i18n/useT";
import { ClubHeader } from "./ClubHeader";
import { useClub } from "./ClubContext";
import { CourseStatusCard } from "./CourseStatusCard";
import { MessageList } from "./MessageList";
import { ModuleGrid } from "./ModuleGrid";

export function ClubHome() {
  const club = useClub();
  const t = useT();
  const address = [club.address.street, [club.address.postalCode, club.address.city].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <ClubHeader />
      <main className="relative mx-auto -mt-10 max-w-xl space-y-8 px-4 pb-10">
        <CourseStatusCard />

        {club.features.safegolf && (
          <div className="flex justify-center">
            <SafeGolfBadge />
          </div>
        )}

        <section aria-labelledby="tjenester">
          <h2 id="tjenester" className="label mb-3 px-1">{t.club.services}</h2>
          <ModuleGrid />
        </section>

        <section aria-labelledby="meldinger">
          <h2 id="meldinger" className="label mb-3 px-1">{t.club.messages}</h2>
          <MessageList />
        </section>

        <footer className="space-y-3 px-1 pt-2 text-center text-sm text-ink-3">
          <p>{address}</p>
          <a href={club.website} target="_blank" rel="noopener noreferrer" className="inline-block font-semibold text-club-ink underline-offset-4 hover:underline">
            {t.club.website}
          </a>
          <p className="flex items-center justify-center gap-1.5 pt-4 text-xs">
            {t.app.deliveredBy} <ClubkeyLogo size={13} className="text-ink-2" />
          </p>
        </footer>
      </main>
    </>
  );
}
