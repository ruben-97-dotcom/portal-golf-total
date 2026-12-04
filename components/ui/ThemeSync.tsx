"use client";
import { useEffect } from "react";
import { useTheme } from "@/lib/hooks/useServices";

/** Holder data-theme på <html> i takt med valget (skriptet i layout setter det før første maling). */
export function ThemeSync() {
  const choice = useTheme();
  useEffect(() => {
    if (choice === undefined) return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme = choice === "auto" ? (media.matches ? "dark" : "light") : choice;
    };
    apply();
    if (choice !== "auto") return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [choice]);
  return null;
}
