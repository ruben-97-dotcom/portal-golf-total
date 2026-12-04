import type { ClubConfig } from "./types";

/** Kortene i Book-karusellen på forsiden, i fast rekkefølge. «butikk» er kafé-kortet («til hull 9»). */
export const BOOK_CAROUSEL = ["simulator", "golfbil", "protime", "kurs", "scooter", "butikk"] as const;
export type CarouselModule = (typeof BOOK_CAROUSEL)[number];

/** Kortene klubben har slått på. Moduler klubben ikke har, vises ikke. */
export function bookCarousel(club: ClubConfig): CarouselModule[] {
  return BOOK_CAROUSEL.filter((m) => club.features.modules[m]);
}
