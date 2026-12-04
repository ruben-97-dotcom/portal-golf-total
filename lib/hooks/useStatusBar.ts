"use client";
import { useEffect } from "react";

/**
 * Fargen øverst på telefonen (statuslinja) følger flaten øverst i appen: svart over flyfotoet på klubbforsiden.
 * `color` er en farge eller navnet på et design-token («--ck-bg»), som leses fra app/globals.css.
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
    const value = color.startsWith("--") ? getComputedStyle(root).getPropertyValue(color).trim() : color;
    meta.content = value;
    root.dataset.statusbar = value;
    root.dataset.statusbarInk = ink;
    return () => {
      meta?.remove();
      delete root.dataset.statusbar;
      delete root.dataset.statusbarInk;
    };
  }, [color, ink]);
}
