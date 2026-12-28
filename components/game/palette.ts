import type { WeatherSymbol } from "@/lib/domain/weather";

/** Fargene i 3D-verdenen (himmel, vann, bil, flagg). Alt annet i spillet bruker tokenene i app/globals.css. */
export interface SkyLook {
  top: number;
  horizon: number;
  sun: number;
  sunPower: number;
  ambient: number;
  ambientPower: number;
  /** 0 klart, 1 helt overskyet. */
  cover: number;
  cloud: number;
  /** Hvor langt man ser, i meter. */
  sight: number;
}
export const SKY: Record<WeatherSymbol, SkyLook> = {
  sun: { top: 0x2f6fc4, horizon: 0xb9d7ee, sun: 0xfff1d6, sunPower: 1.15, ambient: 0xbfd4ea, ambientPower: 0.72, cover: 0.12, cloud: 0xffffff, sight: 5200 },
  partly: { top: 0x3d78bd, horizon: 0xc2d8e8, sun: 0xfff0d8, sunPower: 0.98, ambient: 0xc6d5e3, ambientPower: 0.76, cover: 0.45, cloud: 0xfafcff, sight: 4200 },
  cloud: { top: 0x7f93a6, horizon: 0xc3ccd3, sun: 0xf2f1ee, sunPower: 0.4, ambient: 0xcfd6dc, ambientPower: 0.98, cover: 0.86, cloud: 0xe3e7ea, sight: 2900 },
  rain: { top: 0x5d6b78, horizon: 0x9ba6ae, sun: 0xdfe4e8, sunPower: 0.16, ambient: 0xb9c3cb, ambientPower: 0.94, cover: 1, cloud: 0xa4adb5, sight: 1250 },
  snow: { top: 0x9aa7b3, horizon: 0xd6dce1, sun: 0xf1f3f5, sunPower: 0.26, ambient: 0xdbe2e8, ambientPower: 1.02, cover: 1, cloud: 0xe4e8ec, sight: 950 },
};
export const PAINT = {
  ball: 0xffffff,
  flag: 0xe23a2e,
  pole: 0xf4f4ee,
  cup: 0x10140f,
  trail: 0xffffff,
  aim: 0x7fe2ad,
  plan: 0xffd54a,
  zone: 0x3ccb7f,
  /** Rutenettet på greenen: flatt, litt, ganske og veldig bratt. */
  slope: [0x7cc8ff, 0xffffff, 0xffe04a, 0xff5630],
  water: 0x17323a,
  sea: 0x1d3f4e,
  cartBody: 0xf3f1ea,
  cartTrim: 0x0e3b2c,
  cartDark: 0x23282a,
  cartSeat: 0x9a7f5e,
  bag: 0x1f6b45,
  walls: [0xe8e4da, 0xd9cfc0, 0xb9594a, 0xf2efe8],
  roofs: [0x4a4e52, 0x6b4a3d, 0x3b4246],
} as const;
export const GOLFER = { shirt: 0x0e3b2c, trousers: 0xd8cfbd, skin: 0xc99a78, shoe: 0xf4f4f0, cap: 0xf4f4f0, steel: 0xc4cacd, dark: 0x1d2123, glove: 0xf0f0ec } as const;
/** Klærne og fargene til spilleren man velger (figure.ts). */
export const FIGURE = {
  woman: { shirt: 0xf0705f, trim: 0xffffff, lower: 0x22325a, belt: 0xffffff, skin: 0xe6b494, hair: 0x7a4a2c, eyes: 0x4d7a5a, lip: 0xb8584f, shoe: 0xffffff, sole: 0xe9e6df, hat: 0xffffff, hatTrim: 0xf0705f },
  man: { shirt: 0x2563a8, trim: 0xffffff, lower: 0xdccfb4, belt: 0x4a3323, skin: 0xdca57e, hair: 0x3d2a1d, eyes: 0x3f6d94, lip: 0xa9604e, shoe: 0xffffff, sole: 0x2a3036, hat: 0x17315a, hatTrim: 0xffffff },
  other: { shirt: 0x2f9c86, trim: 0xf2c14b, lower: 0x3a4048, belt: 0x2f9c86, skin: 0xc68d66, hair: 0x2b211d, eyes: 0x5b4230, lip: 0x96564a, shoe: 0xf2c14b, sole: 0xffffff, hat: 0xf2e6cb, hatTrim: 0x2f9c86 },
} as const;
/** Det som spruter opp der ballen lander. */
export const BURST = { grass: 0x7fae4c, sand: 0xe6d3a0, water: 0xe8f4fa } as const;
/** Utslagene bakfra: hvit, gul, blå og rød. */
export const TEE_PAINT = [0xffffff, 0xffd54a, 0x3d7bd9, 0xe2574c] as const;
export const teeCss = (i: number) => `#${(TEE_PAINT[i] ?? 0xffffff).toString(16).padStart(6, "0")}`;
/** Hjelpelinjene på treningssiden: riktig, feil, og veien hendene går. */
export const COACH = { good: 0x5fe3a1, bad: 0xff6b57, path: 0xffffff, turf: 0x2f6b45, turfEdge: 0x1c4a31, back: 0x12352a, sun: 0xfff3dc, sky: 0xcfe6da, ground: 0x24503a } as const;
