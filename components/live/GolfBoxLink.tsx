"use client";
import type { ReactNode } from "react";

/**
 * GolfBox i telefonens eget nettleservindu: ny fane på web, og Safari- eller Chrome-vinduet i iPhone- og Android-appen.
 * Der virker passnøkkel og lagrede passord som ellers. Clubkey kan ikke se inn i vinduet, sender ikke med noe om hvem som
 * åpner det, og lagrer ingenting. Bruk aldri en ramme (iframe) eller en egen innlogging her.
 */
export function GolfBoxLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
      className={className}
      onClick={(e) => {
        const native = (window as { Capacitor?: { isNativePlatform?(): boolean } }).Capacitor?.isNativePlatform?.();
        if (!native) return;
        e.preventDefault();
        void import("@capacitor/browser").then(({ Browser }) => Browser.open({ url: href })).catch(() => window.open(href, "_blank", "noopener,noreferrer"));
      }}
    >
      {children}
    </a>
  );
}
