"use client";
import { useEffect } from "react";

/**
 * Fargen øverst på telefonen (statuslinja) følger flaten øverst i appen: klubbfargen på klubbforsiden.
 * Setter <meta name="theme-color"> (PWA og Capacitor) og data-statusbar på <html> (leses av demorammen).
 */
export function useStatusBar(color: string, ink: "light" | "dark") {
  useEffect(() => {
    const root = document.documentElement;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-clubkey]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.dataset.clubkey = "";
      document.head.appendChild(meta);
    }
    meta.content = color;
    root.dataset.statusbar = color;
    root.dataset.statusbarInk = ink;
    return () => {
      meta?.remove();
      delete root.dataset.statusbar;
      delete root.dataset.statusbarInk;
    };
  }, [color, ink]);
}
