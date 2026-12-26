import { AI_CLOSED, AnalysisFailed, parseAiInfo, parseAnalysis, type AiTrainerInfo, type AnalysisBody } from "@/lib/domain/aiTrainer";
import { BookingRejected } from "@/lib/domain/portal";
import type { AiTrainerService } from "../types";
import { PortalUnavailable, type PayApi, type Rpc } from "./syntriqClient";

interface Receipts {
  receipts(slug: string): { id: string; nokkel: string }[];
  remember(slug: string, r: { id?: unknown; nokkel?: unknown }): void;
}

/** Clubkey er sin egen kunde i portalen. AI-treneren selges av Clubkey, ikke av klubben, så kjøpene ligger der uansett hvilken klubb man er i. */
export const CLUBKEY_SLUG = "clubkey";
const slug = CLUBKEY_SLUG;

/** Kjøpene er nøkler på telefonen, som for bookinger. Kontoen og klubben er aldri med i analysen. */
export class SyntriqAiTrainerService implements AiTrainerService {
  constructor(private rpc: Rpc, private payApi: PayApi, private aiApi: PayApi, private keys: Receipts, private webOrigin: () => string) {}

  async info(): Promise<AiTrainerInfo> {
    try {
      return parseAiInfo(await this.rpc("public_clubkey_ai", { p_slug: slug, p_nokler: this.keys.receipts(slug) }));
    } catch (e) {
      // Portalen har ikke AI-treneren ennå. Det er det samme som stengt.
      if (e instanceof PortalUnavailable && e.message.endsWith(": 404")) return AI_CLOSED;
      throw e;
    }
  }

  private done(r: Record<string, unknown>) {
    if (r.ok !== true) throw typeof r.error === "string" ? new BookingRejected(r.error) : new PortalUnavailable("ai-trener");
    return r;
  }

  async buy(what: "one" | "sub", info: AiTrainerInfo, returnPath: string): Promise<string | null> {
    if (info.test) {
      this.keys.remember(slug, this.done((await this.rpc("public_clubkey_ai_testkjop", { p_slug: slug })) as Record<string, unknown>));
      return null;
    }
    const belop_ore = Math.round((what === "one" ? info.priceNok : info.subNok) * 100);
    const r = this.done(await this.payApi({ action: what === "one" ? "ai" : "ai-abo", slug, belop_ore, retur: this.webOrigin() + returnPath, ...(what === "sub" ? { nokler: this.keys.receipts(slug) } : {}) }));
    this.keys.remember(slug, r);
    // Bare Stripe sin egen side, uansett hva serveren svarer.
    if (typeof r.url !== "string" || !r.url.startsWith("https://checkout.stripe.com/")) throw new PortalUnavailable("ai-trener");
    return r.url;
  }

  async refresh(paymentId?: string) {
    if (paymentId) await this.payApi({ action: "status", betaling: paymentId });
    else if (this.keys.receipts(slug).length) await this.payApi({ action: "ai-sjekk", slug, nokler: this.keys.receipts(slug) });
  }
  async cancel() {
    this.done(await this.payApi({ action: "ai-si-opp", slug, nokler: this.keys.receipts(slug) }));
  }

  async analyse(body: AnalysisBody) {
    const raw = await this.aiApi({ slug, nokler: this.keys.receipts(slug), ...body }).catch(() => {
      throw new AnalysisFailed("nede");
    });
    return parseAnalysis(raw);
  }
}
