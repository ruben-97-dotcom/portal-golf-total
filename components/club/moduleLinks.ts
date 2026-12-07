import type { ComponentType } from "react";
import type { ClubConfig, ModuleId } from "@/lib/domain/types";
import { IconAlert, IconBalls, IconCart, IconCoach, IconCoffee, IconFlag, IconGroup, IconScooter, IconScreen } from "@/components/ui/icons";

export const MODULE_ICON: Record<ModuleId, ComponentType<{ size?: number }>> = {
  simulator: IconScreen,
  golfbil: IconCart,
  scooter: IconScooter,
  protime: IconCoach,
  startid: IconFlag,
  ballmaskin: IconBalls,
  kurs: IconGroup,
  butikk: IconCoffee,
  feilmelding: IconAlert,
};

/** Hvor en modul fører. Startid åpner GolfBox (ingen integrasjon ennå); resten er sider i appen. */
export function moduleHref(club: ClubConfig, m: ModuleId): { href: string; external: boolean } {
  const root = `/${club.slug}`;
  switch (m) {
    case "startid":
      return { href: club.golfboxUrl, external: true };
    case "simulator":
    case "golfbil":
    case "scooter":
    case "protime":
      return { href: `${root}/book/${m}`, external: false };
    case "ballmaskin":
      return { href: `${root}/baller`, external: false };
    case "kurs":
      return { href: `${root}/kurs`, external: false };
    case "butikk":
      // Kafé og proshop: bestillingen til hull 9 eller klubbhuset (fase 3). Butikk-fanen er pakker og klippekort.
      return { href: `${root}/kafe`, external: false };
    case "feilmelding":
      return { href: `${root}/meld-fra`, external: false };
  }
}
