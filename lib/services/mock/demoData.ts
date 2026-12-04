/**
 * DEMODATA: banestatus og meldinger fra klubbene. Oppdiktet, men plausibelt for årstiden.
 */
import type { ClubMessage, CourseConditions } from "@/lib/domain/types";

type Seed = Omit<CourseConditions, "updatedAt">;

export const DEMO_CONDITIONS: Record<string, Seed> = {
  nordvegen: { open: true, winterGreens: true, trolleyBan: false, cartBan: false, workOnHoles: [], note: "Vintergreener på hull 3 og 12. Ellers god stand." },
  haugaland: { open: true, winterGreens: false, trolleyBan: true, cartBan: false, workOnHoles: [14], note: "Bløtt etter regnet. Bær bagen i dag." },
  karmoy: { open: true, winterGreens: true, trolleyBan: false, cartBan: false, workOnHoles: [5], note: "Frost om morgenen. Sjekk GolfBox før du drar." },
  sola: { open: true, winterGreens: false, trolleyBan: false, cartBan: false, workOnHoles: [], note: null },
};

/** Minutter siden meldingen ble lagt ut, så den alltid er fersk i demoen. */
type MessageSeed = Omit<ClubMessage, "createdAt" | "clubSlug"> & { minutesAgo: number };

export const DEMO_MESSAGES: Record<string, MessageSeed[]> = {
  nordvegen: [
    { id: "n1", title: "Dugnad lørdag", body: "Vi rydder rundt klubbhuset fra kl. 10. Kaffe og vafler til alle som stiller.", minutesAgo: 95 },
    { id: "n2", title: "Ny simulatorsesong", body: "Begge TrackMan-simulatorene er åpne. Book i appen.", minutesAgo: 60 * 26 },
  ],
  haugaland: [
    { id: "h1", title: "Vinterpris på simulatoren", body: "Timer før kl. 15 på hverdager koster 250 kr ut februar.", minutesAgo: 140 },
    { id: "h2", title: "Klubbmesterskapet 2027", body: "Datoene er satt. Påmelding åpner i mars.", minutesAgo: 60 * 50 },
  ],
  karmoy: [
    { id: "k1", title: "Rangen er åpen", body: "Åpent 07–23. Kjøp baller i appen og hent dem i maskinen.", minutesAgo: 45 },
  ],
  sola: [
    { id: "s1", title: "Julebord i Sola Bistro", body: "Bordbestilling i kafeen. Begrenset antall plasser.", minutesAgo: 200 },
    { id: "s2", title: "Vintertrening for juniorer", body: "Tirsdager og torsdager i simulatorhallen.", minutesAgo: 60 * 30 },
  ],
};
