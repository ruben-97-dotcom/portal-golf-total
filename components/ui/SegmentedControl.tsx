"use client";

/** Faner i en grå beholder («I dag · Book · Klubben»). Den aktive er hvit med en liten skygge. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  idPrefix,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  idPrefix: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-line p-1">
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${o.id}`}
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            onClick={() => onChange(o.id)}
            className={`h-11 rounded-xl text-[15px] font-bold transition-colors ${active ? "bg-surface text-ink shadow-tab" : "text-ink-2"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
