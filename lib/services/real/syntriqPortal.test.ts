import { describe, expect, it } from "vitest";
import { PortalUnavailable, type Rpc } from "./syntriqClient";
import { SyntriqPortalService } from "./syntriqPortal";

const REPLY: Record<string, unknown> = {
  public_get_golf_modul: { aktiv: true, poster: [{ id: "a", type: "ressurs", tittel: "Sim", data: { slag: "simulator", paamelding: true, apner: "08:00", stenger: "20:00", slot_min: 60 } }] },
  public_clubkey_golfbil: { enabled: true, valg: [{ hull: 18, minutter: 300, pris: 375, slots: [] }] },
  public_get_courses: [{ id: "1", title: "VTG", status: "open", date_start: "2027-05-01" }],
};

it("appen følger bryteren i admin-portalen", async () => {
  const run = async (aktiv: boolean) => {
    const rpc: Rpc = async (fn) => (fn === "public_clubkey_klubb" ? { ok: true, aktiv } : REPLY[fn]);
    const s = new SyntriqPortalService(rpc, { now: () => Date.parse("2026-12-21T12:00:00Z") }, { get: () => null, set: () => {} });
    return [(await s.times("k", "simulator")).length, (await s.carts("k", "2027-05-01")) !== null, (await s.courses("k")).length];
  };
  expect(await run(true)).toEqual([1, true, 1]);
  expect(await run(false)).toEqual([0, false, 0]);
});

it("mine bookinger: sier fra når klubben har slått av appen, og skiller det fra dårlig nett", async () => {
  const make = (aktiv: boolean) =>
    new SyntriqPortalService(async (fn) => (fn === "public_clubkey_klubb" ? { ok: true, aktiv } : { ok: false }), { now: () => 0 }, { get: () => '[{"id":"1","nokkel":"x"}]', set: () => {} });
  expect(await make(false).mine("k")).toBeNull();
  await expect(make(true).mine("k")).rejects.toThrow();
});

it("betaling: husker nøkkelen, åpner bare Stripe, og avbestiller betalte bookinger med refusjon", async () => {
  const store = new Map<string, string>();
  const sent: Record<string, unknown>[] = [];
  let url = "https://checkout.stripe.com/c/1";
  const rpc = async (fn: string) => (fn.startsWith("public_clubkey_avbestill") ? (sent.push({ fn }), { ok: true }) : null);
  const pay = async (body: object) => (sent.push(body as Record<string, unknown>), { ok: true, status: "venter", url, betaling_id: "p1", id: "b1", nokkel: "hemmelig" });
  const portal = new SyntriqPortalService(rpc, { now: () => 0 }, { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) }, pay, () => "https://www.clubkey.no");

  expect(await portal.payBalls("k", "prod", "/k/betaling")).toEqual({ id: "p1", url, embedded: null });
  await portal.pay("k", "b1", "/k/betaling");
  expect(sent[1]).toEqual({ action: "start", slug: "k", bestilling: "b1", nokkel: "hemmelig", retur: "https://www.clubkey.no/k/betaling" });

  const booking = { id: "b1", type: "tid", title: "", startsAt: 1, endsAt: 2, priceNok: 1, status: "bekreftet", code: null, payment: "betalt", canPay: false, credit: false, order: null } as const;
  await portal.cancel("k", booking);
  expect(sent[2]).toMatchObject({ action: "avbestill", bestilling: "b1", nokkel: "hemmelig" });
  await portal.cancel("k", { ...booking, payment: null });
  expect(sent[3]).toEqual({ fn: "public_clubkey_avbestill" });
  // Betalt fra lommeboka: ingen penger skal tilbake, men timen skal det.
  await portal.cancel("k", { ...booking, credit: true });
  expect(sent[4]).toEqual({ fn: "public_clubkey_avbestill_tilgode" });

  url = "https://evil.no/";
  await expect(portal.pay("k", "b1", "/k/betaling")).rejects.toThrow();
});

describe("butikken i SafeGolf", () => {
  const order = { lines: [{ id: "v1", qty: 2 }], totalNok: 50, occasion: "naa", pickupAt: null, place: "safegolf" } as const;
  const who = { name: "Test Person", phone: "40000000", email: "a@b.no" };
  const inside = { hemmelighet: "cs_test_x_secret_y", nokkel: "pk_test_1", konto: "acct_1" };
  const setup = (reply: object, canEmbed = true) => {
    const rpc: { fn: string; args: Record<string, unknown> }[] = [];
    const paid: Record<string, unknown>[] = [];
    const store = new Map<string, string>();
    const portal = new SyntriqPortalService(
      async (fn, args) => {
        rpc.push({ fn, args: args as Record<string, unknown> });
        return fn === "public_clubkey_butikk" ? { ok: true, apen: true, varer: [{ id: "v1", navn: "Pølse", pris_ore: 2500, gruppe: "mat", maks: 5, anledninger: ["runden"] }] } : { ok: true, id: "b1", nokkel: "n" };
      },
      { now: () => 0 },
      { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) },
      async (b) => (paid.push(b as Record<string, unknown>), { ok: true, status: "venter", betaling_id: "p1", id: "b1", nokkel: "n", ...reply }),
      () => "https://www.clubkey.no",
      undefined,
      () => canEmbed,
    );
    return { portal, rpc, paid };
  };

  it("viser det klubben har krysset av for SafeGolf, og alt kan bestilles nå", async () => {
    const { portal, rpc } = setup({});
    expect((await portal.shop("k", "safegolf")).items[0]!.occasions).toEqual(["naa"]);
    expect((await portal.shop("k")).items[0]!.occasions).toEqual(["runden"]);
    expect(rpc.map((r) => r.args)).toEqual([{ p_slug: "k", p_sted: "safegolf" }, { p_slug: "k" }]);
  });

  it("betalingen vises i appen, og sender ikke noe om runden eller posisjonen", async () => {
    const { portal, paid } = setup({ url: null, innebygd: inside });
    expect(await portal.payShop("k", order, who, "/k/betaling")).toEqual({ id: "p1", url: null, embedded: { clientSecret: inside.hemmelighet, publicKey: "pk_test_1", account: "acct_1" } });
    expect(Object.keys(paid[0]!).sort()).toEqual(["action", "anledning", "belop_ore", "epost", "hentes", "innebygd", "linjer", "navn", "okt", "retur", "slug", "sted", "telefon"]);
    expect(paid[0]).toMatchObject({ sted: "safegolf", innebygd: true });
  });

  it("i mobilappen og på PC brukes siden til Stripe", async () => {
    const { portal, paid } = setup({ url: "https://checkout.stripe.com/c/1" }, false);
    expect((await portal.payShop("k", order, who, "/k/betaling")).embedded).toBeNull();
    expect(paid[0]!.innebygd).toBe(false);
  });

  it("godtar bare offentlige nøkler fra serveren", async () => {
    for (const bad of [{ ...inside, nokkel: "sk_test_1" }, { ...inside, konto: "x" }, { ...inside, hemmelighet: "x" }]) await expect(setup({ url: null, innebygd: bad }).portal.payShop("k", order, who, "/k/betaling")).rejects.toThrow();
  });

  it("uten betaling i appen går bestillingen merket SafeGolf til klubben", async () => {
    const { portal, rpc } = setup({});
    await portal.orderShop("k", order, who);
    expect(rpc[0]!.args.p_sted).toBe("safegolf");
  });
});

describe("turneringer", () => {
  const club = { slug: "k", name: "Klubben", address: { city: "By" }, location: { lat: 59, lng: 5 }, syntriq: { slug: "k-portal" } };
  const row = { id: "t1", slug: "k-portal", navn: "Cup", starter: "2027-06-01T07:00:00Z", slutter: "2027-06-01T13:00:00Z", hull: 18, aapner: "2027-04-01T10:00:00Z", stenger: "2027-05-30T16:00:00Z", plasser: 72, venteliste: true, pris_ore: 45000, medlemspris_ore: 25000, maks_hcp: 36, bare_medlemmer: false, form: "Stableford", beskrivelse: null, paameldt: 3, paa_vent: 0 };
  const setup = (key?: string) => {
    const sent: { fn: string; args: Record<string, unknown> }[] = [];
    const store = new Map<string, string>();
    const rpc: Rpc = async (fn, args) => (sent.push({ fn, args: args as Record<string, unknown> }), fn === "public_golf_turneringer" ? [row] : { ok: true, id: "b1", nokkel: "n", type: "turnering", tittel: "Cup", starter: row.starter, slutter: row.slutter, belop_ore: 45000, status: "venteliste" });
    const portal = new SyntriqPortalService(rpc, { now: () => 0 }, { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) });
    portal.clubs = () => [club] as never;
    portal.memberKey = () => key;
    return { portal, sent };
  };
  const who = { name: "Test Person", phone: "40000000", email: "a@b.no" };
  const golfer = { hcp: " 24,5 ", homeClub: " Sola GK ", memberNo: "22-1" };

  it("den som ikke er medlem, sender klubb og medlemsnummer, og kan havne på venteliste", async () => {
    const { portal, sent } = setup();
    const [t] = await portal.tournaments();
    expect(sent[0]).toEqual({ fn: "public_golf_turneringer", args: { p_slugs: ["k-portal"] } });
    expect(await portal.joinTournament(t!, 450, golfer, who)).toMatchObject({ id: "b1", type: "turnering", status: "venteliste", priceNok: 450 });
    expect(sent[1]).toEqual({ fn: "public_golf_turnering_meld_paa", args: { p_slug: "k-portal", p_turnering: "t1", p: { kilde: "app", navn: who.name, telefon: who.phone, epost: who.email, pris_ore: 45000, hcp: "24,5", hjemmeklubb: "Sola GK", medlemsnr: "22-1" } } });
    expect(portal.receipts("k-portal")).toEqual([{ id: "b1", nokkel: "n" }]);
  });
  it("et bekreftet medlem sender økten i stedet", async () => {
    const { portal, sent } = setup("okt1");
    const [t] = await portal.tournaments();
    await portal.joinTournament(t!, 250, golfer, who);
    expect(sent[1]!.args.p).toEqual({ kilde: "app", navn: who.name, telefon: who.phone, epost: who.email, pris_ore: 25000, hcp: "24,5", okt: "okt1" });
  });
  it("en portal uten påmelding er det samme som ingen turneringer", async () => {
    const make = (m: string) => new SyntriqPortalService(async () => { throw new PortalUnavailable(m); }, { now: () => 0 }, { get: () => null, set: () => {} });
    expect(await make("public_golf_turneringer: 404").tournaments()).toEqual([]);
    await expect(make("public_golf_turneringer").tournaments()).rejects.toThrow();
  });
});
