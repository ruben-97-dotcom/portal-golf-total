import { Suspense } from "react";
import { OfferCheckoutPage } from "@/components/club/OfferCheckoutPage";
import { ForClub } from "@/components/live/ForClub";
import { ShopCheckoutPage } from "@/components/live/ShopCheckoutPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.map((c) => ({ klubb: c.slug }));

/** Betaling for klippekort og pakker (`?tilbud=rangekort`), forhåndsvisning med demodata. Koblede klubber: kassen i butikken. */
export default function Page() {
  return (
    <Suspense>
      <ForClub live={<ShopCheckoutPage />} preview={<OfferCheckoutPage />} />
    </Suspense>
  );
}
