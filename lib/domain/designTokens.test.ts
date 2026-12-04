import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, MIN_TEXT_CONTRAST } from "./color";

/**
 * Tokenene står ett sted: app/globals.css. Testen leser dem derfra og sjekker at tekstparene er lesbare i sol
 * (≥ 4,5:1) i lyst og mørkt tema.
 */
const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]));
}

const lightRaw = block(":root");
const darkRaw = { ...lightRaw, ...block('[data-theme="dark"]') };
/** Token-verdi; en manglende token er en feil i seg selv. */
const tok = (theme: Record<string, string>) => (name: string): string => {
  const v = theme[name];
  if (!v) throw new Error(`Mangler ${name} i app/globals.css`);
  return v;
};
const light = tok(lightRaw);
const dark = tok(darkRaw);

const PAIRS: [text: string, bg: string][] = [
  ["--ck-ink", "--ck-bg"],
  ["--ck-ink", "--ck-card"],
  ["--ck-muted", "--ck-bg"],
  ["--ck-muted", "--ck-card"],
  ["--ck-brass-text", "--ck-card"],
  ["--ck-brass-text", "--ck-bg"],
  ["--ck-navy-ink", "--ck-card"],
  ["--ck-navy-ink", "--ck-navy-tint"],
];

describe("design-tokens", () => {
  it("har alle Clubkey- og SafeGolf-tokenene", () => {
    for (const t of ["--ck-navy", "--ck-navy-deep", "--ck-bg", "--ck-card", "--ck-brass", "--sg-green", "--sg-signal", "--sg-pill-text"]) {
      expect(light(t)).toMatch(/^#/);
    }
  });

  for (const [name, theme] of [["lyst", light], ["mørkt", dark]] as const) {
    it(`har lesbar tekst i ${name} tema`, () => {
      for (const [text, bg] of PAIRS) {
        // --ck-navy-ink er marineblått selv i lyst tema (var(--ck-navy)), og egen hex i mørkt.
        const v = text === "--ck-navy-ink" && name === "lyst" ? theme("--ck-navy") : theme(text);
        expect(contrastRatio(v, theme(bg)), `${text} på ${bg}`).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      }
    });
  }

  it("har lesbar tekst på marineblått og i SafeGolf-kortet", () => {
    expect(contrastRatio(light("--ck-on-navy-muted"), light("--ck-navy"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio("#ffffff", light("--ck-navy"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(light("--ck-ink"), light("--ck-brass"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(light("--sg-text-muted"), light("--sg-green"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(light("--sg-pill-text"), light("--sg-green"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(light("--sg-green-deep"), light("--sg-signal"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(light("--sg-paper"), light("--sg-surface"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });
});
