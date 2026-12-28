import type { ClubConfig } from "@/lib/domain/types";
import { haugaland } from "./haugaland";

/**
 * Haugaland Golfklubb Test: testkunde i Syntriq-portalen som viser hvordan alt kan se ut for klubben. Alt går mot
 * testkundens egne data i portalen (feltet `syntriq`). Den ekte klubben er en annen kunde der og røres aldri herfra.
 */
export const haugalandTest: ClubConfig = {
  slug: "haugaland-test",
  name: "Haugaland Golfklubb Test",
  shortName: "Haugaland Test",
  logo: haugaland.logo,
  images: haugaland.images,
  colors: haugaland.colors,
  address: haugaland.address,
  courseId: "haugaland-golfbane-sveio",
  location: { lat: 59.5597, lng: 5.3719 },
  altitudeM: 30,
  website: "https://portal.syntriq.no",
  golfboxUrl: "https://www.golfbox.no/",
  facts: { holes: 18, par: 72, simulators: 3, carts: 20, scooters: 0, proshop: true, cafe: true, range: true },
  verified: [],
  // Første gang for alle, og hver gang for dem klubben ikke har bekreftet som medlem.
  homeReminder: "registerAtProshop",
  homeReminderFor: "nonMembers",
  features: {
    safegolf: true,
    modules: { simulator: true, golfbil: true, scooter: false, protime: true, startid: false, ballmaskin: true, kurs: true, butikk: false, feilmelding: false },
  },
  course3d: "haugaland",
  test: true,
  syntriq: { slug: "haugaland-test", safegolfApp: "https://app.safegolf.no/haugaland-test" },
};
