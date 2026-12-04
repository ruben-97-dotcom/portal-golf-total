import { Suspense } from "react";
import { ClubPicker } from "@/components/picker/ClubPicker";

export default function Home() {
  return (
    <Suspense>
      <ClubPicker />
    </Suspense>
  );
}
