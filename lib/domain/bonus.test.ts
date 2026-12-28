import { describe, expect, it } from "vitest";
import { golfTest } from "@/config/clubs/golfTest";
import { nb } from "@/lib/i18n/nb";
import { blockedFor, parseCoupon, checkInCode, checkInLink, daysLeft, featured, finishedIds, homeBonuses, allBonuses, bonusHash, kindFromHash, nextPrize, parseBonus, parseCheckIn, parseCheckInScreen, parseQuiz, parseQuizResult, progress, readCheckIn, stepAction, stepsLeft, totalProgress, type BonusStep } from "./bonus";

const maal = (o: object = {}) => ({ id: "m1", navn: "Simulator 2 ganger", beskrivelse: "", type: "simulator", antall: 2, telles: "ganger", quiz: null, premie: null, gjort: 1, status: "i_gang", ...o });
const pakke = (o: object = {}) => ({ id: "p1", type: "maaned", navn: "Januar", beskrivelse: "", merke: "", fra: "2027-01-01", til: "2027-01-31", delkrav: 1, delpremie: "1 bøtte", hovedpremie: "1 time simulator", maal: [maal(), maal({ id: "m2", type: "innsjekk", status: "fullfort", gjort: 2 })], ...o });
const svar = (o: object = {}) => ({ ok: true, aktiv: true, medlem: true, med: true, merker: [], premier: [], pakker: [pakke()], ...o });
const bonus = (o: object = {}) => parseBonus(svar(o))!;

describe("svaret fra serveren", () => {
  it("er null når klubben ikke har det, og tåler rusk", () => {
    expect(parseBonus({ ok: true, aktiv: false })).toBeNull();
    expect(parseBonus(null)).toBeNull();
    expect(parseBonus({ aktiv: true })).toEqual({ member: false, joined: false, packages: [], badges: [], prizes: [], blocked: [], rounds: null });
    expect(bonus({ pakker: [null, pakke({ type: "ukjent" }), pakke({ maal: [maal({ type: "romferd" })] })] }).packages).toEqual([]);
  });
  it("viser aldri mer enn det som trengs", () => expect(bonus({ pakker: [pakke({ maal: [maal({ gjort: 9 })] })] }).packages[0]!.steps[0]!.done).toBe(2));
  it("premier: klar, brukt, utløpt og trukket tilbake", () => {
    const p = (o: object) => ({ id: "x", navn: "Bøtte", type: "baller", antall: 1, rest: 1, utloper: "2027-02-01T10:00:00+00:00", brukt: null, ukedager: [1, 2], fra_kl: "08:00:00", til_kl: null, kode: "1234", status: "tilgjengelig", ...o });
    const [a, b, c, d] = bonus({ premier: [p({}), p({ status: "brukt", brukt: "2027-01-20T10:00:00+00:00", kode: null }), p({ status: "utlopt" }), p({ status: "sperret" })] }).prizes;
    expect([a!.status, b!.status, c!.status, d!.status]).toEqual(["ready", "used", "expired", "expired"]);
    expect([a!.from, a!.until, a!.code, a!.weekdays, b!.code, d!.revoked]).toEqual(["08:00", null, "1234", [1, 2], null, true]);
  });
});

describe("det som vises", () => {
  const b = bonus();
  it("framgang og neste premie", () => {
    expect(progress(b.packages[0]!)).toEqual({ done: 1, total: 2 });
    expect(nextPrize(b.packages[0]!)).toBe("1 time simulator");
    expect(nextPrize(bonus({ pakker: [pakke({ delkrav: 2 })] }).packages[0]!)).toBe("1 bøtte");
    expect(nextPrize(bonus({ pakker: [pakke({ delkrav: null, delpremie: null, hovedpremie: null, maal: [maal({ premie: "Caps" })] })] }).packages[0]!)).toBe("Caps");
  });
  it("hvor mye som gjenstår, til samme premie som vises", () => {
    expect(stepsLeft(b.packages[0]!)).toBe(1);
    expect(stepsLeft(bonus({ pakker: [pakke({ delkrav: 1, maal: [maal(), maal({ id: "m2" }), maal({ id: "m3" })] })] }).packages[0]!)).toBe(1);
    expect(stepsLeft(bonus({ pakker: [pakke({ maal: [maal({ status: "fullfort", gjort: 2 })] })] }).packages[0]!)).toBe(0);
  });
  it("forsiden: start, måned og sesong i den rekkefølgen, og den som ikke er ferdig først", () => {
    const ferdig = [maal({ status: "fullfort", gjort: 2 })];
    const b = bonus({ pakker: [pakke({ id: "s", type: "sesong" }), pakke({ id: "m1", maal: ferdig }), pakke({ id: "m2" }), pakke({ id: "o", type: "start", maal: ferdig })] });
    expect(homeBonuses(b).map((p) => p.id)).toEqual(["o", "m2", "s"]);
  });
  it("en premie som er delt ut, loves ikke lenger", () => {
    const p = (o: object) => bonus({ pakker: [pakke(o)] }).packages[0]!;
    expect(nextPrize(p({ hovedpremie_tom: true }))).toBe("");
    expect(nextPrize(p({ delkrav: 2, delpremie_tom: true }))).toBe("");
    const trinn = p({ delkrav: null, delpremie: null, hovedpremie: null, maal: [maal({ premie: "Kaffe", premie_tom: true }), maal({ id: "m2", premie: "Caps" })] });
    expect([trinn.steps[0]!.gone, nextPrize(trinn)]).toEqual([true, "Caps"]);
    expect(b.packages[0]!.gone).toBe(false);
  });
  it("sperrede dager vises bare når de gjelder noe man har igjen", () => {
    const s = (o: object) => {
      const x = bonus({ sperret: [{ fra: "2027-01-04", til: "2027-01-06", grunn: "Banearbeid", typer: null, ...o }] });
      return blockedFor(x.packages[0]!, x).length;
    };
    expect([s({}), s({ typer: ["simulator"] }), s({ typer: ["golfbil"] }), s({ typer: ["innsjekk"] }), s({ fra: "2027-02-01", til: "2027-02-02" }), s({ fra: "tull" })]).toEqual([1, 1, 0, 0, 0, 0]);
  });
  it("dager igjen regnes i norsk tid", () => {
    const p = b.packages[0]!;
    expect(daysLeft(p, Date.parse("2027-01-31T22:59:00Z"))).toBe(0);
    expect(daysLeft(p, Date.parse("2027-01-30T22:59:00Z"))).toBe(1);
    // 00:30 i Norge er fortsatt dagen før i UTC.
    expect(daysLeft(p, Date.parse("2027-01-30T23:30:00Z"))).toBe(0);
    expect(daysLeft({ ...p, to: null }, 0)).toBeNull();
    expect(daysLeft({ ...p, to: "2027-04-01" }, Date.parse("2027-03-01T12:00:00Z"))).toBe(31);
  });
  it("forsiden viser velkomst først, så måned og sesong, og hopper over det som er ferdig", () => {
    const ferdig = [maal({ status: "fullfort" })];
    const alle = (start: object) => bonus({ pakker: [pakke({ id: "s", type: "sesong" }), pakke({ id: "m" }), pakke({ id: "v", type: "start", til: null, ...start })] });
    expect(featured(alle({}))!.id).toBe("v");
    expect(featured(alle({ maal: ferdig }))!.id).toBe("m");
    expect(allBonuses(alle({})).map((p) => p.kind)).toEqual(["start", "month", "season"]);
    expect(featured(bonus({ pakker: [] }))).toBeNull();
  });
  it("oversikten viser alle, også to av samme slag, med kampanjen mellom måned og sesong", () => {
    const b = bonus({ pakker: [pakke({ id: "s", type: "sesong" }), pakke({ id: "k", type: "kampanje" }), pakke({ id: "m1" }), pakke({ id: "m2" }), pakke({ id: "rar", type: "ukjent" })] });
    expect(allBonuses(b).map((p) => p.id)).toEqual(["m1", "m2", "k", "s"]);
    expect(totalProgress(b)).toEqual({ done: 4, total: 8 });
  });
  it("kortet på forsiden åpner sin egen bonus", () => {
    for (const k of ["start", "month", "campaign", "season"] as const) expect(kindFromHash(bonusHash(k))).toBe(k);
    for (const h of ["", "#vis=rar", "#sjekkinn=0123456789abcdef0123"]) expect(kindFromHash(h)).toBeNull();
  });
  it("animasjonen: bare det som er fullført, og premier som er klare", () => expect(finishedIds(bonus({ premier: [{ id: "a", status: "tilgjengelig" }, { id: "b", status: "brukt" }] }))).toEqual(["m2", "a"]));
});

describe("knappen på aktiviteten", () => {
  const step = (o: Partial<BonusStep>): BonusStep => ({ id: "m", name: "", text: "", type: "simulator", need: 1, done: 0, status: "idle", quiz: null, prize: "", gone: false, ...o });
  it("fører til riktig side", () => {
    const href = (type: BonusStep["type"]) => stepAction(step({ type }), golfTest);
    expect(href("baller")).toEqual({ go: "link", href: "/golf-test/baller" });
    expect(href("golfbil")).toEqual({ go: "link", href: "/golf-test/book/golfbil" });
    expect(href("butikk")).toEqual({ go: "link", href: "/golf-test/butikk" });
    expect(href("innsjekk")).toEqual({ go: "scan" });
    expect(stepAction(step({ type: "quiz", quiz: "q" }), golfTest)).toEqual({ go: "quiz", quiz: "q" });
    expect(href("quiz")).toBeNull();
    expect(href("runde")).toBeNull();
  });
  it("er borte når det er ferdig, eller det siste som trengs, venter", () => {
    expect(stepAction(step({ status: "done", done: 1 }), golfTest)).toBeNull();
    expect(stepAction(step({ status: "waiting" }), golfTest)).toBeNull();
    expect(stepAction(step({ status: "waiting", need: 2 }), golfTest)).not.toBeNull();
  });
  it("runder krever et eget ja først", () => {
    const r = bonus({ runder: { versjon: 1, samtykke: false, liste: [{ id: "r", dag: "2027-05-01", time: 6, hull: 9, bane: null }, { dag: "tull" }] } }).rounds!;
    expect(r).toEqual({ version: 1, consent: false, list: [{ id: "r", day: "2027-05-01", hour: 6, holes: 9, course: "" }] });
    const runde = step({ type: "runde" });
    expect([stepAction(runde, golfTest, r), stepAction(runde, golfTest, { ...r, consent: true }), stepAction(runde, golfTest)]).toEqual([{ go: "consent" }, null, null]);
    expect([bonus().rounds, bonus({ runder: null }).rounds]).toEqual([null, null]);
  });
  it("samtykketeksten er ordrett den som er avtalt. Endres den, må versjonen i databasen opp", () => {
    const c = nb.live.bonus.rounds.consent;
    expect([c.title, c.text, c.yes, c.no]).toEqual([
      "Vil du være med på utfordringer?",
      "Når du starter en runde, bruker vi posisjonen din til å se hvilke hull du har spilt. Ruten blir på telefonen din. Vi lagrer bane, dato, omtrentlig starttid og antall hull. Klubben ser bare hvor mange som har fullført, ikke hvem. Du kan slå det av når som helst.",
      "Bli med",
      "Ikke nå",
    ]);
  });
  it("finnes ikke når klubben ikke har tjenesten", () => expect(stepAction(step({}), { ...golfTest, features: { ...golfTest.features, modules: { ...golfTest.features.modules, simulator: false } } })).toBeNull());
});

describe("innsjekk", () => {
  const code = "0123456789abcdef0123";
  const link = checkInLink("https://www.clubkey.no", "golf-test", code);
  it("koden ligger etter #, og bare klubbens egen kode godtas", () => {
    expect(new URL(link).pathname + new URL(link).search).not.toContain(code);
    expect(checkInCode(new URL(link).hash)).toBe(code);
    expect(readCheckIn(link, "golf-test")).toEqual({ code });
    expect(readCheckIn(link, "haugaland-test")).toBe("other");
    for (const bad of ["hei", "https://evil.no", link.slice(0, -1), "https://www.clubkey.no/golf-test/bonus"]) expect(readCheckIn(bad, "golf-test")).toBeNull();
  });
  it("svarene", () => {
    expect([{ ok: true, ny: true }, { ok: true, ny: false }, { feil: "gammel" }, { feil: "ikke_med" }, { feil: "vent" }, { ok: true, aktiv: false }, null].map(parseCheckIn)).toEqual(["new", "already", "old", "notJoined", "wait", null, null]);
  });
  it("skjermen", () => {
    expect(parseCheckInScreen({ ok: true, klubb: "Golf Test", slug: "golf-test", kode: code, sekunder: 12 })).toEqual({ club: "Golf Test", slug: "golf-test", code, seconds: 12 });
    expect(parseCheckInScreen({ ok: true, kode: "x" })).toBeNull();
  });
});

it("quizen: fasiten er aldri med i spørsmålene", () => {
  expect(parseQuiz({ ok: true, navn: "Q", krav: 1, sporsmal: [{ tekst: "A?", svar: ["1", "2"], riktig: 1 }] })).toEqual({ name: "Q", need: 1, questions: [{ text: "A?", answers: ["1", "2"] }] });
  expect(parseQuiz({ ok: false, feil: "ugyldig" })).toBeNull();
  expect(parseQuizResult({ ok: true, riktige: 1, krav: 2, bestatt: false, fasit: null })).toEqual({ passed: false, right: 1, need: 2, key: [] });
  expect(parseQuizResult({ ok: false, feil: "vent" })).toBe("wait");
});

it("medlemmene ser aldri ordet «mål»: det er en bonus, ikke noe man må", () => {
  // Samtykket har en tekst som er avtalt ordrett, og er det eneste unntaket.
  const text = JSON.stringify([nb.live.bonus, nb.checkIn]).replace(nb.live.bonus.rounds.consent.title, "");
  expect(text).not.toMatch(/(^|[^a-zæøå])mål/i);
  expect(text).not.toMatch(/oppdrag|utfordring|\bmå du\b|du må/i);
});

describe("kupong", () => {
  const code = `ck1:${"a".repeat(32)}:${"0".repeat(20)}`;
  it("koden som gjelder nå, eller hvorfor den ikke kan brukes", () => {
    expect(parseCoupon({ ok: true, status: "tilgjengelig", kode: code, sekunder: 12 })).toEqual({ code, seconds: 12 });
    expect(["brukt", "utlopt", "ikke_naa", "sperret"].map((status) => parseCoupon({ ok: true, status }))).toEqual(["used", "expired", "later", "gone"]);
    expect(parseCoupon({ ok: false, feil: "ugyldig" })).toBe("gone");
    expect([null, {}, { ok: true, status: "tilgjengelig", kode: "https://x" }].map(parseCoupon)).toEqual([null, null, null]);
  });
});
