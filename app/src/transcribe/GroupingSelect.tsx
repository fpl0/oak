import { METER_GROUPINGS, type MeterSpec } from "@oak/content-kit";
import { countedMeter } from "../lib/meter.ts";

/** Match Studio's metronome choices. An audition changes only the preview until adopted. */
export function GroupingSelect({
  meter,
  audition = false,
  busy = false,
  change,
}: {
  meter: MeterSpec;
  audition?: boolean;
  busy?: boolean;
  change(next: MeterSpec): void;
}) {
  const choices = METER_GROUPINGS[meter.id];
  if (!choices) return null;
  return (
    <label className="flex items-center gap-1 text-sm">
      {audition ? "Try a grouping" : "Group the count"}
      <select
        className="rounded-control border border-control-border bg-control px-1 py-1 text-text"
        disabled={busy}
        value={meter.grouping.join("+")}
        onChange={(e) => {
          const next = choices.find((g) => g.join("+") === e.target.value);
          if (next) change(countedMeter(meter.id, next));
        }}
      >
        {choices.map((g) => (
          <option key={g.join("+")} value={g.join("+")}>
            {g.join("+")}
          </option>
        ))}
      </select>
    </label>
  );
}
