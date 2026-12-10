import { VtgPage } from "@/components/club/VtgPage";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("kurs");

/** VTG-kurs (forhåndsvisning: prisene fra nettsiden, datoene er demodata). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "kurs");
  return <VtgPage />;
}
