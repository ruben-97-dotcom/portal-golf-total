/**
 * Klubbens turneringer med påmelding, til klubbens egen nettside. Ingen avhengigheter, og stilen er lukket inne (shadow DOM).
 *
 *   <script src="https://www.clubkey.no/turneringer.js" data-klubb="haugaland-test" defer></script>
 *
 * Turneringene kommer der skriptet står, eller i elementet med id-en i data-element. data-farge er fargen på knappene.
 * Samme plasser og venteliste som i Clubkey-appen. Nettsiden vet ikke hvem som er medlem, så medlemsprisen fås bare i appen.
 * Har klubben koblet til Stripe, kan påmeldingen betales med en gang (betaling.js, som hentes herfra når den trengs).
 * Svaret fra databasen settes alltid inn som tekst, aldri som HTML.
 */
(() => {
  const URL_ = "https://mwbhevrybjlhzgsyrrwy.supabase.co/rest/v1/rpc/";
  const KEY = "sb_publishable_Zm8PP9Wio3pFpbD3ky9ZMA_h8gMihRf"; // offentlig nøkkel, laget for å ligge i nettsider
  const me = document.currentScript;
  if (!me) return;
  const slug = me.dataset.klubb;
  const color = /^#[0-9a-f]{3,8}$/i.test(me.dataset.farge || "") ? me.dataset.farge : "#1f5a3d";
  const host = (me.dataset.element && document.getElementById(me.dataset.element)) || me.parentNode.insertBefore(document.createElement("div"), me);
  const root = host.attachShadow({ mode: "open" });

  const rpc = async (fn, args) => {
    const r = await fetch((me.dataset.api || URL_) + fn, { method: "POST", headers: { "content-type": "application/json", apikey: KEY }, body: JSON.stringify(args), credentials: "omit", referrerPolicy: "no-referrer" });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  };
  /** Betalingen ligger i sitt eget skript, så andre sider hos klubben kan bruke den samme. */
  const payment = () => window.ClubkeyBetaling ? Promise.resolve(window.ClubkeyBetaling) : new Promise((ok, no) => {
    const s = document.createElement("script");
    Object.assign(s.dataset, { klubb: slug, farge: color, ...(me.dataset.betaling ? { betaling: me.dataset.betaling } : {}) });
    s.addEventListener("load", () => (window.ClubkeyBetaling ? ok(window.ClubkeyBetaling) : no(new Error("betaling"))));
    s.addEventListener("error", no);
    s.src = new URL("betaling.js", me.src).href;
    document.head.append(s);
  });
  // Kunden er tilbake fra betalingen.
  if (new URLSearchParams(location.search).has("clubkey_betaling")) payment().catch(() => {});
  const el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k in e ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  };
  const oslo = (d, o) => new Intl.DateTimeFormat("nb-NO", { timeZone: "Europe/Oslo", ...o }).format(new Date(d));
  const day = (d) => oslo(d, { weekday: "long", day: "numeric", month: "long" });
  const clock = (d) => oslo(d, { hour: "2-digit", minute: "2-digit" }).replace(":", ".");
  const when = (d) => `${day(d)} kl. ${clock(d)}`;
  const kr = (ore) => (ore ? `${(ore / 100).toLocaleString("nb-NO", { minimumFractionDigits: ore % 100 ? 2 : 0 })} kr` : "Gratis");
  const hcp = (n) => (n < 0 ? "+" : "") + String(Math.abs(n)).replace(".", ",");
  const left = (t) => (t.plasser === null ? null : Math.max(0, t.plasser - t.paameldt - (t.venteliste ? t.paa_vent : 0)));
  const state = (t) => (Date.now() < Date.parse(t.aapner) ? "soon" : Date.now() >= Date.parse(t.stenger) ? "closed" : left(t) !== 0 ? "open" : t.venteliste ? "queue" : "full");
  const appLink = (t) => `https://www.clubkey.no/turneringer?vis=${encodeURIComponent(t.id)}`;

  const css = `:host{display:block;font:inherit;color:inherit}*{box-sizing:border-box}ul{list-style:none;margin:0;padding:0;display:grid;gap:16px}
li{border:1px solid rgba(0,0,0,.14);border-radius:16px;padding:20px;background:#fff;color:#16211b}h3{margin:0;font-size:1.25em;line-height:1.25}p{margin:6px 0 0;line-height:1.5}.dim{color:#55605a;font-size:.94em}.pre{white-space:pre-line}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 20px;margin:14px 0 0;font-size:.96em}dt{color:#55605a}dd{margin:0;font-weight:600}
button{font:inherit;font-weight:600;min-height:46px;padding:0 22px;border:0;border-radius:999px;background:var(--c);color:#fff;cursor:pointer;margin-top:16px}button[disabled]{opacity:.55;cursor:default}button:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid var(--c);outline-offset:2px}
form{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px;padding-top:18px;border-top:1px solid rgba(0,0,0,.12)}label{display:grid;gap:5px;font-size:.92em;font-weight:600;align-content:start}label.w,.w{grid-column:1/-1}input{font:inherit;font-size:16px;font-weight:400;width:100%;min-height:46px;padding:0 13px;border:1px solid rgba(0,0,0,.3);border-radius:10px;background:#fff;color:inherit}small{font-weight:400;color:#55605a}
form button{margin-top:0;justify-self:start}.err{color:#a3271c;font-weight:600;margin:0}.ok{margin-top:16px;padding:14px 16px;border-radius:12px;background:#e7f3ec;color:#14402a;font-weight:600}.trap{position:absolute;left:-9999px}a{color:inherit}@media(max-width:520px){form{grid-template-columns:1fr}button{width:100%}}`;
  const mount = el("div");
  mount.style.setProperty("--c", color);
  mount.setAttribute("aria-live", "polite");
  root.append(el("style", { textContent: css }), mount);

  const form = (t, done) => {
    const field = (name, label, more = {}, hint) => el("label", { className: more.wide ? "w" : "" }, label, el("input", { name, required: true, type: more.type || "text", autocomplete: more.auto || "off", maxLength: more.max || 120 }), hint && el("small", { textContent: hint }));
    const err = el("p", { className: "err w", role: "alert", hidden: true });
    const queue = state(t) === "queue";
    const send = el("button", { type: "submit", textContent: queue ? "Still meg på venteliste" : "Meld meg på" });
    const f = el("form", { noValidate: true },
      field("navn", "Navn", { wide: true, auto: "name" }), field("telefon", "Mobil", { type: "tel", auto: "tel", max: 40 }), field("epost", "E-post", { type: "email", auto: "email", max: 200 }),
      field("hcp", "Handicap", { max: 5 }, "For eksempel 24,5. Plusshandicap skrives +1,2."), field("medlemsnr", "Medlemsnummer", { max: 24 }), field("hjemmeklubb", "Golfklubben du er medlem i", { wide: true, max: 80 }, "Klubben sjekker i GolfBox at du er medlem i en klubb og har Veien til Golf."),
      el("p", { className: "dim w", textContent: `${queue ? "Du betaler bare hvis du får plass." : t.pris_ore ? `Du betaler ${kr(t.pris_ore)} til klubben${t.kort ? ", nå eller senere" : ""}.` : "Det er gratis."} Klubben får opplysningene for å arrangere turneringen. Kontaktopplysninger, handicap og medlemsnummer slettes 90 dager etter.` }), err, send);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, String(x).trim()]));
      const fail = (m) => { err.textContent = m; err.hidden = false; };
      err.hidden = true;
      send.disabled = true;
      try {
        const r = await rpc("public_golf_turnering_meld_paa", { p_slug: slug, p_turnering: t.id, p: { ...v, kilde: "web", pris_ore: t.pris_ore } });
        if (r && r.ok) return done(r, v.epost);
        fail((r && r.error) || "Noe gikk galt. Prøv igjen.");
      } catch {
        // Vi vet ikke om påmeldingen kom frem, så vi prøver aldri på nytt av oss selv.
        fail("Vi fikk ikke svar. Sjekk nettet og prøv igjen.");
      }
      send.disabled = false;
    });
    return f;
  };

  const receipt = (t, r, epost) => {
    const queue = r.status === "venteliste";
    const done = el("p", { className: "ok", textContent: queue ? "Du står på venteliste. Klubben sier fra hvis du får plass." : `Du er påmeldt med ${epost}. Ta kontakt med klubben hvis du må melde deg av.` });
    if (queue || !t.kort || !r.belop_ore || !r.paamelding) return done;
    const label = `Betal ${kr(r.belop_ore)} nå`, err = el("p", { className: "err", role: "alert", hidden: true }), pay = el("button", { type: "button", textContent: label });
    const ready = () => { pay.disabled = false; pay.textContent = label; };
    pay.addEventListener("click", async () => {
      err.hidden = true;
      pay.disabled = true;
      pay.textContent = "Åpner betalingen …";
      const x = await payment().then((p) => p.betal({ paamelding: r.paamelding })).catch(() => ({ ok: false, error: "Vi fikk ikke åpnet betalingen. Prøv igjen om litt." }));
      if (x.ok) return;
      err.textContent = x.error;
      err.hidden = false;
      ready();
    });
    // Tilbake-knappen i nettleseren kan vise siden slik den var.
    addEventListener("pageshow", (e) => e.persisted && ready());
    return el("div", {}, done, pay, el("p", { className: "dim", textContent: "Du kan også betale til klubben senere." }), err);
  };

  const card = (t) => {
    const s = state(t), n = left(t), same = t.pris_ore === t.medlemspris_ore;
    const row = (k, v) => [el("dt", { textContent: k }), el("dd", { textContent: v })];
    const li = el("li", {}, el("h3", { textContent: t.navn }), el("p", { textContent: `${day(t.starter)}, første start kl. ${clock(t.starter)}`.replace(/^./, (c) => c.toUpperCase()) }), t.beskrivelse && el("p", { className: "dim pre", textContent: t.beskrivelse }),
      el("dl", {}, ...row("Spilleform", [t.form, `${t.hull} hull`].filter(Boolean).join(", ")), ...(t.maks_hcp === null ? [] : row("Handicap", `${hcp(t.maks_hcp)} eller lavere`)),
        ...(t.bare_medlemmer || same ? row("Pris", kr(t.medlemspris_ore)) : [...row("Pris for medlemmer", kr(t.medlemspris_ore)), ...row("Pris for andre", kr(t.pris_ore))]),
        ...row("Påmelding", s === "soon" ? `Åpner ${when(t.aapner)}` : s === "closed" ? "Stengt" : `Til ${when(t.stenger)}`), ...(s === "soon" || s === "closed" || n === null ? [] : row("Plasser", n ? `${n} ledige av ${t.plasser}` : t.venteliste ? "Fullt, men det er venteliste" : "Fullt"))));
    if (s !== "open" && s !== "queue") return li;
    const link = el("a", { href: appLink(t), textContent: "Clubkey" });
    if (t.bare_medlemmer) return li.append(el("p", { className: "dim" }, "Turneringen er for klubbens medlemmer. Meld deg på i ", link, ".")), li;
    const open = el("button", { type: "button", textContent: s === "queue" ? "Venteliste" : "Meld deg på" });
    open.addEventListener("click", () => {
      const f = form(t, (r, epost) => f.replaceWith(receipt(t, r, epost)));
      open.replaceWith(f);
      f.elements.navn.focus();
    });
    li.append(open);
    if (!same) li.append(el("p", { className: "dim" }, "Er du medlem i klubben? Meld deg på i ", link, " for medlemsprisen."));
    return li;
  };

  const load = async () => {
    mount.replaceChildren(el("p", { className: "dim", textContent: "Henter turneringene …" }));
    try {
      const list = await rpc("public_golf_turneringer", { p_slugs: [slug] });
      mount.replaceChildren(list.length ? el("ul", {}, ...list.map(card)) : el("p", { textContent: "Ingen turneringer er lagt ut akkurat nå." }));
    } catch {
      const again = el("button", { type: "button", textContent: "Prøv igjen" });
      again.addEventListener("click", load);
      mount.replaceChildren(el("p", { textContent: "Vi fikk ikke hentet turneringene." }), again);
    }
  };
  void load();
})();
