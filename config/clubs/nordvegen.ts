import type { ClubConfig } from "@/lib/domain/types";

/**
 * Nordvegen Golfklubb. Kilde: nettsiden vi har laget for klubben (staalestokkeland1997-web/Nordvegen-Golf,
 * src/lib/site-config.ts og services.ts). Farger: klubbens kystblå (--moss) fra samme nettside.
 */
export const nordvegen: ClubConfig = {
  slug: "nordvegen",
  name: "Nordvegen Golfklubb",
  shortName: "Nordvegen GK",
  logo: { src: "/klubber/nordvegen/logo-emblem.png", width: 640, height: 467 },
  // Klubbens egne bilder, til demo (public/klubber/KILDER.md). «traller» er bildet til flisen «Traller og scooter».
  images: {
    hero: "/klubber/nordvegen/bilder/hero.jpg",
    simulator: "/klubber/nordvegen/bilder/simulator.jpg",
    golfbil: "/klubber/nordvegen/bilder/golfbil.jpg",
    protime: "/klubber/nordvegen/bilder/protime.jpg",
    ballmaskin: "/klubber/nordvegen/bilder/ballmaskin.jpg",
    kurs: "/klubber/nordvegen/bilder/kurs.jpg",
    scooter: "/klubber/nordvegen/bilder/traller.jpg",
    startid: "/klubber/nordvegen/bilder/startid.jpg",
    // «butikk» er bildet til kafé-kortet (kafe.jpg i designpakken).
    butikk: "/klubber/nordvegen/bilder/kafe.jpg",
  },
  colors: { primary: "#1c5b9c", onPrimary: "#f7f9fb", accent: "#7cb0db" },
  address: { street: "Hauskevågvegen 10", postalCode: "4260", city: "Torvastad" },
  courseId: "nordvegen-golfklubb",
  location: { lat: 59.3722, lng: 5.2486 },
  // Høyde over havet, omtrentlig fra kartet (til «Driveren i dag»).
  altitudeM: 20,
  website: "https://nordvegengolf.no",
  golfboxUrl: "https://www.golfbox.no/",
  facts: { holes: 18, par: 70, simulators: 2, carts: 6, scooters: 6, proshop: true, cafe: true, range: true },
  verified: ["holes", "par", "simulators", "address"],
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
  // Proene i Sveio Golfpark (haugaland-golf-klubb: club-info.ts, pga-pro). Nordvegen oppgir Gavin; Lucas er pro i samme golfpark. Portrettene er Haugalands egne.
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
