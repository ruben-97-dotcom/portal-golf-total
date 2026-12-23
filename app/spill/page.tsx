import { Suspense } from "react";
import { PlayPage } from "@/components/picker/PlayPage";

export default function Page() {
  return (
    <Suspense>
      <PlayPage />
    </Suspense>
  );
}
