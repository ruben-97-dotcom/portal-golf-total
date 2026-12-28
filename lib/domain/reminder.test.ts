import { describe, expect, it } from "vitest";
import { haugalandTest } from "@/config/clubs/haugalandTest";
import { showsReminder } from "./reminder";

describe("påminnelsen om proshopen", () => {
  it("første gang for alle, og hver gang for dem som ikke er medlem", () => {
    expect(showsReminder("nonMembers", { member: true, seen: false })).toBe(true);
    expect(showsReminder("nonMembers", { member: true, seen: true })).toBe(false);
    expect(showsReminder("nonMembers", { member: false, seen: true })).toBe(true);
    expect(showsReminder("everyone", { member: true, seen: true })).toBe(true);
  });
  it("er slått på hos Haugaland Golfklubb Test", () => {
    expect([haugalandTest.homeReminder, haugalandTest.homeReminderFor]).toEqual(["registerAtProshop", "nonMembers"]);
  });
});
