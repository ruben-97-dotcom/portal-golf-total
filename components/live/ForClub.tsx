"use client";
import type { ReactNode } from "react";
import { useClub } from "@/components/club/ClubContext";

/** Klubber som er koblet til Syntriq-portalen får den ekte siden; de andre får forhåndsvisningen med demodata. */
export function ForClub({ live, preview }: { live: ReactNode; preview: ReactNode }) {
  return useClub().syntriq ? live : preview;
}
