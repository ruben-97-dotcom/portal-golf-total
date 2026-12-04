import type { ReactNode } from "react";

/**
 * Det hvite arket over flyfotoet på forsiden. Starter 258 px fra toppen (pluss safe area) og går ned til bunnmenyen.
 * Siden selv scroller aldri; blir det trangt (lav skjerm, Safari med verktøylinjer), scroller arket internt.
 * Luft nederst så ingenting havner under den hevede SafeGolf-knappen.
 */
export function Sheet({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section
      aria-label={label}
      className="@container absolute inset-x-0 overflow-y-auto overscroll-contain rounded-t-[28px] bg-surface shadow-sheet"
      style={{ top: "calc(258px + env(safe-area-inset-top))", bottom: "calc(52px + env(safe-area-inset-bottom))" }}
    >
      <div className="mx-auto flex max-w-xl flex-col gap-3 px-4 pt-4 pb-11 [&>*]:flex-none">{children}</div>
    </section>
  );
}
