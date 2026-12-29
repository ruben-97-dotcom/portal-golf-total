/**
 * Betaling på klubbens egen nettside, med samme Stripe-konto som i Clubkey-appen. Ingen avhengigheter.
 *
 *   <script src="https://www.clubkey.no/betaling.js" data-klubb="golf-test" defer></script>
 *
 * Etter en påmelding:  const svar = await ClubkeyBetaling.betal({ paamelding: id })   eller   { kurs: id }
 * Kunden sendes til Stripe og kommer tilbake til samme side, der skriptet viser om betalingen gikk gjennom.
 * Går det ikke, blir svaret { ok: false, error }. Pris og klubb hentes fra databasen, aldri fra nettsiden.
 * Virker bare på domenet klubben er registrert med i portalen. turneringer.js henter dette skriptet selv.
 */
(() => {
  const me = document.currentScript;
  const slug = me && me.dataset.klubb;
  if (!slug || window.ClubkeyBetaling) return;
  const URL_ = me.dataset.betaling || "https://mwbhevrybjlhzgsyrrwy.supabase.co/functions/v1/clubkey-betaling";
  const color = /^#[0-9a-f]{3,8}$/i.test(me.dataset.farge || "") ? me.dataset.farge : "#1f5a3d";
  const BACK = "clubkey_betaling", CANCELLED = "clubkey_avbrutt", KEY = `clubkey-betaling:${slug}`;
  const FAILED = "Vi fikk ikke åpnet betalingen. Prøv igjen om litt.";
  const store = (v) => { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch { /* Uten lagring mangler bare «Prøv igjen». */ } };
  const stored = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } };

  const post = async (body) => {
    const r = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "omit", referrerPolicy: "no-referrer" });
    return r.json();
  };

  async function betal(hva) {
    const what = hva && hva.kurs ? { kurs: String(hva.kurs) } : { paamelding: String((hva && hva.paamelding) || "") };
    try {
      const r = await post({ action: "nettside", slug, ...what, retur: location.href });
      if (!r.ok) return { ok: false, error: r.error || FAILED };
      if (r.status === "betalt") return show("ok", "Dette er alt betalt."), { ok: true, status: r.status };
      if (!/^https:\/\//.test(r.url || "")) return { ok: false, error: FAILED };
      store(what);
      location.assign(r.url);
      return { ok: true, status: r.status };
    } catch {
      return { ok: false, error: FAILED };
    }
  }

  let box;
  function show(kind, message, action) {
    if (box) box.remove();
    box = document.createElement("div");
    const root = box.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `:host{all:initial}div{position:fixed;z-index:2147483000;left:16px;right:16px;bottom:max(16px,env(safe-area-inset-bottom));max-width:460px;margin:auto;box-sizing:border-box;padding:18px 20px;border-radius:16px;background:#fff;color:#16211b;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 0 0 1px rgba(0,0,0,.1),0 12px 40px rgba(0,0,0,.24)}
p{margin:0;font-weight:600}.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}button{font:inherit;font-weight:600;min-height:44px;padding:0 20px;border-radius:999px;border:1px solid rgba(0,0,0,.25);background:none;color:inherit;cursor:pointer}button.main{border-color:transparent;background:${color};color:#fff}button[disabled]{opacity:.55}button:focus-visible{outline:3px solid ${color};outline-offset:2px}`;
    const wrap = document.createElement("div"), p = document.createElement("p"), row = document.createElement("section");
    wrap.setAttribute("role", kind === "error" ? "alert" : "status");
    p.textContent = message;
    row.className = "row";
    const button = (label, main, run) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = label; b.className = main ? "main" : "";
      b.addEventListener("click", () => run(b));
      row.append(b);
    };
    if (action) button(action.label, true, action.run);
    if (kind !== "wait") button("Lukk", !action, () => box.remove());
    wrap.append(p, row);
    root.append(style, wrap);
    document.body.append(box);
  }

  const again = () => {
    const what = stored();
    return what && { label: "Prøv igjen", run: async (b) => { b.disabled = true; const r = await betal(what); if (!r.ok) show("error", r.error, again()); } };
  };

  /** Kunden er tilbake fra Stripe. Svaret kommer alltid fra serveren, aldri fra adressen. */
  async function back() {
    const u = new URL(location.href), id = u.searchParams.get(BACK), cancelled = u.searchParams.has(CANCELLED);
    if (!id) return;
    u.searchParams.delete(BACK);
    u.searchParams.delete(CANCELLED);
    history.replaceState(history.state, "", u);
    show("wait", "Sjekker betalingen …");
    for (let i = 0; i < 5; i++) {
      if (i) await new Promise((r) => setTimeout(r, i * 1200));
      try {
        const r = await post({ action: "status", betaling: id });
        if (r.status === "betalt") return store(null), show("ok", `Takk, betalingen er mottatt.${r.ordrenr ? ` Ordrenummeret er ${r.ordrenr}.` : ""}`);
        if (r.status === "refunderes" || r.status === "refundert") return store(null), show("error", "Pengene betales tilbake, fordi påmeldingen ikke kunne gjennomføres. Ta kontakt med klubben.");
        if (cancelled || r.status === "avbrutt") return show("error", "Betalingen ble ikke fullført. Du er fortsatt påmeldt, men har ikke betalt.", again());
        if (!r.ok) break;
      } catch { /* Dårlig dekning: prøv igjen. */ }
    }
    show("error", "Vi har ikke fått bekreftet betalingen ennå. Er kortet belastet, oppdateres det av seg selv. Ta kontakt med klubben hvis du er usikker.");
  }

  window.ClubkeyBetaling = { betal };
  if (document.body) void back();
  else addEventListener("DOMContentLoaded", back, { once: true });
})();
