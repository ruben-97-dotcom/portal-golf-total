import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, MIN_TEXT_CONTRAST } from "./color";

/**
 * Tokenene står ett sted: app/globals.css. Testen leser dem derfra og sjekker at tekstparene er lesbare i sol
 * (≥ 4,5:1) i mørkt (standard) og lyst tema.
 */
const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

function block(selectorStart: string): Record<string, string> {
  const start = css.indexOf(selectorStart);
  if (start < 0) throw new Error(`Fant ikke ${selectorStart}`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]));
}

const darkRaw = { ...block(":root {\n  /* SafeGolf"), ...block(":root,\n[data-theme=\"dark\"]") };
const lightRaw = { ...darkRaw, ...block('[data-theme="light"]') };
const tok = (theme: Record<string, string>) => (name: string): string => {
  const v = theme[name];
  if (!v) throw new Error(`Mangler ${name} i app/globals.css`);
  return v;
};
const dark = tok(darkRaw);
const light = tok(lightRaw);

const PAIRS: [text: string, bg: string][] = [
  ["--ck-text", "--ck-bg"],
  ["--ck-text", "--ck-card"],
  ["--ck-muted", "--ck-bg"],
  ["--ck-muted", "--ck-card"],
  ["--ck-muted", "--ck-nav"],
  ["--ck-accent-text", "--ck-card"],
  ["--ck-accent-text", "--ck-bg"],
  ["--ck-accent-soft", "--ck-bg"],
  ["--ck-on-accent", "--ck-accent"],
];

describe("design-tokens", () => {
  it("har tokenene fra designet", () => {
    expect(dark("--ck-bg")).toBe("#000000");
    expect(dark("--ck-card")).toBe("#141416");
    expect(dark("--ck-accent")).toBe("#ff7a3d");
    for (const t of ["--sg-green", "--sg-signal", "--sg-pill-text", "--ck-open", "--ck-nav", "--ck-border"]) expect(dark(t)).toMatch(/^#/);
  });

  for (const [name, theme] of [["mørkt", dark], ["lyst", light]] as const) {
    it(`har lesbar tekst i ${name} tema`, () => {
      for (const [text, bg] of PAIRS) {
        expect(contrastRatio(theme(text), theme(bg)), `${text} på ${bg}`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      }
    });
  }

  it("har lesbar tekst i SafeGolf-kortet og på bildeflisene", () => {
    expect(contrastRatio(dark("--sg-text-muted"), dark("--sg-green"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(dark("--sg-pill-text"), dark("--sg-green"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(dark("--sg-green-deep"), dark("--sg-signal"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(dark("--sg-paper"), dark("--sg-surface"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    // Statuslinja på flisene står på den mørke overgangen (75 % svart nederst).
    expect(contrastRatio(dark("--ck-tile-text"), "#404040")).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });
});
