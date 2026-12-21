import { Suspense } from "react";
import { ShopPage } from "@/components/club/ShopPage";
import { ForClub } from "@/components/live/ForClub";
import { LiveShopPage } from "@/components/live/LiveShopPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.map((c) => ({ klubb: c.slug }));

/** Butikk: saldo, klippekort og pakker (forhåndsvisning med demodata). `?vis=range` viser bare rangeballer. Koblede klubber: «Kommer snart». */
export default function Page() {
  return (
    <Suspense>
      <ForClub live={<LiveShopPage />} preview={<ShopPage />} />
    </Suspense>
  );
}
