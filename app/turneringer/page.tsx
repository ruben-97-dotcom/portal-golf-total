import { Suspense } from "react";
import { TournamentsPage } from "@/components/picker/TournamentsPage";

export default function Page() {
  return (
    <Suspense>
      <TournamentsPage />
    </Suspense>
  );
}
