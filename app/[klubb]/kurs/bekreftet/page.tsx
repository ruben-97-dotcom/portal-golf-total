import { VtgBookedPage } from "@/components/club/VtgBookedPage";
import { previewParams, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => previewParams("kurs");

/** Påmeldt VTG-kurs (forhåndsvisning med demodata). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "kurs");
  return <VtgBookedPage />;
}
