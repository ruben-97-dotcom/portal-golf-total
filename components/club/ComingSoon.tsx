"use client";
import Link from "next/link";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { IconKey } from "@/components/ui/icons";
import { useClub } from "./ClubContext";

/** Plassholder for moduler som bygges i en senere fase. */
export function ComingSoon({ phase }: { phase: number }) {
  const club = useClub();
  const t = useT();
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <div className="rounded-3xl bg-surface p-6 text-center shadow-card">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-club-soft text-club-ink">
          <IconKey size={28} />
        </span>
        <h2 className="mt-4 text-xl font-bold tight">{t.coming.title}</h2>
        <p className="mt-2 text-ink-2">{fmt(t.coming.text, { phase })}</p>
        <Link href={`/${club.slug}`} className="mt-6 inline-flex h-14 items-center rounded-full bg-club px-6 font-semibold text-on-club">
          {t.coming.backHome}
        </Link>
      </div>
    </div>
  );
}
