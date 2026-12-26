import { Suspense } from "react";
import { FrontCourseMapPage } from "@/components/live/CourseMapPage";

/** Mine baner fra forsiden, før man går inn i en klubb. Det samme kartet som under Meg i klubben. */
export default function Page() {
  return (
    <Suspense>
      <FrontCourseMapPage />
    </Suspense>
  );
}
