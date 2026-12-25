"use client";
import { assetUrl } from "@/lib/assetUrl";
import { bearing, distance, type Course, type CourseHole, type Point } from "@/lib/domain/course/course";
import type { PlanStep } from "@/lib/domain/course/plan";
import { groundUrl } from "@/lib/game/load";

/** Vannene på kartet, i meter fra midten av banen. */
export function Water({ course }: { course: Course }) {
  const ring = (p: readonly Point[]) => `M${p.map((q) => q.map((v) => v.toFixed(1)).join(" ")).join("L")}Z`;
  return course.head.water.map((x, i) => <path key={i} d={[x.p, ...(x.holes ?? [])].map(ring).join("")} fill="var(--ck-water)" fillRule="evenodd" />);
}

/** Bredde delt på høyde. */
const SHAPE = 1;

/** Hullet ovenfra med greenen øverst, og slagene i forslaget tegnet inn. */
export function HoleMap({ course, id, hole, tee, pin, steps, label }: { course: Course; id: string; hole: CourseHole; tee: Point; pin: Point; steps: readonly PlanStep[]; label: string }) {
  const { w, h } = course.head;
  const turn = -bearing(tee, pin);
  const flip = ([x, z]: Point): Point => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
  const pts = [...hole.line.slice(1), tee, pin, ...steps.map((s) => s.result.rest)].map(flip);
  const pad = 26;
  let [x0, x1] = [Math.min(...pts.map((p) => p[0])) - pad, Math.max(...pts.map((p) => p[0])) + pad];
  const [z0, z1] = [Math.min(...pts.map((p) => p[1])) - pad - distance(tee, pin) * 0.08, Math.max(...pts.map((p) => p[1])) + pad];
  // Samme form som rammen, så hele hullet er med og kartet fyller den.
  const need = (z1 - z0) * SHAPE - (x1 - x0);
  if (need > 0) [x0, x1] = [x0 - need / 2, x1 + need / 2];
  const u = (z1 - z0) / 100;
  const at = (p: Point) => flip(p).map((v) => v.toFixed(1)).join(",");
  return (
    <svg viewBox={`${x0} ${z0} ${x1 - x0} ${z1 - z0}`} role="img" aria-label={label} className="mx-auto block w-full max-w-[380px] flex-none rounded-[18px] bg-fallback" style={{ aspectRatio: SHAPE }} preserveAspectRatio="xMidYMid slice">
      <g transform={`rotate(${(turn * 180) / Math.PI})`}>
        <image href={assetUrl(groundUrl(id))} x={-w / 2} y={-h / 2} width={w} height={h} preserveAspectRatio="none" />
        <Water course={course} />
      </g>
      {steps.map((s, i) => {
        const line = s.result.path.map((p) => at([p.x, p.z])).join(" ");
        return (
          <g key={i}>
            <polyline points={line} fill="none" stroke="var(--ck-bg)" strokeOpacity={0.5} strokeWidth={u * 1.5} strokeLinecap="round" />
            <polyline points={line} fill="none" stroke="var(--ck-sun)" strokeWidth={u * 0.8} strokeLinecap="round" />
          </g>
        );
      })}
      {[tee, ...steps.slice(0, -1).map((s) => s.result.rest)].map((p, i) => {
        const [x, z] = flip(p);
        return (
          <g key={i}>
            <circle cx={x} cy={z} r={u * 2.9} fill="var(--ck-white)" />
            <text x={x} y={z} dy="0.36em" textAnchor="middle" fontSize={u * 3.9} fontWeight={700} fill="var(--ck-on-white)">{i + 1}</text>
          </g>
        );
      })}
      <g transform={`translate(${flip(pin).join(" ")})`}>
        <path d={`M0 0V${-u * 7}l${u * 4.4} ${u * 1.7}L0 ${-u * 3.6}`} fill="var(--stop)" stroke="var(--ck-white)" strokeWidth={u * 0.6} strokeLinejoin="round" />
      </g>
    </svg>
  );
}
