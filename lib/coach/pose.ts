import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Landmark } from "@/lib/domain/coach";

/** Finner kroppen i et bilde fra kameraet. Alt skjer på telefonen: bildet lagres ikke og sendes aldri noe sted. */
export interface PoseReader {
  read(video: HTMLVideoElement, ms: number): Landmark[] | undefined;
  close(): void;
}

export async function createPoseReader(): Promise<PoseReader> {
  const { PoseLandmarker: Reader } = await import("@mediapipe/tasks-vision");
  const files = { wasmLoaderPath: "/pose/vision_wasm_internal.js", wasmBinaryPath: "/pose/vision_wasm_internal.wasm" };
  const make = (delegate: "GPU" | "CPU"): Promise<PoseLandmarker> =>
    Reader.createFromOptions(files, { baseOptions: { modelAssetPath: "/pose/pose_landmarker_lite.task", delegate }, runningMode: "VIDEO", numPoses: 1 });
  const reader = await make("GPU").catch(() => make("CPU"));
  let last = 0;
  return {
    read(video, ms) {
      // Tiden må alltid gå fremover, ellers stopper den.
      last = Math.max(last + 1, ms);
      return reader.detectForVideo(video, last).landmarks[0];
    },
    close: () => reader.close(),
  };
}
