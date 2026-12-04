import { ModulePlaceholder } from "@/components/club/ModulePlaceholder";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("feilmelding");

export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "feilmelding");
  return <ModulePlaceholder module="feilmelding" phase={6} />;
}
