import { Suspense } from "react";
import { OfferCheckoutPage } from "@/components/club/OfferCheckoutPage";
import { previewParams } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => previewParams();

/** Betaling for klippekort og pakker (`?tilbud=rangekort`), forhåndsvisning med demodata. */
export default function Page() {
  return (
    <Suspense>
      <OfferCheckoutPage />
    </Suspense>
  );
}
