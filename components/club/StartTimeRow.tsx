"use client";
import { IconArrowUpRight } from "@/components/ui/icons";
import { LinkRow } from "@/components/ui/LinkRow";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";

/** «Book startid i GolfBox» – åpner klubbens GolfBox i ny fane. Vises bare når klubben har startid-modulen. */
export function StartTimeRow({ divider = true }: { divider?: boolean }) {
  const club = useClub();
  const t = useT();
  if (!club.features.modules.startid) return null;
  const { href, external } = moduleHref(club, "startid");
  return <LinkRow href={href} external={external} icon={MODULE_ICON.startid} title={t.home.startTime.title} trailing={<IconArrowUpRight size={18} />} divider={divider} />;
}
