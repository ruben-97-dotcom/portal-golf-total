/** Bevegelsene appen kan vise i 3D og se på kameraet. Proen velger én når øvelsen lages (portal-syntriq: protimer.js). */
export const MOVEMENTS = ["tempo", "hoyde", "avslutning", "putt"] as const;
export type Movement = (typeof MOVEMENTS)[number];
export const isMovement = (v: unknown): v is Movement => MOVEMENTS.includes(v as Movement);

/** Varighetene i sekunder. `size` er hvor langt armene går (radianer), `lift` og `sway` er feilen i meter. */
interface Timing {
  size: number;
  rest: number;
  back: number;
  top: number;
  down: number;
  through: number;
  stay: number;
  reset: number;
  lift: number;
  sway: number;
}
const RIGHT: Record<Movement, Timing> = {
  tempo: { size: 1.7, rest: 0.9, back: 1.15, top: 0.12, down: 0.45, through: 0.8, stay: 0.7, reset: 0.9, lift: 0, sway: 0 },
  hoyde: { size: 2.1, rest: 0.9, back: 1.1, top: 0.12, down: 0.42, through: 0.85, stay: 0.7, reset: 0.9, lift: 0, sway: 0 },
  avslutning: { size: 2.4, rest: 0.8, back: 1.05, top: 0.12, down: 0.38, through: 0.85, stay: 2, reset: 0.9, lift: 0, sway: 0 },
  putt: { size: 0.3, rest: 0.9, back: 0.75, top: 0.05, down: 0.45, through: 0.6, stay: 1.5, reset: 0.7, lift: 0, sway: 0 },
};
/** Den vanligste feilen, vist med den samme figuren. */
const WRONG: Record<Movement, Partial<Timing>> = {
  tempo: { size: 2.4, back: 0.42, top: 0, down: 0.17, through: 0.4 },
  hoyde: { lift: 0.15 },
  avslutning: { stay: 1.2, sway: 0.24 },
  putt: { lift: 0.05, sway: -0.13 },
};
const timing = (m: Movement, wrong: boolean): Timing => ({ ...RIGHT[m], ...(wrong ? WRONG[m] : {}) });

/** Der figuren er akkurat nå. `cue` er rådet som gjelder (0–2), `ball` hvor langt ballen er kommet (0–1). */
export interface MotionFrame {
  arms: number;
  down: number;
  lift: number;
  sway: number;
  cue: 0 | 1 | 2;
  ball: number;
  /** Sekunder igjen å stå stille i avslutningen. */
  hold: number;
}
const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const smooth = (t: number) => t * t * (3 - 2 * t);

export function motionLength(m: Movement, wrong = false): number {
  const t = timing(m, wrong);
  return t.rest + t.back + t.top + t.down + t.through + t.stay + t.reset;
}

export function motionAt(m: Movement, wrong: boolean, seconds: number): MotionFrame {
  const t = timing(m, wrong);
  let s = seconds % motionLength(m, wrong);
  const still = { arms: 0, down: 0, lift: 0, sway: 0, cue: 0 as const, ball: 0, hold: 0 };
  if (s < t.rest) return still;
  s -= t.rest;
  if (s < t.back) return { ...still, arms: -t.size * smooth(s / t.back) };
  s -= t.back;
  if (s < t.top) return { ...still, arms: -t.size };
  s -= t.top;
  // Feilen kommer i nedsvingen, der den kommer på ordentlig. I avslutningen kommer den etterpå.
  const late = m === "avslutning";
  if (s < t.down) {
    const k = s / t.down;
    return { ...still, arms: -t.size * (1 - k * k), down: k, lift: t.lift * smooth(k), sway: late ? 0 : t.sway * smooth(k), cue: 1 };
  }
  s -= t.down;
  const rolled = 1 - (1 - clamp(s / (t.through + t.stay * 0.6))) ** 2;
  const lean = late ? t.sway * smooth(clamp((s - t.through * 0.5) / 0.8)) : t.sway;
  if (s < t.through) return { arms: t.size * (1 - (1 - s / t.through) ** 2.4), down: 1, lift: t.lift, sway: lean, cue: 1, ball: rolled, hold: t.stay };
  s -= t.through;
  if (s < t.stay) return { arms: t.size, down: 1, lift: t.lift, sway: lean, cue: 2, ball: rolled, hold: t.stay - s };
  const k = 1 - smooth((s - t.stay) / t.reset);
  return { arms: t.size * k, down: k, lift: t.lift * k, sway: lean * k, cue: 2, ball: 1, hold: 0 };
}
