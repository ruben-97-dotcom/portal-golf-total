"use client";
import { useIsDemo } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";

/** «Demodata» på alle skjermer i demomodus, så ingen tror tallene er ekte (som i SafeGolf-appen). */
export function DemoBadge({ tone = "neutral" }: { tone?: "neutral" | "onClub" }) {
  const t = useT();
  if (!useIsDemo()) return null;
  const cls =
    tone === "onClub"
      ? "border-on-club/35 text-on-club"
      : "border-line text-ink-2 bg-surface";
  return (
    <span
      title={t.app.demoDataLong}
      className={`inline-flex h-7 items-center rounded-full border px-3 text-xs font-semibold tracking-wide ${cls}`}
    >
      {t.app.demoData}
    </span>
  );
}
