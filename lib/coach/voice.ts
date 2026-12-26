/** Stemmen til treneren. Lyden går dit telefonen spiller av lyd: AirPods og andre headset når de er koblet til. */
export type Chime = "ready" | "good" | "again" | "done";
const NOTES: Record<Chime, number[]> = { ready: [660], good: [784, 1047], again: [392], done: [659, 784, 1047, 1319] };

export class Voice {
  private audio: AudioContext | null = null;
  private stop: (() => void) | null = null;
  muted = false;

  /** Finnes det en stemme? I Android-appen mangler den, og da brukes bare lydsignaler og tekst. */
  static get speaks(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }
  /** Må kalles fra et trykk, ellers er lyden sperret på iPhone. */
  unlock() {
    this.audio ??= new AudioContext();
    void this.audio.resume();
  }
  chime(kind: Chime) {
    if (this.muted || !this.audio) return;
    const ctx = this.audio;
    NOTES[kind].forEach((hz, i) => {
      const at = ctx.currentTime + i * 0.13;
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(kind === "ready" ? 0.12 : 0.28, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      tone.connect(gain).connect(ctx.destination);
      tone.start(at);
      tone.stop(at + 0.32);
    });
  }
  /** Sier teksten på norsk, og svarer når den er ferdig sagt. Det nyeste avbryter det forrige. */
  say(text: string): Promise<void> {
    this.quiet();
    // Uten stemme får man tid til å lese det samme på skjermen.
    const reading = Math.min(1200 + text.length * 55, 12000);
    return new Promise((resolve) => {
      const end = () => {
        clearTimeout(timer);
        if (this.stop === end) this.stop = null;
        resolve();
      };
      const spoken = !this.muted && Voice.speaks;
      const timer = setTimeout(end, spoken ? reading + 6000 : reading);
      this.stop = end;
      if (!spoken) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "nb-NO";
      const voice = speechSynthesis.getVoices().find((v) => /^(nb|no)\b/i.test(v.lang));
      if (voice) u.voice = voice;
      u.onend = u.onerror = end;
      speechSynthesis.speak(u);
    });
  }
  quiet() {
    if (Voice.speaks) speechSynthesis.cancel();
    this.stop?.();
  }
  close() {
    this.quiet();
    void this.audio?.close();
    this.audio = null;
  }
}
