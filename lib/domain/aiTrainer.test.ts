import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { analysisBody, AnalysisFailed, cropOf, faceOf, findSwings, forShot, mainSwing, NO_ANSWERS, parseAiInfo, parseAnalysis, phasesFor, phaseTime, QUESTIONS, scanStep, see, SHOTS, showsAiTrainer, tempoOf, type Clip, type Seen } from "./aiTrainer";
import type { Landmark } from "./coach";

const box = { x0: 0.4, y0: 0.2, x1: 0.6, y1: 0.9 };
/** Hendene i en full sving: i ro til 1 s, opp til 1,9 s, treff 2,2 s, ferdig 2,8 s. */
function swing(at: number, size = 1, step = 1 / 30, until = 4): Seen[] {
  const angle = (t: number) => {
    const ease = (x: number) => x * x * (3 - 2 * x);
    if (t < 0) return 0;
    if (t < 0.9) return -2.4 * ease(t / 0.9);
    if (t < 1.2) return -2.4 + 2.4 * ((t - 0.9) / 0.3) ** 2;
    if (t < 1.8) return 2.5 * (1 - (1 - (t - 1.2) / 0.6) ** 2);
    return 2.5;
  };
  return Array.from({ length: Math.round(until / step) }, (_, i) => {
    const a = angle(i * step - at) * size;
    return { t: i * step, hands: { x: 0.5 + 0.17 * Math.sin(a), y: 0.4 + 0.17 * Math.cos(a) }, box };
  });
}

describe("finner svingen i videoen", () => {
  it.each([1 / 30, 1 / 20, 0.1])("oppstilling, topp, treff og avslutning (steg %f)", (step) => {
    const [s, ...more] = findSwings(swing(1, 1, step), 1);
    expect(more).toEqual([]);
    const off = 0.06 + step;
    expect(Math.abs(s!.start - 1)).toBeLessThan(0.12 + step);
    expect(Math.abs(s!.top - 1.9)).toBeLessThan(off);
    expect(Math.abs(s!.hit - 2.2)).toBeLessThan(off);
    expect(Math.abs(s!.end - 2.8)).toBeLessThan(0.15 + step);
  });
  it("virker for en kort putt også, og gir forholdet mellom opp og ned", () => {
    const [s] = findSwings(swing(1, 0.25), 1);
    expect(Math.abs(s!.hit - 2.2)).toBeLessThan(0.1);
    expect(tempoOf(s!)).toBeGreaterThan(2);
    expect(tempoOf(s!)).toBeLessThan(4.2);
  });
  it("velger slaget, ikke prøvesvingen", () => {
    const practice = swing(0.5, 0.7, 1 / 30, 3);
    const [a, b] = [practice.at(-1)!.hands, swing(99)[0]!.hands];
    // Går rolig tilbake til ballen etterpå.
    const back: Seen[] = Array.from({ length: 60 }, (_, i) => ({ t: 3 + i / 30, hands: { x: a.x + ((b.x - a.x) * i) / 60, y: a.y + ((b.y - a.y) * i) / 60 }, box }));
    const list = findSwings([...practice, ...back, ...swing(0.5, 1, 1 / 30, 3).map((s) => ({ ...s, t: s.t + 5 }))], 1);
    expect(list).toHaveLength(2);
    expect(mainSwing(list)).toBe(1);
  });
  it("finner ingenting når ingen svinger", () => {
    expect(findSwings(swing(99), 1)).toEqual([]);
    expect(findSwings([], 1)).toEqual([]);
  });
  it("fasene kommer i rekkefølge, og aldri mer enn 15 bilder", () => {
    const [s] = findSwings(swing(1), 1);
    for (const shot of SHOTS)
      for (const n of [1, 2, 3]) {
        const times = phasesFor(shot, n).map((p) => phaseTime(s!, p));
        expect(times).toEqual([...times].sort((a, b) => a - b));
        expect(times.length * n).toBeLessThanOrEqual(15);
      }
  });
  it("leter ikke mer enn telefonen orker", () => {
    for (const d of [1, 6, 30]) expect(d / scanStep(d)).toBeLessThanOrEqual(300);
  });
});

describe("utsnitt og sladding", () => {
  const p: Landmark[] = Array.from({ length: 33 }, (_, i) => (i < 11 ? { x: 0.48 + (i % 3) * 0.02, y: 0.2 + (i % 2) * 0.02 } : i < 13 ? { x: i === 11 ? 0.55 : 0.45, y: 0.3 } : i < 23 ? { x: 0.5, y: 0.5 } : i < 27 ? { x: 0.5, y: 0.6 } : { x: 0.5, y: 0.9 }));
  it("sladder hele hodet", () => {
    const f = faceOf(p, 0.56);
    for (const q of p.slice(0, 11)) expect(Math.hypot((q.x - f.x) * 0.56, q.y - f.y)).toBeLessThan(f.r);
    expect(f.r).toBeGreaterThan(0.05);
  });
  it("holder seg i bildet", () => {
    const c = cropOf([see(p, 0)!], 0.56);
    expect(Math.min(c.x0, c.y0)).toBeGreaterThanOrEqual(0);
    expect(Math.max(c.x1, c.y1)).toBeLessThanOrEqual(1);
    expect(c.y0).toBeLessThan(0.1);
  });
  it("bruker ikke et bilde der kroppen ikke synes", () => {
    expect(see(p.map((q, i) => (i === 23 ? { ...q, visibility: 0.1 } : q)), 0)).toBeNull();
    expect(see(undefined, 0)).toBeNull();
  });
});

describe("personvern", () => {
  const clip: Clip = { id: "c", angle: "langs", tempo: 3, stills: [{ angle: "langs", phase: "topp", jpeg: "/9j/x", focus: {} as never }] };
  it("sender nøyaktig dette, og ikke noe mer", () => {
    const b = analysisBody("id", "jern", { ...NO_ANSWERS, text: " x " }, [clip]);
    expect(b).toEqual({ id: "id", slag: "jern", svar: { haand: "hoyre", nivaa: null, maal: [], problem: [], tekst: "x" }, maal: { tempo: 3 }, bilder: [{ vinkel: "langs", fase: "topp", data: "/9j/x" }] });
  });
  const ROOT = join(__dirname, "../..");
  const files = ["lib/aitrainer", "components/aitrainer"].flatMap((d) => readdirSync(join(ROOT, d)).map((f) => `${d}/${f}`));
  it.each(files)("%s sender ingenting selv, og lagrer verken video eller bilder", (f) => {
    expect(readFileSync(join(ROOT, f), "utf8")).not.toMatch(/MediaRecorder|getUserMedia|sessionStorage|indexedDB|XMLHttpRequest|sendBeacon|WebSocket|\bfetch\(|https?:\/\/|FormData/);
  });
  it("sender først når man har sagt ja", () => {
    const page = readFileSync(join(ROOT, "components/aitrainer/ReviewStep.tsx"), "utf8");
    expect(page).toMatch(/disabled=\{!agreed/);
    expect(files.filter((f) => /\.analyse\(/.test(readFileSync(join(ROOT, f), "utf8")))).toHaveLength(1);
  });
  it("spør aldri om helse", () => {
    expect(JSON.stringify(QUESTIONS)).not.toMatch(/smerte|skade|vondt|rygg/i);
  });
});

describe("svaret", () => {
  const tip = { tittel: "Roligere", ser: "a", gjor: "b", ovelse: "c", steg: ["1"], mengde: "10", bilde: 2, fokus: "hender", bevegelse: "tempo" };
  it("leses, og det ukjente blir borte", () => {
    const r = parseAnalysis({ ok: true, kan_vurdere: true, oppsummering: "s", bra: ["x"], tips: [tip, { ...tip, bilde: 0, fokus: "toString", bevegelse: "salto" }], sikkerhet: "?" });
    expect(r).toMatchObject({ ok: true, sure: "middels", tips: [{ still: 1, focus: "hender", movement: "tempo" }, { still: null, movement: null }] });
    expect(r.ok && r.tips[1]!.focus).toBeNull();
  });
  it("sier fra når bildene ikke var gode nok, eller noe var galt", () => {
    expect(parseAnalysis({ ok: true, kan_vurdere: false, hvorfor_ikke: "For mørkt" })).toEqual({ ok: false, why: "For mørkt" });
    for (const [raw, reason] of [[{ ok: false, feil: "ingen" }, "ingen"], [{ ok: false, feil: "tull" }, "nede"], [null, "nede"], [{ ok: true, kan_vurdere: true, tips: [] }, "nede"]] as const) {
      try {
        parseAnalysis(raw);
        expect.unreachable();
      } catch (e) {
        expect((e as AnalysisFailed).reason).toBe(reason);
      }
    }
  });
  it("svar som ikke passer slaget, følger ikke med", () => {
    expect(forShot({ ...NO_ANSWERS, goals: ["lengde", "retning"], problems: ["slice", "kort"] }, "putt")).toMatchObject({ goals: ["retning"], problems: ["kort"] });
  });
  it("kjøpet", () => {
    expect(showsAiTrainer(parseAiInfo({ ok: false }))).toBe(false);
    const i = parseAiInfo({ ok: true, apen: false, pris_ore: 4900, igjen: 2, abo: { status: "sagt_opp", pris_ore: 14900, antall: 10, til: "2027-01-01T00:00:00Z" } });
    expect(i).toMatchObject({ priceNok: 49, left: 2, sub: { active: false, ending: true, priceNok: 149 } });
    expect(showsAiTrainer(i)).toBe(true);
  });
});
