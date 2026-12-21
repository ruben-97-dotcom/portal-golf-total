import type { PositionFix } from "@/lib/domain/anonymousPosition";
import { browserPosition, type PositionSource } from "./syntriqSafeGolf";

interface NativeGeo {
  requestPermissions(): Promise<{ location: string }>;
  watchPosition(o: object, cb: (p: { coords: { latitude: number; longitude: number; accuracy: number } } | null, e?: unknown) => void): Promise<string>;
  clearWatch(o: { id: string }): Promise<void>;
}

/** iPhone- og Android-appen: posisjon fra telefonen gjennom Capacitor, bare mens appen er i bruk. */
export function nativePosition(load: () => Promise<NativeGeo>): PositionSource {
  return {
    watch(onFix: (fix: PositionFix) => void, onError: (denied: boolean) => void) {
      let stopped = false;
      let clear = () => {};
      void (async () => {
        try {
          const geo = await load();
          if ((await geo.requestPermissions()).location !== "granted") return stopped || onError(true);
          if (stopped) return;
          const id = await geo.watchPosition({ enableHighAccuracy: true, timeout: 30_000, maximumAge: 5_000 }, (p) => {
            if (stopped) return;
            if (p) onFix({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy });
            else onError(false);
          });
          clear = () => void geo.clearWatch({ id });
          if (stopped) clear();
        } catch {
          if (!stopped) onError(false);
        }
      })();
      return () => {
        stopped = true;
        clear();
      };
    },
  };
}

/** Capacitor-appen har `window.Capacitor`; ellers nettleserens posisjon. */
export const devicePosition: PositionSource = {
  watch(onFix, onError) {
    const native = typeof window !== "undefined" && (window as { Capacitor?: { isNativePlatform?(): boolean } }).Capacitor?.isNativePlatform?.();
    const source = native ? nativePosition(async () => (await import("@capacitor/geolocation")).Geolocation as unknown as NativeGeo) : browserPosition;
    return source.watch(onFix, onError);
  },
};
