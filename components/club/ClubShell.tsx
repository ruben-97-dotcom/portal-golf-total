"use client";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import type { ClubConfig } from "@/lib/domain/types";
import { getServices } from "@/lib/services";
import { TabBar } from "./TabBar";
import { ClubProvider } from "./ClubContext";

/**
 * Rammen rundt alt inne i en klubb: klubbens farger som CSS-variabler, bunnmenyen, og at klubben huskes
 * som valgt. Klubben kommer frem gjennom flyfotoet, bildene og logoen; Clubkey er avsenderen nederst på forsiden.
 */
export function ClubShell({ club, children }: { club: ClubConfig; children: ReactNode }) {
  useEffect(() => {
    getServices().preferences.setSelectedClub(club.slug);
  }, [club.slug]);

  const style = {
    "--club": club.colors.primary,
    "--on-club": club.colors.onPrimary,
    "--club-accent": club.colors.accent,
  } as CSSProperties;

  return (
    <ClubProvider value={club}>
      <div style={style} className="min-h-dvh bg-surface pb-[calc(96px+env(safe-area-inset-bottom))] text-ink">
        {children}
        <TabBar />
      </div>
    </ClubProvider>
  );
}
