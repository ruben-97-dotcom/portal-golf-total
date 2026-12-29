import { Suspense } from "react";
import { PackageBuyPage } from "@/components/live/PackageBuyPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** Se over en pakke, les om angrerett og betal (`?id=`). Bare klubber som er koblet til portalen. */
export default function Page() {
  return (
    <Suspense>
      <PackageBuyPage />
    </Suspense>
  );
}
