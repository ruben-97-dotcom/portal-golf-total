/** Korte varsellyder uten lydfiler. Nettleseren slipper lyden til først når noen har trykket på siden. */
let ctx: AudioContext | null = null;

/** Kall fra et trykk. Svarer om lyden er på. */
export async function unlockSound(): Promise<boolean> {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
    return ctx.state === "running";
  } catch {
    return false;
  }
}

/** Spiller tonene (Hz) etter hverandre. Gjør ingenting når lyden er av. */
export function chime(tones: readonly number[]) {
  if (ctx?.state !== "running") return;
  tones.forEach((hz, i) => {
    const at = ctx!.currentTime + i * 0.18;
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + 0.45);
  });
}
export const NEW_ORDER = [880, 660, 880] as const;
export const ORDER_READY = [659, 784, 1047] as const;
