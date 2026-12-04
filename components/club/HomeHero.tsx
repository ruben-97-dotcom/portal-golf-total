"use client";
import Link from "next/link";
import { useState } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { PillButton } from "@/components/ui/PillButton";
import { initialsOf } from "@/lib/domain/clubs";
import { courseDetails, formatHoleList, summarizeCourse } from "@/lib/domain/courseStatus";
import { useAuth, useCourseConditions } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";
import { ClubLogo } from "./ClubLogo";
import { WeatherLine } from "./WeatherLine";

/**
 * Toppen på forsiden, over flyfotoet: Clubkey og «Logg inn» (eller profilknappen), klubben, og banestatus som
 * overskrift – aldri en hilsen. Under: detaljene fra banestatus og været fra Yr. Klubbraden bytter klubb.
 */
export function HomeHero() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const c = useCourseConditions(club.slug);
  const [busy, setBusy] = useState(false);
  useStatusBar("--ck-statusbar", "light");

  const profile = session?.profile;
  const level = c ? summarizeCourse(c).level : null;
  const headline = level ? t.course.headline[level] : "\u00a0";
  const details = c
    ? courseDetails(c).map((d) => (d === "work" ? fmt(t.course.details.work, { holes: formatHoleList(summarizeCourse(c).workOnHoles, t.common.and) }) : t.course.details[d]))
    : [];
  const detailLine = details.length ? capitalize(details.join(" · ")) : (c?.note ?? "");

  async function signIn() {
    setBusy(true);
    try {
      await getServices().auth.signInWithVipps(club.slug);
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="relative px-5 text-on-photo" style={{ paddingTop: "calc(18px + env(safe-area-inset-top))" }}>
      <div className="mx-auto max-w-xl">
        <div className="flex h-10 items-center justify-between gap-3">
          <ClubkeyLogo variant="negativ" height={24} />
          <div className="flex items-center gap-2">
            <DemoBadge tone="onPhoto" />
            {session === undefined ? (
              <span className="h-10 w-10" />
            ) : profile ? (
              <Link
                href={`/${club.slug}/meg`}
                aria-label={t.home.profile}
                className="grid h-10 w-10 place-items-center rounded-full bg-on-photo text-[14px] font-extrabold text-on-photo-ink"
              >
                {initialsOf(profile.firstName, profile.lastName)}
              </Link>
            ) : (
              <PillButton variant="photo" size="sm" onClick={signIn} disabled={busy}>
                {t.home.signIn}
              </PillButton>
            )}
          </div>
        </div>

        <div className="photo-text @container mt-5">
          <Link href="/?velg=1" aria-label={fmt(t.home.switchLabel, { club: club.name })} className="flex min-h-11 items-center gap-2.5 -my-1.5">
            <ClubLogo club={club} size={32} />
            <span className="truncate text-[15px] font-bold">{club.name}</span>
          </Link>
          <h1 className="mt-2 leading-[1.02] font-extrabold whitespace-nowrap headline" role="status" style={{ fontSize: headlineSize(headline) }}>
            {headline}
          </h1>
          <p className="mt-2 min-h-5 truncate text-[14px] text-on-photo-muted">{detailLine}</p>
          <WeatherLine />
        </div>
      </div>
    </header>
  );
}

/** 40 px, men aldri bredere enn linja: «Banen er delvis åpen.» krymper så den står på én linje. */
function headlineSize(text: string): string {
  return `min(40px, calc(100cqw / ${(text.length * 0.56).toFixed(2)}))`;
}

function capitalize(s: string): string {
  return s.charAt(0).toLocaleUpperCase("nb-NO") + s.slice(1);
}
