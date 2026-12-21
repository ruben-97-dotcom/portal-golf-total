"use client";
import { createContext, useContext } from "react";
import type { ClubConfig } from "@/lib/domain/types";

const ClubContext = createContext<ClubConfig | null>(null);
export const ClubProvider = ClubContext.Provider;

/** Klubben brukeren er inne i. Bare tilgjengelig under app/[klubb]/. */
export function useClub(): ClubConfig {
  const club = useContext(ClubContext);
  if (!club) throw new Error("useClub() brukt utenfor ClubShell");
  return club;
}

/** Som useClub(), men null utenfor en klubb (klubbvelgeren). */
export function useMaybeClub(): ClubConfig | null {
  return useContext(ClubContext);
}

export function clubHref(club: Pick<ClubConfig, "slug">, path = ""): string {
  return `/${club.slug}${path}`;
}
