import type { ReminderRule } from "./reminder";
/**
 * Domenetyper for Clubkey. Felles for mock- og ekte implementasjoner, og speiler tabellene i
 * Supabase (se supabase/migrations/). Tider er epoch-millisekunder (number) for enkel serialisering.
 *
 * Butikktypene (ShopItem, OrderLine, Order) er de samme som i golfbilskjermen
 * (ruben-97-dotcom/skjermergolfbil, lib/domain/types.ts), utvidet med selger, slik at én backend
 * kan betjene appen, nettsiden og golfbilskjermen.
 */

export type EpochMs = number;

export interface LatLng {
  lat: number;
  lng: number;
}

/* ------------------------------------------------------------------ klubb */

/** Modulene en klubb kan slå av og på. Rekkefølgen her er rekkefølgen på klubbforsiden. */
export const MODULE_IDS = [
  "simulator",
  "golfbil",
  "scooter",
  "protime",
  "startid",
  "ballmaskin",
  "kurs",
  "butikk",
  "feilmelding",
] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

export interface ClubColors {
  /** Klubbens hovedfarge. Brukes som flate (topp, knapper) og som tekstfarge på lys bakgrunn. */
  primary: string;
  /** Tekstfargen oppå primærfargen. Kontrast ≥ 4,5:1 (sjekkes i config/clubs/clubs.test.ts). */
  onPrimary: string;
  /** Aksent fra logoen. Dekor, ikke tekst. */
  accent: string;
}

export interface ClubLogo {
  /** Sti i /public. Klubbens ekte logo – se public/klubber/KILDER.md. */
  src: string;
  width: number;
  height: number;
}

/** Fakta om anlegget. Feltene i `verified` er hentet fra klubbens nettside, resten er demodata. */
export interface ClubFacts {
  holes: number;
  par: number | null;
  simulators: number;
  carts: number;
  scooters: number;
  proshop: boolean;
  cafe: boolean;
  /** Driving range med ballmaskin. */
  range: boolean;
}

/** Bildene klubben vises med: flyfotoet øverst og ett bilde per flis. */
export const CLUB_IMAGE_KEYS = ["hero", "simulator", "golfbil", "protime", "ballmaskin", "kurs", "scooter", "startid", "butikk"] as const;
export type ClubImageKey = (typeof CLUB_IMAGE_KEYS)[number];
/**
 * Sti i /public per bilde. Et bilde som mangler gir en ren reserveflate (marineblått med modulens ikon),
 * aldri et tomt eller ødelagt bilde. Kilder: public/klubber/KILDER.md.
 */
export type ClubImages = Partial<Record<ClubImageKey, string>>;

export interface ClubFeatures {
  /** Klubben har SafeGolf (kameraer og sikkerhetsløsning). Styrer SafeGolf-fanen og -merket. */
  safegolf: boolean;
  modules: Record<ModuleId, boolean>;
}

/**
 * Påminnelser klubben vil ha øverst på forsiden (teksten står i lib/i18n, ikke i konfigurasjonen).
 * registerAtProshop: «Husk å registrere deg i proshopen før du går ut og spiller.»
 */
export type ClubReminder = "registerAtProshop";

/** En pro eller trener protimer kan bookes hos. Hentet fra klubbens nettside (public/klubber/KILDER.md). */
export interface ClubPro {
  id: string;
  name: string;
  /** Tittelen slik klubben skriver den, f.eks. «Head PGA Pro». */
  role: string;
  /** Portrett i /public, eller ingen (da vises initialene). */
  image?: string;
}

/** Protimene klubben selger: lengde og pris, fra klubbens prisliste. */
export interface ProLesson {
  min: number;
  priceNok: number;
}

/** VTG-kurset (Veien til Golf) slik klubben beskriver det på nettsiden. */
export interface ClubVtg {
  /** Priskategoriene, f.eks. «VTG-kurs, inkl. medlemskap» 3495. */
  prices: { label: string; priceNok: number; note?: string }[];
  schedule: import("./courses").CourseSchedule;
  /** Plasser per kurs. */
  capacity: number;
  /** Hvor kurset holdes. */
  place: string;
  /** Hva som er med, fra nettsiden. */
  includes: string[];
}

export interface ClubConfig {
  slug: string;
  name: string;
  /** Kort navn til smale flater, f.eks. «Nordvegen GK». */
  shortName: string;
  /** Logo, eller null: da vises et nøytralt tekstmerke med klubbnavnet. */
  logo: ClubLogo | null;
  /** Klubbens bilder. Tomt objekt når klubben ikke har levert bilder ennå. */
  images: ClubImages;
  colors: ClubColors;
  address: { street: string | null; postalCode: string | null; city: string };
  /** Klubbhuset. Brukes til «nærmeste klubb» og været fra Yr. */
  location: LatLng;
  /** Klubbhusets høyde over havet i meter, til «Driveren i dag» (lib/ballflight.ts). */
  altitudeM: number;
  website: string;
  /** Lenken «Book startid i GolfBox» åpner. */
  golfboxUrl: string;
  facts: ClubFacts;
  /** Fakta som er bekreftet på klubbens nettside. Alt annet er demodata. */
  verified: (keyof ClubFacts | "address")[];
  features: ClubFeatures;
  /** Påminnelse på forsiden, eller ingen. */
  homeReminder?: ClubReminder;
  /** Hvem boksen med påminnelsen kommer opp for hver gang. Uten den: alle. */
  homeReminderFor?: ReminderRule;
  /** Proene og trenerne man kan booke protime hos. */
  pros?: ClubPro[];
  /** Protimene (lengde og pris). */
  proLessons?: ProLesson[];
  /** VTG-kurset, eller ingen (da brukes demodata). */
  vtg?: ClubVtg;
  /**
   * Klubben er koblet til Syntriq-portalen (slug-en den har der). Da går booking, baller, kurs og banestatus mot
   * portalen i stedet for demodata. Klubben må også ha modulen `golf_clubkey` på i portalen. Sett ALDRI dette på en
   * ekte klubb uten at klubben har bestemt det.
   */
  syntriq?: {
    slug: string;
    /** SafeGolf-appen for klubben, vist inne i Clubkey. Settes først når banen ligger ute der. Uten den vises delingssiden. */
    safegolfApp?: string;
  };
  /** Banen på banekartet (config/norway/courses.ts). SafeGolf skraper den frem når man har spilt. */
  courseId: string;
  /** Banen i 3D (mappen i public/bane3d), til banespillet under Info. Bare testkunder til klubben har bestemt noe annet. */
  course3d?: string;
  /** Testkunde, ikke en ekte klubb: merkes i appen, er aldri «nærmeste klubb» og er skjult i klubbvelgeren i drift. */
  test?: boolean;
}

/* ------------------------------------------------------------- banestatus */

/** Banestatus slik klubben setter den. Vises øverst på klubbforsiden. */
export interface CourseConditions {
  open: boolean;
  winterGreens: boolean;
  trolleyBan: boolean;
  cartBan: boolean;
  /** Hull med banearbeid. */
  workOnHoles: number[];
  /** Fritekst fra klubben. */
  note: string | null;
  updatedAt: EpochMs;
}

export type CourseLevel = "open" | "restricted" | "closed";

/* -------------------------------------------------------- klubbmeldinger */

export interface ClubMessage {
  id: string;
  clubSlug: string;
  title: string;
  body: string;
  createdAt: EpochMs;
}

/* ------------------------------------------------------------------ konto */

/** Én konto per person (Vipps Login), koblet til en eller flere klubber. */
export interface Profile {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  /** Klubbene personen er medlem i (slug). */
  memberships: string[];
}

export interface AuthSession {
  profile: Profile;
  signedInAt: EpochMs;
}

/* -------------------------------------------------------------- i dag */

/** Medlemmets neste booking, slik forsiden viser den. Bookingmotoren (fase 2) fyller den. */
export interface UpcomingBooking {
  id: string;
  clubSlug: string;
  module: "simulator" | "golfbil" | "scooter" | "protime";
  /** «Simulator 2», «Golfbil 4», «Protime med Kari». */
  resourceName: string;
  startsAt: EpochMs;
  durationMin: number;
  /** Firesifret kode til døra/golfbilen, eller null. */
  code: string | null;
}

/** Kort status under en flis på forsiden. Teksten lages i i18n (`home.status`). */
export type ModuleStatus =
  | { kind: "freeFrom"; at: EpochMs }
  | { kind: "freeCount"; count: number }
  | { kind: "nextSlot"; at: EpochMs }
  | { kind: "balance"; nok: number }
  | { kind: "seatsLeft"; count: number }
  | { kind: "freeNow" };

/** Tallene på SafeGolf-kortet. Ingen personer, bare antall – posisjonene er anonyme (se CLAUDE.md). */
export interface SafeGolfLive {
  camerasLive: number;
  holesWithPeople: number;
  greenkeepersOut: number;
}

/** Det forsiden viser for i dag. */
export interface TodaySummary {
  nextBooking: UpcomingBooking | null;
  modules: Partial<Record<ModuleId, ModuleStatus>>;
  /** null når klubben ikke har SafeGolf, eller tallene ikke er tilgjengelige. */
  safegolf: SafeGolfLive | null;
}

/* ---------------------------------------------------------------- butikk */

/** Hvem som får oppgjøret for en vare: klubben, proshopen/proen eller kafeen/forpakteren. */
export interface Seller {
  id: string;
  clubSlug: string;
  kind: "club" | "proshop" | "cafe";
  name: string;
}

/** Vare i kafeen eller proshopen. Samme form som golfbilskjermen, pluss selger. */
export interface ShopItem {
  id: string;
  shop: "cafe" | "proshop";
  category: "food" | "drink" | "gear";
  name: string;
  description?: string;
  imageUrl?: string;
  priceNok: number;
  compareAtNok?: number;
  badge?: "popular" | "deal" | "new";
  /** Selgeren som får oppgjøret. */
  sellerId: string;
}

export interface OrderLine {
  itemId: string;
  quantity: number;
}

/** En bestilling som hentes ved klubbhuset. Linjene kan komme fra flere selgere. */
export interface Order {
  id: string;
  sessionId: string;
  cartNumber: number;
  lines: (OrderLine & { name: string; priceNok: number; sellerId?: string })[];
  totalNok: number;
  createdAt: EpochMs;
  pickupAt: EpochMs;
}
