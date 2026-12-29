import { expect, it } from "vitest";
import { nb } from "@/lib/i18n/nb";
import { minutesText } from "./duration";

it("minutter blir til timer folk forstår", () => {
  expect([30, 60, 90, 180, 200].map((m) => minutesText(m, nb))).toEqual(["30 min", "1 time", "1 t 30 min", "3 timer", "3 t 20 min"]);
});
