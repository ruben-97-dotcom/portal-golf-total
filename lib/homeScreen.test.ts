import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { homeScreen } from "./homeScreen";

describe("appen på hjemskjermen", () => {
  it("har gjennomsiktig felt bak klokka", () => expect(homeScreen("Klubben")).toEqual({ capable: true, title: "Klubben", statusBarStyle: "black-translucent" }));
  it("alle sider som setter navnet på ikonet, bruker den", () => {
    const uses = readdirSync("app", { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f))
      .flatMap((f) => readFileSync(join("app", f), "utf8").match(/appleWebApp:.{0,12}/g) ?? []);
    expect(uses.length).toBeGreaterThan(1);
    for (const u of uses) expect(u).toMatch(/^appleWebApp: homeScreen\(/);
  });
});
