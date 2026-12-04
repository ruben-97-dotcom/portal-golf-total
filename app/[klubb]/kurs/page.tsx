import { ModulePlaceholder } from "@/components/club/ModulePlaceholder";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("kurs");

export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "kurs");
  return <ModulePlaceholder module="kurs" phase={5} />;
}
