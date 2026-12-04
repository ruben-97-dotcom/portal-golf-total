/* eslint-disable @next/next/no-img-element */
import { assetUrl } from "@/lib/assetUrl";

/**
 * Flyfotoet bak hele forsiden (object-fit: cover) med overlegget fra designet. Uten bilde: en mørkegrønn flate.
 * Ligger bakerst; toppen og arket legges over.
 */
export function PhotoHeader({ image }: { image: string | undefined }) {
  return (
    <div aria-hidden className="absolute inset-0 bg-sg-green">
      {image && <img src={assetUrl(image)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0" style={{ background: "var(--ck-photo-scrim)" }} />
      <div className="absolute inset-x-0 top-0" style={{ height: "calc(258px + env(safe-area-inset-top))", background: "var(--ck-photo-text-scrim)" }} />
    </div>
  );
}
