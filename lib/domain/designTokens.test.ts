import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, MIN_TEXT_CONTRAST } from "./color";

/**
 * Tokenene står ett sted: app/globals.css. Testen leser dem derfra og sjekker at tekstparene er lesbare i sol
 * (≥ 4,5:1) i lyst (standard) og mørkt tema.
 */
const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

function block(selectorStart: string): Record<string, string> {
  const start = css.indexOf(selectorStart);
  if (start < 0) throw new Error(`Fant ikke ${selectorStart}`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]));
}

const shared = block(":root {\n  /* Tekst på flyfotoet");
const lightRaw = { ...shared, ...block(':root,\n[data-theme="light"]') };
const darkRaw = { ...lightRaw, ...block('[data-theme="dark"] {') };
const tok = (theme: Record<string, string>) => (name: string): string => {
  const v = theme[name];
  if (!v) throw new Error(`Mangler ${name} i app/globals.css`);
  return v;
};
const light = tok(lightRaw);
const dark = tok(darkRaw);

const PAIRS: [text: string, bg: string][] = [
  ["--ck-ink", "--ck-surface"],
  ["--ck-ink", "--ck-soft"],
  ["--ck-muted", "--ck-surface"],
  ["--ck-muted", "--ck-soft"],
  ["--ck-accent", "--ck-surface"],
  ["--ck-on-ink", "--ck-ink"],
];

describe("design-tokens", () => {
  it("har tokenene fra designet", () => {
    expect(light("--ck-surface")).toBe("#ffffff");
    expect(light("--ck-soft")).toBe("#f2f3f5");
    expect(light("--ck-ink")).toBe("#111111");
    expect(light("--ck-accent")).toBe("#1e7a4c");
    for (const t of ["--sg-green", "--sg-signal", "--sg-text", "--ck-line", "--ck-nav-line", "--ck-on-photo"]) expect(light(t)).toMatch(/^#/);
  });

  for (const [name, theme] of [["lyst", light], ["mørkt", dark]] as const) {
    it(`har lesbar tekst i ${name} tema`, () => {
      for (const [text, bg] of PAIRS) {
        expect(contrastRatio(theme(text), theme(bg)), `${text} på ${bg}`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      }
    });
    it(`har synlige inaktive faner i ${name} tema`, () => {
      // Fanene har både ikon og tekst; designet bruker en dempet grå (≥ 3:1, som for grafiske elementer).
      expect(contrastRatio(theme("--ck-nav-muted"), theme("--ck-surface"))).toBeGreaterThanOrEqual(3);
    });
  }

  it("har lesbar tekst i SafeGolf-kortet og på SafeGolf-knappen", () => {
    expect(contrastRatio(light("--sg-text"), light("--sg-green"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(light("--sg-text-muted"), light("--sg-green"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(light("--sg-green-deep"), light("--sg-signal"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(light("--sg-green"), light("--ck-surface"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });
});
