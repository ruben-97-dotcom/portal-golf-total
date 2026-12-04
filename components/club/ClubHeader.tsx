"use client";
import Link from "next/link";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { IconChevronLeft } from "@/components/ui/icons";
import { contrastRatio } from "@/lib/domain/color";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";
import { ClubLogo } from "./ClubLogo";

/** Toppen på klubbforsiden: klubbens farge, logo og navn. Klubben er det medlemmet ser mest av. */
export function ClubHeader() {
  const club = useClub();
  const t = useT();
  useStatusBar(club.colors.primary, contrastRatio(club.colors.onPrimary, "#ffffff") < 2 ? "light" : "dark");
  return (
    <header className="relative overflow-hidden bg-club text-on-club" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      {/* Et rolig lysfall i klubbens aksentfarge – dybde uten mønster. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-20 h-72 w-72 rounded-full opacity-35 blur-3xl"
        style={{ background: "var(--club-accent)" }}
      />
      <div className="relative mx-auto max-w-xl px-5 pt-4 pb-16">
        <div className="flex items-center justify-between">
          <Link href="/?velg=1" className="-ml-2 inline-flex h-11 items-center gap-1 rounded-full px-2 text-sm font-semibold opacity-90">
            <IconChevronLeft size={20} />
            {t.club.switch}
          </Link>
          <DemoBadge tone="onClub" />
        </div>
        <div className="mt-5 flex items-center gap-4">
          <ClubLogo club={club} size={76} />
          <div className="min-w-0">
            <h1 className="text-[28px] leading-[1.05] font-extrabold tight">{club.name}</h1>
            <p className="mt-1 text-[15px] opacity-85">
              {club.address.city} · {club.facts.holes} hull
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
