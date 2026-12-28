"use client";
import { useEffect, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { IconCheck, IconClose } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { CODE_LIVES_MS, type BonusPrize, type Coupon } from "@/lib/domain/bonus";
import { capitalize } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { Overlay, QrCode } from "./parts";

/** Så fort ser man at kupongen er utlevert. */
const ASK_MS = 5_000;

/** Kupongen til den som jobber i klubben. Koden byttes hvert halve minutt, og siden ser selv når kupongen er utlevert. */
export function CouponOverlay({ of: p, when, onClose }: { of: BonusPrize; when: string; onClose: () => void }) {
  const slug = useClub().syntriq!.slug;
  const s = useT().live.bonus.prizes;
  const [coupon, setCoupon] = useState<Coupon>();
  const [offline, setOffline] = useState(false);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    let on = true;
    let timer: ReturnType<typeof setTimeout>;
    let last = -Infinity;
    const ask = async () => {
      let wait = ASK_MS;
      if (document.visibilityState === "visible")
        try {
          const got = await getServices().bonus.coupon(slug, p.id);
          if (!on) return;
          last = performance.now();
          setCoupon(got);
          setOffline(false);
          if (typeof got === "string") return;
          setLeft(got.seconds);
          wait = Math.min(ASK_MS, got.seconds * 1000 + 300);
        } catch {
          if (!on) return;
          // En kode som er for gammel, skal ikke stå der.
          if (performance.now() - last > CODE_LIVES_MS) {
            setCoupon(undefined);
            setOffline(true);
          }
        }
      timer = setTimeout(ask, wait);
    };
    void ask();
    const tick = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    let lock: WakeLockSentinel | undefined;
    navigator.wakeLock?.request("screen").then((l) => void (on ? (lock = l) : l.release())).catch(() => {});
    return () => {
      on = false;
      clearTimeout(timer);
      clearInterval(tick);
      void lock?.release().catch(() => {});
    };
  }, [slug, p.id]);

  return (
    <Overlay label={p.name} onClose={onClose}>
      <button type="button" onClick={onClose} aria-label={s.close} className="grid h-11 w-11 flex-none place-items-center self-end rounded-full bg-glass-soft"><IconClose size={20} /></button>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 pb-10 text-center">
        {coupon === "used" ? (
          <div role="status" className="flex flex-col items-center gap-4">
            <span aria-hidden className="ck-pop grid h-24 w-24 place-items-center rounded-full bg-sg-signal text-sg-green-deep"><IconCheck size={48} strokeWidth={2.8} /></span>
            <h2 className="m-0 text-[30px] leading-tight font-bold">{s.done}</h2>
            <p className="m-0 text-[17px]">{p.name}</p>
            <p className="m-0 text-[14px] text-muted">{s.doneText}</p>
            <PillButton variant="white" size="lg" onClick={onClose}>{s.close}</PillButton>
          </div>
        ) : (
          <>
            <h2 className="m-0 text-[30px] leading-tight font-bold">{p.name}</h2>
            {typeof coupon === "string" ? (
              <p role="status" className="m-0 text-[16px]">{coupon === "later" ? [s.later, when && capitalize(when)].filter(Boolean).join(". ") + "." : s.over + "."}</p>
            ) : (
              <>
                {coupon ? (
                  <QrCode text={coupon.code} label={fmt(s.qrLabel, { name: p.name })} className="w-full max-w-[min(320px,52vh)]" />
                ) : (
                  <div role="status" className="glass grid aspect-square w-full max-w-[min(320px,52vh)] place-items-center rounded-[18px] p-6 text-[15px] text-muted">{offline ? s.offline : s.loading}</div>
                )}
                <p className="m-0 max-w-[320px] text-[15px]">{s.qr}</p>
                <p className="m-0 min-h-5 text-[13px] text-muted tabular">{coupon && left > 0 ? fmt(s.next, { n: left }) : ""}</p>
              </>
            )}
          </>
        )}
      </div>
    </Overlay>
  );
}
