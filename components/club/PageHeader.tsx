"use client";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { useClub } from "./ClubContext";
import { ClubLogo } from "./ClubLogo";

/** Toppen på undersidene: tittel, klubbens lille merke og «Demodata». */
export function PageHeader({ title, sub }: { title: string; sub?: string }) {
  const club = useClub();
  return (
    <header className="border-b border-line bg-surface" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="mx-auto flex max-w-xl items-center gap-3 px-5 py-4">
        <ClubLogo club={club} size={44} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[24px] leading-tight font-extrabold tight">{title}</h1>
          {sub && <p className="truncate text-[15px] text-muted">{sub}</p>}
        </div>
        <DemoBadge />
      </div>
    </header>
  );
}
