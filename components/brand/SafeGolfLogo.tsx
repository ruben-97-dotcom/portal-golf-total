/* eslint-disable @next/next/no-img-element */
import { assetUrl } from "@/lib/assetUrl";

/**
 * SafeGolf-logoen (public/brand/, fra ruben-97-dotcom/fairview public/merke/). Vises bare hos SafeGolf-klubber.
 * `farge` på lys flate, `negativ` på banegrønn/mørk flate.
 */
export function SafeGolfLogo({ variant = "farge", height = 18, className = "" }: { variant?: "farge" | "negativ"; height?: number; className?: string }) {
  // Logoens viewBox er 429 × 78,2.
  const width = Math.round((height * 429) / 78.2);
  return (
    <img
      src={assetUrl(`/brand/safegolf-liggende-${variant}.svg`)}
      alt="SafeGolf"
      width={width}
      height={height}
      className={className}
      style={{ height, width: "auto" }}
      draggable={false}
    />
  );
}
