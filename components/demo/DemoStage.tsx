"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { SafeGolfLogo } from "@/components/brand/SafeGolfLogo";
import { useAuth, useCourseConditions, useHydrated, useTheme } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import type { CourseConditions } from "@/lib/domain/types";
import { PhoneFrame, SCREEN_H, SCREEN_W } from "./PhoneFrame";

/** Den statiske demosiden tegner appen direkte i rammen og styrer ruteren selv. */
export interface InlineApp {
  render: () => ReactNode;
  navigate: (path: string) => void;
}

/**
 * /demo: appen på en iPhone, med et panel ved siden av (som SafeGolf-demoen i Fairview).
 * Panelet og appen i rammen deler mock-lagringen (localStorage), så det panelet gjør, ser appen med en gang.
 * Blokkert i produksjon av proxy.ts, og tegner ingenting om tjenestene ikke er i demomodus.
 */
export function DemoStage({ inline }: { inline?: InlineApp } = {}) {
  const t = useT();
  const services = getServices();
  const hydrated = useHydrated();
  const clubs = services.clubs.list();
  const [slug, setSlug] = useState(clubs[0]!.slug);
  const [round, setRound] = useState(0);
  const [scale, setScale] = useState(1);
  const [statusBar, setStatusBar] = useState({ color: "var(--ck-surface)", light: false });
  const [frameDark, setFrameDark] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const session = useAuth();
  const theme = useTheme();
  const course = useCourseConditions(slug);
  const club = services.clubs.get(slug)!;

  // På en telefon blir en telefon i telefonen smått: åpne appen direkte.
  useEffect(() => {
    if (!inline && window.matchMedia("(max-width: 700px)").matches) window.location.replace(`/${slug}`);
  }, []);

  // Telefonen skal få plass i høyden uten at man må rulle.
  useEffect(() => {
    const measure = () => {
      const h = window.innerHeight - 64;
      const w = Math.min(window.innerWidth - 32, 560);
      setScale(Math.min(1, h / (SCREEN_H + 26), w / (SCREEN_W + 26)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // Statuslinja følger flaten øverst i appen (samme opphav, så vi kan lese den).
  useEffect(() => {
    const id = setInterval(() => {
      try {
        const root = inline ? document.documentElement : frameRef.current?.contentDocument?.documentElement;
        if (!root) return;
        const dark = root.dataset.theme === "dark";
        setFrameDark(dark);
        const color = root.dataset.statusbar ?? "var(--ck-surface)";
        const light = root.dataset.statusbar ? root.dataset.statusbarInk === "light" : dark;
        setStatusBar((prev) => (prev.color === color && prev.light === light ? prev : { color, light }));
      } catch {
        // Rammen laster akkurat nå.
      }
    }, 300);
    return () => clearInterval(id);
  }, []);

  if (services.mode !== "demo" || !services.demo) return null;

  const pickClub = (s: string) => {
    setSlug(s);
    if (inline) inline.navigate(`/${s}`);
    else setRound((n) => n + 1);
  };
  const setCourse = (patch: Partial<Omit<CourseConditions, "updatedAt">>) => services.courseStatus.update(slug, patch);
  const reset = () => {
    services.demo?.reset();
    services.preferences.setSelectedClub(null);
    services.preferences.setTheme("light");
    if (inline) inline.navigate(`/${slug}`);
    else setRound((n) => n + 1);
  };

  return (
    <div
      className="flex min-h-dvh items-center justify-center gap-[clamp(1.5rem,5vw,4.5rem)] p-8 text-white max-[900px]:flex-col max-[900px]:p-5"
      style={{ background: "radial-gradient(120% 80% at 18% 0%, color-mix(in oklab, var(--ck-accent) 14%, transparent) 0%, transparent 60%), var(--demo-stage)" }}
    >
      <PhoneFrame
        ref={frameRef}
        key={inline ? "inline" : round}
        src={hydrated && !inline ? `/${slug}` : undefined}
        title={fmt(t.demo.phoneTitle, { club: club.name })}
        scale={scale}
        statusBar={statusBar}
        dark={frameDark}
      >
        {inline?.render()}
      </PhoneFrame>

      <aside className="flex w-[min(27rem,40vw)] flex-col gap-6 max-[900px]:w-[min(30rem,100%)]">
        <ClubkeyLogo variant="negativ" height={34} className="self-start" />
        <p className="-mt-3 max-w-sm text-[15px] leading-relaxed text-white/65">{t.demo.lead}</p>

        <Group title={t.demo.club}>
          <div className="grid grid-cols-2 gap-2">
            {clubs.map((c) => (
              <Choice key={c.slug} active={c.slug === slug} onClick={() => pickClub(c.slug)}>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.colors.accent }} />
                  {c.shortName}
                </span>
                <span className="text-xs text-white/55">
                  {c.features.safegolf ? <SafeGolfLogo variant="negativ" height={10} className="mt-1 opacity-80" /> : t.demo.safegolfOff}
                </span>
              </Choice>
            ))}
          </div>
        </Group>

        <Group title={t.demo.account}>
          <div className="flex items-center gap-3">
            <p className="flex-1 text-sm text-white/70">
              {session ? fmt(t.demo.signedInAs, { name: `${session.profile.firstName} ${session.profile.lastName}` }) : t.demo.signedOut}
            </p>
            {session ? (
              <PanelButton onClick={() => services.auth.signOut()}>{t.demo.signOut}</PanelButton>
            ) : (
              <PanelButton onClick={() => services.auth.signInWithVipps(slug)}>{t.demo.signIn}</PanelButton>
            )}
          </div>
        </Group>

        <Group title={`${t.demo.course} · ${club.shortName}`}>
          <div className="flex flex-wrap gap-2">
            <Toggle on={!!course?.cartBan} onClick={() => setCourse({ cartBan: !course?.cartBan })}>{t.demo.cartBan}</Toggle>
            <Toggle on={!!course?.winterGreens} onClick={() => setCourse({ winterGreens: !course?.winterGreens })}>{t.demo.winterGreens}</Toggle>
            <Toggle on={course ? !course.open : false} onClick={() => setCourse({ open: !course?.open })}>{t.demo.closed}</Toggle>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <PanelButton disabled title={t.demo.lightningSoon}>{t.demo.lightning}</PanelButton>
            <PanelButton disabled title={t.demo.orderReadySoon}>{t.demo.orderReady}</PanelButton>
          </div>
          <p className="text-xs text-white/45">
            {t.demo.lightningSoon} {t.demo.orderReadySoon}
          </p>
        </Group>

        <Group title={t.demo.theme}>
          <div className="flex gap-2">
            {(["light", "dark", "auto"] as const).map((id) => (
              <Choice key={id} active={theme === id} onClick={() => services.preferences.setTheme(id)}>
                {id === "auto" ? t.me.themeAuto : id === "light" ? t.me.themeLight : t.me.themeDark}
              </Choice>
            ))}
          </div>
        </Group>

        <div className="mt-2 flex flex-col gap-3">
          <PanelButton onClick={reset}>{t.demo.reset}</PanelButton>
          <p className="max-w-sm text-xs leading-relaxed text-white/45">{t.demo.foot}</p>
        </div>
      </aside>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-xs font-bold tracking-[0.14em] text-white/45 uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-h-11 flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left text-[15px] font-semibold transition-colors ${
        active ? "border-accent bg-white/10" : "border-white/15 bg-white/[.04] hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
        on ? "border-accent bg-accent/15 text-accent" : "border-white/15 text-white/80 hover:bg-white/10"
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${on ? "bg-accent" : "bg-white/30"}`} aria-hidden />
      {children}
    </button>
  );
}

function PanelButton({ children, onClick, disabled, title }: { children: ReactNode; onClick?: () => void; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="inline-flex min-h-11 items-center self-start rounded-full border border-white/20 px-5 text-sm font-semibold hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
