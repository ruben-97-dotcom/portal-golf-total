import type { PreferenceStore, ThemeChoice } from "../types";

/**
 * Valgt klubb og tema på telefonen. Ligger i localStorage også i drift: det hører til telefonen,
 * ikke kontoen, og må virke uten innlogging. Nøkkelen for tema leses også av skriptet i app/layout.tsx.
 */
export const THEME_KEY = "clubkey.tema";
const CLUB_KEY = "clubkey.klubb";

export class LocalPreferenceStore implements PreferenceStore {
  private listeners = new Set<() => void>();

  constructor() {
    // Endret i et annet vindu (demopanelet rundt appen, eller en annen fane): si fra her også.
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (e) => {
        if (e.key === null || e.key === THEME_KEY || e.key === CLUB_KEY) for (const l of this.listeners) l();
      });
    }
  }

  private read(key: string): string | null {
    try {
      return typeof localStorage === "undefined" ? null : localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  private write(key: string, value: string | null) {
    try {
      if (typeof localStorage === "undefined") return;
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Blokkert lagring: valget huskes ikke, men appen virker.
    }
    for (const l of this.listeners) l();
  }

  getSelectedClub() {
    return this.read(CLUB_KEY);
  }
  setSelectedClub(slug: string | null) {
    if (slug !== this.getSelectedClub()) this.write(CLUB_KEY, slug);
  }
  /** Clubkey er lys som standard. «Som telefonen» (auto) og mørkt må velges. */
  getTheme(): ThemeChoice {
    const t = this.read(THEME_KEY);
    return t === "dark" || t === "auto" ? t : "light";
  }
  setTheme(theme: ThemeChoice) {
    this.write(THEME_KEY, theme === "light" ? null : theme);
  }
  subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}
