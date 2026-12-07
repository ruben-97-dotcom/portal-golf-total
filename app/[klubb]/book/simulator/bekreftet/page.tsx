import { BookedPage } from "@/components/club/BookedPage";
import { paramsWithModule, requireModule } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("simulator");

/** Booking bekreftet (forhåndsvisning med demodata). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "simulator");
  return <BookedPage />;
}
