import { Suspense } from "react";
import { ShopPage } from "@/components/club/ShopPage";
import { previewParams } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => previewParams();

/** Butikk: saldo, klippekort og pakker (forhåndsvisning med demodata). `?vis=range` viser bare rangeballer. */
export default function Page() {
  return (
    <Suspense>
      <ShopPage />
    </Suspense>
  );
}
