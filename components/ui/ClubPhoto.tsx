"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState, type ComponentType } from "react";
import { assetUrl } from "@/lib/assetUrl";

/**
 * Et av klubbens bilder, eller en ren reserveflate når bildet mangler eller ikke lar seg laste:
 * en mørk flate med modulens ikon. Aldri et tomt eller ødelagt bilde.
 */
export function ClubPhoto({
  src,
  icon: Icon,
  className = "",
  iconSize = 30,
  position,
}: {
  src: string | undefined;
  icon?: ComponentType<{ size?: number }>;
  className?: string;
  iconSize?: number;
  position?: string;
}) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // Feilet bildet før siden ble hydrert, rakk ikke onError å slå til: sjekk når komponenten er på plass.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);
  if (src && !failed) {
    return (
      <img
        ref={ref}
        src={assetUrl(src)}
        alt=""
        className={`object-cover ${className}`}
        style={position ? { objectPosition: position } : undefined}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span aria-hidden className={`grid place-items-center bg-fallback text-white/70 ${className}`}>
      {Icon && <Icon size={iconSize} />}
    </span>
  );
}
