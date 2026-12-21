import { Suspense } from "react";
import { BookingExtrasPage } from "@/components/club/MyBookingsPage";
import { previewParams } from "@/lib/requireModule";

export const dynamicParams = false;
export const generateStaticParams = () => previewParams();

/** Mat og drikke til en golfbilbooking (`?id=`), inntil 24 timer før start (forhåndsvisning med demodata). */
export default function Page() {
  return (
    <Suspense>
      <BookingExtrasPage />
    </Suspense>
  );
}
