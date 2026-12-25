import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, MIN_TEXT_CONTRAST } from "@/lib/domain/color";
import { MODULE_IDS } from "@/lib/domain/types";
import { CLUBS, findClub } from "./index";

describe("klubbkonfigurasjonen", () => {
  it("har de fire demoklubbene og testkundene med unike slugs", () => {
    expect(CLUBS.map((c) => c.slug)).toEqual(["nordvegen", "haugaland", "karmoy", "sola", "golf-test", "haugaland-test"]);
    expect(findClub("sola")?.name).toBe("Sola Golfklubb");
    expect(findClub("solastranden")).toBeUndefined();
  });

  it("har SafeGolf bare hos Nordvegen, Haugaland og testkundene", () => {
    expect(CLUBS.filter((c) => c.features.safegolf).map((c) => c.slug)).toEqual(["nordvegen", "haugaland", "golf-test", "haugaland-test"]);
  });

  it("er bare testkundene koblet til Syntriq-portalen (ekte klubber kobles på når klubben har bestemt det)", () => {
    expect(CLUBS.filter((c) => c.syntriq).map((c) => c.slug)).toEqual(["golf-test", "haugaland-test"]);
  });

  it("holder testkunden for Haugaland adskilt fra den ekte klubben", () => {
    expect(findClub("haugaland")?.syntriq).toBeUndefined();
    expect(CLUBS.filter((c) => c.course3d).map((c) => c.slug)).toEqual(["haugaland-test"]);
    expect(findClub("haugaland-test")).toMatchObject({ test: true, syntriq: { slug: "haugaland-test" } });
  });

  for (const club of CLUBS) {
    describe(club.name, () => {
      it("har lesbar tekst på primærfargen (≥ 4,5:1)", () => {
        expect(contrastRatio(club.colors.primary, club.colors.onPrimary)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      });

      it("kan bruke primærfargen som tekst på hvit og lys flate (≥ 4,5:1)", () => {
        expect(contrastRatio(club.colors.primary, "#ffffff")).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
        expect(contrastRatio(club.colors.primary, "#f6f5f1")).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      });

      it("har logofila på plass", () => {
        if (club.logo) expect(existsSync(join(process.cwd(), "public", club.logo.src))).toBe(true);
      });

      it("har bildefilene på plass", () => {
        for (const src of Object.values(club.images)) expect(existsSync(join(process.cwd(), "public", src!))).toBe(true);
      });

      it("har en verdi for hver modul", () => {
        expect(Object.keys(club.features.modules).sort()).toEqual([...MODULE_IDS].sort());
      });
    });
  }
});
