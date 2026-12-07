"use client";
import type { ReactNode } from "react";
import { PhotoBackground } from "@/components/ui/PhotoBackground";
import { STICKY_SPACE } from "@/components/ui/StickyActionBar";
import { useClub } from "./ClubContext";

/**
 * En underside: det uskarpe bildet bak toppen, og innholdet over. Plass nederst til den svevende bunnmenyen
 * (`nav`) eller den faste linja (`sticky`). `image` er klubbens bilde; standard er flyfotoet.
 */
export function Screen({ children, image, bottom = "nav", background = true }: { children: ReactNode; image?: string; bottom?: "nav" | "sticky"; background?: boolean }) {
  const club = useClub();
  return (
    <div
      className="relative min-h-dvh overflow-x-hidden bg-bg text-text"
      style={{ paddingBottom: bottom === "nav" ? "calc(112px + env(safe-area-inset-bottom))" : STICKY_SPACE }}
    >
      {background && <PhotoBackground variant="page" image={image ?? club.images.hero} />}
      <div className="relative mx-auto max-w-xl">{children}</div>
    </div>
  );
}
