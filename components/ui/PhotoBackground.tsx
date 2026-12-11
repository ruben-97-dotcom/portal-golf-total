/* eslint-disable @next/next/no-img-element */
import { assetUrl } from "@/lib/assetUrl";

/**
 * Bildet bak siden.
 *  - `home`: flyfotoet dekker hele skjermen, uskarpt (blur 18 px) så det ikke blir rotete bak kortene, med forsidens
 *    mørke overgang. Uten bilde: mørkegrønt.
 *  - `page`: undersidene. Bildet er uskarpt øverst (blur 26 px) og går over i --ck-bg rundt 380 px.
 * Ligger bakerst; innholdet legges over.
 */
export function PhotoBackground({ image, variant }: { image: string | undefined; variant: "home" | "page" }) {
  if (variant === "home") {
    return (
      <div aria-hidden className="absolute inset-0 overflow-hidden bg-sg-green">
        {/* Uskarpt, så flyfotoet gir stemning og farge uten å konkurrere med kortene og bildeflisene over. */}
        {image && <img src={assetUrl(image)} alt="" className="absolute inset-0 h-full w-full scale-[1.15] object-cover" style={{ filter: "blur(18px) saturate(125%)" }} />}
        <div className="absolute inset-0" style={{ background: "var(--ck-home-overlay)" }} />
      </div>
    );
  }
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden">
      {image ? (
        <img
          src={assetUrl(image)}
          alt=""
          className="absolute -top-10 -left-10 h-[420px] w-[calc(100%+80px)] object-cover opacity-90"
          style={{ filter: "blur(26px) saturate(120%)" }}
        />
      ) : (
        <div className="absolute inset-0 bg-sg-green" />
      )}
      <div className="absolute inset-0" style={{ background: "var(--ck-page-overlay)" }} />
    </div>
  );
}
