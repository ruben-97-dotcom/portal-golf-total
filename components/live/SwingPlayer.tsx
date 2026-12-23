"use client";
import { useRef, useState } from "react";
import { shapePath, strokeWidth, type SwingVideo } from "@/lib/domain/training";
import { useT } from "@/lib/i18n/useT";

const COLORS = ["var(--draw-yellow)", "var(--draw-red)", "var(--draw-green)", "var(--draw-white)"];
const PILL = "glass min-h-11 rounded-full px-4 text-[14px] font-semibold aria-pressed:bg-white aria-pressed:text-on-white";

/** Svingvideo med proens tegning oppå. Egne knapper: i fullskjerm på iPhone ville tegningen blitt borte. */
export function SwingPlayer({ swing }: { swing: SwingVideo }) {
  const s = useT().live.training;
  const video = useRef<HTMLVideoElement>(null);
  const [size, setSize] = useState({ w: 9, h: 16, length: 0 });
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [at, setAt] = useState(swing.at);
  const { w, h } = size;
  if (!swing.video) return <p className="m-0 text-[14px] text-muted">{s.noVideo}</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="relative mx-auto w-full overflow-hidden rounded-[16px] bg-black" style={{ aspectRatio: `${w}/${h}`, maxWidth: `calc(60dvh * ${w / h})` }}>
        <video
          ref={video}
          src={swing.video}
          playsInline
          muted
          loop
          preload="metadata"
          className="block h-full w-full"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setSize({ w: v.videoWidth || 9, h: v.videoHeight || 16, length: v.duration || 0 });
            v.currentTime = Math.min(swing.at || 0.05, v.duration || 0);
          }}
          onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        <svg aria-hidden viewBox={`0 0 ${w} ${h}`} className="pointer-events-none absolute inset-0 h-full w-full" fill="none" strokeWidth={strokeWidth(w, h)} strokeLinecap="round" strokeLinejoin="round">
          {swing.shapes.map((shape, i) => {
            const p = shapePath(shape, w, h);
            return "ellipse" in p ? <ellipse key={i} {...p.ellipse} stroke={COLORS[shape.color]} /> : <path key={i} d={p.d} stroke={COLORS[shape.color]} />;
          })}
        </svg>
      </div>
      <input
        type="range"
        aria-label={s.scrub}
        min={0}
        max={size.length || 1}
        step={0.01}
        value={at}
        className="h-11 w-full accent-sg-signal"
        onChange={(e) => {
          const v = video.current;
          if (!v) return;
          v.pause();
          v.currentTime = Number(e.target.value);
          setAt(Number(e.target.value));
        }}
      />
      <div className="flex gap-2">
        <button type="button" className={PILL} onClick={() => (playing ? video.current?.pause() : void video.current?.play().catch(() => {}))}>{playing ? s.pause : s.play}</button>
        <button
          type="button"
          aria-pressed={slow}
          className={PILL}
          onClick={() => {
            if (video.current) video.current.playbackRate = slow ? 1 : 0.25;
            setSlow(!slow);
          }}
        >
          {s.slow}
        </button>
      </div>
    </div>
  );
}
