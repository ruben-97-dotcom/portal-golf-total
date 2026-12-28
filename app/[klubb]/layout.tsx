import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ClubShell } from "@/components/club/ClubShell";
import { CLUBS, findClub } from "@/config/clubs";
import { homeScreen } from "@/lib/homeScreen";

/**
 * Alt inne i en klubb: /[klubb]/… Sidene bygges statisk per klubb (ingen server-only kode i det
 * medlemmet ser), så samme kodebase kan pakkes som app. I drift får hver klubb sin adresse
 * (nordvegen.clubkey.no); i demoen holder /nordvegen.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return CLUBS.map((c) => ({ klubb: c.slug }));
}

type Props = { params: Promise<{ klubb: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const club = findClub((await params).klubb);
  return club ? { title: `${club.name} · Clubkey`, appleWebApp: homeScreen(club.shortName) } : {};
}

export default async function ClubLayout({ params, children }: Props & { children: ReactNode }) {
  const club = findClub((await params).klubb);
  if (!club) notFound();
  return <ClubShell club={club}>{children}</ClubShell>;
}
