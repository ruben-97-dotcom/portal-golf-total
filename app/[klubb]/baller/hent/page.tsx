import { RangeFetchPage } from "@/components/club/RangeFetchPage";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("ballmaskin");

/** Hent ballene etter kjøpet (forhåndsvisning; ballmaskinen kobles på i fase 4). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "ballmaskin");
  return <RangeFetchPage />;
}
