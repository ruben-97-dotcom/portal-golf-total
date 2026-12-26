import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Kamerabildet og det treneren måler, blir på telefonen. Ikke myk opp denne testen. */
const ROOT = join(__dirname, "../..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const FILES = [...readdirSync(join(ROOT, "lib/coach")).map((f) => `lib/coach/${f}`), ...readdirSync(join(ROOT, "components/training")).map((f) => `components/training/${f}`), "lib/domain/coach.ts", "lib/domain/movement.ts"];

describe("kameraet på øvelsene", () => {
  it.each(FILES)("%s tar ikke opp, lagrer eller sender noe", (f) => {
    expect(read(f)).not.toMatch(/MediaRecorder|toDataURL|toBlob|captureStream|ImageCapture|localStorage|sessionStorage|indexedDB|XMLHttpRequest|sendBeacon|WebSocket|RTCPeer|\bfetch\(/);
  });
  it("ber aldri om mikrofonen", () => {
    expect(read("components/training/CoachSession.tsx")).toMatch(/audio: false/);
  });
  it("henter alt fra oss selv", () => {
    for (const f of FILES) expect(read(f)).not.toMatch(/https?:\/\//);
  });
  it("sier bare til portalen at øvelsen er gjort, aldri hva kameraet så", () => {
    const calls = FILES.flatMap((f) => read(f).match(/portal\.[^;]+/g) ?? []);
    expect(calls).toEqual(["portal.trained(club.syntriq!.slug, exercise).catch(() => {})"]);
  });
  it("bruker en utgave av MediaPipe som ikke sender statistikk til Google", () => {
    expect(JSON.parse(read("package.json")).dependencies["@mediapipe/tasks-vision"]).toBe("0.10.32");
    // Ingen nettadresser i det hele tatt («type.googleapis.com/…» er bare et typenavn).
    for (const f of ["vision_bundle.mjs", "wasm/vision_wasm_internal.js"]) expect(read(`node_modules/@mediapipe/tasks-vision/${f}`)).not.toMatch(/https?:\/\/|sendBeacon|x-goog-api-key|\/v1\/log/);
  });
});
