import type { ClubConfig } from "@/lib/domain/types";

/**
 * Haugaland Golfklubb (Sveio Golfpark). Kilde: nettsiden vi har laget for klubben
 * (staalestokkeland1997-web/Haugaland-golf-klubb, src/lib/site-config.ts og services.ts).
 * Farger: golfgrønn (--moss) og limegrønn fra logoen (--moss-soft) fra samme nettside.
 */
export const haugaland: ClubConfig = {
  slug: "haugaland",
  name: "Haugaland Golfklubb",
  shortName: "Haugaland GK",
  logo: { src: "/klubber/haugaland/logo.png", width: 94, height: 115 },
  // Klubbens egne bilder fra samme nettside (public/klubber/KILDER.md). Simulatorbildet på nettsiden er det samme som
  // Nordvegen bruker, så det er utelatt: flisen får reserveflaten til klubben har et eget bilde.
  images: {
    // Samme simulatorbilde som Nordvegen (demo; klubben har ikke levert eget).
    simulator: "/klubber/nordvegen/bilder/simulator.jpg",
    hero: "/klubber/haugaland/bilder/hero.jpg",
    golfbil: "/klubber/haugaland/bilder/golfbil.jpg",
    protime: "/klubber/haugaland/bilder/protime.jpg",
    ballmaskin: "/klubber/haugaland/bilder/ballmaskin.jpg",
    kurs: "/klubber/haugaland/bilder/kurs.jpg",
    scooter: "/klubber/haugaland/bilder/traller.jpg",
    startid: "/klubber/haugaland/bilder/startid.jpg",
    butikk: "/klubber/haugaland/bilder/butikk.jpg",
  },
  colors: { primary: "#2f6e2a", onPrimary: "#f7faf3", accent: "#8cc63f" },
  address: { street: "Leiteveien 41b", postalCode: "5550", city: "Sveio" },
  courseId: "haugaland-golfbane-sveio",
  location: { lat: 59.6088, lng: 5.3739 },
  // Høyde over havet, omtrentlig fra kartet (til «Driveren i dag»).
  altitudeM: 30,
  website: "https://haugalandgolf.no",
  golfboxUrl: "https://www.golfbox.no/login.asp?selected={88FC5719-5D6E-45AA-9782-A8F69C25EDB1}",
  facts: { holes: 18, par: 72, simulators: 1, carts: 6, scooters: 6, proshop: true, cafe: true, range: true },
  verified: ["holes", "par", "simulators", "proshop", "address"],
  features: {
    safegolf: true,
    modules: {
      simulator: true,
      golfbil: true,
      scooter: true,
      protime: true,
      startid: true,
      ballmaskin: true,
      kurs: true,
      butikk: true,
      feilmelding: true,
    },
  },
  // Klubben ber spillerne registrere seg i proshopen før runden.
  homeReminder: "registerAtProshop",
  // Proene i Sveio Golfpark (haugaland-golf-klubb: club-info.ts, pga-pro). Portrettene er Haugalands egne.
  pros: [
    { id: "gavin-hinds", name: "Gavin Hinds", role: "Head PGA Pro", image: "/klubber/haugaland/proer/gavin-hinds.jpg" },
    { id: "lucas-shelton", name: "Lucas Shelton", role: "Pro / instruktør", image: "/klubber/haugaland/proer/lucas-shelton.jpg" },
  ],
  // Prislista på nettsiden: «Protime, 30 min, 500 kr». 60 min er demodata.
  proLessons: [
    { min: 30, priceNok: 500 },
    { min: 60, priceNok: 950 },
  ],
  // VTG: prislista og kurssiden (/pga-pro/kurs) på nettsiden. Datoene er demodata.
  vtg: {
    prices: [
      { label: "Voksen", priceNok: 3495, note: "Inkl. medlemskap" },
      { label: "Ungdom (20–23) / student", priceNok: 1995 },
      { label: "Junior (13–19)", priceNok: 1495 },
    ],
    schedule: { sessions: 2, spacingDays: 1, weekday: 6, startMin: 600, durMin: 120 },
    capacity: 8,
    place: "Rangen ved klubbhuset",
    includes: [
      "Grunnleggende teknikk: driver, jern, putting og nærspill",
      "Regler, sikkerhet og opptreden på banen",
      "Kursmateriell, utstyr og rangeballer",
      "E-læring på golfforbundet.no før kurset",
    ],
  },
};
