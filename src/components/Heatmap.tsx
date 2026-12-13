import type { HeatCell } from "../lib/types";
import { WEEKDAYS } from "../lib/format";

export function Heatmap({ data }: { data: HeatCell[] }) {
  const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  let max = 0;
  for (const cell of data) {
    const row = (cell.weekday + 6) % 7; // SQLite : 0 = dimanche -> index 6
    grid[row][cell.hour] = cell.orders;
    max = Math.max(max, cell.orders);
  }

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[620px]">
        <div className="mb-2 grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 text-[10px] text-paper-dim">
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="text-center">
              {h % 3 === 0 ? `${h}h` : ""}
            </span>
          ))}
        </div>
        {grid.map((row, d) => (
          <div key={d} className="mb-1 grid grid-cols-[44px_repeat(24,minmax(0,1fr))] items-center gap-1">
            <span className="text-xs text-paper-dim">{WEEKDAYS[d]}</span>
            {row.map((value, h) => (
              <div
                key={h}
                title={`${WEEKDAYS[d]} ${h}h : ${value} commande(s)`}
                className="aspect-square rounded-[3px]"
                style={{
                  backgroundColor:
                    value > 0
                      ? `rgb(var(--c-accent) / ${0.12 + 0.88 * (value / max)})`
                      : "rgb(var(--c-ink-700) / 0.6)",
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
