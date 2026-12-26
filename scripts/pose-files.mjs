// Legger filene som finner kroppen i kamerabildet i public/pose, så de hentes fra oss og aldri fra Google.
// Kjøres av seg selv før `npm run dev` og byggene. Modellen (pose_landmarker_lite.task) ligger i repoet, se KILDER.md der.
import { copyFileSync, mkdirSync } from "node:fs";

const from = new URL("../node_modules/@mediapipe/tasks-vision/wasm/", import.meta.url);
const to = new URL("../public/pose/", import.meta.url);
mkdirSync(to, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) copyFileSync(new URL(f, from), new URL(f, to));
