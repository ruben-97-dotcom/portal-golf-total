import { expect, it } from "vitest";
import { needsRunway, RUNWAY_PX } from "./runway";

it("legger bildet bak klokka bare i en vanlig fane på iPhone", () => {
  expect(needsRunway({ standalone: false, framed: false, inset: 0 })).toBe(true);
  expect(needsRunway({ standalone: true, framed: false, inset: 59 })).toBe(false); // fra hjemskjermen
  expect(needsRunway({ standalone: false, framed: false, inset: 59 })).toBe(false); // i appen
  expect(needsRunway({ standalone: undefined, framed: false, inset: 0 })).toBe(false); // Android og PC
  expect(needsRunway({ standalone: false, framed: true, inset: 0 })).toBe(false); // telefonrammen
});
it("dekker feltet på alle telefonene, og SafeGolf tar imot det", () => {
  expect(RUNWAY_PX).toBeGreaterThan(62);
  expect(RUNWAY_PX).toBeLessThanOrEqual(120);
});
