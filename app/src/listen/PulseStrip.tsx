import type { MeterId } from "@oak/content-kit";
import { countedMeter, pulseWeight } from "../lib/meter.ts";
import { countNames, counts } from "./count-in.ts";

/** One segment per tempo pulse. A beat in 6/8 lasts three eighths.
 * Leave the group boundaries unmarked during a blind comparison. */
export function PulseStrip({
  bars,
  meter = "4/4",
  grouping,
  pulse,
  blind = false,
}: {
  bars: number;
  meter: MeterId | undefined;
  pulse: number | null;
  grouping?: readonly number[] | undefined;
  blind?: boolean;
}) {
  const m = countedMeter(meter, grouping);
  const units = m.unitsPerBar;
  return (
    <span className="flex gap-2" aria-hidden data-testid="pulse-strip">
      {Array.from({ length: bars }, (_, bar) => (
        <span key={bar} className="flex min-w-0 flex-1 items-center gap-0.5">
          {Array.from({ length: units }, (_, i) => {
            const weight = blind ? "plain" : pulseWeight(m, i);
            const at = bar * units + i;
            return (
              <span
                key={i}
                data-pulse={at}
                data-current={pulse === at || undefined}
                data-weight={weight}
                className={`min-w-0 flex-1 rounded-full ${pulse !== null && at <= pulse ? "bg-accent" : "bg-surface-2"} ${pulse === at ? "h-2.5" : "h-1.5"} ${weight === "group" ? "ml-1" : ""}`}
              />
            );
          })}
        </span>
      ))}
    </span>
  );
}

/** After the comparison a count-in can reinforce the feel, or set up a
 * different one. Keep the two buttons of an ear test free of visual clues. */
export function CountChoice({
  meter,
  value,
  change,
  counting,
  leadClicks = 0,
  countAt,
  disabled,
}: {
  meter: MeterId | undefined;
  value: string;
  change: (s: string) => void;
  counting: boolean;
  /** A pickup takes over after this many written units of the count-in. */
  leadClicks?: number;
  /** Zero-based written unit inside the lead-in, including each eighth in compound time. */
  countAt?: number | null;
  disabled?: boolean;
}) {
  if (!meter) return null;
  const label = leadClicks ? "Count up to pickup" : "Count in one bar";
  const grouping = counts(meter).find((g) => g.join("+") === value);
  const names = countNames(meter, grouping ?? []);
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm text-text-2">
      {label}
      <select
        className="rounded-control border border-control-border bg-control px-2 py-1 text-text"
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">Off</option>
        {counts(meter).map((g) => (
          <option key={g.join("+")} value={g.join("+")}>
            {g.length === 1
              ? leadClicks
                ? `${leadClicks} ${leadClicks === 1 ? "click" : "clicks"}`
                : `${g[0]} beats`
              : g.join("+")}
          </option>
        ))}
      </select>
      {grouping ? (
        <span className={counting ? "font-medium text-accent" : ""}>
          {counting ? "Counting in · " : ""}
          {grouping.flatMap((size, group) => {
            const start = grouping.slice(0, group).reduce((a, b) => a + b, 0);
            const length = leadClicks ? Math.max(0, Math.min(size, leadClicks - start)) : size;
            return Array.from({ length }, (_, i) => (
              <span key={start + i}>
                {i ? " " : group ? " | " : ""}
                <span
                  data-count-at={start + i}
                  aria-current={start + i === countAt ? "step" : undefined}
                  className={start + i === countAt ? "rounded-sm bg-accent text-on-accent" : undefined}
                >
                  {names[group]?.[i]}
                </span>
              </span>
            ));
          })}
          {leadClicks > 0 && " → pickup"}
        </span>
      ) : null}
    </label>
  );
}
