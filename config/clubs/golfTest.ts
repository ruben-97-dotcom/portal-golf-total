import type { ClubConfig } from "@/lib/domain/types";

/**
 * Golf Test: testkunden i Syntriq-portalen. Ingen ekte klubb. Alt her går mot portalen (feltet `syntriq`), ikke
 * demodata: bookingene havner hos «Golf Test» i portalen, så hele flyten kan prøves uten å røre noen kunde.
 */
export const golfTest: ClubConfig = {
  slug: "golf-test",
  name: "Golf Test",
  shortName: "Golf Test",
  logo: null,
  images: {},
  colors: { primary: "#1f5f3f", onPrimary: "#ffffff", accent: "#7ddc9a" },
  address: { street: null, postalCode: null, city: "Testbane" },
  // Golf Test er oppdiktet. Banen den viser i SafeGolf, er Sola.
  courseId: "sola-golfklubb",
  location: { lat: 59.4138, lng: 5.268 },
  altitudeM: 20,
  website: "https://portal.syntriq.no",
  golfboxUrl: "https://www.golfbox.no/",
  facts: { holes: 18, par: 72, simulators: 3, carts: 4, scooters: 0, proshop: false, cafe: false, range: true },
  verified: [],
  features: {
    safegolf: true,
    modules: { simulator: true, golfbil: true, scooter: false, protime: true, startid: false, ballmaskin: true, kurs: true, butikk: false, feilmelding: false },
  },
  test: true,
  syntriq: { slug: "golf-test", safegolfApp: "https://app.safegolf.no/golf-test" },
};
