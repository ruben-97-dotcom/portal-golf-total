import { GolfCartBookedPage } from "@/components/club/GolfCartBookedPage";
import { previewParams, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => previewParams("scooter");

/** Scooteren er booket (forhåndsvisning med demodata). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "scooter");
  return <GolfCartBookedPage kind="scooter" />;
}
