import type { MeterId } from "@oak/content-kit";
import { countedMeter } from "../lib/meter.ts";
import { countNames, counts } from "../listen/count-in.ts";

// The same pulse for both takes, with no markings from the actual notes.
// One bar stays in view, even in a narrow chat panel.
export function CountAlong({
  meter,
  bars,
  tick,
  lead,
  change,
}: {
  meter: MeterId;
  bars: number;
  tick: number;
  lead: boolean;
  change: (count: boolean) => void;
}) {
  const { num } = countedMeter(meter);
  const grouping = counts(meter)[0] ?? [num];
  const groups = countNames(meter, grouping);
  const bar = Math.floor(tick / num) - (lead ? 1 : 0);
  const counting = tick >= 0 && bar < 0;
  let index = 0;
  return (
    <div className="space-y-2 rounded-control border border-border bg-surface p-3" data-testid="count-along">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium tabular-nums text-text">
          {tick < 0
            ? "Tap along"
            : counting
              ? "Counting in"
              : bars > 1
                ? `Bar ${bar + 1} of ${bars}`
                : "Tap along"}
        </span>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={lead}
            onChange={(e) => change(e.target.checked)}
          />
          Count me in
        </label>
      </div>
      <div className="flex gap-2 text-xs tabular-nums">
        {groups.map((names, i) => (
          <div key={i} style={{ flex: names.length }} className="flex min-w-0 gap-0.5">
            {names.map((name, j) => {
              const id = index++;
              const current = tick >= 0 && tick % num === id;
              return (
                <span
                  key={j}
                  className={`flex h-7 min-w-0 flex-1 items-center justify-center rounded-sm ${current ? "bg-accent font-medium text-on-accent" : j === 0 ? "bg-surface-2 font-semibold text-text" : "bg-surface-2 text-text-2"}`}
                  data-pulse={id}
                  aria-current={current ? "step" : undefined}
                >
                  {name}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
