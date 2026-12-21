import { MePage } from "@/components/club/MePage";
import { ForClub } from "@/components/live/ForClub";
import { LiveMePage } from "@/components/live/MyPages";

export default function Page() {
  return <ForClub live={<LiveMePage />} preview={<MePage />} />;
}
