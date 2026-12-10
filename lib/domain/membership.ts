import type { AuthSession } from "./types";

/**
 * Tilbud (pakker, klippekort, rangekort og klipp på simulatoren) er bare for medlemmer i klubben.
 * - member:    logget inn og medlem i denne klubben → ser og kan kjøpe tilbudene.
 * - signedOut: ikke logget inn → vi vet ikke om personen er medlem; be dem logge inn.
 * - guest:     logget inn, men ikke medlem her (gjest, eller medlem i en annen klubb) → ingen tilbud.
 */
export type OfferAccess = "member" | "signedOut" | "guest";

export function offerAccess(session: AuthSession | null, clubSlug: string): OfferAccess {
  if (!session) return "signedOut";
  return session.profile.memberships.includes(clubSlug) ? "member" : "guest";
}

export function isMember(session: AuthSession | null, clubSlug: string): boolean {
  return offerAccess(session, clubSlug) === "member";
}
