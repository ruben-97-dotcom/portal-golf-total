"use client";
import { PhotoHeader } from "@/components/ui/PhotoHeader";
import { Sheet } from "@/components/ui/Sheet";
import { useClub } from "./ClubContext";
import { BookCarousel } from "./BookCarousel";
import { HomeHero } from "./HomeHero";
import { RangeCard } from "./RangeCard";
import { SafeGolfCard } from "./SafeGolfCard";
import { StartTimeRow } from "./StartTimeRow";

/**
 * Klubbforsiden på én skjerm, i tre lag: flyfotoet bak alt, toppen (Clubkey, klubben, banestatus og været),
 * og det hvite arket (SafeGolf, rangeballer, Book-karusellen og startid). Bunnmenyen ligger fast nederst (ClubShell).
 * Siden scroller aldri; bare arket kan scrolle når skjermen er lav.
 */
export function ClubHome() {
  const club = useClub();
  return (
    <div className="fixed inset-0 overflow-hidden">
      <PhotoHeader image={club.images.hero} />
      <HomeHero />
      <Sheet label={club.name}>
        {club.features.safegolf && <SafeGolfCard />}
        <RangeCard />
        <BookCarousel />
        <StartTimeRow />
      </Sheet>
    </div>
  );
}
