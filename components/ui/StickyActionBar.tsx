"use client";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useSheetFooter } from "./Sheet";

/**
 * Den faste linja nederst på detaljsidene (i stedet for bunnmenyen): mørkt glass, sammendraget til venstre og en
 * stor grønn knapp (54 px) til høyre. Siden over må ha plass nederst (`STICKY_SPACE`). I et ark (`Sheet`) står den nederst i arket.
 */
export const STICKY_SPACE = "calc(110px + env(safe-area-inset-bottom))";

export function StickyActionBar({ summary, action }: { summary: ReactNode; action: ReactNode }) {
  const sheet = useSheetFooter();
  const bar = (
    <div
      className={`border-t border-divider bg-sticky ${sheet === undefined ? "blur-bar fixed inset-x-0 bottom-0 z-30" : ""}`}
      style={{ paddingBottom: sheet === undefined ? "calc(28px + env(safe-area-inset-bottom) * 0.4)" : "calc(var(--bottom) + 14px)" }}
    >
      <div className="mx-auto flex max-w-xl items-center gap-3 px-4 pt-3">
        <div className="flex min-w-0 flex-1 flex-col">{summary}</div>
        {action}
      </div>
    </div>
  );
  if (sheet === undefined) return bar;
  return sheet && createPortal(bar, sheet);
}
