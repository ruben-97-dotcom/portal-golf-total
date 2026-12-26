import { expect, it } from "vitest";
import { hasTraining, NO_TRAINING, parseTraining, shapePath } from "./training";

it("tolker øvelser, fokus og svingvideo, og slipper aldri inn annet enn nettadresser som video", () => {
  const t = parseTraining({
    ok: true,
    fokus: [{ pro: "Henrik", tekst: "Rolig" }],
    ovelser: [{ id: "o", elev: "e", pro: "Henrik", tittel: "Tempo", mengde: "3 x 10", url: "https://x/v.mp4", trent: 2, i_dag: true }, { id: "p", url: "javascript:alert(1)" }],
    svinger: [{ id: "s", url: null, tidspunkt: 1.5, tid: "2026-12-23T10:00:00Z", tegning: [{ f: "strek", c: 9, p: [[0, 0], [1, 1]] }, { f: "ukjent", p: [[0, 0], [1, 1]] }, { f: "pil", c: 1, p: [[0, 5], [1, 1]] }] }],
  });
  expect(t.exercises[0]).toMatchObject({ studentId: "e", title: "Tempo", video: "https://x/v.mp4", timesTrained: 2, doneToday: true });
  expect(t.exercises[1]?.video).toBeNull();
  expect(t.swings[0]?.shapes).toEqual([{ kind: "strek", color: 0, points: [[0, 0], [1, 1]] }]);
  expect(hasTraining(t)).toBe(true);
});

it("viser notatet til eleven, og tar aldri med noe internt om det skulle stå i svaret", () => {
  const t = parseTraining({ notater: [{ id: "n", pro: "Gavin", tekst: "Bra time", tid: "2026-12-26T10:00:00Z", internt: "Hemmelig" }], interne: [{ tekst: "Hemmelig" }] });
  expect(t.notes).toEqual([{ id: "n", pro: "Gavin", text: "Bra time", date: Date.UTC(2026, 11, 26, 10) }]);
  expect(hasTraining(t)).toBe(true);
  expect(JSON.stringify(t)).not.toContain("Hemmelig");
});

it("tåler tomt og rart svar", () => {
  expect(parseTraining(null)).toEqual(NO_TRAINING);
  expect(hasTraining(parseTraining({ ovelser: "x" }))).toBe(false);
});

it("figurene følger størrelsen på bildet", () => {
  expect(shapePath({ kind: "sirkel", color: 0, points: [[0.2, 0.2], [0.6, 0.4]] }, 100, 200)).toEqual({ ellipse: { cx: 40, cy: 60, rx: 20, ry: 20 } });
  expect(shapePath({ kind: "strek", color: 0, points: [[0, 0], [0.5, 0.5], [1, 1]] }, 10, 20)).toEqual({ d: "M0 0L10 20" });
  const arrow = shapePath({ kind: "pil", color: 0, points: [[0, 0], [1, 0]] }, 10, 10);
  expect("d" in arrow && arrow.d.match(/M/g)?.length).toBe(3);
});

it("bevegelsen og antall gode kommer fra proen, med fornuftige grenser", () => {
  const of = (o: object) => parseTraining({ ovelser: [{ id: "o", ...o }] }).exercises[0]!;
  expect(of({ bevegelse: "tempo", gode: 10 })).toMatchObject({ movement: "tempo", goal: 10 });
  expect(of({ bevegelse: "salto", gode: 99 })).toMatchObject({ movement: null, goal: 30 });
  expect([of({}).goal, of({ gode: -3 }).goal, of({ gode: "x" }).goal]).toEqual([5, 5, 5]);
});
