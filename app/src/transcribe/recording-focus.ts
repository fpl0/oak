import type { MeterId } from "@oak/content-kit";
import { BASS_HZ, bassGain, FOCUS_BANDS, FOCUS_Q_DB } from "./bass-level.ts";
import { type BarGrid, barAt, gridTicks, type Loop, STORED_TIME_TOLERANCE, timeOfBar } from "./grid.ts";

export type RecordingFocus = "full" | keyof typeof FOCUS_BANDS;

export const FOCUS_NAMES = {
  full: "Full sound",
  low: "Low end",
  middle: "Middle notes",
  upper: "Above the bass",
} as const satisfies Record<RecordingFocus, string>;

/** Keep the boundary tied to the transposed recording. The same bass note
 * still gets through if a learner raises it an octave to sing along. */
export function focusFrequency(semitones: number, cents: number) {
  return BASS_HZ * 2 ** ((semitones + cents / 100) / 12);
}

/** Only the recording flows through this bus. Leave the CodeMirror draft and
 * the pitch reference on their own path. Switching does not restart the clock. */
export function recordingBus(context: AudioContext, output: AudioNode, buffer: AudioBuffer) {
  const input = context.createGain();
  const levels = {
    full: context.createGain(),
    low: context.createGain(),
    upper: context.createGain(),
    middle: context.createGain(),
  };
  const filters = new Map<BiquadFilterNode, number>();
  input.connect(levels.full);
  for (const part of ["low", "middle", "upper"] as const) {
    levels[part].gain.value = 0;
    let last: AudioNode = input;
    for (const [type, hz] of FOCUS_BANDS[part]) {
      for (let i = 0; i < 2; i++) {
        const filter = context.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = hz;
        filter.Q.value = FOCUS_Q_DB;
        last.connect(filter);
        last = filter;
        filters.set(filter, hz);
      }
    }
    last.connect(levels[part]);
  }
  for (const level of Object.values(levels)) level.connect(output);
  return {
    input,
    focus(part: RecordingFocus) {
      const gain = part === "low" || part === "middle" ? bassGain(buffer, part) : 1;
      for (const [name, level] of Object.entries(levels))
        level.gain.setTargetAtTime(part === name ? gain : 0, context.currentTime, 0.008);
    },
    tune(semitones: number, cents: number) {
      for (const [filter, hz] of filters)
        filter.frequency.setTargetAtTime(
          (hz * focusFrequency(semitones, cents)) / BASS_HZ,
          context.currentTime,
          0.01,
        );
    },
    dispose() {
      input.disconnect();
      for (const node of [...filters.keys(), ...Object.values(levels)]) node.disconnect();
    },
  };
}

export interface BeatPair {
  loop: Loop;
  bar: number;
  beat: number;
}

/** Beat numbers come from the same ticks as the waveform. Two dotted beats
 * span 6/8. In 7/8 a group of three is longer than a group of two. */
export function beatPair(
  grid: BarGrid,
  meter: MeterId | null,
  duration: number,
  at: number,
  offset = 0,
  grouping?: readonly number[],
): BeatPair | null {
  if (!(grid.barSec > 0) || !(duration > grid.downbeatS) || !Number.isFinite(at)) return null;
  const ticks = gridTicks(meter, "straight", grouping)
    .filter((t) => t.kind === "beat")
    .map((t) => t.at);
  if (!ticks.length) return null;
  const pos = Math.max(0, barAt(grid, at + STORED_TIME_TOLERANCE));
  const index =
    Math.floor(pos) * ticks.length +
    Math.max(
      0,
      ticks.findLastIndex((t) => t <= pos % 1),
    ) +
    offset;
  if (index < 0) return null;
  const tickTime = (n: number) =>
    timeOfBar(grid, Math.floor(n / ticks.length) + (ticks[n % ticks.length] ?? 0));
  const begin = tickTime(index);
  const end = tickTime(index + 2);
  if (end > duration + STORED_TIME_TOLERANCE) return null;
  return {
    loop: { startS: begin, endS: Math.min(duration, end) },
    bar: Math.floor(index / ticks.length) + 1,
    beat: 1 + (index % ticks.length),
  };
}
