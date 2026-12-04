"use client";
/* eslint-disable @next/next/no-img-element */
import { useState, type ComponentType } from "react";
import { assetUrl } from "@/lib/assetUrl";

/**
 * Et av klubbens bilder, eller en ren reserveflate når bildet mangler eller ikke lar seg laste:
 * kortflaten med modulens ikon i oransje. Aldri et tomt eller ødelagt bilde.
 */
export function ClubPhoto({
  src,
  icon: Icon,
  className = "",
  iconSize = 34,
  iconClassName = "",
}: {
  src: string | undefined;
  icon?: ComponentType<{ size?: number }>;
  className?: string;
  iconSize?: number;
  iconClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return <img src={assetUrl(src)} alt="" className={`object-cover ${className}`} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
  }
  return (
    <span aria-hidden className={`grid place-items-center bg-surface text-accent ${className}`}>
      {Icon && (
        <span className={iconClassName}>
          <Icon size={iconSize} />
        </span>
      )}
    </span>
  );
}
