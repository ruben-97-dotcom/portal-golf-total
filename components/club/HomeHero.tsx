"use client";
import Link from "next/link";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { IconSwap } from "@/components/ui/icons";
import { courseDetails, formatHoleList, summarizeCourse } from "@/lib/domain/courseStatus";
import { useCourseConditions } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";
import { ClubLogo } from "./ClubLogo";
import { HomeReminder } from "./HomeReminder";
import { ProfileButton } from "./ProfileButton";
import { SafeGolfCard } from "./SafeGolfCard";
import { WeatherLine } from "./WeatherLine";

/**
 * Toppen på forsiden, over flyfotoet: Clubkey og «Logg inn» (eller initialene), klubben, og banestatus som
 * overskrift – «Banen er **åpen**», aldri en hilsen. Under: detaljene fra banestatus, været fra Yr og
 * «Driveren i dag», og klubbens påminnelse om den har en. Til slutt SafeGolf-boksen (bare SafeGolf-klubber). Klubbraden bytter klubb (med en «Bytt klubb»-pille, så det er tydelig).
 */
export function HomeHero() {
  const club = useClub();
  const t = useT();
  const c = useCourseConditions(club.slug);
  useStatusBar("--ck-bg", "light");

  const level = c ? summarizeCourse(c).level : null;
  const details = c
    ? courseDetails(c).map((d) => (d === "work" ? fmt(t.course.details.work, { holes: formatHoleList(summarizeCourse(c).workOnHoles, t.common.and) }) : t.course.details[d]))
    : [];
  const detailLine = details.length ? capitalize(details.join(" · ")) : (c?.note ?? "");

  return (
    <header className="relative px-[18px]" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
      <div className="flex h-[38px] items-center justify-between gap-3">
        <ClubkeyLogo variant="negativ" height={22} />
        <div className="flex items-center gap-2">
          <DemoBadge tone="onPhoto" />
          <ProfileButton />
        </div>
      </div>

      <div className="mt-1.5 flex flex-col gap-2">
        {/* Hele raden bytter klubb; «Bytt klubb»-pillen viser at den kan trykkes på. */}
        <Link href="/?velg=1" aria-label={fmt(t.home.switchLabel, { club: club.name })} className="group -my-[7px] flex min-h-11 items-center gap-2.5">
          <ClubLogo club={club} size={30} />
          <span className="photo-text min-w-0 truncate text-[15px] font-semibold">{club.name}</span>
          <span aria-hidden className="glass ml-auto inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition group-active:scale-95">
            <IconSwap size={14} strokeWidth={2.2} />
            {t.club.switch}
          </span>
        </Link>
        <h1 className="photo-text m-0 text-[36px] leading-none font-light whitespace-nowrap headline" role="status">
          {level ? (
            <>
              {t.course.headlineLead} <b className="font-bold">{t.course.headlineWord[level]}</b>
            </>
          ) : (
            " "
          )}
        </h1>
        <p className="photo-text -mt-1 min-h-[17px] truncate text-[13px] text-white/85">{detailLine}</p>
        <WeatherLine />
        <HomeReminder />
        {/* Med påminnelse mister SafeGolf-boksen underteksten, så forsiden fortsatt er én skjerm. */}
        {club.features.safegolf && <SafeGolfCard short={!!club.homeReminder} />}
      </div>
    </header>
  );
}

function capitalize(s: string): string {
  return s.charAt(0).toLocaleUpperCase("nb-NO") + s.slice(1);
}
