import type { ClubConfig } from "@/lib/domain/types";

/**
 * Nordvegen Golfklubb. Kilde: nettsiden vi har laget for klubben (staalestokkeland1997-web/Nordvegen-Golf,
 * src/lib/site-config.ts og services.ts). Farger: klubbens kystblå (--moss) fra samme nettside.
 */
export const nordvegen: ClubConfig = {
  slug: "nordvegen",
  name: "Nordvegen Golfklubb",
  shortName: "Nordvegen GK",
  logo: { src: "/klubber/nordvegen/logo.png", width: 640, height: 467 },
  colors: { primary: "#1c5b9c", onPrimary: "#f7f9fb", accent: "#7cb0db" },
  address: { street: "Hauskevågvegen 10", postalCode: "4260", city: "Torvastad" },
  location: { lat: 59.3722, lng: 5.2486 },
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
};
