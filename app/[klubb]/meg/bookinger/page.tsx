import { MyBookingsPage } from "@/components/club/MyBookingsPage";
import { ForClub } from "@/components/live/ForClub";
import { LiveBookingsPage } from "@/components/live/MyPages";

/** Meg → Bookinger: oversikt over kommende bookinger (forhåndsvisning med demodata). */
export default function Page() {
  return <ForClub live={<LiveBookingsPage />} preview={<MyBookingsPage />} />;
}
