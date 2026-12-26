# Filene som finner kroppen i kamerabildet

- `pose_landmarker_lite.task`: MediaPipe Pose Landmarker (lite, float16) fra Google, Apache 2.0.
  https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task (hentet 26.12.2026)
- `vision_wasm_internal.*`: kopieres fra `@mediapipe/tasks-vision` (Apache 2.0) av `scripts/pose-files.mjs`, og ligger ikke i repoet.

Alt kjører på telefonen. Pakken er låst til 0.10.32: nyere utgaver sender bruksstatistikk til Google
(voktet av `lib/domain/coachPrivacy.test.ts`).
