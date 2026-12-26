"use client";
import { useEffect, useImperativeHandle, useRef, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { NORWAY_COURSES } from "@/config/norway/courses";
import { MAP_HEIGHT, MAP_WIDTH, NORWAY_PATH } from "@/config/norway/outline";
import { clampView, courseAt, groupCourses, MIN_WIDTH_KM, placeNames, scratchRadius, scratchStrokes, viewOf, wholeMap, zoomAt, type MapSize, type Marker, type NorwayCourse, type Played, type View } from "@/lib/domain/courseMap";
import { useT } from "@/lib/i18n/useT";

/** Merkene er store nok til å treffe med fingeren, og banene samles når de ligger tettere enn dette (piksler). */
const PIN_PX = 16;
const GROUP_PX = 40;
const TAP_PX = 30;
/** Så langt må man dra før det ikke er et trykk. */
const DRAG_PX = 7;
/** Navnene vises når kartet er så nært (km i bredden). */
const NAMES_KM = 260;
const MOVE_MS = 330;
const SCRATCH_MS = 900;
/** Finere enn dette ser man ikke forskjell på mens kartet flytter seg. */
const MAX_DPR = 2;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface MapControl {
  /** Flytter kartet så alle banene er i bildet. Ingen baner er hele Norge. */
  show: (courses: readonly NorwayCourse[]) => void;
}

/**
 * Norge under folie, over hele skjermen. Banene som er spilt, er skrapt frem så gresset vises. Dra, slipp i fart, knip og
 * trykk. Kartet tegnes rett på et lerret og går utenom React, så det følger fingeren uten forsinkelse.
 */
export function NorwayMap({ played, animate, selected, onSelect, control }: { played: readonly Played[]; /** Skrapes frem mens man ser på. */ animate: ReadonlySet<string>; selected: string | null; onSelect: (id: string | null) => void; control: Ref<MapControl> }) {
  const s = useT().live.courseMap;
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<Chart | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    const m = new Chart(canvas.current!, (id) => select.current(id));
    map.current = m;
    return () => m.dispose();
  }, []);
  useEffect(() => map.current?.set(played, animate, selected), [played, animate, selected]);
  useImperativeHandle(control, () => ({ show: (courses) => map.current?.show(courses) }), []);

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={s.map}
      tabIndex={0}
      className="absolute inset-0 h-full w-full cursor-grab touch-none outline-none select-none active:cursor-grabbing"
      style={{ scrollMarginTop: "var(--top)", scrollMarginBottom: "env(safe-area-inset-bottom)" }}
      onPointerDown={(e) => map.current?.down(e)}
      onPointerMove={(e) => map.current?.move(e)}
      onPointerUp={(e) => map.current?.up(e)}
      onPointerCancel={(e) => map.current?.up(e)}
      onKeyDown={(e) => map.current?.key(e)}
    />
  );
}

/** Selve kartet: utsnittet, fingrene og tegningen. */
class Chart {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly norway = new Path2D(NORWAY_PATH);
  private readonly color: Record<"foil" | "foilDark" | "line" | "grass" | "grassDark" | "ink" | "white" | "signal" | "deep", string>;
  private readonly font: string;
  private readonly watch: ResizeObserver;
  private px = { w: 390, h: 844 };
  private dpr = 1;
  private size: MapSize = { width: MAP_WIDTH, height: MAP_HEIGHT, aspect: 2 };
  private view: View;
  private placed = false;
  private ids: ReadonlySet<string> = new Set();
  /** Når skrapingen av banen begynte. */
  private started = new Map<string, number>();
  private selected: string | null = null;
  private groups = { key: "", list: [] as Marker[] };
  private frame = 0;
  private glide: { from: View; to: View; t0: number } | null = null;
  private speed = { x: 0, y: 0 };
  private last = 0;
  private fingers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private trail: { x: number; y: number; t: number }[] = [];
  private emptyTap = { t: -1e4, x: 0, y: 0 };

  constructor(private readonly el: HTMLCanvasElement, private readonly onSelect: (id: string | null) => void) {
    this.ctx = el.getContext("2d")!;
    const css = getComputedStyle(el);
    const v = (name: string) => css.getPropertyValue(name).trim();
    this.color = { foil: v("--ck-foil-light"), foilDark: v("--ck-foil-dark"), line: v("--ck-foil-line"), grass: v("--ck-grass-light"), grassDark: v("--ck-grass-dark"), ink: v("--ck-map-ink"), white: v("--ck-white"), signal: v("--sg-signal"), deep: v("--sg-green-deep") };
    this.font = css.fontFamily;
    this.view = wholeMap(this.size);
    this.watch = new ResizeObserver(() => this.fit());
    this.watch.observe(el);
    this.fit();
    el.addEventListener("wheel", this.wheel, { passive: false });
    void document.fonts?.ready.then(() => this.draw());
  }
  dispose() {
    cancelAnimationFrame(this.frame);
    this.watch.disconnect();
    this.el.removeEventListener("wheel", this.wheel);
  }

  private fit() {
    const [w, h] = [this.el.clientWidth, this.el.clientHeight];
    if (!w || !h) return;
    this.px = { w, h };
    this.dpr = Math.min(devicePixelRatio || 1, MAX_DPR);
    this.el.width = Math.round(w * this.dpr);
    this.el.height = Math.round(h * this.dpr);
    this.size = { ...this.size, aspect: h / w };
    this.view = this.placed ? clampView(this.view, this.size) : wholeMap(this.size);
    this.placed = true;
    this.paint(performance.now());
  }

  set(played: readonly Played[], animate: ReadonlySet<string>, selected: string | null) {
    this.ids = new Set(played.map((p) => p.id));
    for (const id of animate) if (this.ids.has(id) && !this.started.has(id)) this.started.set(id, still() ? -1e6 : performance.now() + 250);
    for (const id of [...this.started.keys()]) if (!this.ids.has(id)) this.started.delete(id);
    if (selected !== this.selected) {
      this.selected = selected;
      this.groups.key = "";
    }
    this.draw();
  }
  show(courses: readonly NorwayCourse[]) {
    this.go(viewOf(courses, this.size, this.cover()));
  }

  /** Så mye av høyden feltene oppå kartet dekker, med plassen klokka og bunnlinja tar. */
  private cover() {
    const css = getComputedStyle(this.el);
    return { top: (140 + parseFloat(css.scrollMarginTop)) / this.px.h, bottom: (175 + parseFloat(css.scrollMarginBottom)) / this.px.h };
  }

  /* --- bevegelse */
  private go(to: View) {
    this.speed = { x: 0, y: 0 };
    if (still()) {
      this.view = to;
      this.glide = null;
    } else this.glide = { from: this.view, to, t0: performance.now() };
    this.draw();
  }
  private get km() {
    return this.view.w / this.px.w;
  }
  private at(e: { clientX: number; clientY: number }) {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  private zoom(factor: number, p: { x: number; y: number }) {
    return zoomAt(this.view, factor, this.view.x + p.x * this.km, this.view.y + p.y * this.km, this.size);
  }
  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    this.glide = null;
    this.view = this.zoom(Math.exp(-e.deltaY / (e.ctrlKey ? 90 : 320)), this.at(e));
    this.draw();
  };
  key(e: KeyboardEvent) {
    const middle = { x: this.px.w / 2, y: this.px.h / 2 };
    const step = this.view.w * 0.25;
    const v = this.view;
    const to: Record<string, () => View> = {
      "+": () => this.zoom(1.7, middle),
      "-": () => this.zoom(1 / 1.7, middle),
      ArrowLeft: () => clampView({ ...v, x: v.x - step }, this.size),
      ArrowRight: () => clampView({ ...v, x: v.x + step }, this.size),
      ArrowUp: () => clampView({ ...v, y: v.y - step }, this.size),
      ArrowDown: () => clampView({ ...v, y: v.y + step }, this.size),
    };
    const next = to[e.key];
    if (!next) return;
    e.preventDefault();
    this.go(next());
  }
  down(e: PointerEvent) {
    this.glide = null;
    this.speed = { x: 0, y: 0 };
    if (this.fingers.size === 0) this.moved = 0;
    const p = this.at(e);
    this.fingers.set(e.pointerId, p);
    this.trail = [{ ...p, t: e.timeStamp }];
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  move(e: PointerEvent) {
    const before = this.fingers.get(e.pointerId);
    if (!before) return;
    const now = this.at(e);
    const other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
    this.fingers.set(e.pointerId, now);
    this.moved += Math.hypot(now.x - before.x, now.y - before.y);
    if (this.moved < DRAG_PX && !other) return;
    const km = this.km;
    if (other) {
      // Punktet midt mellom fingrene følger med, så man kan dra og knipe samtidig.
      const factor = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
      const v = { ...this.view, x: this.view.x - ((now.x - before.x) / 2) * km, y: this.view.y - ((now.y - before.y) / 2) * km };
      this.view = zoomAt(v, factor, v.x + ((now.x + other.x) / 2) * km, v.y + ((now.y + other.y) / 2) * km, this.size);
      this.trail = [];
    } else {
      this.view = clampView({ ...this.view, x: this.view.x - (now.x - before.x) * km, y: this.view.y - (now.y - before.y) * km }, this.size);
      this.trail.push({ ...now, t: e.timeStamp });
      while (this.trail.length > 2 && e.timeStamp - this.trail[0]!.t > 90) this.trail.shift();
    }
    this.draw();
  }
  up(e: PointerEvent) {
    if (!this.fingers.delete(e.pointerId)) return;
    if (this.fingers.size > 0) return void (this.trail = []);
    if (e.type !== "pointerup") return;
    if (this.moved >= DRAG_PX) {
      // Slippes kartet i fart, glir det videre.
      const [a, b] = [this.trail[0], this.trail[this.trail.length - 1]];
      const dt = a && b ? (b.t - a.t) / 1000 : 0;
      if (a && b && dt > 0.01 && e.timeStamp - b.t < 60 && !still()) {
        this.speed = { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
        this.last = 0;
        this.draw();
      }
      return;
    }
    this.tap(this.at(e), e.timeStamp);
  }
  private tap(p: { x: number; y: number }, t: number) {
    const [x, y] = [this.view.x + p.x * this.km, this.view.y + p.y * this.km];
    const hit = courseAt(this.markers(), x, y, TAP_PX * this.km);
    if (!hit) {
      // To trykk der det ikke er noe, går nærmere.
      if (t - this.emptyTap.t < 320 && Math.hypot(p.x - this.emptyTap.x, p.y - this.emptyTap.y) < 40) this.go(this.zoom(2.4, p));
      this.emptyTap = { t, ...p };
      return this.onSelect(null);
    }
    if (hit.courses.length > 1) {
      this.onSelect(null);
      const to = viewOf(hit.courses, this.size, this.cover());
      // Alltid et tydelig steg nærmere.
      return this.go(to.w < this.view.w * 0.7 ? to : this.zoom(2.4, p));
    }
    this.onSelect(hit.courses[0]!.id);
    // Blir banen liggende bak feltene øverst eller nederst, flyttes den frem.
    if (p.y > this.px.h * 0.68 || p.y < 150 + parseFloat(getComputedStyle(this.el).scrollMarginTop)) this.go(clampView({ ...this.view, y: hit.y - this.px.h * 0.45 * this.km }, this.size));
  }

  /* --- tegning */
  private markers(): Marker[] {
    // Grupperes på nytt bare for hvert halve steg i zoomen, så merkene ligger i ro mens man kniper.
    const step = Math.round(Math.log2(this.view.w) * 3) / 3;
    const key = `${step}|${this.selected}`;
    if (this.groups.key !== key) {
      const radius = this.view.w < MIN_WIDTH_KM * 1.3 ? 0 : (2 ** step / this.px.w) * GROUP_PX;
      const alone = NORWAY_COURSES.filter((c) => c.id === this.selected);
      this.groups = { key, list: [...groupCourses(NORWAY_COURSES.filter((c) => c.id !== this.selected), radius), ...alone.map((c) => ({ id: c.id, x: c.x, y: c.y, courses: [c] }))] };
    }
    return this.groups.list;
  }
  private draw() {
    this.frame ||= requestAnimationFrame((t) => {
      this.frame = 0;
      if (this.tick(t)) this.draw();
      this.paint(t);
    });
  }
  /** Flytter kartet når det glir. Sant så lenge noe beveger seg. */
  private tick(t: number): boolean {
    let busy = [...this.started.values()].some((s) => t < s + SCRATCH_MS + 50);
    if (this.glide) {
      const { from, to, t0 } = this.glide;
      const k = Math.min(1, Math.max(0, t - t0) / MOVE_MS);
      const e = 1 - (1 - k) ** 3;
      // Bredden går i prosent, så farten føles lik nær og langt unna.
      const w = from.w * (to.w / from.w) ** e;
      const m = Math.abs(from.w - to.w) < 0.01 ? e : (from.w - w) / (from.w - to.w);
      this.view = { x: from.x + (to.x - from.x) * m, y: from.y + (to.y - from.y) * m, w };
      if (k < 1) busy = true;
      else this.glide = null;
    }
    if (this.speed.x || this.speed.y) {
      const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 1 / 60;
      this.last = t;
      this.view = clampView({ ...this.view, x: this.view.x - this.speed.x * dt * this.km, y: this.view.y - this.speed.y * dt * this.km }, this.size);
      const slow = Math.exp(-dt * 4.2);
      this.speed = { x: this.speed.x * slow, y: this.speed.y * slow };
      if (Math.hypot(this.speed.x, this.speed.y) < 12) this.speed = { x: 0, y: 0 };
      else busy = true;
    }
    return busy;
  }

  private paint(t: number) {
    const { ctx: c, view: v, color, px } = this;
    const km = this.km;
    const k = this.dpr / km;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.el.width, this.el.height);
    // I kilometer: landet, og gresset under det som er skrapt.
    c.setTransform(k, 0, 0, k, -v.x * k, -v.y * k);
    const foil = c.createLinearGradient(0, 0, MAP_WIDTH, MAP_WIDTH * 0.75);
    for (let i = 0; i <= 8; i++) foil.addColorStop(i / 8, i % 2 ? color.foil : color.foilDark);
    c.fillStyle = foil;
    c.fill(this.norway);
    const r = scratchRadius(km);
    const seen = (m: { x: number; y: number }, pad: number) => m.x > v.x - pad && m.x < v.x + v.w + pad && m.y > v.y - pad && m.y < v.y + v.w * this.size.aspect + pad;
    const scratched = NORWAY_COURSES.filter((n) => this.ids.has(n.id) && seen(n, r * 2));
    if (scratched.length) {
      c.save();
      c.clip(this.norway);
      c.lineCap = c.lineJoin = "round";
      for (const n of scratched) {
        const from = this.started.get(n.id);
        const done = from === undefined ? 1 : Math.min(1, Math.max(0, (t - from) / SCRATCH_MS));
        const line = part(scratchStrokes(n, r), done);
        if (line.length < 2) continue;
        for (const [stroke, width] of [[color.grassDark, 0.5], [color.grass, 0.26]] as const) {
          c.beginPath();
          line.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
          c.strokeStyle = stroke;
          c.lineWidth = r * width;
          c.stroke();
        }
      }
      c.restore();
    }
    c.strokeStyle = color.line;
    c.lineWidth = km * 0.8;
    c.stroke(this.norway);

    // I piksler: merkene og navnene, like store uansett zoom.
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.textBaseline = "middle";
    const spots = this.markers().filter((m) => seen(m, 40 * km)).map((m) => ({ m, x: (m.x - v.x) / km, y: (m.y - v.y) / km, one: m.courses.length === 1 ? m.courses[0]! : null }));
    // Den valgte ligger øverst.
    for (const spot of spots.sort((a, b) => Number(a.one?.id === this.selected) - Number(b.one?.id === this.selected))) {
      const { m, x, y, one } = spot;
      if (one) this.pin(x, y, this.ids.has(one.id), one.id === this.selected, t - (this.started.get(one.id) ?? -1e9));
      else this.bubble(x, y, m);
    }
    if (px.w === 0) return;
    const named = spots.flatMap((q) => (q.one && (v.w < NAMES_KM || q.one.id === this.selected) ? [{ ...q, one: q.one }] : []));
    const rank = (n: NorwayCourse) => (n.id === this.selected ? 0 : this.ids.has(n.id) ? 1 : 2);
    const place = new Map(named.map((q) => [q.one.id, q]));
    c.textAlign = "center";
    c.lineJoin = "round";
    const type = (n: NorwayCourse) => (c.font = `600 ${n.id === this.selected ? 15 : 12.5}px ${this.font}`);
    const below = (n: NorwayCourse) => place.get(n.id)!.y + (n.id === this.selected ? 36 : 27);
    const names = placeNames(
      named.map((q) => q.one).sort((a, b) => rank(a) - rank(b)),
      (n) => {
        type(n);
        const w = c.measureText(n.name).width + 8;
        return { x: place.get(n.id)!.x - w / 2, y: below(n) - 9, w, h: 18 };
      },
      spots.map((q) => ({ x: q.x - PIN_PX, y: q.y - PIN_PX, w: PIN_PX * 2, h: PIN_PX * 2 - 2 })),
    );
    for (const n of names) {
      type(n);
      const p = place.get(n.id)!;
      c.lineWidth = 4;
      c.strokeStyle = color.ink;
      c.strokeText(n.name, p.x, below(n));
      c.fillStyle = color.white;
      c.fillText(n.name, p.x, below(n));
    }
  }

  private disc(x: number, y: number, r: number, fill: string, ring: string, width: number) {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = ring;
    c.lineWidth = width;
    c.stroke();
  }
  /** Én bane: mørk til den er spilt, så grønn. `age` er tiden siden skrapingen begynte. */
  private pin(x: number, y: number, on: boolean, big: boolean, age: number) {
    const { ctx: c, color } = this;
    const lit = on && age > SCRATCH_MS * 0.8;
    // Et lite hopp når banen er skrapt frem.
    const hop = lit && age < SCRATCH_MS + 40 ? 1.16 : 1;
    const r = (big ? 21 : PIN_PX - 1) * hop;
    if (big) this.disc(x, y, r + 5, "transparent", color.white, 3);
    this.disc(x, y, r, lit ? color.signal : color.ink, color.white, 2);
    const h = r * 1.05;
    const [fx, fy] = [x - h * 0.24, y + h * 0.52];
    c.strokeStyle = c.fillStyle = lit ? color.deep : color.white;
    c.lineWidth = r * 0.13;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(fx, fy);
    c.lineTo(fx, fy - h);
    c.stroke();
    c.beginPath();
    c.moveTo(fx, fy - h);
    c.lineTo(fx + h * 0.68, fy - h * 0.74);
    c.lineTo(fx, fy - h * 0.48);
    c.closePath();
    c.fill();
  }
  /** Flere baner: antallet, og en grønn bue for hvor mange av dem som er skrapt. */
  private bubble(x: number, y: number, m: Marker) {
    const { ctx: c, color } = this;
    const n = m.courses.length;
    const r = Math.min(23, 16 + Math.sqrt(n) * 1.3);
    this.disc(x, y, r, color.ink, color.white, 2);
    const done = m.courses.filter((q) => this.ids.has(q.id)).length / n;
    if (done) {
      c.beginPath();
      c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + done * Math.PI * 2);
      c.strokeStyle = color.signal;
      c.lineWidth = 4;
      c.stroke();
    }
    c.font = `700 15px ${this.font}`;
    c.textAlign = "center";
    c.fillStyle = color.white;
    c.fillText(String(n), x, y + 1);
  }
}

/** Den første delen av streken, 0–1. */
function part(line: { x: number; y: number }[], share: number) {
  if (share >= 1) return line;
  const at = share * (line.length - 1);
  const i = Math.floor(at);
  const [a, b] = [line[i]!, line[i + 1]!];
  return [...line.slice(0, i + 1), { x: a.x + (b.x - a.x) * (at - i), y: a.y + (b.y - a.y) * (at - i) }];
}
