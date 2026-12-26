import type { PoseReader } from "@/lib/coach/pose";
import { createPoseReader } from "@/lib/coach/pose";
import { CLIP_MAX_S, cropOf, faceOf, findSwings, focusPoints, mainSwing, phasesFor, phaseTime, scanStep, see, tempoOf, type Angle, type Box, type Clip, type Seen, type Shot, type Still, type SwingTimes } from "@/lib/domain/aiTrainer";
import type { Landmark } from "@/lib/domain/coach";

/** Lengste side på bildene som sendes. Nok til å se holdningen, lite nok til å gå fort på mobilnett. */
const SIDE = 960;
export type ClipProblem = "long" | "unreadable" | "nobody" | "noSwing";
export class ClipFailed extends Error {
  constructor(readonly reason: ClipProblem) {
    super(reason);
  }
}

/** En video som ligger på telefonen, åpnet for å ta ut bilder. Selve videoen sendes aldri. */
export class OpenClip {
  private constructor(
    readonly video: HTMLVideoElement,
    private url: string,
    private reader: PoseReader,
    private seen: Seen[],
    readonly swings: SwingTimes[],
  ) {}

  static async open(file: File, onProgress: (part: number) => void, cancelled: () => boolean): Promise<OpenClip> {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    Object.assign(video, { muted: true, playsInline: true, preload: "auto", src: url });
    let reader: PoseReader | null = null;
    try {
      await ready(video);
      if (!Number.isFinite(video.duration) || !video.videoWidth) throw new ClipFailed("unreadable");
      if (video.duration > CLIP_MAX_S) throw new ClipFailed("long");
      reader = await createPoseReader();
      let clock = 0;
      const look = async (t: number) => {
        await seek(video, t);
        clock += 34;
        return see(reader!.read(video, clock), video.currentTime);
      };
      const seen: Seen[] = [];
      const step = scanStep(video.duration);
      for (let t = 0; t < video.duration - 0.01; t += step) {
        if (cancelled()) throw new ClipFailed("unreadable");
        const s = await look(t);
        if (s) seen.push(s);
        onProgress((t / video.duration) * 0.9);
      }
      const aspect = video.videoWidth / video.videoHeight;
      if (seen.length < 8) throw new ClipFailed("nobody");
      const rough = findSwings(seen, aspect);
      if (!rough.length) throw new ClipFailed("noSwing");
      // Nedsvingen er over på et øyeblikk: se tettere akkurat der.
      const main = rough[mainSwing(rough)]!;
      const close: Seen[] = [];
      for (let t = main.top - step; step > 0.02 && t < main.hit + step * 2; t += 1 / 60) {
        const s = t > 0 && t < video.duration ? await look(t) : null;
        if (s) close.push(s);
      }
      const all = [...seen, ...close].sort((a, b) => a.t - b.t).filter((s, i, l) => i === 0 || s.t - l[i - 1]!.t > 0.004);
      const swings = findSwings(all, aspect);
      onProgress(1);
      return new OpenClip(video, url, reader, all, swings.length ? swings : rough);
    } catch (e) {
      reader?.close();
      URL.revokeObjectURL(url);
      throw e instanceof ClipFailed ? e : new ClipFailed("unreadable");
    }
  }

  get main() {
    return mainSwing(this.swings);
  }

  /** Bildene av én sving: utsnitt rundt spilleren, med sladdet ansikt. Et bilde uten et ansikt vi finner, blir ikke med. */
  async stills(id: string, angle: Angle, shot: Shot, which: number): Promise<Clip> {
    const swing = this.swings[which]!;
    const { video } = this;
    const aspect = video.videoWidth / video.videoHeight;
    const near = this.seen.filter((s) => s.t >= swing.start - 0.2 && s.t <= swing.end + 0.2);
    const crop = cropOf(near.length ? near : this.seen, aspect);
    const stills: Still[] = [];
    let clock = 1e6 * (which + 1) + performance.now();
    for (const phase of phasesFor(shot, 1)) {
      await seek(video, phaseTime(swing, phase));
      clock += 34;
      const p = this.reader.read(video, clock);
      if (!p || p.length < 33) continue;
      stills.push({ angle, phase, jpeg: draw(video, crop, p, aspect), focus: focusPoints(p, crop) });
    }
    if (stills.length < 3) throw new ClipFailed("nobody");
    return { id, angle, stills, tempo: tempoOf(swing) };
  }

  close() {
    this.reader.close();
    this.video.removeAttribute("src");
    URL.revokeObjectURL(this.url);
  }
}

function ready(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new ClipFailed("unreadable")), 20_000);
    video.onerror = () => reject(new ClipFailed("unreadable"));
    video.onloadeddata = () => {
      clearTimeout(timer);
      resolve();
    };
    video.load();
    // iPhone henter ikke bildene før videoen har vært i gang.
    video.play().then(() => video.pause(), () => {});
  });
}
function seek(video: HTMLVideoElement, t: number): Promise<void> {
  const to = Math.min(Math.max(t, 0), video.duration - 0.01);
  if (Math.abs(video.currentTime - to) < 0.001 && !video.seeking) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new ClipFailed("unreadable")), 8000);
    video.onseeked = () => {
      clearTimeout(timer);
      video.onseeked = null;
      resolve();
    };
    video.currentTime = to;
  });
}

function draw(video: HTMLVideoElement, crop: Box, p: Landmark[], aspect: number): string {
  const [vw, vh] = [video.videoWidth, video.videoHeight];
  const [sw, sh] = [(crop.x1 - crop.x0) * vw, (crop.y1 - crop.y0) * vh];
  const scale = Math.min(SIDE / Math.max(sw, sh), 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const g = canvas.getContext("2d")!;
  g.drawImage(video, crop.x0 * vw, crop.y0 * vh, sw, sh, 0, 0, canvas.width, canvas.height);
  // Ansiktet: ned til noen få ruter og opp igjen, så det ikke kan gjenskapes.
  const f = faceOf(p, aspect);
  const r = f.r * vh * scale;
  const [x, y] = [(f.x - crop.x0) * vw * scale, (f.y - crop.y0) * vh * scale];
  const tiny = document.createElement("canvas");
  tiny.width = tiny.height = 4;
  tiny.getContext("2d")!.drawImage(canvas, x - r, y - r, 2 * r, 2 * r, 0, 0, 4, 4);
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, 2 * Math.PI);
  g.clip();
  g.drawImage(tiny, x - r, y - r, 2 * r, 2 * r);
  g.restore();
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1]!;
}
