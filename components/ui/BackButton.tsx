"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { useT } from "@/lib/i18n/useT";
import { IconChevronLeft } from "./icons";

const CLS = "glass grid h-[42px] w-[42px] place-items-center rounded-full text-white transition active:scale-95";

/** Rund glassknapp (42 px) med pil. Med `href` går den dit, ellers tilbake i historikken. */
export function BackButton({ href, label, icon: Icon = IconChevronLeft }: { href?: string; label?: string; icon?: ComponentType<{ size?: number; strokeWidth?: number }> }) {
  const t = useT();
  const router = useRouter();
  const aria = label ?? t.common.back;
  if (href) {
    return (
      <Link href={href} aria-label={aria} className={CLS}>
        <Icon size={20} strokeWidth={2.2} />
      </Link>
    );
  }
  return (
    <button type="button" aria-label={aria} onClick={() => router.back()} className={CLS}>
      <Icon size={20} strokeWidth={2.2} />
    </button>
  );
}

/** Samme glassknapp for andre handlinger (lagre, handlekurv). */
export function GlassIconButton({ label, onClick, pressed, children, size = 42 }: { label: string; onClick?: () => void; pressed?: boolean; children: React.ReactNode; size?: number }) {
  return (
    <button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick} className="glass relative grid place-items-center rounded-full text-white transition active:scale-95" style={{ width: size, height: size }}>
      {children}
    </button>
  );
}
