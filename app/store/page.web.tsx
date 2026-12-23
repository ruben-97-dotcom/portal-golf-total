import type { Metadata } from "next";
import { StoreScreen } from "@/components/store/StoreScreen";

export const metadata: Metadata = { title: "Clubkey · Bestillinger" };

/** Bestillingsskjermen i klubben (www.clubkey.no/store). Bare web: den hører ikke hjemme i medlemsappen. */
export default function Page() {
  return <StoreScreen />;
}
