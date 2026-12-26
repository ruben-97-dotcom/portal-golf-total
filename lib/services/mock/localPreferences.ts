import { DEFAULT_DRIVER_M } from "@/lib/ballflight";
import { parseSafeGolfSettings, type SafeGolfSettings } from "@/lib/domain/safegolfBridge";
import type { PreferenceStore, ThemeChoice } from "../types";

/**
 * Valgt klubb og tema på telefonen. Ligger i localStorage også i drift: det hører til telefonen,
 * ikke kontoen, og må virke uten innlogging. Nøkkelen for tema leses også av skriptet i app/layout.tsx.
 */
export const THEME_KEY = "clubkey.tema";
const CLUB_KEY = "clubkey.klubb";
const DRIVER_KEY = "clubkey.driver";
const SHARE_KEY = "clubkey.safegolf.deling";
const SAFEGOLF_KEY = "clubkey.safegolf.innstillinger";
/** Driverlengden kan settes mellom disse (meter). */
export const DRIVER_MIN_M = 100;
export const DRIVER_MAX_M = 320;

export class LocalPreferenceStore implements PreferenceStore {
  private listeners = new Set<() => void>();

  constructor() {
    // Endret i et annet vindu (demopanelet rundt appen, eller en annen fane): si fra her også.
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (e) => {
        if (e.key === null || e.key === THEME_KEY || e.key === CLUB_KEY || e.key === DRIVER_KEY) for (const l of this.listeners) l();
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
  getDriverLength(): number {
    const n = Number(this.read(DRIVER_KEY));
    return Number.isFinite(n) && n >= DRIVER_MIN_M && n <= DRIVER_MAX_M ? Math.round(n) : DEFAULT_DRIVER_M;
  }
  setDriverLength(meters: number) {
    const m = Math.round(Math.min(DRIVER_MAX_M, Math.max(DRIVER_MIN_M, meters)));
    this.write(DRIVER_KEY, m === DEFAULT_DRIVER_M ? null : String(m));
  }
  getShareChoice(): boolean | null {
    const v = this.read(SHARE_KEY);
    return v === "ja" ? true : v === "nei" ? false : null;
  }
  setShareChoice(share: boolean) {
    this.write(SHARE_KEY, share ? "ja" : "nei");
  }
  getSafeGolfSettings(): SafeGolfSettings | null {
    try {
      return parseSafeGolfSettings(JSON.parse(this.read(SAFEGOLF_KEY) ?? "null"));
    } catch {
      return null;
    }
  }
  setSafeGolfSettings(settings: SafeGolfSettings) {
    this.write(SAFEGOLF_KEY, JSON.stringify(settings));
  }
  subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}
