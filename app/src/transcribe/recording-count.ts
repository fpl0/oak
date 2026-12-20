import type { MeterId } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { countedMeter, meterWithCount, pulseWeight } from "../lib/meter.ts";
import {
  type BarGrid,
  BPM_MAX,
  BPM_MIN,
  barAt,
  clampRate,
  type GridFeel,
  gridTicks,
  STORED_TIME_TOLERANCE,
  timeOfBar,
} from "./grid.ts";

export function tapCue(meter: MeterId, grouping?: readonly number[]) {
  const m = countedMeter(meter, grouping);
  const count = m.grouping.join("+");
  if (m.tempoUnit === "dottedQuarter")
    return `Tap the numbers in “${Array.from({ length: m.unitsPerBar }, (_, i) => `${i + 1} la li`).join(", ")}”. Each tap lasts three little ticks (a dotted quarter).`;
  if (m.tempoUnit === "eighth")
    return `Tap every tick in ${m.grouping.map((n) => (n === 2 ? "1 2" : "1 2 3")).join(" | ")}. Those groups make ${count} eighths.`;
  const lean = meter === "5/4" ? ` Lean on 1 and ${(m.grouping[0] ?? 3) + 1} for groups of ${count}.` : "";
  return `Tap ${Array.from({ length: m.unitsPerBar }, (_, i) => i + 1).join(", ")}, then start again at 1.${lean}`;
}

export const countLabel = (meter: MeterId, grouping?: readonly number[]) =>
  meterWithCount(countedMeter(meter, grouping));

/** Keep the same physical bars. The speed of an audition never changes the
 * project tempo. Only the displayed tempo is rounded to Oak's stored precision. */
export function countBpm(grid: BarGrid, meter: MeterId) {
  // Display tenths, but retain the bar duration when e.g. three quarters become two dotted quarters.
  const raw = (60 * METERS[meter].unitsPerBar) / grid.barSec;
  const tenth = Math.round(raw * 10) / 10;
  const bpm = Math.abs(tenth - raw) < 1e-8 ? tenth : Math.round(raw * 1e10) / 1e10;
  return bpm >= BPM_MIN && bpm <= BPM_MAX ? bpm : null;
}

export function countedSpan(grid: BarGrid, duration: number, anchor: number) {
  if (!(grid.barSec > 0) || !Number.isFinite(grid.barSec) || !Number.isFinite(anchor)) return null;
  const full = Math.floor(barAt(grid, duration) + 1e-6);
  if (full < 1) return null;
  const bar = Math.min(full - 1, Math.max(0, Math.floor(barAt(grid, anchor + STORED_TIME_TOLERANCE))));
  const bars = Math.min(2, full - bar);
  return { bar, bars, start: timeOfBar(grid, bar), sec: grid.barSec };
}
export type CountSpan = NonNullable<ReturnType<typeof countedSpan>>;

/** Generate the lead-in and overlay from exactly the same ticks as the
 * waveform. In 5/4 and the odd eighths there is a secondary group accent. */
export function countPattern(id: MeterId, feel: GridFeel, grouping?: readonly number[]) {
  const meter = countedMeter(id, grouping);
  const ticks = gridTicks(id, feel, meter.grouping);
  let pulse = 0;
  return ticks.map(({ at, label, kind }, i) => {
    const accent =
      i === 0
        ? "down"
        : kind === "off"
          ? "division"
          : meter.tempoUnit === "eighth" || pulseWeight(meter, pulse) === "group"
            ? "group"
            : "beat";
    if (kind === "beat") pulse++;
    return { at, accent, label } as const;
  });
}

/** The same number of equally spaced taps, each split two or three ways.
 * A grouped nine has unequal taps, so it can't stand in for regular 9/8. */
export function divisionPair(meter: MeterId) {
  if (meter === "2/4" || meter === "6/8") return ["2/4", "6/8"] as const;
  if (meter === "3/4" || meter === "9/8") return ["3/4", "9/8"] as const;
  if (meter === "4/4" || meter === "12/8") return ["4/4", "12/8"] as const;
  return null;
}

/** One timeline for both the audible count and the highlighted syllables.
 * In the comparison the recording starts immediately, then the very same
 * bar repeats. Always compare even divisions, regardless of grid swing. */
export function countPlan(
  span: CountSpan,
  meter: MeterId,
  feel: GridFeel,
  speed: number,
  compare: boolean,
  offset = 0,
  grouping?: readonly number[],
) {
  const rate = clampRate(speed);
  const pair = compare && divisionPair(meter);
  const index = pair && span.bars > 1 && offset === 1 ? 1 : 0;
  const ticks = countPattern(meter, feel, grouping);
  const frames = pair
    ? pair.map((id, pass) => ({
        label: `Bar ${span.bar + index + 1} · ${id} · ${pass + 2} per beat`,
        ticks: countPattern(id, "straight"),
      }))
    : Array.from({ length: 1 + span.bars }, (_, i) => ({
        label: i === 0 ? "Count in" : `Bar ${span.bar + i}`,
        ticks,
      }));
  return {
    rate,
    sec: span.sec / rate,
    start: span.start + index * span.sec,
    index,
    lead: pair ? 0 : 1,
    repeat: !!pair,
    frames,
  };
}
export type CountPlan = ReturnType<typeof countPlan>;

/** The alternatives always have the same bar length and first downbeat.
 * A sustained sound could fit either grouping. Ask for audible evidence
 * from the middle of the bar, and leave room for more than one reading. */
export function countQuestion(meter: MeterId) {
  if (meter === "3/4" || meter === "6/8")
    return "Try 3/4 and 6/8 above. Do the six ticks fall into three pairs or two groups of three?";
  if (meter === "9/8") return "Do you hear three equal groups, or a longer group among shorter ones?";
  if (meter === "5/4" || METERS[meter].tempoUnit === "eighth")
    return "Try moving the long group. Which clicks line up with the bass or drums?";
  return "Do new notes land on the lighter beats or between them? Try a busier bar if both counts fit.";
}
