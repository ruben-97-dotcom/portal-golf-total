import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, MIN_TEXT_CONTRAST } from "./color";

/**
 * Tokenene står ett sted: app/globals.css. Testen leser dem derfra og sjekker at tekstparene er lesbare i sol
 * (≥ 4,5:1). Gjennomsiktige farger (dempet tekst, glass) legges oppå bunnen før kontrasten regnes ut.
 */
const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
const root = css.slice(css.indexOf(":root {"), css.indexOf("\n}", css.indexOf(":root {")));
const tokens: Record<string, string> = Object.fromEntries(
  [...root.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6}|rgba\([^)]*\))\s*;/gi)].map((m) => [m[1], m[2]!.toLowerCase()]),
);
const tok = (name: string): string => {
  const v = tokens[name];
  if (!v) throw new Error(`Mangler ${name} i app/globals.css`);
  return v;
};

type Rgba = [number, number, number, number];
function parse(c: string): Rgba {
  if (c.startsWith("#")) return [0, 2, 4].map((i) => parseInt(c.slice(1 + i, 3 + i), 16)).concat(1) as Rgba;
  const [r, g, b, a] = c.replace(/rgba\(|\)/g, "").split(",").map((s) => Number(s.trim()));
  return [r!, g!, b!, a ?? 1];
}
/** Legger `top` oppå `bottom` (som nettleseren gjør med gjennomsiktige farger) og gir en hex-farge. */
function over(top: string, bottom: string): string {
  const [r, g, b, a] = parse(top);
  const [r2, g2, b2] = parse(bottom);
  const mix = (x: number, y: number) => Math.round(x * a + y * (1 - a));
  return `#${[mix(r, r2), mix(g, g2), mix(b, b2)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

describe("design-tokens", () => {
  it("har tokenene fra designet", () => {
    expect(tok("--ck-bg")).toBe("#0a0f0c");
    expect(tok("--ck-text")).toBe("#ffffff");
    expect(tok("--ck-muted")).toBe("rgba(255, 255, 255, 0.72)");
    expect(tok("--ck-glass")).toBe("rgba(255, 255, 255, 0.14)");
    expect(tok("--ck-glass-border")).toBe("rgba(255, 255, 255, 0.24)");
    expect(tok("--ck-on-white")).toBe("#111111");
    expect(tok("--sg-green")).toBe("#0e3b2c");
    expect(tok("--sg-green-deep")).toBe("#081f17");
    expect(tok("--sg-signal")).toBe("#3ccb7f");
    expect(tok("--sg-signal-soft")).toBe("#7fe2ad");
    expect(tok("--sg-text-muted")).toBe("#b5c9bf");
    expect(tok("--gold-text")).toBe("#e8c878");
    expect(tok("--gold-ink")).toBe("#2a2008");
    expect(tok("--ck-warn")).toBe("#ffc857");
    expect(tok("--ck-headwind")).toBe("#ff9c8a");
    expect(tok("--ck-vipps")).toBe("#ff5b24");
  });

  it("har lesbar tekst på bunnen og på glass", () => {
    const bg = tok("--ck-bg");
    const glass = over(tok("--ck-glass"), bg);
    for (const surface of [bg, glass]) {
      expect(contrastRatio(tok("--ck-text"), surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      expect(contrastRatio(over(tok("--ck-muted"), surface), surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      expect(contrastRatio(tok("--sg-signal-soft"), surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      expect(contrastRatio(tok("--ck-headwind"), surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      expect(contrastRatio(tok("--coach-bad"), surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    }
  });

  it("har synlige inaktive faner (≥ 3:1, som grafiske elementer)", () => {
    expect(contrastRatio(over(tok("--ck-faint"), tok("--ck-bg")), tok("--ck-bg"))).toBeGreaterThanOrEqual(3);
  });

  it("har lesbare knapper", () => {
    expect(contrastRatio(tok("--ck-on-white"), tok("--ck-white"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(tok("--ck-on-white-muted"), tok("--ck-white"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(tok("--sg-green-deep"), tok("--sg-signal"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(tok("--gold-ink"), tok("--gold-text"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  it("har lesbar tekst i SafeGolf og i gullkortet", () => {
    expect(contrastRatio(tok("--sg-text"), tok("--sg-green"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(tok("--sg-text-muted"), tok("--sg-green"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(tok("--sg-signal-soft"), tok("--sg-green"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    for (const surface of [tok("--sg-paper"), tok("--sg-paper-card"), tok("--sg-paper-sunk")]) {
      expect(contrastRatio(tok("--sg-green"), surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      expect(contrastRatio(tok("--sg-paper-warn"), surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      expect(contrastRatio(tok("--sg-paper-muted"), surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    }
    expect(contrastRatio(tok("--gold-text"), "#1b170a")).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });
});
