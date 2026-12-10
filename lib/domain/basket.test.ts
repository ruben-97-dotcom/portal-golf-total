import { describe, expect, it } from "vitest";
import { basketCount, basketLines, basketTotal, changeQty, MAX_PER_ITEM } from "./basket";

const items = [
  { id: "vann", priceNok: 30 },
  { id: "cola", priceNok: 39 },
  { id: "lefse", priceNok: 35 },
];

describe("handlekurven", () => {
  it("legger til, trekker fra og fjerner varen ved 0", () => {
    let b = changeQty({}, "cola", 1);
    b = changeQty(b, "cola", 1);
    expect(b).toEqual({ cola: 2 });
    b = changeQty(b, "cola", -2);
    expect(b).toEqual({});
    expect(changeQty({}, "cola", -1)).toEqual({});
  });

  it("endrer ikke den gamle kurven", () => {
    const a = { vann: 1 };
    changeQty(a, "vann", 1);
    expect(a).toEqual({ vann: 1 });
  });

  it("har et tak per vare", () => {
    expect(changeQty({ vann: MAX_PER_ITEM }, "vann", 1)).toEqual({ vann: MAX_PER_ITEM });
  });

  it("regner antall, linjer i varelistens rekkefølge og sum", () => {
    const b = { lefse: 1, vann: 2, ukjent: 4 };
    expect(basketCount({ lefse: 1, vann: 2 })).toBe(3);
    expect(basketLines(b, items).map((l) => [l.item.id, l.qty, l.sumNok])).toEqual([
      ["vann", 2, 60],
      ["lefse", 1, 35],
    ]);
    expect(basketTotal(b, items)).toBe(95);
    expect(basketTotal({}, items)).toBe(0);
  });
});
