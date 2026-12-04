"use client";
import Link from "next/link";
import { SafeGolfLogo } from "@/components/brand/SafeGolfLogo";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

/** SafeGolf-fanen ser ut som SafeGolf, inne i Clubkey. Selve innholdet kopieres fra Fairview i fase 7. */
export function SafeGolfPlaceholder() {
  const club = useClub();
  const t = useT();
  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-sg-paper font-sora text-sg-forest dark:bg-sg-night dark:text-sg-paper">
      <header className="flex items-center justify-between px-5 py-4" style={{ paddingTop: "calc(1rem + env(safe-area-inset-top))" }}>
        <span className="dark:hidden"><SafeGolfLogo height={22} /></span>
        <span className="hidden dark:inline"><SafeGolfLogo variant="negativ" height={22} /></span>
        <DemoBadge />
      </header>
      <div className="mx-auto max-w-xl px-5 py-10 text-center">
        <p className="text-sm font-semibold tracking-[0.12em] uppercase opacity-70">{club.name}</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight">{t.coming.title}</h1>
        <p className="mt-3 opacity-80">{fmt(t.coming.text, { phase: 7 })}</p>
        <Link href={`/${club.slug}`} className="mt-8 inline-flex h-14 items-center rounded-full bg-sg-forest px-6 font-semibold text-sg-paper dark:bg-sg-signal dark:text-sg-night">
          {t.coming.backHome}
        </Link>
      </div>
    </div>
  );
}
