/**
 * Adressen til en fil i /public. Den statiske demosiden (scripts/build-demo-page.mjs) bygger filene inn
 * i siden og legger dem i window.__CK_ASSETS__; ellers står stien urørt.
 */
type EmbeddedWindow = Window & { __CK_ASSETS__?: Record<string, string> };

export function assetUrl(path: string): string {
  if (typeof window === "undefined") return path;
  return (window as EmbeddedWindow).__CK_ASSETS__?.[path] ?? path;
}
