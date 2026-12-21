"use client";
import { useMaybeClub } from "@/components/club/ClubContext";
import { useIsDemo } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";

/** «Demodata» på alle skjermer i demomodus, så ingen tror tallene er ekte (som i SafeGolf-appen). */
export function DemoBadge({ tone = "neutral" }: { tone?: "neutral" | "onPhoto" }) {
  const t = useT();
  const club = useMaybeClub();
  const demo = useIsDemo();
  // En klubb som er koblet til portalen viser ekte tall. Testkunden merkes som det den er.
  if (club?.syntriq ? !club.test : !demo) return null;
  const cls =
    tone === "onPhoto"
      ? "border-white/40 text-white/90 backdrop-blur-md"
      : "border-line text-ink-2 bg-surface";
  return (
    <span
      title={club?.test ? t.live.testLong : t.app.demoDataLong}
      className={`inline-flex h-8 items-center rounded-full border px-3.5 text-[12px] font-bold tracking-[0.12em] uppercase ${cls}`}
    >
      {club?.test ? t.live.test : t.app.demoData}
    </span>
  );
}
