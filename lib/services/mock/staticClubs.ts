import { CLUBS, findClub } from "@/config/clubs";
import { env } from "@/lib/config/env";
import type { ClubRepository } from "../types";

/** Klubbene fra config/clubs. Brukes også i drift til Supabase-tabellen er på plass. Testkundene vises
 * bare i klubbvelgeren i demomodus; adressene (/golf-test, /haugaland-test) virker alltid. */
const LISTED = env.demoMode ? CLUBS : CLUBS.filter((c) => !c.test);

export class StaticClubRepository implements ClubRepository {
  list() {
    return LISTED;
  }
  get(slug: string) {
    return findClub(slug);
  }
}
