import { describe, expect, it } from "vitest";
import { isMember, offerAccess } from "./membership";
import type { AuthSession } from "./types";

const session = (memberships: string[]): AuthSession => ({
  profile: { id: "p", firstName: "Ola", lastName: "Nordmann", phone: "", memberships },
  signedInAt: 0,
});

describe("tilbud bare for medlemmer", () => {
  it("medlem i klubben får tilbud", () => {
    expect(offerAccess(session(["nordvegen"]), "nordvegen")).toBe("member");
    expect(isMember(session(["haugaland", "nordvegen"]), "nordvegen")).toBe(true);
  });
  it("medlem i en annen klubb er gjest her", () => {
    expect(offerAccess(session(["nordvegen"]), "haugaland")).toBe("guest");
    expect(isMember(session(["nordvegen"]), "haugaland")).toBe(false);
  });
  it("logget inn uten medlemskap er gjest", () => {
    expect(offerAccess(session([]), "nordvegen")).toBe("guest");
  });
  it("ikke logget inn: ingen tilbud før man logger inn", () => {
    expect(offerAccess(null, "nordvegen")).toBe("signedOut");
    expect(isMember(null, "nordvegen")).toBe(false);
  });
});
