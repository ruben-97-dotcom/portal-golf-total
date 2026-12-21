import { notFound } from "next/navigation";
import { CLUBS, findClub } from "@/config/clubs";
import type { ClubConfig, ModuleId } from "@/lib/domain/types";

/** For sidene under app/[klubb]/: 404 når klubben ikke har slått på modulen. */
export async function requireModule(params: Promise<{ klubb: string }>, module: ModuleId): Promise<ClubConfig> {
  const club = findClub((await params).klubb);
  if (!club || !club.features.modules[module]) notFound();
  return club;
}

/** Forhåndsvisningene med demodata (kvitteringer, butikk) finnes ikke hos klubber som er koblet til portalen. */
export function previewParams(module?: ModuleId) {
  return CLUBS.filter((c) => !c.syntriq && (!module || c.features.modules[module])).map((c) => ({ klubb: c.slug }));
}

/** Statiske sider bare for klubbene som har modulen. */
export function paramsWithModule(module: ModuleId | "safegolf") {
  return CLUBS.filter((c) => (module === "safegolf" ? c.features.safegolf : c.features.modules[module])).map((c) => ({ klubb: c.slug }));
}
