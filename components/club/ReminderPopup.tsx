"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconBag, IconClose } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

/** Klubbene som allerede har vist boksen i denne økten (bare i minnet: den kommer igjen neste gang appen åpnes). */
const shown = new Set<string>();

/**
 * Klubbens påminnelse som en boks man må krysse ut (ClubConfig.homeReminder), f.eks. Haugaland: «Husk å registrere
 * deg i proshopen». Vises når man kommer til klubbens forside, én gang per gang appen åpnes. Lukkes med krysset,
 * «Skjønner» eller Esc. Den lille påminnelsen på forsiden (HomeReminder) står der fortsatt etterpå.
 */
export function ReminderPopup() {
  const club = useClub();
  const t = useT();
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const reminder = club.homeReminder;

  useEffect(() => {
    if (!reminder || shown.has(club.slug)) return;
    shown.add(club.slug);
    setOpen(true);
  }, [club.slug, reminder]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || !reminder) return null;
  const r = t.home.reminderPopup;
  // Til <body>, så boksen og mørkleggingen ligger over bunnmenyen også.
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 px-5 backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="paaminnelse-tittel"
        aria-describedby="paaminnelse-tekst"
        onClick={(e) => e.stopPropagation()}
        className="glass relative flex w-full max-w-[360px] flex-col items-center gap-3 rounded-[28px] bg-bg/80 px-5 pt-7 pb-5 text-center"
      >
        <button
          ref={closeRef}
          type="button"
          aria-label={t.common.close}
          onClick={() => setOpen(false)}
          className="absolute top-2 right-2 grid h-11 w-11 place-items-center rounded-full"
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white/12">
            <IconClose size={16} strokeWidth={2.4} />
          </span>
        </button>
        <span aria-hidden className="grid h-14 w-14 place-items-center rounded-full bg-warn text-on-white">
          <IconBag size={26} strokeWidth={2.2} />
        </span>
        <h2 id="paaminnelse-tittel" className="m-0 text-[21px] leading-tight font-semibold">
          {r[reminder].title}
        </h2>
        <p id="paaminnelse-tekst" className="m-0 text-[14px] leading-snug text-muted">
          {r[reminder].text}
        </p>
        <PillButton variant="white" onClick={() => setOpen(false)} className="mt-1 w-full">
          {r.ok}
        </PillButton>
      </div>
    </div>,
    document.body,
  );
}
