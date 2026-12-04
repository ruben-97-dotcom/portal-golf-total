"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { IconUser } from "@/components/ui/icons";
import { assetUrl } from "@/lib/assetUrl";
import { clubPlaceName, initialsOf } from "@/lib/domain/clubs";
import { summarizeCourse } from "@/lib/domain/courseStatus";
import type { CourseLevel } from "@/lib/domain/types";
import { useAuth, useCourseConditions } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";
import { ClubLogo } from "./ClubLogo";

const DOT: Record<CourseLevel, string> = { open: "bg-go-bright", restricted: "bg-caution-bright", closed: "bg-stop-bright" };

/**
 * Toppen på klubbforsiden: klubbens flyfoto (eller marineblått), Clubkey øverst, hilsen, overskrift og klubbraden
 * med logo, banestatus og «Bytt». Har 104 px luft nederst, fordi første kort overlapper den.
 */
export function HomeHero() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const conditions = useCourseConditions(club.slug);
  useStatusBar("--ck-navy-deep", "light");

  const level = conditions ? summarizeCourse(conditions).level : null;
  const profile = session?.profile;

  return (
    <header className="relative overflow-hidden rounded-b-[36px] bg-navy text-white" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      {club.images.hero ? (
        <img src={assetUrl(club.images.hero)} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        // Reserveflate uten flyfoto: marineblått med et svakt lysfall i messing.
        <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(90% 70% at 90% 0%, color-mix(in oklab, var(--ck-brass) 22%, transparent) 0%, transparent 70%)" }} />
      )}
      <div aria-hidden className="absolute inset-0" style={{ background: "var(--ck-hero-scrim)" }} />

      <div className="relative mx-auto flex min-h-[456px] max-w-xl flex-col px-5 pt-5 pb-[104px]">
        <div className="flex items-center justify-between gap-3">
          <ClubkeyLogo variant="negativ" height={26} />
          <div className="flex items-center gap-2">
            <DemoBadge tone="onPhoto" />
            <Link
              href={`/${club.slug}/meg`}
              aria-label={t.home.profile}
              className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-[15px] font-extrabold backdrop-blur-md"
            >
              {profile ? initialsOf(profile.firstName, profile.lastName) : <IconUser size={22} />}
            </Link>
          </div>
        </div>

        <div className="photo-text mt-auto pt-10">
          <p className="text-[16px] font-semibold text-on-navy-muted">{profile ? fmt(t.home.greeting, { name: profile.firstName }) : t.home.greetingAnon}</p>
          <h1 className="mt-1 text-[40px] leading-[1.04] font-extrabold tight">{fmt(t.home.title, { place: clubPlaceName(club) })}</h1>

          <div className="mt-6 flex items-center gap-3">
            <ClubLogo club={club} size={44} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] leading-tight font-bold">{club.name}</p>
              <p className="mt-0.5 flex items-center gap-2 text-[15px] text-on-navy-muted" role="status">
                {level ? (
                  <>
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[level]}`} aria-hidden />
                    {t.course[level]}
                  </>
                ) : (
                  <span className="h-4" />
                )}
              </p>
            </div>
            <Link href="/?velg=1" aria-label={t.home.switchLabel} className="-mr-2 inline-flex h-11 items-center px-2 text-[16px] font-bold text-brass">
              {t.home.switch}
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
