"use client";
import { BonusCard, useHomeBonus } from "@/components/bonus/BonusCard";
import { PhotoBackground } from "@/components/ui/PhotoBackground";
import { BookCarousel } from "./BookCarousel";
import { useClub } from "./ClubContext";
import { HomeHero } from "./HomeHero";
import { HomeTiles } from "./HomeTiles";
import { ReminderPopup } from "./ReminderPopup";

/**
 * Klubbforsiden på én skjerm (390 × 844 scroller ikke): flyfotoet bak alt, toppen (klubb, banestatus, vær,
 * ballflukt og SafeGolf), to bildefliser og Book-karusellen. Bunnmenyen svever over (ClubShell); innholdet slutter
 * over den hevede SafeGolf-knappen. På lave skjermer kan siden scrolle i stedet for å kuttes. Klubber med påminnelse
 * (Haugaland: registrer deg i proshopen) viser den først som en boks man krysser ut (ReminderPopup). Klubbonus har et eget kort over flisene, for medlemmer der klubben har det på.
 */
export function ClubHome() {
  const club = useClub();
  const bonus = useHomeBonus();
  return (
    <div className="fixed inset-0 overflow-x-hidden overflow-y-auto overscroll-contain text-text">
      <PhotoBackground variant="home" image={club.images.hero} />
      <div className="relative mx-auto flex min-h-full max-w-xl flex-col" style={{ paddingBottom: "calc(108px + env(safe-area-inset-bottom))" }}>
        <HomeHero short={!!bonus} />
        <div className="mt-[13px] flex flex-col gap-2.5 px-4">
          {bonus && <BonusCard bonus={bonus} />}
          <HomeTiles />
          <BookCarousel />
        </div>
      </div>
      <ReminderPopup />
    </div>
  );
}
