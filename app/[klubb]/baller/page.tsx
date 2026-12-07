import { RangePage } from "@/components/club/RangePage";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("ballmaskin");

/** Rangeballer (forhåndsvisning med demodata; ballmaskinen og kreditter kommer i fase 4). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "ballmaskin");
  return <RangePage />;
}
