import { describe, expect, it, vi } from "vitest";
import { AnalysisFailed, analysisBody, NO_ANSWERS } from "@/lib/domain/aiTrainer";
import { SyntriqAiTrainerService } from "./syntriqAiTrainer";
import { PortalUnavailable } from "./syntriqClient";

const info = { open: true, test: false, priceNok: 49, subNok: 149, subCount: 10, left: 0, sub: null };
function setup(pay: object = {}, ai: () => Promise<Record<string, unknown>> = async () => ({}), rpc: () => Promise<unknown> = async () => null) {
  const kept: unknown[] = [];
  const payApi = vi.fn(async (_: object) => pay as Record<string, unknown>);
  const aiApi = vi.fn((_: object) => ai());
  const keys = { receipts: () => [{ id: "b", nokkel: "n" }], remember: (_: string, r: { id?: unknown }) => void kept.push(r.id) };
  return { s: new SyntriqAiTrainerService(rpc, payApi, aiApi, keys, () => "https://www.clubkey.no"), payApi, aiApi, kept };
}

describe("AI-treneren mot portalen", () => {
  it("er stengt når portalen ikke har den ennå, men ikke når nettet er borte", async () => {
    expect((await setup({}, undefined, async () => Promise.reject(new PortalUnavailable("public_clubkey_ai: 404"))).s.info()).open).toBe(false);
    await expect(setup({}, undefined, async () => Promise.reject(new PortalUnavailable("public_clubkey_ai"))).s.info()).rejects.toThrow();
  });
  it("kjøper av Clubkey, ikke av klubben, husker kjøpet, og åpner bare Stripe", async () => {
    const a = setup({ ok: true, url: "https://checkout.stripe.com/x", id: "ny", nokkel: "h" });
    expect(await a.s.buy("sub", info, "/golf-test/ai-trener")).toBe("https://checkout.stripe.com/x");
    expect(a.payApi).toHaveBeenCalledWith({ action: "ai-abo", slug: "clubkey", belop_ore: 14900, retur: "https://www.clubkey.no/golf-test/ai-trener", nokler: [{ id: "b", nokkel: "n" }] });
    expect(a.kept).toEqual(["ny"]);
    await expect(setup({ ok: true, url: "https://evil.no/checkout.stripe.com", id: "x", nokkel: "y" }).s.buy("one", info, "/")).rejects.toThrow();
    await expect(setup({ ok: false, error: "Prisen er endret" }).s.buy("one", info, "/")).rejects.toThrow("Prisen er endret");
  });
  it("sender bare nøklene og det som er godkjent, og sier fra når nettet svikter", async () => {
    const a = setup({}, async () => ({ ok: false, feil: "ingen" }));
    const body = analysisBody("id", "putt", NO_ANSWERS, []);
    await expect(a.s.analyse(body)).rejects.toMatchObject({ reason: "ingen" });
    expect(Object.keys(a.aiApi.mock.calls[0]![0]).sort()).toEqual(["bilder", "id", "maal", "nokler", "slag", "slug", "svar"]);
    // Hvilken klubb man er i, er ikke med.
    expect(a.aiApi.mock.calls[0]![0]).toMatchObject({ slug: "clubkey" });
    await expect(setup({}, async () => Promise.reject(new Error("nett"))).s.analyse(body)).rejects.toBeInstanceOf(AnalysisFailed);
  });
});
