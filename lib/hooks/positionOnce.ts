import type { LatLng } from "@/lib/domain/types";

/** Hvor telefonen er akkurat nå, én gang. Lagres ikke og sendes ikke noe sted: bare den som spør, får svaret. */
export function positionOnce(): Promise<LatLng | null> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 10_000 },
    ),
  );
}

/** Har telefonen alt fått lov til å bruke posisjonen? Spør aldri. */
export const allowedPosition = async (): Promise<boolean> => {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
  } catch {
    return false;
  }
};
