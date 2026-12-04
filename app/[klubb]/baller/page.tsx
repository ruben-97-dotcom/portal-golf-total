import { ModulePlaceholder } from "@/components/club/ModulePlaceholder";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("ballmaskin");

export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "ballmaskin");
  return <ModulePlaceholder module="ballmaskin" phase={4} />;
}
