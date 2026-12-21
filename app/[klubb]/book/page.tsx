import { BookIndex } from "@/components/club/BookIndex";
import { ForClub } from "@/components/live/ForClub";
import { LiveBookIndex } from "@/components/live/BookingPages";

export default function BookPage() {
  return <ForClub live={<LiveBookIndex />} preview={<BookIndex />} />;
}
