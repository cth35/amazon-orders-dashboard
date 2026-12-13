/** Bandeau de chiffres clés séparés par des filets, à la manière d'un registre. */
export interface LedgerItem {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}

const COLS: Record<number, string> = {
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
};

export function Ledger({ items, cols = 4 }: { items: LedgerItem[]; cols?: 4 | 5 }) {
  return (
    <div
      className={`grid gap-px overflow-hidden rounded-lg border border-ink-700 bg-ink-700 sm:grid-cols-2 ${COLS[cols]}`}
    >
      {items.map((item) => (
        <div key={item.label} className="bg-ink-950 p-3">
          <p className="text-xs text-paper-dim">{item.label}</p>
          <p className={`num mt-2 text-xl leading-none ${item.tone ?? "text-paper"}`}>{item.value}</p>
          {item.hint && <p className="mt-2 text-xs text-paper-dim">{item.hint}</p>}
        </div>
      ))}
    </div>
  );
}
