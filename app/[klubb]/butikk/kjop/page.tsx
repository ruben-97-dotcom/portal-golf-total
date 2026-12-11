import { Suspense } from "react";
import { OfferCheckoutPage } from "@/components/club/OfferCheckoutPage";

/** Betaling for klippekort og pakker (`?tilbud=rangekort`), forhåndsvisning med demodata. */
export default function Page() {
  return (
    <Suspense>
      <OfferCheckoutPage />
    </Suspense>
  );
}
