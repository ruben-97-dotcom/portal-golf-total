/* eslint-disable @next/next/no-img-element */
import { assetUrl } from "@/lib/assetUrl";

/**
 * Clubkey-logoen (public/brand/). ETT sted å bytte den.
 *  - `farge`: på lys flate. `negativ`: på marineblått eller foto. `symbol`: bare nøkkelhullet.
 *  - `auto`: farge i lyst tema, negativ i mørkt.
 * Inne i en klubb er Clubkey avsenderen («Levert av Clubkey»), ikke hovedpersonen.
 */
type Variant = "farge" | "negativ" | "symbol";
const RATIO: Record<Variant, number> = { farge: 359.26 / 100, negativ: 359.26 / 100, symbol: 98.27 / 100 };
const FILE: Record<Variant, string> = {
  farge: "/brand/clubkey-horisontal-farge.svg",
  negativ: "/brand/clubkey-horisontal-negativ.svg",
  symbol: "/brand/clubkey-symbol-farge.svg",
};

function Img({ variant, height, className = "" }: { variant: Variant; height: number; className?: string }) {
  return (
    <img
      src={assetUrl(FILE[variant])}
      alt="Clubkey"
      width={Math.round(height * RATIO[variant])}
      height={height}
      className={`select-none ${className}`}
      style={{ height, width: "auto" }}
      draggable={false}
    />
  );
}

export function ClubkeyLogo({ variant = "auto", height = 24, className = "" }: { variant?: Variant | "auto"; height?: number; className?: string }) {
  if (variant !== "auto") return <Img variant={variant} height={height} className={`inline-block ${className}`} />;
  return (
    <>
      <Img variant="farge" height={height} className={`inline-block dark:hidden ${className}`} />
      <Img variant="negativ" height={height} className={`hidden dark:inline-block ${className}`} />
    </>
  );
}
