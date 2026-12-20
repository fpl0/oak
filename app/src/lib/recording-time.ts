import type { MeterId } from "@oak/content-kit";
import { bpmToCps } from "@oak/theory";

/** Duration of one performance and the recorder's fixed release tail. */
export function recordingSeconds(bars: number, cps: number): number {
  return bars / (cps > 0 ? cps : 0.5) + 1.5;
}

export function albumTakeSeconds(bars: number, bpm: number, meter: MeterId): number {
  return recordingSeconds(bars, bpmToCps(bpm, meter));
}
