/** Tallboks: stort tall i Barlow Condensed (28 px) og en kort forklaring under. Kortflate, kant, 18 px radius. */
export function StatBox({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-0 rounded-[18px] border border-line bg-surface px-3.5 pt-3 pb-3.5">
      <span className="block font-numbers text-[28px] leading-none font-bold tabular">{value}</span>
      <span className="mt-1.5 block text-[12px] leading-tight text-ink-2">{label}</span>
    </div>
  );
}
