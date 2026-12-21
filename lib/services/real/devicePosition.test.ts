import { expect, it, vi } from "vitest";
import { nativePosition } from "./devicePosition";

const tick = () => new Promise((r) => setTimeout(r, 0));

it("spør om lov, gir posisjoner, og slutter å lytte når man stopper", async () => {
  let push: (p: { coords: { latitude: number; longitude: number; accuracy: number } } | null) => void = () => {};
  const clearWatch = vi.fn(async () => {});
  const geo = (location: string) => async () => ({ requestPermissions: async () => ({ location }), watchPosition: async (_: object, cb: typeof push) => ((push = cb), "1"), clearWatch });
  const fix = vi.fn();
  const err = vi.fn();
  const stop = nativePosition(geo("granted")).watch(fix, err);
  await tick();
  push({ coords: { latitude: 1, longitude: 2, accuracy: 3 } });
  stop();
  push({ coords: { latitude: 9, longitude: 9, accuracy: 9 } });
  expect(fix.mock.calls).toEqual([[{ lat: 1, lng: 2, accuracyM: 3 }]]);
  expect(clearWatch).toHaveBeenCalledWith({ id: "1" });

  nativePosition(geo("denied")).watch(fix, err);
  await tick();
  expect(err).toHaveBeenCalledWith(true);

  // Stoppet før tillatelsen kom: ingen lytting blir stående.
  clearWatch.mockClear();
  nativePosition(geo("granted")).watch(fix, err)();
  await tick();
  expect(fix).toHaveBeenCalledTimes(1);
});
