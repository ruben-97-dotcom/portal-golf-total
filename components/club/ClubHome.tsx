"use client";
import { BonusCard, useHomeBonus } from "@/components/bonus/BonusCard";
import { BonusWidget } from "@/components/bonus/BonusWidget";
import { PhotoBackground } from "@/components/ui/PhotoBackground";
import { WelcomePage } from "@/components/welcome/WelcomePage";
import { useWelcome } from "@/lib/hooks/useWelcome";
import { BookCarousel } from "./BookCarousel";
import { useClub } from "./ClubContext";
import { HomeHero } from "./HomeHero";
import { HomeTiles } from "./HomeTiles";
import { ReminderPopup } from "./ReminderPopup";

/**
 * Klubbforsiden på én skjerm (390 × 844 scroller ikke): flyfotoet bak alt, toppen (klubb, banestatus, vær,
 * ballflukt og SafeGolf), to bildefliser og Book-karusellen. Bunnmenyen svever over (ClubShell); innholdet slutter
 * over den hevede SafeGolf-knappen. På lave skjermer kan siden scrolle i stedet for å kuttes. Klubber med påminnelse
 * (Haugaland: registrer deg i proshopen) viser den først som en boks man krysser ut (ReminderPopup). Klubbonus har et eget kort over flisene, for medlemmer der klubben har det på. Hos testkundene ligger
 * klubbmålene i stedet under Book, og der scroller siden litt.
 */
export function ClubHome() {
  const club = useClub();
  const card = useHomeBonus();
  const welcome = useWelcome(club);
  const bonus = club.test ? null : card;
  if (welcome.show === "wait") return <div data-forside className="fixed inset-0 bg-bg" />;
  if (welcome.show) return <WelcomePage onGuest={welcome.enterAsGuest} />;
  return (
    <div className="fixed inset-0 overflow-x-hidden overflow-y-auto overscroll-contain text-text">
      <PhotoBackground variant="home" image={club.images.hero} />
      <div className="relative mx-auto flex min-h-full max-w-xl flex-col" style={{ paddingBottom: "calc(108px + env(safe-area-inset-bottom))" }}>
        <HomeHero short={!!bonus} />
        <div className="mt-[13px] flex flex-col gap-2.5 px-4">
          {bonus && <BonusCard bonus={bonus} />}
          <HomeTiles />
          <BookCarousel />
          {club.test && <BonusWidget />}
        </div>
      </div>
      <ReminderPopup />
    </div>
  );
}
