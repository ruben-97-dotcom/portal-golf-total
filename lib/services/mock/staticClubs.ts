import { CLUBS, findClub } from "@/config/clubs";
import type { ClubRepository } from "../types";

/** Klubbene fra config/clubs. Brukes også i drift til Supabase-tabellen er på plass. */
export class StaticClubRepository implements ClubRepository {
  list() {
    return CLUBS;
  }
  get(slug: string) {
    return findClub(slug);
  }
}
