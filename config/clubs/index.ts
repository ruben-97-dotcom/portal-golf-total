/**
 * Klubbkonfigurasjonen for demoen. I drift kommer dette fra tabellen `clubs` (se supabase/migrations/),
 * men formen er den samme. Ett flagg per klubb styrer SafeGolf: `features.safegolf`.
 */
import type { ClubConfig } from "@/lib/domain/types";
import { golfTest } from "./golfTest";
import { haugaland } from "./haugaland";
import { haugalandTest } from "./haugalandTest";
import { karmoy } from "./karmoy";
import { nordvegen } from "./nordvegen";
import { sola } from "./sola";

export const CLUBS: readonly ClubConfig[] = [nordvegen, haugaland, karmoy, sola, golfTest, haugalandTest];

export function findClub(slug: string): ClubConfig | undefined {
  return CLUBS.find((c) => c.slug === slug);
}
