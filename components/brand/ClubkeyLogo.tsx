/* eslint-disable @next/next/no-img-element */
import { assetUrl } from "@/lib/assetUrl";

/**
 * Logoen Clubkey × SafeGolf (public/brand/). ETT sted å bytte den.
 *  - `farge`: på lys flate. `negativ`: på mørkegrønt eller foto. `symbol`: bare c-en med trafikklyset, på mørk flate.
 *  - `auto`: farge i lyst tema, negativ i mørkt.
 * Er det trangt (smal telefon med merke og knapp ved siden av), krymper logoen, men aldri under 140 px, som er minste bredde.
 * Inne i en klubb er Clubkey avsenderen («Levert av Clubkey»), ikke hovedpersonen.
 */
type Variant = "farge" | "negativ" | "symbol";
const RATIO: Record<Variant, number> = { farge: 930.02 / 106.27, negativ: 930.02 / 106.27, symbol: 314 / 342 };
const FILE: Record<Variant, string> = {
  farge: "/brand/clubkey-x-safegolf-liggende-farge.svg",
  negativ: "/brand/clubkey-x-safegolf-liggende-negativ.svg",
  symbol: "/brand/clubkey-symbol-negativ.svg",
};

function Img({ variant, height, className = "" }: { variant: Variant; height: number; className?: string }) {
  return (
    <img
      src={assetUrl(FILE[variant])}
      alt="Clubkey × SafeGolf"
      width={Math.round(height * RATIO[variant])}
      height={height}
      className={`select-none ${variant === "symbol" ? "" : "min-w-[140px]"} ${className}`}
      style={{ width: height * RATIO[variant], height: "auto", aspectRatio: RATIO[variant], maxWidth: "100%" }}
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
