import { ProBookedPage } from "@/components/club/ProBookedPage";
import { previewParams, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => previewParams("protime");

/** Protimen er booket (forhåndsvisning med demodata). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "protime");
  return <ProBookedPage />;
}
