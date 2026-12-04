"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { assetUrl } from "@/lib/assetUrl";
import { initialsOf } from "@/lib/domain/clubs";
import { summarizeCourse } from "@/lib/domain/courseStatus";
import { splitClubName } from "@/lib/domain/home";
import type { CourseLevel } from "@/lib/domain/types";
import { useAuth, useCourseConditions } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";
import { ClubLogo } from "./ClubLogo";

const DOT: Record<CourseLevel, string> = { open: "bg-open", restricted: "bg-caution", closed: "bg-stop" };

/**
 * Toppen på klubbforsiden: klubbens flyfoto over hele bredden (440 px) som glir over i bakgrunnen.
 * Clubkey øverst til venstre, «Logg inn» (eller Demodata og profilknappen) til høyre.
 * Nederst: klubbens logo, banestatus og «Bytt», og klubbnavnet som overskrift – aldri en personlig hilsen.
 */
export function HomeHero() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const conditions = useCourseConditions(club.slug);
  const [busy, setBusy] = useState(false);
  useStatusBar("--ck-statusbar", "light");

  const level = conditions ? summarizeCourse(conditions).level : null;
  const profile = session?.profile;
  const [first, last] = splitClubName(club.name);

  async function signIn() {
    setBusy(true);
    try {
      await getServices().auth.signInWithVipps(club.slug);
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="relative overflow-hidden bg-canvas text-ink" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      {club.images.hero && <img src={assetUrl(club.images.hero)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <div aria-hidden className="absolute inset-0" style={{ background: "var(--ck-hero-scrim)" }} />

      <div className="relative mx-auto flex min-h-[440px] max-w-xl flex-col px-5 pt-4 pb-5">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <ClubkeyLogo variant="negativ" height={26} />
          {session === undefined ? null : profile ? (
            <div className="flex items-center gap-2">
              <DemoBadge tone="onPhoto" />
              <Link
                href={`/${club.slug}/meg`}
                aria-label={t.home.profile}
                className="grid h-11 w-11 place-items-center rounded-full bg-white/20 text-[15px] font-bold text-white backdrop-blur-md"
              >
                {initialsOf(profile.firstName, profile.lastName)}
              </Link>
            </div>
          ) : (
            <button
              type="button"
              onClick={signIn}
              disabled={busy}
              className="inline-flex h-10 items-center rounded-full bg-white px-4 text-[15px] font-bold text-black transition active:scale-[0.97] disabled:opacity-70"
            >
              {t.home.signIn}
            </button>
          )}
        </div>

        <div className="photo-text mt-auto">
          <div className="flex items-center gap-2.5">
            <ClubLogo club={club} size={30} />
            <p className="flex min-w-0 flex-1 items-center gap-2 text-[14px] font-semibold" role="status">
              {level && (
                <>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[level]}`} aria-hidden />
                  <span className="truncate">{t.course[level]}</span>
                </>
              )}
            </p>
            <Link href="/?velg=1" aria-label={t.home.switchLabel} className="-my-1.5 -mr-1 inline-flex h-11 items-center px-1">
              <span className="inline-flex h-8 items-center rounded-full bg-chip px-3.5 text-[13px] font-semibold">{t.home.switch}</span>
            </Link>
          </div>
          <h1 className="mt-3 text-[44px] leading-[1.02] font-extrabold tight">
            {first}
            {last && (
              <>
                {" "}
                <span className="block text-accent-soft">{last}</span>
              </>
            )}
          </h1>
        </div>
      </div>
    </header>
  );
}
