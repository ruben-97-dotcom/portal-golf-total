import { CLUBS, findClub } from "@/config/clubs";
import { env } from "@/lib/config/env";
import type { ClubRepository } from "../types";

/** Klubbene fra config/clubs. Brukes også i drift til Supabase-tabellen er på plass. Testkunden vises
 * bare i klubbvelgeren i demomodus; adressen /golf-test virker alltid. */
const LISTED = env.demoMode ? CLUBS : CLUBS.filter((c) => !c.test);

export class StaticClubRepository implements ClubRepository {
  list() {
    return LISTED;
  }
  get(slug: string) {
    return findClub(slug);
  }
}
