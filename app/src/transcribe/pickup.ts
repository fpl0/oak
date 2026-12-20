import { type MeterId, nearest, type PickupSpec } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import type { BarGrid, Loop } from "./grid.ts";

/** A pickup lives at the END of a Strudel cycle. The marked first downbeat
 * stays bar 1, and all waveform/section times stay in the original file. */
export interface RecordingPickup {
  beats: number;
  spec: PickupSpec;
  fraction: number;
  label: string;
  example: string;
}

export function pickupChoices(meter: MeterId): RecordingPickup[] {
  const spec = METERS[meter];
  const compound = spec.tempoUnit === "dottedQuarter";
  const parts = compound ? 3 : spec.tempoUnit === "eighth" ? 1 : 2;
  const unit = compound ? "big beat" : spec.tempoUnit === "eighth" ? "eighth note" : "beat";
  const slots = spec.unitsPerBar * parts;
  return Array.from({ length: slots - 1 }, (_, i) => {
    const n = i + 1;
    const beats = n / parts;
    const whole = Math.floor(beats);
    const rest = n % parts;
    const amount = String(whole || "") + (!rest ? "" : parts === 2 ? "½" : rest === 1 ? "⅓" : "⅔");
    const cells = n % parts === 0 ? spec.unitsPerBar : slots;
    const pickupCells = n % parts === 0 ? beats : n;
    const notes = Array.from({ length: cells }, (_, j) => (j < cells - pickupCells ? "~" : "g4"));
    return {
      beats,
      spec: { units: nearest(beats, 96) },
      fraction: n / slots,
      label: `${amount} ${unit}${beats > 1 ? "s" : ""}`,
      example: `mel: note("<[${notes.join(" ")}] c5>")`,
    };
  });
}

export function recordingPickup(
  grid: BarGrid | null,
  meter: MeterId,
  beats?: number | null,
): RecordingPickup | null {
  if (!beats || !grid || grid.downbeatS <= 0) return null;
  return pickupChoices(meter).find((p) => Math.abs(p.beats - beats) < 1e-6) ?? null;
}

export function pickupLoop(grid: BarGrid, duration: number): Loop | null {
  if (!grid.pickupFraction || !(duration > grid.downbeatS)) return null;
  return {
    startS: Math.max(0, grid.downbeatS - grid.barSec * grid.pickupFraction),
    endS: Math.min(duration, grid.downbeatS + grid.barSec),
  };
}
