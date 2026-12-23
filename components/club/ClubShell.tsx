"use client";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import type { ClubConfig } from "@/lib/domain/types";
import { getServices } from "@/lib/services";
import { OrderBubble } from "@/components/live/OrderBubble";
import { FloatingTabBar } from "./TabBar";
import { ClubProvider } from "./ClubContext";

/**
 * Rammen rundt alt inne i en klubb: klubbens farger som CSS-variabler, den svevende bunnmenyen, og at klubben
 * huskes som valgt. Klubben kommer frem gjennom flyfotoet, bildene og logoen. Hver side tegner sitt eget bilde bak.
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
      <div style={style} className="min-h-dvh bg-bg font-sans text-text">
        {children}
        <FloatingTabBar />
        {club.syntriq && <OrderBubble key={club.syntriq.slug} slug={club.syntriq.slug} />}
      </div>
    </ClubProvider>
  );
}
