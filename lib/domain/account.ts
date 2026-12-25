/**
 * Kontoen i Clubkey (innlogging med Apple og Google) hos klubber som er koblet til portalen.
 * Kontoen er personens egen, gjelder på tvers av klubber, og er aldri en bruker i portalen.
 * SafeGolf-posisjonen kjenner ikke kontoen, og skal aldri gjøre det (anonymousPosition.test.ts).
 */
export type AccountProvider = "apple" | "google";

export interface Account {
  name: string;
  email: string;
  provider: AccountProvider;
  /**
   * Klubbene personen SELV sier hen er medlem i. null = ikke spurt ennå, tom = ikke medlem noe sted.
   * Beviser ingenting: gir aldri medlemspris før klubben har bekreftet det.
   */
  clubs: readonly string[] | null;
  /** Det klubbene har svart, per klubb (portalens navn). Bare «bekreftet» gir medlemspris. */
  memberships: Readonly<Record<string, MembershipStatus>>;
}

export type MembershipStatus = "venter" | "bekreftet" | "avslatt";
const STATUSES: readonly MembershipStatus[] = ["venter", "bekreftet", "avslatt"];

/** Har klubben bekreftet medlemskapet? Databasen sjekker det en gang til når man kjøper. */
export function isConfirmedMember(a: Account | null | undefined, portalSlug: string): boolean {
  return a?.memberships[portalSlug] === "bekreftet";
}

/** Medlem i en klubb som ikke er i Clubkey. */
export const OTHER_CLUB = "annen";

/** Klubbene personen sier hen er medlem i, i samme rekkefølge som `clubs`, med svaret fra klubben. `other`: også en klubb utenfor Clubkey. */
export function memberClubs<C extends { slug: string; syntriq?: { slug: string } }>(clubs: readonly C[], a: Account | null): { list: { club: C; status?: MembershipStatus }[]; other: boolean } {
  const chosen = a?.clubs ?? [];
  return {
    list: clubs.filter((c) => chosen.includes(c.slug)).map((club) => ({ club, status: club.syntriq && a?.memberships[club.syntriq.slug] })),
    other: chosen.includes(OTHER_CLUB),
  };
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function parseAccount(raw: unknown): Account | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  return {
    name: str(p.navn),
    email: str(p.epost),
    provider: p.leverandor === "apple" ? "apple" : "google",
    clubs: Array.isArray(p.klubber) ? p.klubber.filter((k): k is string => typeof k === "string") : null,
    memberships: Object.fromEntries(
      (Array.isArray(p.medlemskap) ? p.medlemskap : []).flatMap((m: { klubb?: unknown; status?: unknown } | null) => {
        const status = STATUSES.find((s) => s === m?.status);
        return typeof m?.klubb === "string" && status ? [[m.klubb, status]] : [];
      }),
    ),
  };
}

/** Valget mens man krysser av. null = ingenting valgt ennå (kan ikke lagres), [] = «ikke medlem». */
export type ClubChoice = readonly string[] | null;

export function toggleClub(choice: ClubChoice, slug: string): ClubChoice {
  const list = choice ?? [];
  if (!list.includes(slug)) return [...list, slug];
  const rest = list.filter((s) => s !== slug);
  // Siste klubb tatt bort betyr «ikke valgt», ikke «ikke medlem»: det må man si selv.
  return rest.length ? rest : null;
}

/** Apples skjulte adresser når bare avsendere som er registrert hos Apple, så klubben kan ikke svare dit. */
export function contactEmail(a: Account): string {
  return /@privaterelay\.appleid\.com$/i.test(a.email) ? "" : a.email;
}
