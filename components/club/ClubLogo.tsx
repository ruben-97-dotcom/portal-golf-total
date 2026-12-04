/* eslint-disable @next/next/no-img-element */
import { assetUrl } from "@/lib/assetUrl";
import type { ClubConfig } from "@/lib/domain/types";

/**
 * Klubbens ekte logo på en hvit flis, så alle logoer (med og uten gjennomsiktig bakgrunn) står rent
 * på foto og marineblått. Mangler logoen, vises et nøytralt tekstmerke med forbokstavene – vi tegner aldri en logo selv.
 */
export function ClubLogo({ club, size = 72 }: { club: ClubConfig; size?: number }) {
  const pad = Math.round(size * 0.1);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[27%] bg-white shadow-card"
      style={{ width: size, height: size, padding: pad }}
    >
      {club.logo ? (
        <img
          src={assetUrl(club.logo.src)}
          alt={club.name}
          width={club.logo.width}
          height={club.logo.height}
          className="h-full w-full object-contain"
        />
      ) : (
        <span className="text-center font-extrabold tight text-navy" style={{ fontSize: size * 0.32 }} aria-label={club.name}>
          {initials(club.name)}
        </span>
      )}
    </span>
  );
}

function initials(name: string): string {
  return name
    .replace(/golfklubb/i, "GK")
    .split(/\s+/)
    .map((w) => (w === "GK" ? w : w[0]))
    .join("")
    .slice(0, 3);
}
