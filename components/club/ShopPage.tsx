"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { GlassIconButton } from "@/components/ui/BackButton";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconBag, IconBalls, IconCheck, IconLock, IconPlus } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { formatKr } from "@/lib/format";
import { useAuth, useOfferAccess, useToday } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { addDemoTopUp, DEMO_OFFERS, DEMO_TOPUP_AMOUNTS, discountPercent, getDemoTopUp, type DemoOffer, type OfferCategory, type OfferId } from "@/lib/preview/demoData";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";
import { MembersOnlyCard } from "./MembersOnlyCard";
import { MODULE_ICON } from "./moduleLinks";
import { PageHeader } from "./PageHeader";
import { Screen } from "./Screen";

type Filter = "all" | "kombi" | OfferCategory;
const CATEGORY_MODULE = { range: "ballmaskin", simulator: "simulator", protime: "protime" } as const;

/**
 * Butikk: saldo til ballmaskinen, kombipakker, klippekort og pakker – i lister, med et filter øverst (Alt · Kombi ·
 * Range · Simulator · Protime). `?vis=range` åpner med bare det som gjelder rangeballer («Fyll på» under Meg går dit).
 *  - Saldoen kan ALLE fylle på (også gjester og de som ikke er medlemmer); man må bare være logget inn med Vipps.
 *  - Klippekort og pakker er medlemsfordeler: alle ser prisene, men bare medlemmer i klubben kan kjøpe
 *    (ellers MembersOnlyCard og hengelås).
 * FORHÅNDSVISNING MED DEMODATA (lib/preview/demoData.ts): produkter, priser og saldo er oppdiktet, og kjøpene er
 * bare i minnet. Betaling (Vipps) og saldo kommer i fase 3 og 4.
 */
export function ShopPage() {
  const club = useClub();
  const t = useT();
  const s = t.shop;
  const params = useSearchParams();
  const access = useOfferAccess(club.slug);
  const member = access === "member";

  const categories = (Object.keys(CATEGORY_MODULE) as OfferCategory[]).filter((c) => club.features.modules[CATEGORY_MODULE[c]]);
  // Bare tilbud der klubben har alt som er med (en kombipakke med protime vises ikke hos en klubb uten pro).
  const available = Object.values(DEMO_OFFERS).filter((o) => o.includes.every((c) => categories.includes(c)));
  const hasCombos = available.some((o) => o.kind === "combo");
  const filters: Filter[] = ["all", ...(hasCombos ? (["kombi"] as const) : []), ...categories];
  const wanted = params.get("vis");
  const [filter, setFilter] = useState<Filter>(filters.find((f) => f === wanted) ?? "all");
  const [cart, setCart] = useState<OfferId[]>([]);
  const toggle = (id: OfferId) => {
    setCart((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  };

  // Kombipakkene har sitt eget filter; de andre filtrene viser det som bare gjelder den delen av klubben.
  const offers = available.filter((o) => filter === "all" || (filter === "kombi" ? o.kind === "combo" : o.kind !== "combo" && o.includes[0] === filter));
  const combos = offers.filter((o) => o.kind === "combo");
  const clipcards = offers.filter((o) => o.kind === "clipcard");
  const packages = offers.filter((o) => o.kind === "package");
  const cartNok = cart.reduce((sum, id) => sum + DEMO_OFFERS[id].priceNok, 0);
  const showTopUp = club.features.modules.ballmaskin && (filter === "all" || filter === "range");

  const list = (title: string, items: DemoOffer[], sub?: string) =>
    items.length > 0 && (
      <section className="flex flex-col gap-2">
        <SectionHeader title={title} size={18} aside={member ? s.memberPrice : t.membersOnly.badge} className="mt-1" />
        {sub && <p className="m-0 -mt-1 text-[13px] text-muted">{sub}</p>}
        <GlassCard as="ul" className="flex flex-col px-3">
          {items.map((o, i) => (
            <OfferRow key={o.id} offer={o} member={member} inCart={cart.includes(o.id)} onToggle={() => toggle(o.id)} last={i === items.length - 1} />
          ))}
        </GlassCard>
      </section>
    );

  return (
    <Screen image={club.images.simulator}>
      <PageHeader
        title={s.title}
        sub={s.sub}
        right={
          member && (
            <GlassIconButton label={cart.length ? fmt(s.cartCount, { n: cart.length }) : s.cart} size={40}>
              <IconBag size={18} strokeWidth={2} />
              {cart.length > 0 && (
                <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-sg-signal px-1 text-[11px] font-bold text-sg-green-deep">{cart.length}</span>
              )}
            </GlassIconButton>
          )
        }
      />
      {access !== undefined && (
        <main className="flex flex-col gap-3 px-4">
          {categories.length > 1 && (
            <div role="group" aria-label={s.filterLabel} className="no-scrollbar -mr-4 flex gap-2 overflow-x-auto pr-4">
              {filters.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={`inline-flex min-h-11 flex-none items-center rounded-full px-4 text-[14px] font-semibold transition ${filter === f ? "bg-white text-on-white" : "glass text-white"}`}
                >
                  {s.filters[f]}
                </button>
              ))}
            </div>
          )}


          {showTopUp && <TopUpCard />}
          {!member && offers.length > 0 && <MembersOnlyCard access={access} />}
          {list(s.combos, combos, s.combosSub)}
          {list(s.clipcards, clipcards)}
          {list(s.packages, packages)}
          {offers.length === 0 && !showTopUp && <p className="text-[14px] text-muted">{s.empty}</p>}
          {cart.length > 0 && <div aria-hidden className="h-[100px]" />}
        </main>
      )}

      {member && cart.length > 0 && (
        <div className="fixed inset-x-[14px] z-30 mx-auto max-w-[560px]" style={{ bottom: `calc(${club.features.safegolf ? 120 : 94}px + env(safe-area-inset-bottom) * 0.5)` }}>
          <div className="flex items-center gap-3 rounded-[26px] border border-tabbar-border bg-tabbar py-2 pr-2 pl-4 shadow-tabbar blur-bar">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[12px] text-white/80">{fmt(s.cartLine, { n: cart.length, items: cart.length === 1 ? t.myBookings.item : t.myBookings.items })}</span>
              <b className="text-[18px] font-bold tabular">{formatKr(cartNok)}</b>
            </span>
            <PillLink href={`/${club.slug}/butikk/kjop?tilbud=${cart.join(",")}`} variant="vipps">
              {s.pay}
            </PillLink>
          </div>
        </div>
      )}
    </Screen>
  );
}

/** Én rad i lista: bilde, navn og hva det er, rabatten, pris med førpris, og legg i kurven (eller hengelås). */
function OfferRow({ offer: o, member, inCart, onToggle, last }: { offer: DemoOffer; member: boolean; inCart: boolean; onToggle: () => void; last: boolean }) {
  const club = useClub();
  const t = useT();
  const item = t.offers.items[o.id];
  return (
    <li className={`flex items-center gap-3 py-3 ${last ? "" : "border-b border-divider"}`}>
      <ClubPhoto src={club.images[o.image]} icon={MODULE_ICON[o.image]} className="block h-14 w-14 flex-none rounded-[14px]" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <b className="text-[15px] leading-tight font-semibold">{item.name}</b>
        <span className="text-[12px] leading-snug text-muted">{item.sub}</span>
        <span className="flex items-center gap-2">
          <b className="text-[15px] font-bold tabular">{formatKr(o.priceNok)}</b>
          <s className="text-[12px] text-muted tabular">{formatKr(o.wasNok)}</s>
          <Chip tone="gold" className="!normal-case">{fmt(t.offers.discount, { n: discountPercent(o) })}</Chip>
        </span>
      </span>
      {member ? (
        <button type="button" aria-label={`${t.offers.add}: ${item.name}`} aria-pressed={inCart} onClick={onToggle} className="-mr-1 grid h-11 w-11 flex-none place-items-center">
          <span className={`grid h-9 w-9 place-items-center rounded-full ${inCart ? "bg-sg-signal text-sg-green-deep" : "bg-gold text-gold-ink"}`}>
            {inCart ? <IconCheck size={16} strokeWidth={2.8} /> : <IconPlus size={17} />}
          </span>
        </button>
      ) : (
        <span role="img" aria-label={fmt(t.membersOnly.locked, { name: item.name })} className="grid h-9 w-9 flex-none place-items-center rounded-full bg-white/12">
          <IconLock size={15} strokeWidth={2.2} />
        </span>
      )}
    </li>
  );
}

/**
 * Saldo til ballmaskinen: alle kan fylle på, medlem eller ikke. Velg beløp og betal med Vipps; uten innlogging
 * logger knappen inn med Vipps først (saldoen hører til kontoen).
 */
function TopUpCard() {
  const club = useClub();
  const t = useT();
  const u = t.shop.topUp;
  const session = useAuth();
  const today = useToday(club.slug);
  const [amount, setAmount] = useState<number>(DEMO_TOPUP_AMOUNTS[1]);
  const [added, setAdded] = useState(getDemoTopUp());
  const [done, setDone] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const bal = today?.modules.ballmaskin;

  const pay = async () => {
    setBusy(true);
    try {
      if (!session) await getServices().auth.signInWithVipps(club.slug);
      addDemoTopUp(amount);
      setAdded(getDemoTopUp());
      setDone(amount);
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassCard as="section" aria-labelledby="fyll-paa" className="flex flex-col gap-3 p-4">
      <span className="flex items-start gap-3">
        <span aria-hidden className="grid h-10 w-10 flex-none place-items-center rounded-full bg-sg-signal/18 text-sg-signal-soft">
          <IconBalls size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b id="fyll-paa" className="text-[17px] font-semibold">{u.title}</b>
          <span className="text-[13px] leading-snug text-muted">{u.text}</span>
        </span>
        {session && bal?.kind === "balance" && (
          <span className="flex flex-none flex-col items-end">
            <span className="text-[11px] text-muted">{u.balance}</span>
            <b className="text-[22px] leading-none font-semibold tabular">{formatKr(bal.nok + added)}</b>
          </span>
        )}
      </span>
      <div role="radiogroup" aria-label={u.amount} className="grid grid-cols-3 gap-2">
        {DEMO_TOPUP_AMOUNTS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={amount === a}
            onClick={() => {
              setAmount(a);
              setDone(null);
            }}
            className={`min-h-11 rounded-full text-[15px] font-bold tabular transition ${amount === a ? "bg-white text-on-white" : "bg-white/10 text-white"}`}
          >
            {formatKr(a)}
          </button>
        ))}
      </div>
      {done !== null ? (
        <span role="status" className="flex min-h-11 items-center gap-2 text-[14px] font-semibold text-sg-signal-soft">
          <IconCheck size={16} strokeWidth={2.8} />
          {fmt(u.done, { amount: formatKr(done) })}
        </span>
      ) : (
        <PillButton variant="vipps" onClick={pay} disabled={busy || session === undefined} className="w-full">
          {session ? fmt(u.pay, { amount: formatKr(amount) }) : u.signIn}
        </PillButton>
      )}
    </GlassCard>
  );
}
