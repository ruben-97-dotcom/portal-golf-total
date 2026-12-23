import { Suspense } from "react";
import { MyPage } from "@/components/picker/MyPage";

export default function Page() {
  return (
    <Suspense>
      <MyPage />
    </Suspense>
  );
}
