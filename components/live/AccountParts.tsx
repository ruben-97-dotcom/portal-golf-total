"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState, type ReactNode } from "react";
import { useClub } from "@/components/club/ClubContext";
import { ClubLogo } from "@/components/club/ClubLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck, IconCourse, IconFace, IconUser } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { assetUrl } from "@/lib/assetUrl";
import { OTHER_CLUB, toggleClub, type Account, type AccountProvider, type ClubChoice } from "@/lib/domain/account";
import { BookingRejected } from "@/lib/domain/portal";
import { useAccount } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { leaveTo } from "@/lib/leave";
import { getServices } from "@/lib/services";

/** Hvordan man kan logge inn. undefined til svaret er her, tom når innlogging ikke er satt opp. */
export function useProviders(): readonly AccountProvider[] | undefined {
  const [list, setList] = useState<readonly AccountProvider[]>();
  useEffect(() => {
    let on = true;
    void getServices().account.providers().then((p) => on && setList(p));
    return () => {
      on = false;
    };
  }, []);
  return list;
}

/** Face ID eller fingeravtrykk: om det finnes, og om det er slått på her før. undefined til svaret er her. */
export function useQuickLogin() {
  const [state, setState] = useState<{ ready: boolean; known: boolean }>();
  useEffect(() => {
    let on = true;
    void getServices().account.quickLogin().then((q) => on && setState(q));
    return () => {
      on = false;
    };
  }, []);
  return state;
}

/** Etter innloggingen: slå på Face ID eller fingeravtrykk til neste gang. */
export function QuickLoginOffer({ onDone }: { onDone: () => void }) {
  const s = useT().live.account;
  const { busy, error, run } = useAction();
  return (
    <GlassCard className="flex flex-col items-center gap-3 rounded-[26px] px-5 py-7 text-center">
      <span aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-sg-signal/20 text-sg-signal-soft"><IconFace size={34} /></span>
      <p className="m-0 text-[15px] leading-snug">{s.quickLead}</p>
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      <PillButton variant="green" size="lg" disabled={busy} className="mt-1 w-full" onClick={() => run(async () => void ((await getServices().account.addQuickLogin()) && onDone()))}>{s.quickOn}</PillButton>
      <PillButton variant="glass" disabled={busy} className="w-full" onClick={onDone}>{s.quickLater}</PillButton>
    </GlassCard>
  );
}

/** Kjører en handling med «opptatt» og en feilmelding som kan vises. */
export function useAction() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.account.offline);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function LoginButtons({ providers }: { providers: readonly AccountProvider[] }) {
  const club = useClub();
  const s = useT().live.account;
  const { busy, error, run } = useAction();
  return (
    <div className="flex flex-col gap-2.5">
      {providers.map((p) => (
        <PillButton key={p} size="lg" disabled={busy} className="w-full" onClick={() => run(async () => leaveTo(await getServices().account.start(p, `/${club.slug}/logg-inn`)))}>
          <img src={assetUrl(`/brand/${p}.svg`)} alt="" width={20} height={20} />
          {fmt(s.continueWith, { provider: s.provider[p] })}
        </PillButton>
      ))}
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
    </div>
  );
}

/** Hvilke klubber er du medlem i? Flere kan velges, eller «ikke medlem». */
export function ClubChooser({ account, onDone }: { account: Account; onDone: () => void }) {
  const s = useT().live.account;
  const clubs = getServices().clubs.list();
  const [choice, setChoice] = useState<ClubChoice>(account.clubs);
  const { busy, error, run } = useAction();
  const none = choice?.length === 0;
  const row = (key: string, on: boolean, icon: ReactNode, title: string, onClick: () => void, last = false) => (
    <button key={key} type="button" role="checkbox" aria-checked={on} onClick={onClick} className={`flex min-h-[58px] w-full items-center gap-3 text-left ${last ? "" : "border-b border-divider"}`}>
      {icon}
      <span className="min-w-0 flex-1 text-[15px] font-semibold">{title}</span>
      <span aria-hidden className={`grid h-6 w-6 flex-none place-items-center rounded-full ${on ? "bg-sg-signal text-sg-green-deep" : "border border-white/40"}`}>{on && <IconCheck size={14} strokeWidth={3} />}</span>
    </button>
  );
  const tile = (icon: ReactNode) => <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-glass-soft">{icon}</span>;
  return (
    <>
      <GlassCard className="px-3.5">
        {clubs.map((c) => row(c.slug, !!choice?.includes(c.slug), <ClubLogo club={c} size={34} />, c.name, () => setChoice(toggleClub(choice, c.slug))))}
        {row(OTHER_CLUB, !!choice?.includes(OTHER_CLUB), tile(<IconCourse size={18} />), s.otherClub, () => setChoice(toggleClub(choice, OTHER_CLUB)), true)}
      </GlassCard>
      <GlassCard className="px-3.5">{row("ingen", none, tile(<IconUser size={18} />), s.notMember, () => setChoice(none ? null : []), true)}</GlassCard>
      <p className="m-0 px-1 text-[13px] text-muted">{s.clubsNote}</p>
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      <PillButton variant="green" size="lg" disabled={choice === null || busy} onClick={() => run(async () => (await getServices().account.setClubs(choice!), onDone()))}>
        {busy ? s.saving : s.save}
      </PillButton>
    </>
  );
}

/** Kontoen øverst på Meg: logg inn, eller hvem man er, utlogging og sletting. */
export function AccountCard() {
  const s = useT().live.account;
  const account = useAccount();
  const providers = useProviders();
  const quick = useQuickLogin();
  const [added, setAdded] = useState(false);
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  if (account === undefined || (account === null && !providers?.length)) return null;
  if (account === null) {
    return (
      <GlassCard className="flex flex-col gap-3 rounded-[26px] p-4">
        <h2 className="m-0 text-[20px] leading-tight font-semibold">{s.title}</h2>
        <p className="m-0 text-[14px] text-muted">{s.lead}</p>
        <LoginButtons providers={providers!} />
        <p className="m-0 text-[12px] text-muted">{s.optional}</p>
      </GlassCard>
    );
  }
  return (
    <GlassCard className="flex flex-col gap-3 rounded-[26px] p-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="m-0 text-[20px] leading-tight font-semibold">{account.name || s.signedIn}</h2>
        {account.email && <span className="text-[13px] break-all text-muted">{account.email}</span>}
        <span className="text-[13px] text-muted">{fmt(s.with, { provider: s.provider[account.provider] })}</span>
      </div>
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      {asking ? (
        <div className="flex flex-col gap-2.5 border-t border-divider pt-3">
          <p className="m-0 text-[14px]">{s.removeText}</p>
          <div className="flex flex-wrap gap-2">
            <PillButton disabled={busy} onClick={() => run(async () => (await getServices().account.remove(), setAsking(false)))}>{busy ? s.removing : s.removeSure}</PillButton>
            <PillButton variant="glass" disabled={busy} onClick={() => setAsking(false)}>{s.keep}</PillButton>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {quick?.ready && !quick.known && !added && (
            <PillButton disabled={busy} onClick={() => run(async () => setAdded(await getServices().account.addQuickLogin()))}><IconFace size={18} />{s.quickRow}</PillButton>
          )}
          <PillButton variant="glass" disabled={busy} onClick={() => run(() => getServices().account.signOut())}>{s.signOut}</PillButton>
          <PillButton variant="glass" disabled={busy} onClick={() => setAsking(true)}>{s.remove}</PillButton>
        </div>
      )}
    </GlassCard>
  );
}
