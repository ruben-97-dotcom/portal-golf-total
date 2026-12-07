import { ModulePlaceholder } from "@/components/club/ModulePlaceholder";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("butikk");

/** Kafé og proshop: bestilling til hull 9 eller klubbhuset (fase 3). Kafé-kortet på forsiden åpner denne. */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "butikk");
  return <ModulePlaceholder module="butikk" phase={3} />;
}
