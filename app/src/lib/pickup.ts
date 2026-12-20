// A pickup occupies the end of code cycle zero. Keep whole-cycle coordinates for
// notation, saves and edits. The audio clock advances only through the heard span.
import type { MeterId, PickupSpec } from "@oak/content-kit";
import { METERS } from "@oak/theory";

export function pickupStart(meter: MeterId, pickup?: PickupSpec | null): number {
  if (!pickup) return 0;
  const [beats, denominator] = pickup.units;
  const slots = denominator * METERS[meter].unitsPerBar;
  // Divide once to preserve exact boundaries such as 2/3 on the Strudel clock.
  return beats > 0 && beats < slots && Number.isFinite(slots) ? (slots - beats) / slots : 0;
}

/** The lead-in counts written units (six eighths in 6/8), up to the pickup. */
export function leadClicks(meter: MeterId, start: number) {
  return Math.ceil(METERS[meter].num * start - 1e-9);
}

export function performanceWindow(from: number, bars: number, start = 0) {
  const skip = from === 0 && start > 0 && start < 1 && start < bars ? start : 0;
  return { from: from + skip, bars: bars - skip };
}

export function phraseLength(cycles: number, pickup = false) {
  const bars = cycles - Number(pickup);
  if (pickup && !bars) return "pickup only";
  return `${pickup ? "pickup + " : ""}${bars} ${bars === 1 ? "bar" : "bars"}`;
}
