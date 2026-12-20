import type { Transcription } from "@oak/api";
import { type NEvent, R, type Rat, rat } from "@oak/content-kit";
import { barSeconds, METERS } from "@oak/theory";
import type { Recording } from "./catalog.ts";

export type ReadingGrid = Pick<Transcription, "key" | "meter"> & {
  bpm?: number | null | undefined;
  downbeatS?: number | null | undefined;
};

/** A player can hear every attack and still group the same taps into
 * different bars. Preserve those attacks when comparing by ear. A tempo
 * guess that drifts is a separate problem for the count check. */
export function grouping(r: Recording, take: ReadingGrid) {
  const meter = take.meter;
  const bpm = take.bpm;
  const unchanged = { bars: r.bars, ratio: rat(1), adjusted: false, cue: "" };
  if (!meter || !bpm) return unchanged;
  if ((take.downbeatS ?? 0) > 0.1)
    return {
      ...unchanged,
      cue: "Your grid has a lead-in. This check compares written bars from the start. Check the first beat before moving notes.",
    };
  if (Math.abs(barSeconds(bpm, meter) / barSeconds(r.bpm, r.meter) - 1) <= 0.02) return unchanged;
  if (Math.abs(bpm / r.bpm - 1) > 0.02)
    return {
      ...unchanged,
      cue: "Your bars and Oak’s bars take different amounts of time. This check compares one written bar at a time. Check your count before changing the notes.",
    };
  const perBar = METERS[meter].unitsPerBar;
  const pulse = METERS[r.meter].unitsPerBar;
  const ratio = rat(perBar, pulse);
  const bars = Math.ceil((r.bars * pulse) / perBar);
  return {
    ratio,
    bars,
    adjusted: true,
    cue: `The pulse matches. You group ${perBar} beats per bar and Oak groups ${pulse}. Comparing by beat across ${bars} of your bars. Bar numbers below use Oak’s count.`,
  };
}

export function toRecordingTime(events: NEvent[], ratio: Rat, bars: number) {
  if (R.eq(ratio, [1, 1])) return events;
  const end = rat(bars);
  return events.flatMap((e): NEvent[] => {
    const onset = R.mul(e.onset, ratio);
    if (!R.lt(onset, end)) return [];
    const dur = R.mul(e.dur, ratio);
    const clipDur = R.min(R.mul(e.clipDur ?? e.dur, ratio), R.sub(end, onset));
    return [{ ...e, onset, dur, clipDur }];
  });
}
