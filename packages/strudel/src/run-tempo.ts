// The tempo an editor run starts at, set in its `beforeEval` before the code runs (so a `setcpm` line in the code
// still wins): inside a walkthrough, the scope's tempo (her helper's `setCpm`, or the last a step set); otherwise a unit
// song's own tempo and meter, else the lesson's or sketch's default BPM; null leaves the scheduler as it is.
import { bpmToCps } from "@oak/theory";

type Meter = Parameters<typeof bpmToCps>[1];

export interface RunTempoInput {
  /** `walkthroughCps()`: non-null only while a walkthrough scope is active and has a tempo. */
  scopeCps: number | null;
  song: { bpm: number; meter: Meter } | null;
  defaultBpm: number;
  meter: Meter;
}

export function runCps({ scopeCps, song, defaultBpm, meter }: RunTempoInput): number | null {
  if (scopeCps !== null) return scopeCps;
  const bpm = song ? song.bpm : defaultBpm;
  return bpm > 0 ? bpmToCps(bpm, song ? song.meter : meter) : null;
}
