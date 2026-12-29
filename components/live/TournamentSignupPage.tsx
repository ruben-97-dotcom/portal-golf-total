"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { inSentence, useSignupLabel } from "@/components/picker/TournamentsPage";
import { GlassCard } from "@/components/ui/GlassCard";
import { PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { isConfirmedMember } from "@/lib/domain/account";
import { canSignUp, golferProblem, hcpLabel, signupState, type GolferInfo, type Tournament } from "@/lib/domain/tournaments";
import type { EpochMs } from "@/lib/domain/types";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { useAccount, useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { ContactFields, LivePage, LoadGate, Note, OrderBar, Receipt, useLoad, useOrder, usePaymentMode } from "./parts";

/** Meld deg på en turnering. Klubben ser påmeldingen i portalen med en gang, og tar betalt selv. */
export function TournamentSignupPage() {
  const club = useClub();
  const t = useT();
  const s = t.live.turnering;
  const now = useNow();
  const id = useSearchParams().get("id");
  const [loaded, reload] = useLoad(`${club.slug}.${id}`, () => getServices().portal.tournaments());
  if (now === undefined) return null;
  const found = loaded.state === "ready" ? loaded.data.find((x) => x.id === id && x.clubSlug === club.slug) : undefined;
  if (found) return <Signup of={found} now={now} reload={reload} />;
  return (
    <LivePage title={s.title} lead={club.name} back={`/${club.slug}/info`}>
      <LoadGate of={loaded} retry={reload}>{() => <><Note>{t.front.tournaments.gone}</Note><PillLink href="/turneringer">{s.seeOthers}</PillLink></>}</LoadGate>
    </LivePage>
  );
}

const input = "h-12 rounded-[14px] border border-white/16 bg-white/10 px-3.5 text-[16px] text-white outline-none focus:border-sg-signal";

function Signup({ of: x, now, reload }: { of: Tournament; now: EpochMs; reload: () => void }) {
  const club = useClub();
  const t = useT();
  const s = t.live.turnering;
  const f = t.front.tournaments;
  const payMode = usePaymentMode();
  const account = useAccount();
  const member = isConfirmedMember(account, x.portalSlug);
  const [golfer, setGolfer] = useState<GolferInfo>({ hcp: "", homeClub: "", memberNo: "" });
  const [problem, setProblem] = useState<string | null>(null);
  const order = useOrder(reload);
  const label = useSignupLabel(x, now);
  const state = signupState(x, now);
  const price = member ? x.memberPriceNok : x.priceNok;
  const blocked = x.membersOnly && !member;
  const form = canSignUp(state) && !blocked;
  const when = (at: EpochMs) => inSentence(at, now, t.common);
  const nok = (n: number) => (n ? formatPrice(n) : s.free);

  if (order.receipt) return <Receipt booking={order.receipt} now={now} />;

  const send = () => {
    const wrong = golferProblem(golfer, x, member);
    if (wrong) return setProblem(fmt(s.problem[wrong], { n: x.maxHcp === null ? "" : hcpLabel(x.maxHcp) }));
    void order.submit((c) => getServices().portal.joinTournament(x, price, golfer, c));
  };
  const row = (name: string, value: string) => (
    <div className="flex justify-between gap-4 border-t border-divider py-2.5 first:border-t-0">
      <dt className="flex-none text-muted">{name}</dt>
      <dd className="m-0 text-right font-semibold">{value}</dd>
    </div>
  );
  const field = (k: keyof GolferInfo, more: { inputMode?: "text"; placeholder?: string; hint?: string; maxLength: number }) => (
    <label className="flex flex-col gap-1 text-[13px] text-muted">
      {s[k]}
      <input
        value={golfer[k]}
        maxLength={more.maxLength}
        placeholder={more.placeholder}
        autoComplete="off"
        onChange={(e) => {
          setGolfer({ ...golfer, [k]: e.target.value });
          setProblem(null);
        }}
        className={`${input} placeholder:text-white/40`}
      />
      {more.hint && <span className="text-[12px]">{more.hint}</span>}
    </label>
  );
  const samePrice = x.priceNok === x.memberPriceNok;
  const wantsMember = !member && (blocked || (!samePrice && canSignUp(state)));
  const status = account?.memberships[x.portalSlug];
  return (
    <LivePage title={x.name} lead={club.name} back={`/${club.slug}/info`} bottom={form ? "sticky" : "nav"}>
      <GlassCard className="px-4 py-1.5 text-[14px]">
        <dl className="m-0">
          {row(f.start, `${formatDate(new Date(x.startsAt), now, t.common)} kl. ${formatTime(x.startsAt)}`)}
          {row(f.format, [x.format, fmt(t.picker.holes, { n: x.holes })].filter(Boolean).join(", "))}
          {row(f.hcp, [x.membersOnly && s.membersOnly, x.maxHcp === null ? !x.membersOnly && f.anyone : fmt(f.maxHcp, { n: hcpLabel(x.maxHcp) })].filter(Boolean).join(", "))}
          {x.membersOnly || samePrice ? (
            row(f.price, nok(x.memberPriceNok))
          ) : (
            <>
              {row(s.memberPrice, nok(x.memberPriceNok))}
              {row(s.otherPrice, nok(x.priceNok))}
            </>
          )}
          {row(s.signup, state === "soon" ? fmt(s.opens, { when: when(x.opensAt) }) : state === "closed" ? s.closed : fmt(s.until, { when: when(x.closesAt) }))}
          {state !== "soon" && state !== "closed" && x.spots !== null && row(s.spots, label.text)}
        </dl>
        {x.description && <p className="m-0 border-t border-divider py-3 text-[14px] whitespace-pre-line text-muted">{x.description}</p>}
      </GlassCard>

      {state === "soon" && <Note>{fmt(s.soonNote, { when: when(x.opensAt) })}</Note>}
      {state === "waitlist" && !blocked && <Note>{s.waitlistNote}</Note>}
      {wantsMember && account !== undefined && (
        <GlassCard className="flex items-center justify-between gap-3 p-4">
          <p className="m-0 text-[13px] text-muted">{status === "venter" ? s.memberWaiting : status === "avslatt" ? s.memberDenied : blocked ? s.memberNeeded : fmt(s.memberHint, { price: nok(x.memberPriceNok) })}</p>
          {!status && <PillLink href={`/${club.slug}/logg-inn`} variant="glass" size="sm" className="!min-h-11 flex-none">{account === null ? t.live.butikk.memberLoginCta : t.live.butikk.memberChoose}</PillLink>}
        </GlassCard>
      )}

      {form && (
        <>
          <SectionHeader title={s.golfer} className="mt-1" />
          <GlassCard className="flex flex-col gap-3 p-4">
            {field("hcp", { maxLength: 5, placeholder: "24,5", hint: s.hcpHint })}
            {!member && field("homeClub", { maxLength: 80 })}
            {!member && field("memberNo", { maxLength: 24, hint: s.memberNoHint })}
          </GlassCard>
          <ContactFields value={order.contact} onChange={order.setContact} title={s.contact} note={s.contactNote} />
          <OrderBar
            summary={nok(price)}
            sub={state === "waitlist" ? s.payIfSpot : price ? (payMode === "app" ? t.live.pay.after : t.live.payAtClub) : x.name}
            label={state === "waitlist" ? s.joinWaitlist : s.join}
            disabled={account === undefined}
            busy={order.busy}
            error={problem ?? order.error}
            onClick={send}
          />
        </>
      )}
    </LivePage>
  );
}
