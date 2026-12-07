import type { ClubConfig } from "./types";

/** Kortene i Book-karusellen på forsiden, i fast rekkefølge. «butikk» er kafé-kortet («til hull 9»). */
export const BOOK_CAROUSEL = ["simulator", "golfbil", "protime", "kurs", "scooter", "butikk"] as const;
export type CarouselModule = (typeof BOOK_CAROUSEL)[number];

/** Kortene klubben har slått på. Moduler klubben ikke har, vises ikke. */
export function bookCarousel(club: ClubConfig): CarouselModule[] {
  return BOOK_CAROUSEL.filter((m) => club.features.modules[m]);
}

/**
 * Karusellen på forsiden (designpakke v4): simulator og rangeballer har egne bildefliser over, og startid (GolfBox)
 * står som tredje kort. Kafé-kortet («til hull 9») og scooter til slutt.
 */
export const HOME_CAROUSEL = ["golfbil", "protime", "startid", "kurs", "butikk", "scooter"] as const;
export type HomeCarouselModule = (typeof HOME_CAROUSEL)[number];

export function homeCarousel(club: ClubConfig): HomeCarouselModule[] {
  return HOME_CAROUSEL.filter((m) => club.features.modules[m]);
}

/** Bildeflisene over karusellen: rangeballer og simulator, de klubben har. */
export function homeTiles(club: ClubConfig): ("ballmaskin" | "simulator")[] {
  return (["ballmaskin", "simulator"] as const).filter((m) => club.features.modules[m]);
}
