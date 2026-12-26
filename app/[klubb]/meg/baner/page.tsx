import { CourseMapPage } from "@/components/live/CourseMapPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** Meg → Mine baner: kartet over golfbanene i Norge, og hvilke man har spilt. Foreløpig bare hos testkundene. */
export default function Page() {
  return <CourseMapPage />;
}
