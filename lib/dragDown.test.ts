import { describe, expect, it } from "vitest";
import { CLOSE_PX, CLOSE_SPEED, dragCloses } from "./dragDown";

describe("dra et ark ned for å lukke det", () => {
  it("lukker når det er dratt langt nok, eller med et raskt sveip", () => {
    expect(dragCloses(CLOSE_PX, 0)).toBe(true);
    expect(dragCloses(40, CLOSE_SPEED)).toBe(true);
  });
  it("går opp igjen etter et lite drag, og når det dras oppover", () => {
    expect(dragCloses(60, 0.1)).toBe(false);
    expect(dragCloses(10, 2)).toBe(false);
    expect(dragCloses(-200, -2)).toBe(false);
  });
});
