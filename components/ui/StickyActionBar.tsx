import type { ReactNode } from "react";

/**
 * Den faste linja nederst på detaljsidene (i stedet for bunnmenyen): mørkt glass, sammendraget til venstre og en
 * stor grønn knapp (54 px) til høyre. Siden over må ha plass nederst (`STICKY_SPACE`).
 */
export const STICKY_SPACE = "calc(110px + env(safe-area-inset-bottom))";

export function StickyActionBar({ summary, action }: { summary: ReactNode; action: ReactNode }) {
  return (
    <div
      className="blur-bar fixed inset-x-0 bottom-0 z-30 border-t border-divider bg-sticky"
      style={{ paddingBottom: "calc(28px + env(safe-area-inset-bottom) * 0.4)" }}
    >
      <div className="mx-auto flex max-w-xl items-center gap-3 px-4 pt-3">
        <div className="flex min-w-0 flex-1 flex-col">{summary}</div>
        {action}
      </div>
    </div>
  );
}
