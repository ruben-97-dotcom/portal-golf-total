import { describe, expect, it } from "vitest";
import { contrastRatio, hexToRgb, luminance, mostReadable } from "./color";

describe("color", () => {
  it("leser hex med 3 og 6 tegn", () => {
    expect(hexToRgb("#fff")).toEqual([255, 255, 255]);
    expect(hexToRgb("0e3b2c")).toEqual([14, 59, 44]);
    expect(() => hexToRgb("grønn")).toThrow();
  });

  it("gir luminans 0 for svart og 1 for hvit", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBe(1);
  });

  it("gir 21:1 for svart på hvitt og 1:1 for lik farge", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#17955a", "#17955a")).toBe(1);
  });

  it("er symmetrisk", () => {
    expect(contrastRatio("#1c5b9c", "#fff")).toBeCloseTo(contrastRatio("#fff", "#1c5b9c"), 10);
  });

  it("velger hvit tekst på mørk flate og mørk tekst på lys", () => {
    expect(mostReadable("#0e3b2c", ["#ffffff", "#111111"])).toBe("#ffffff");
    expect(mostReadable("#3ccb7f", ["#ffffff", "#111111"])).toBe("#111111");
  });
});
