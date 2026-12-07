"use client";
import type { ReactNode } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { ProfileButton } from "./ProfileButton";

/**
 * Toppen på undersidene: Clubkey-logoen (negativ, 20 px) og en rund knapp til høyre (profil, handlekurv eller
 * «Logg inn»; `right={null}` gir ingen). Tittel 38 px/700 og undertittel. Innholdet under starter 150 px ned.
 */
export function PageHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode | null }) {
  useStatusBar("--ck-bg", "light");
  return (
    <header className="px-[18px]" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
      <div className="flex h-10 items-center justify-between gap-3">
        <ClubkeyLogo variant="negativ" height={20} className="opacity-90" />
        <div className="flex items-center gap-2">
          <DemoBadge tone="onPhoto" />
          {right === undefined ? <ProfileButton /> : right}
        </div>
      </div>
      <div className="mt-1 flex min-h-[90px] flex-col gap-1">
        <h1 className="m-0 text-[38px] leading-none font-bold headline">{title}</h1>
        {sub && <p className="text-[14px] text-muted">{sub}</p>}
      </div>
    </header>
  );
}
