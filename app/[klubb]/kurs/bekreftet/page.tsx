import { VtgBookedPage } from "@/components/club/VtgBookedPage";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("kurs");

/** Påmeldt VTG-kurs (forhåndsvisning med demodata). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "kurs");
  return <VtgBookedPage />;
}
