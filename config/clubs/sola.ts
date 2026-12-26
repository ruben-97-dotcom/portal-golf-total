import type { ClubConfig } from "@/lib/domain/types";

/**
 * Sola Golfklubb (Forus). Kilde: klubbens nettside solagk.no (lest 4.12.2026): Åsenvegen 281, 4055 Sola,
 * simulatorer, Sola Bistro, Sola Proshop, golfbiler, driving range og instruksjon. Klubben driver også
 * Solastranden golfbane (Nordsjøvegen 280, Ræge). Solastranden Golfklubb er en annen klubb og er ikke med her.
 * Antall hull og simulatorer står ikke på sidene vi leste: tallene er demodata.
 *
 * Farger: --mainColor #003862 og --mainColor-lighter #0061a9 fra nettsidens root.css.
 */
export const sola: ClubConfig = {
  slug: "sola",
  name: "Sola Golfklubb",
  shortName: "Sola GK",
  logo: { src: "/klubber/sola/logo.png", width: 180, height: 180 },
  // Klubbens egne bilder fra solagk.no (public/klubber/KILDER.md). Bilder merket Solastranden er ikke brukt.
  // Ballmaskin og traller/scooter mangler; simulatoren låner Nordvegens bilde.
  images: {
    // Samme simulatorbilde som Nordvegen (demo; klubben har ikke levert eget).
    simulator: "/klubber/nordvegen/bilder/simulator.jpg",
    hero: "/klubber/sola/bilder/hero.jpg",
    golfbil: "/klubber/sola/bilder/golfbil.jpg",
    protime: "/klubber/sola/bilder/protime.jpg",
    kurs: "/klubber/sola/bilder/kurs.jpg",
    startid: "/klubber/sola/bilder/startid.jpg",
    butikk: "/klubber/sola/bilder/butikk.jpg",
  },
  colors: { primary: "#003862", onPrimary: "#ffffff", accent: "#0061a9" },
  address: { street: "Åsenvegen 281", postalCode: "4055", city: "Sola" },
  courseId: "sola-golfklubb",
  location: { lat: 58.893, lng: 5.672 },
  // Høyde over havet, omtrentlig fra kartet (til «Driveren i dag»).
  altitudeM: 10,
  website: "https://solagk.no",
  golfboxUrl: "https://www.golfbox.no/",
  facts: { holes: 18, par: null, simulators: 3, carts: 6, scooters: 4, proshop: true, cafe: true, range: true },
  verified: ["proshop", "cafe", "range", "address"],
  features: {
    safegolf: false,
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
  // solagk.no/klubben/ansatte (trenerne) og /kurs-og-treninger/instruksjon (prisene).
  pros: [
    { id: "henning-lindanger", name: "Henning Lindanger", role: "Hovedtrener", image: "/klubber/sola/proer/henning-lindanger.jpg" },
    { id: "jan-inge-strand", name: "Jan Inge Strand", role: "PGA Pro", image: "/klubber/sola/proer/jan-inge-strand.jpg" },
    { id: "jan-egil-naerland", name: "Jan Egil Nærland", role: "PGA Pro", image: "/klubber/sola/proer/jan-egil-naerland.jpg" },
    { id: "joakim-olsen", name: "Joakim Olsen", role: "Instruktør" },
  ],
  proLessons: [
    { min: 25, priceNok: 500 },
    { min: 50, priceNok: 900 },
  ],
  // VTG: solagk.no/kurs-og-treninger/veien-til-golf-nybegynnerkurs. Datoene er demodata.
  vtg: {
    prices: [{ label: "VTG-kurs", priceNok: 1500, note: "For deg som ikke har vært medlem i en golfklubb" }],
    schedule: { sessions: 3, spacingDays: 7, weekday: 1, startMin: 1080, durMin: 120 },
    capacity: 10,
    place: "Solastranden",
    includes: [
      "6 timer med instruktør",
      "Fadderrunde på banen",
      "Teorikurs og diplom",
      "Invitasjon til «Spill og grill»",
    ],
  },
};
