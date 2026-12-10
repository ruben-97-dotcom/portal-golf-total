import { GolfCartBookedPage } from "@/components/club/GolfCartBookedPage";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("scooter");

/** Scooteren er booket (forhåndsvisning med demodata). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "scooter");
  return <GolfCartBookedPage kind="scooter" />;
}
