import type { MeterId } from "@oak/content-kit";
import { Button } from "../ui/kit/Button.tsx";
import type { BarGrid } from "./grid.ts";
import { pickupChoices, pickupLoop, type RecordingPickup } from "./pickup.ts";
import { auditionRecording } from "./recording.ts";
import type { TranscribeTransport } from "./transport.ts";

export function PickupChoice({
  grid,
  meter,
  pickup,
  transport,
  duration,
  disabled,
  onChange,
}: {
  grid: BarGrid;
  meter: MeterId;
  pickup: RecordingPickup | null;
  transport: TranscribeTransport | null;
  duration: number;
  disabled: boolean;
  onChange(beats: number | null): void;
}) {
  const loop = pickupLoop(grid, duration);
  return (
    <>
      <label className="flex items-center gap-2 font-medium">
        Pickup before bar 1
        <select
          className="rounded-control border border-border bg-surface px-2 py-1 text-text"
          data-testid="draft-pickup"
          value={pickup?.beats ?? ""}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">None</option>
          {pickupChoices(meter).map((choice) => (
            <option key={choice.label} value={choice.beats}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
      {pickup && (
        <div
          className="flex w-full flex-wrap items-center gap-3 rounded-control bg-surface p-3"
          data-testid="pickup-example"
        >
          <div className="min-w-[min(100%,18rem)] flex-1">
            <p>
              Write the pickup at the end of bar 0. Start each part that waits for bar 1 with a full bar of
              rest. This setting moves the clock and leaves your code alone.
            </p>
            <p className="mt-1 text-text">
              Try <code className="break-words">{pickup.example}</code> and replace the notes you hear
              differently.
            </p>
            <details className="mt-1">
              <summary className="cursor-pointer">How do I keep the band in time?</summary>
              <p>
                In a pattern with one item per bar, add <code>~</code> as the first item. For example,{" "}
                <code>{'bass: note("<~ f2 c2>")'}</code> waits through the pickup, then plays F in bar 1 and C
                in bar 2. Add that same rest to a separate rhythm such as <code>{'.struct("<~ x x>")'}</code>.
                Play both together and listen for the first downbeat.
              </p>
            </details>
            {grid.barSec * pickup.fraction - grid.downbeatS > 0.03 && (
              <p>The file starts partway through this pickup. Check the length and your bar 1 marker.</p>
            )}
          </div>
          {loop && transport && (
            <Button
              size="sm"
              variant="secondary"
              disabled={disabled}
              onClick={() => void auditionRecording(transport, loop, loop.startS, true)}
            >
              Loop pickup and bar 1
            </Button>
          )}
        </div>
      )}
    </>
  );
}
