"use client";
import { useState } from "react";
import type { ClubConfig } from "@/lib/domain/types";
import { useAccount } from "./useServices";

const key = (slug: string) => `clubkey.gjest.${slug}`;
function isGuest(slug: string): boolean {
  try {
    return sessionStorage.getItem(key(slug)) !== null;
  } catch {
    return false;
  }
}

/**
 * Skal forsiden for innlogging vises? Bare hos testkundene, når man ikke er logget inn og ikke har valgt å gå videre uten.
 * Valget gjelder til appen lukkes. "wait" til kontoen er lest fra telefonen.
 */
export function useWelcome(club: ClubConfig): { show: boolean | "wait"; enterAsGuest: () => void } {
  const account = useAccount();
  const [passed, setPassed] = useState(false);
  const show = !club.test || !club.syntriq || passed ? false : account === undefined ? "wait" : account === null && !isGuest(club.slug);
  return {
    show,
    enterAsGuest: () => {
      try {
        sessionStorage.setItem(key(club.slug), "1");
      } catch {
        // Blokkert lagring: gjelder bare til siden lastes på nytt.
      }
      setPassed(true);
    },
  };
}
