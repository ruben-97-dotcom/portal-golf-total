import { Suspense } from "react";
import { PaymentPage } from "@/components/live/PaymentPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** Tilbake fra Stripe (`?id=`). Bare klubber som er koblet til portalen. */
export default function Page() {
  return (
    <Suspense>
      <PaymentPage />
    </Suspense>
  );
}
