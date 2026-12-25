"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { IconChevronDown, IconChevronLeft, IconDirection, IconFlag } from "@/components/ui/icons";
import { assetUrl } from "@/lib/assetUrl";
import { cartStart, driveCart, holeAt, toGreen, type CartInput, type CartStop } from "@/lib/domain/course/cart";
import type { Conditions } from "@/lib/domain/course/conditions";
import { alongLine, centroid, pinPosition, type Course } from "@/lib/domain/course/course";
import { groundUrl } from "@/lib/game/load";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { Water } from "./HoleMap";
import { HolePicker, PANEL, RoundButton, Sheet, SKY_ICON, useDrag } from "./parts";
import type { CourseScene } from "./scene";

/** Piksler per meter og størrelsen på det lille kartet. */
const MAP = { scale: 0.34, size: 128 };
const PAD = 150;
const KEYS: Record<string, [keyof CartInput, number]> = { ArrowUp: ["gas", 1], w: ["gas", 1], ArrowDown: ["gas", -1], s: ["gas", -1], ArrowLeft: ["steer", -1], a: ["steer", -1], ArrowRight: ["steer", 1], d: ["steer", 1] };

/** Fri kjøring: styr golfbilen med én tommel, og hopp til hullet man vil se. */
export function CartMode({ course, scene, id, start, tee, conditions, onExit, onWeather, onPlay }: { course: Course; scene: CourseScene; id: string; start: number; tee: number; conditions: Conditions; onExit: () => void; onWeather: () => void; onPlay: (hole: number) => void }) {
  const t = useT();
  const s = t.game;
  const { holes, w, h } = course.head;
  const spot = (n: number) => cartStart(course, course.hole(n), course.hole(n).tee[tee] ?? course.hole(n).line[0]!);
  const [begin] = useState(() => spot(start));
  const cart = useRef(begin);
  const stick = useRef<CartInput>({ gas: 0, steer: 0 });
  const keys = useRef(new Set<string>());
  const map = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState({ hole: start, meters: 0, kmh: 0 });
  const [note, setNote] = useState<string | null>(null);
  const [jump, setJump] = useState(false);
  const [moved, setMoved] = useState(false);
  const look = useDrag((dx) => scene.lookAround(dx * 0.006));

  useEffect(() => {
    scene.jumpCart(cart.current);
    scene.setCart(cart.current);
    scene.setView({ kind: "cart" }, true);
    const said = { stop: null as CartStop | "green", at: 0 };
    let since = 1;
    let shown = 0;
    let time = 0;
    scene.onFrame = (dt) => {
      time += dt;
      const input = { ...stick.current };
      for (const k of keys.current) {
        const [axis, v] = KEYS[k]!;
        input[axis] = Math.min(Math.max(input[axis] + v, -1), 1);
      }
      // Små steg, så bilen ikke hopper gjennom noe når telefonen henger etter.
      const n = Math.max(1, Math.ceil(dt / 0.02));
      let stop: CartStop = null;
      for (let i = 0; i < n; i++) {
        const r = driveCart(course, cart.current, input, dt / n);
        cart.current = r.state;
        stop = r.stop ?? stop;
      }
      const c = cart.current;
      scene.setCart(c);
      const off = MAP.size / 2;
      if (map.current) map.current.style.transform = `translate(${(off - (c.x + w / 2) * MAP.scale).toFixed(1)}px, ${(off - (c.z + h / 2) * MAP.scale).toFixed(1)}px)`;
      if (arrow.current) arrow.current.style.transform = `rotate(${c.dir}rad)`;
      const why = stop ?? (course.surfaceAt(c.x, c.z) === "green" ? "green" : null);
      if (why && (why !== said.stop || time - said.at > 5)) {
        said.stop = why;
        said.at = time;
        setNote(why === "green" ? s.offGreen : s.stop[why]);
      }
      since += dt;
      if (since < 0.2) return;
      since = 0;
      const hole = holeAt(holes, [c.x, c.z], (x, p) => alongLine(x.line, p).off);
      if (hole.n !== shown) {
        shown = hole.n;
        scene.setHole({ tees: hole.tee, tee, pin: pinPosition(course, hole) });
      }
      setInfo({ hole: hole.n, meters: toGreen(hole, [c.x, c.z]), kmh: Math.round(Math.abs(c.speed) * 3.6) });
    };
    const down = (e: KeyboardEvent) => {
      if (!KEYS[e.key]) return;
      e.preventDefault();
      keys.current.add(e.key);
      setMoved(true);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key);
    const pressed = keys.current;
    const clear = () => pressed.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      clear();
      scene.onFrame = null;
      scene.setCart(null);
      scene.setHole(null);
    };
  }, [scene, course, holes, tee, w, h, s]);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 2200);
    return () => clearTimeout(id);
  }, [note]);

  const Sky = SKY_ICON[conditions.symbol];
  return (
    <>
      <div className="absolute inset-0 touch-none" {...look} />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 px-3" style={{ paddingTop: "calc(12px + env(safe-area-inset-top))" }}>
        <div className="flex items-center gap-2">
          <RoundButton label={s.toMenu} onClick={onExit}>
            <IconChevronLeft size={20} strokeWidth={2.2} />
          </RoundButton>
          <button type="button" onClick={() => setJump(true)} className={`pointer-events-auto flex min-h-12 min-w-0 flex-1 items-center justify-between rounded-full px-4 text-left ${PANEL}`}>
            <span className="flex flex-col leading-tight">
              <b className="text-[16px] font-bold">{fmt(s.near, { n: info.hole, par: course.hole(info.hole).par })}</b>
              <span className="text-[12px] text-muted tabular">{fmt(s.toGreen, { n: info.meters })}</span>
            </span>
            <IconChevronDown size={18} className="text-muted" />
          </button>
          <button type="button" onClick={onWeather} aria-label={`${s.weather}: ${t.weather.symbols[conditions.symbol]}`} className={`pointer-events-auto flex min-h-12 items-center gap-2 rounded-full px-3.5 ${PANEL}`}>
            <Sky size={22} />
            <b className="text-[14px] font-semibold tabular">{fmt(t.weather.temperature, { n: conditions.temperature })}</b>
          </button>
        </div>
        <div aria-label={s.map} role="img" className="relative self-end overflow-hidden rounded-full border-2 border-white/80 bg-fallback shadow-card" style={{ width: MAP.size, height: MAP.size }}>
          <div ref={map} className="absolute top-0 left-0" style={{ width: w * MAP.scale, height: h * MAP.scale, backgroundImage: `url(${assetUrl(groundUrl(id))})`, backgroundSize: "100% 100%" }}>
            <svg viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} className="absolute inset-0 h-full w-full"><Water course={course} /></svg>
            {holes.map((x) => {
              const c = centroid(x.green);
              return (
                <span key={x.n} className={`absolute grid h-[18px] w-[18px] place-items-center rounded-full text-[11px] font-bold ${x.n === info.hole ? "bg-sg-signal text-sg-green-deep" : "bg-white text-on-white"}`} style={{ left: (c[0] + w / 2) * MAP.scale - 9, top: (c[1] + h / 2) * MAP.scale - 9 }}>
                  {x.n}
                </span>
              );
            })}
          </div>
          <div ref={arrow} className="absolute inset-0 grid place-items-center text-white">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-sg-green-deep"><IconDirection size={16} strokeWidth={3} /></span>
          </div>
        </div>
      </div>
      {note && <p role="status" className={`pointer-events-none absolute inset-x-6 top-[40%] m-0 mx-auto w-fit animate-rise rounded-[18px] px-4 py-2.5 text-center text-[15px] font-semibold ${PANEL}`}>{note}</p>}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex max-w-xl items-end justify-between px-5" style={{ paddingBottom: "calc(22px + env(safe-area-inset-bottom))" }}>
        <Stick label={s.steer} onMove={(v) => ((stick.current = v), (v.gas || v.steer) && setMoved(true))} />
        <div className="flex flex-col items-end gap-3">
          <b className={`rounded-full px-4 py-2 text-[16px] font-bold tabular ${PANEL}`}>{fmt(s.kmh, { n: info.kmh })}</b>
          <button type="button" onClick={() => onPlay(info.hole)} className="pointer-events-auto inline-flex min-h-[54px] items-center gap-2 rounded-full bg-sg-signal px-5 text-[16px] font-bold text-sg-green-deep transition active:scale-95">
            <IconFlag size={18} />
            {fmt(s.playHere, { n: info.hole })}
          </button>
        </div>
      </div>
      {!moved && !jump && <p className={`pointer-events-none absolute left-5 m-0 max-w-[210px] rounded-[16px] px-3.5 py-2 text-[13px] font-semibold ${PANEL}`} style={{ bottom: `calc(${PAD + 36}px + env(safe-area-inset-bottom))` }}>{s.steerHint}</p>}
      {jump && (
        <Sheet title={s.jump} onClose={() => setJump(false)}>
          <HolePicker
            holes={holes}
            value={info.hole}
            onPick={(n) => {
              cart.current = spot(n);
              scene.jumpCart(cart.current);
              setJump(false);
            }}
          />
        </Sheet>
      )}
    </>
  );
}

/** Styrespaken: opp er gass, ned er brems og rygging, sidelengs er ratt. */
function Stick({ label, onMove }: { label: string; onMove: (v: CartInput) => void }) {
  const knob = useRef<HTMLSpanElement>(null);
  const finger = useRef<number | null>(null);
  const read = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const reach = b.width / 2 - 26;
    let [x, y] = [(e.clientX - b.left - b.width / 2) / reach, (e.clientY - b.top - b.height / 2) / reach];
    const len = Math.hypot(x, y);
    if (len > 1) [x, y] = [x / len, y / len];
    if (knob.current) knob.current.style.transform = `translate(${x * reach}px, ${y * reach}px)`;
    const soft = (v: number) => (Math.abs(v) < 0.1 ? 0 : (Math.sign(v) * (Math.abs(v) - 0.1)) / 0.9);
    // Full gass også når man svinger: spaken trenger ikke stå rett opp.
    const gas = soft(-y);
    onMove({ gas: gas > 0 ? Math.min(gas * 1.35, 1) : gas, steer: soft(x) ** 3 * 0.5 + soft(x) * 0.5 });
  };
  const stop = (e: PointerEvent) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    if (knob.current) knob.current.style.transform = "";
    onMove({ gas: 0, steer: 0 });
  };
  return (
    <div
      role="application"
      aria-label={label}
      className={`pointer-events-auto grid touch-none place-items-center rounded-full ${PANEL}`}
      style={{ width: PAD, height: PAD }}
      onPointerDown={(e) => {
        if (finger.current !== null) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        read(e);
      }}
      onPointerMove={(e) => finger.current === e.pointerId && read(e)}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      <span ref={knob} className="grid h-[60px] w-[60px] place-items-center rounded-full bg-white text-on-white shadow-card">
        <IconDirection size={22} />
      </span>
    </div>
  );
}
