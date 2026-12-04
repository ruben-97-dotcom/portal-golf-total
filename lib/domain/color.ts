/**
 * Fargekontrast etter WCAG 2.x. Brukes til å sjekke klubbfargene (tekst ≥ 4,5:1).
 */

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Ugyldig farge: ${hex}`);
  let h = m[1]!;
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** Relativ luminans (0 = svart, 1 = hvit). */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kontrastforhold mellom to farger, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Minstekrav for vanlig tekst (WCAG AA). */
export const MIN_TEXT_CONTRAST = 4.5;

/** Velger den av kandidatene som leses best oppå `background`. */
export function mostReadable(background: string, candidates: string[]): string {
  return [...candidates].sort((a, b) => contrastRatio(background, b) - contrastRatio(background, a))[0]!;
}
