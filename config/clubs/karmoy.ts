import type { ClubConfig } from "@/lib/domain/types";

/**
 * Karmøy Golfklubb. Kilde: klubbens nettside www.karmoy-golfklubb.no (lest 4.12.2026): 9 hull (baneguide
 * hull 1–9), driving range med ballmaskin («Rangeballer igjen»), TrackMan-simulator på Åkra, starttid i GolfBox.
 * Gateadresse og par står ikke på forsiden: stedet er «Skudeneshavn», posisjonen er omtrentlig (demodata).
 *
 * Farger: nettsidens grønn er #00923f, men hvit tekst på den gir bare 4,05:1. Primærfargen er derfor
 * samme grønn mørknet til #007a35 (5,48:1). #00923f brukes som aksent.
 */
export const karmoy: ClubConfig = {
  slug: "karmoy",
  name: "Karmøy Golfklubb",
  shortName: "Karmøy GK",
  logo: { src: "/klubber/karmoy/logo.png", width: 512, height: 512 },
  // Klubbens egne bilder fra www.karmoy-golfklubb.no (public/klubber/KILDER.md). Simulator og golfbil mangler.
  images: {
    // Samme simulatorbilde som Nordvegen (demo; klubben har ikke levert eget).
    simulator: "/klubber/nordvegen/bilder/simulator.jpg",
    hero: "/klubber/karmoy/bilder/hero.jpg",
    protime: "/klubber/karmoy/bilder/protime.jpg",
    ballmaskin: "/klubber/karmoy/bilder/ballmaskin.jpg",
    kurs: "/klubber/karmoy/bilder/kurs.jpg",
    startid: "/klubber/karmoy/bilder/startid.jpg",
  },
  colors: { primary: "#007a35", onPrimary: "#ffffff", accent: "#00923f" },
  address: { street: null, postalCode: "4280", city: "Skudeneshavn" },
  courseId: "karmoy-golfklubb",
  location: { lat: 59.149, lng: 5.258 },
  // Høyde over havet, omtrentlig fra kartet (til «Driveren i dag»).
  altitudeM: 15,
  website: "https://www.karmoy-golfklubb.no",
  golfboxUrl: "https://www.golfbox.no/",
  facts: { holes: 9, par: null, simulators: 1, carts: 2, scooters: 0, proshop: false, cafe: false, range: true },
  verified: ["holes", "simulators", "range"],
  features: {
    safegolf: false,
    modules: {
      simulator: true,
      golfbil: true,
      scooter: false,
      protime: true,
      startid: true,
      ballmaskin: true,
      kurs: true,
      butikk: false,
      feilmelding: true,
    },
  },
  // karmoy-golfklubb.no/pro-time: «Pro timer med både Gavin og Lucas» (Sveio Proshop). Portrettene er Haugalands egne.
  pros: [
    { id: "gavin-hinds", name: "Gavin Hinds", role: "Head PGA Pro", image: "/klubber/haugaland/proer/gavin-hinds.jpg" },
    { id: "lucas-shelton", name: "Lucas Shelton", role: "Pro / instruktør", image: "/klubber/haugaland/proer/lucas-shelton.jpg" },
  ],
  // Prislista på nettsiden: «Protime, 30 min, 500 kr». 60 min er demodata.
  proLessons: [
    { min: 30, priceNok: 500 },
    { min: 60, priceNok: 950 },
  ],
};
