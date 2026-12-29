/**
 * Rutene i den statiske demosiden. Speiler app/ (samme komponenter), men uten Next sin ruter.
 */
import type { ReactNode } from "react";
import { BookedPage } from "@/components/club/BookedPage";
import { BookIndex } from "@/components/club/BookIndex";
import { ClubHome } from "@/components/club/ClubHome";
import { ClubShell } from "@/components/club/ClubShell";
import { GolfCartBookedPage } from "@/components/club/GolfCartBookedPage";
import { GolfCartPage } from "@/components/club/GolfCartPage";
import { MePage } from "@/components/club/MePage";
import { BookingExtrasPage, MyBookingsPage } from "@/components/club/MyBookingsPage";
import { ProBookedPage } from "@/components/club/ProBookedPage";
import { ProtimePage } from "@/components/club/ProtimePage";
import { OfferCheckoutPage } from "@/components/club/OfferCheckoutPage";
import { ModulePlaceholder } from "@/components/club/ModulePlaceholder";
import { RangeFetchPage } from "@/components/club/RangeFetchPage";
import { RangePage } from "@/components/club/RangePage";
import { SafeGolfPlaceholder } from "@/components/club/SafeGolfPlaceholder";
import { ShopPage } from "@/components/club/ShopPage";
import { SimulatorPage } from "@/components/club/SimulatorPage";
import { VtgBookedPage } from "@/components/club/VtgBookedPage";
import { VtgPage } from "@/components/club/VtgPage";
import { LiveBallsPage, LiveBookIndex, LiveCartPage, LiveCoursePage, LiveTimePage } from "@/components/live/BookingPages";
import { LiveBookingsPage, LiveMePage } from "@/components/live/MyPages";
import { InfoPage } from "@/components/live/InfoPage";
import { TournamentSignupPage } from "@/components/live/TournamentSignupPage";
import { LoginPage } from "@/components/live/LoginPage";
import { CourseMapPage, FrontCourseMapPage } from "@/components/live/CourseMapPage";
import { TrackmanPage } from "@/components/live/TrackmanPage";
import { AiTrainerPage } from "@/components/aitrainer/AiTrainerPage";
import { BonusPage } from "@/components/bonus/BonusPage";
import { TrainingPage } from "@/components/live/TrainingPage";
import { PaymentPage } from "@/components/live/PaymentPage";
import { ShopCheckoutPage } from "@/components/live/ShopCheckoutPage";
import { LiveShopPage } from "@/components/live/LiveShopPage";
import { LiveSafeGolfPage } from "@/components/live/LiveSafeGolfPage";
import { ClubPicker } from "@/components/picker/ClubPicker";
import { MyPage } from "@/components/picker/MyPage";
import { PlayPage } from "@/components/picker/PlayPage";
import { TournamentsPage } from "@/components/picker/TournamentsPage";
import { findClub } from "@/config/clubs";
import type { ModuleId } from "@/lib/domain/types";

const PAGES: Record<string, { module: ModuleId; phase: number }> = {
  kafe: { module: "butikk", phase: 3 },
  "meld-fra": { module: "feilmelding", phase: 6 },
};
const BOOK_TYPES = ["simulator", "golfbil", "scooter", "protime"] as const;

export function resolveRoute(path: string): ReactNode {
  const [slug, section, sub, sub2] = path.split("/").filter(Boolean);
  if (!slug) return <ClubPicker />;
  if (slug === "spill") return <PlayPage />;
  if (slug === "turneringer") return <TournamentsPage />;
  if (slug === "meg") return <MyPage />;
  if (slug === "baner") return <FrontCourseMapPage />;
  const club = findClub(slug);
  if (!club) return <ClubPicker />;

  if (club.syntriq) return <ClubShell club={club}>{resolveLive(section, sub)}</ClubShell>;

  let page: ReactNode = <ClubHome />;
  if (section === "book") {
    const type = BOOK_TYPES.find((t) => t === sub && club.features.modules[t]);
    if (type === "simulator") page = sub2 === "bekreftet" ? <BookedPage /> : <SimulatorPage />;
    else if (type === "golfbil") page = sub2 === "bekreftet" ? <GolfCartBookedPage /> : <GolfCartPage />;
    else if (type === "scooter") page = sub2 === "bekreftet" ? <GolfCartBookedPage kind="scooter" /> : <GolfCartPage kind="scooter" />;
    else if (type === "protime") page = sub2 === "bekreftet" ? <ProBookedPage /> : <ProtimePage />;
    else page = type ? <ModulePlaceholder module={type} phase={2} /> : <BookIndex />;
  } else if (section === "butikk") {
    page = sub === "kjop" ? <OfferCheckoutPage /> : <ShopPage />;
  } else if (section === "baller" && club.features.modules.ballmaskin) {
    page = sub === "hent" ? <RangeFetchPage /> : <RangePage />;
  } else if (section === "kurs" && club.features.modules.kurs) {
    page = sub === "bekreftet" ? <VtgBookedPage /> : <VtgPage />;
  } else if (section === "meg") {
    page = sub === "bookinger" ? (sub2 === "mat" ? <BookingExtrasPage /> : <MyBookingsPage />) : <MePage />;
  } else if (section === "safegolf" && club.features.safegolf) {
    page = <SafeGolfPlaceholder />;
  } else if (section && PAGES[section] && club.features.modules[PAGES[section].module]) {
    page = <ModulePlaceholder module={PAGES[section].module} phase={PAGES[section].phase} />;
  }
  return <ClubShell club={club}>{page}</ClubShell>;
}

/** Klubber som er koblet til portalen. Den frittstående demofilen er uten nett, så de viser «får ikke kontakt». */
function resolveLive(section?: string, sub?: string): ReactNode {
  if (section === "book") {
    if (sub === "simulator" || sub === "protime") return <LiveTimePage kind={sub} />;
    return sub === "golfbil" ? <LiveCartPage /> : <LiveBookIndex />;
  }
  if (section === "baller") return <LiveBallsPage />;
  if (section === "kurs") return <LiveCoursePage />;
  if (section === "turnering") return <TournamentSignupPage />;
  if (section === "meg") return sub === "bookinger" ? <LiveBookingsPage /> : sub === "trackman" ? <TrackmanPage /> : sub === "baner" ? <CourseMapPage /> : <LiveMePage />;
  // Banespillet (/info/spill) trenger filene i public/bane3d og er ikke med i demofilen.
  if (section === "info") return <InfoPage />;
  if (section === "ovelser") return <TrainingPage />;
  if (section === "bonus") return <BonusPage />;
  if (section === "ai-trener") return <AiTrainerPage />;
  if (section === "logg-inn") return <LoginPage />;
  if (section === "betaling") return <PaymentPage />;
  if (section === "butikk") return sub === "kjop" ? <ShopCheckoutPage /> : <LiveShopPage />;
  if (section === "safegolf") return <LiveSafeGolfPage />;
  return <ClubHome />;
}
