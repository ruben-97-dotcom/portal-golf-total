import { WalletPage } from "@/components/wallet/WalletPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** Meg → Lommebok: bøtter og timer man har til gode fra pakker og bonus. Bare klubber som er koblet til portalen. */
export default function Page() {
  return <WalletPage />;
}
