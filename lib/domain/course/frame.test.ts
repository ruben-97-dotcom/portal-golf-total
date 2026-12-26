import { expect, it } from "vitest";
import { liftFor } from "./frame";

const free = { top: 140, bottom: 600, width: 360 };
it("lar bildet stå når alt synes", () => {
  expect(liftFor({ top: 250, bottom: 500, side: 50 }, free, 40, true)).toBe(40);
});
it("løfter bildet når ballen ligger bak panelet, og senker det når greenen ligger bak linja øverst", () => {
  expect(liftFor({ top: 400, bottom: 780, side: 0 }, free, 100, true)).toBe(180);
  expect(liftFor({ top: 200, bottom: 500, side: 0 }, free, 100, true)).toBe(60);
});
it("sier fra når det ikke får plass, så kameraet går lenger unna", () => {
  expect(liftFor({ top: 0, bottom: 700, side: 0 }, free, 0, true)).toBeNull();
  expect(liftFor({ top: 250, bottom: 500, side: 200 }, free, 0, true)).toBeNull();
  expect(liftFor({ top: 250, bottom: 500, side: 200 }, free, 0, false)).toBe(0);
});
