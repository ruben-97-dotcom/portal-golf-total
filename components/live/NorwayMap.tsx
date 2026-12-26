"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { IconMinus, IconPlus, IconWhole } from "@/components/ui/icons";
import { NORWAY_COURSES } from "@/config/norway/courses";
import { MAP_HEIGHT, MAP_WIDTH, NORWAY_PATH } from "@/config/norway/outline";
import { clampView, courseAt, placeNames, scratchPath, scratchRadius, viewOf, wholeMap, zoomAt, type NorwayCourse, type Played, type View } from "@/lib/domain/courseMap";
import { useT } from "@/lib/i18n/useT";

/** Så langt unna en bane kan man trykke, og så langt må man dra før det ikke er et trykk (piksler). */
const TAP_PX = 24;
const DRAG_PX = 8;
/** Navnene vises når kartet er så nært (km i bredden). */
const NAMES_KM = 230;
const MOVE_MS = 550;

/** Det kartet skal vise frem: en bane, en landsdel eller hele Norge. Et nytt objekt flytter kartet. */
export type Focus = { courses: readonly NorwayCourse[] } | null;

/**
 * Norge under folie. Banene som er spilt, er skrapt frem så gresset vises. Dra, knip og trykk; knappene gjør det samme.
 * Kartet er tegnet i kilometer, og prikker, strøk og navn holdes like store på skjermen.
 */
export function NorwayMap({ played, animate, selected, focus, onSelect, children }: { played: readonly Played[]; /** Skrapes frem mens man ser på. */ animate: ReadonlySet<string>; selected: string | null; focus: Focus; onSelect: (id: string | null) => void; /** Ligger over kartet nederst. */ children?: ReactNode }) {
  const s = useT().live.courseMap;
  const box = useRef<HTMLDivElement>(null);
  const [px, setPx] = useState({ w: 358, h: 430 });
  const size = useMemo(() => ({ width: MAP_WIDTH, height: MAP_HEIGHT, aspect: px.h / px.w }), [px]);
  const [view, setView] = useState<View>(() => wholeMap({ width: MAP_WIDTH, height: MAP_HEIGHT, aspect: 1.2 }));
  const current = useRef(view);
  current.current = view;
  const frame = useRef(0);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      const next = { w: el.clientWidth, h: el.clientHeight };
      if (!next.w || !next.h) return;
      setPx(next);
      setView((v) => clampView(v, { width: MAP_WIDTH, height: MAP_HEIGHT, aspect: next.h / next.w }));
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const glide = useCallback((to: View) => {
    cancelAnimationFrame(frame.current);
    const from = current.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setView(to);
    let t0 = 0;
    const step = (t: number) => {
      t0 ||= t;
      const k = Math.min(1, (t - t0) / MOVE_MS);
      const e = 1 - (1 - k) ** 3;
      // Bredden går i prosent, så farten føles lik nær og langt unna.
      const w = from.w * (to.w / from.w) ** e;
      const m = Math.abs(from.w - to.w) < 0.01 ? e : (from.w - w) / (from.w - to.w);
      setView({ x: from.x + (to.x - from.x) * m, y: from.y + (to.y - from.y) * m, w });
      if (k < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => {
    if (focus) glide(viewOf(focus.courses, size));
    // Bare når noe nytt skal vises, ikke når skjermen endrer form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const km = view.w / px.w;
  const whole = view.w >= wholeMap(size).w - 1;
  // Fingrene på kartet: én drar, to kniper.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const at = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: PointerEvent) => {
    cancelAnimationFrame(frame.current);
    if (fingers.current.size === 0) moved.current = 0;
    fingers.current.set(e.pointerId, at(e));
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const now = at(e);
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, now);
    moved.current += Math.hypot(now.x - before.x, now.y - before.y);
    if (moved.current < DRAG_PX) return;
    setView((v) => {
      const km = v.w / px.w;
      if (!other) return clampView({ ...v, x: v.x - (now.x - before.x) * km, y: v.y - (now.y - before.y) * km }, size);
      const factor = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
      return zoomAt(v, factor, v.x + other.x * km, v.y + other.y * km, size);
    });
  };
  const up = (e: PointerEvent) => {
    if (!fingers.current.delete(e.pointerId) || fingers.current.size > 0 || e.type !== "pointerup" || moved.current >= DRAG_PX) return;
    const p = at(e);
    const hit = courseAt(NORWAY_COURSES, view.x + p.x * km, view.y + p.y * km, TAP_PX * km);
    onSelect(hit?.id ?? null);
    // Kortet kommer nederst: flytt banen opp hvis den ville blitt dekket.
    if (hit && p.y > px.h * 0.55 && !whole) glide(clampView({ ...view, y: hit.y - px.h * 0.4 * km }, size));
  };
  // Hjulet på en PC. Må kunne stoppe siden fra å rulle, og det får ikke React sin egen lytter lov til.
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(frame.current);
      const r = el.getBoundingClientRect();
      setView((v) => zoomAt(v, Math.exp(-e.deltaY / 400), v.x + ((e.clientX - r.left) / r.width) * v.w, v.y + ((e.clientY - r.top) / r.width) * v.w, size));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [size]);
  const step = (factor: number) => {
    const v = current.current;
    glide(zoomAt(v, factor, v.x + v.w / 2, v.y + (v.w * size.aspect) / 2, size));
  };

  const ids = new Set(played.map((p) => p.id));
  const r = scratchRadius(km);
  const dot = Math.min(7, 2.4 + 90 / view.w) * km;
  const inView = NORWAY_COURSES.filter((c) => c.x > view.x - r * 2 && c.x < view.x + view.w + r * 2 && c.y > view.y - r * 2 && c.y < view.y + view.w * size.aspect + r * 2);
  const flag = Math.min(34, 16 + 1600 / view.w) * km;
  /** Navnet til høyre for prikken, eller til venstre når banen ligger langt til høyre. Går klar av flagget. */
  const nameAt = (c: NorwayCourse) => {
    const left = c.x > view.x + view.w * 0.55;
    return { left, x: c.x + (left ? -1 : 1) * (left || !ids.has(c.id) ? dot + 5 * km : flag * 0.72) };
  };
  const first = (c: NorwayCourse) => (c.id === selected ? 0 : ids.has(c.id) ? 1 : 2);
  const names = view.w >= NAMES_KM ? inView.filter((c) => c.id === selected) : placeNames([...inView].sort((a, b) => first(a) - first(b)), (c) => {
    const n = nameAt(c);
    const w = c.name.length * 6.8 * km;
    return { x: n.left ? n.x - w : n.x, y: c.y - 8 * km, w, h: 16 * km };
  });
  const controls = [
    { label: s.zoomIn, icon: IconPlus, onClick: () => step(2) },
    { label: s.zoomOut, icon: IconMinus, onClick: () => step(0.5) },
    { label: s.whole, icon: IconWhole, onClick: () => glide(wholeMap(size)) },
  ];
  return (
    <div className="glass relative overflow-hidden rounded-[26px]">
      <div
        ref={box}
        className="h-[56dvh] max-h-[560px] min-h-[340px] cursor-grab select-none active:cursor-grabbing"
        // Er hele Norge i bildet, skal man kunne rulle siden med fingeren på kartet.
        style={{ touchAction: whole ? "pan-y" : "none" }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <svg role="img" aria-label={s.map} width="100%" height="100%" viewBox={`${view.x} ${view.y} ${view.w} ${view.w * size.aspect}`} preserveAspectRatio="xMidYMid slice" className="block">
          <defs>
            <linearGradient id="folie" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="220" y2="160" spreadMethod="reflect">
              <stop offset="0" stopColor="var(--ck-foil-dark)" />
              <stop offset="1" stopColor="var(--ck-foil-light)" />
            </linearGradient>
            <pattern id="gress" patternUnits="userSpaceOnUse" width={12 * km} height={12 * km} patternTransform="rotate(35)">
              <rect width={12 * km} height={12 * km} fill="var(--ck-grass-dark)" />
              <rect width={6 * km} height={12 * km} fill="var(--ck-grass-light)" />
            </pattern>
            <mask id="skrapt" maskUnits="userSpaceOnUse" x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT}>
              <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="white" />
              {inView.filter((c) => ids.has(c.id)).map((c) => (
                <path key={c.id} d={scratchPath(c, r)} pathLength={1} fill="none" stroke="black" strokeWidth={r * 0.46} strokeLinecap="round" strokeLinejoin="round" className={animate.has(c.id) ? "ck-scratch" : undefined} />
              ))}
            </mask>
          </defs>
          <path d={NORWAY_PATH} fill="url(#gress)" />
          <path d={NORWAY_PATH} fill="url(#folie)" stroke="var(--ck-foil-line)" strokeWidth={km * 0.7} mask="url(#skrapt)" />
          {inView.map((c) => {
            const on = ids.has(c.id);
            const big = c.id === selected;
            return (
              <g key={c.id} className={on && animate.has(c.id) ? "ck-pop" : undefined}>
                {big && <circle cx={c.x} cy={c.y} r={dot + 6 * km} fill="none" stroke="var(--ck-white)" strokeWidth={2.4 * km} />}
                {on ? (
                  <Flag x={c.x} y={c.y} h={flag} />
                ) : (
                  <circle cx={c.x} cy={c.y} r={dot} fill="var(--ck-map-ink)" stroke="var(--ck-white)" strokeWidth={0.9 * km} />
                )}
              </g>
            );
          })}
          {names.map((c) => {
            const { left, x } = nameAt(c);
            return (
              <text key={c.id} x={x} y={c.y + 4 * km} textAnchor={left ? "end" : "start"} fontSize={12 * km} fontWeight={600} fill="var(--ck-white)" stroke="var(--ck-map-ink)" strokeWidth={3.2 * km} strokeLinejoin="round" paintOrder="stroke">
                {c.name}
              </text>
            );
          })}
        </svg>
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-end gap-2">
        {controls.map(({ label, icon: Icon, onClick }) => (
          <button key={label} type="button" aria-label={label} title={label} onClick={onClick} className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-glass-border bg-tabbar blur-bar active:opacity-80">
            <Icon size={20} />
          </button>
        ))}
        {children && <div className="pointer-events-auto w-full">{children}</div>}
      </div>
    </div>
  );
}

function Flag({ x, y, h }: { x: number; y: number; h: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y} rx={h * 0.2} ry={h * 0.1} fill="var(--ck-map-ink)" />
      <path d={`M${x} ${y}V${y - h}`} stroke="var(--ck-white)" strokeWidth={h * 0.09} strokeLinecap="round" />
      <path d={`M${x} ${y - h}l${h * 0.62} ${h * 0.21}l${-h * 0.62} ${h * 0.21}z`} fill="var(--stop)" stroke="var(--ck-white)" strokeWidth={h * 0.05} strokeLinejoin="round" />
    </g>
  );
}
