import type { AudioPlan } from "@oak/drills";
import { onTargetStart } from "../lib/listening-plan.ts";

export const STEP_HINT =
  "Hum the first note. A half step moves to the very next piano key, black or white. A whole step skips one key. Listen for how far the second note moves.";

/** Drive the two labels from the player's clock, including after a cold preload. */
export function labelStepExamples(
  clock: Pick<AudioContext, "currentTime">,
  startAt: number,
  wholeAt: number,
  done: Promise<void>,
  update: (label: string) => void,
) {
  onTargetStart(clock, startAt, done, () => update("Half step"));
  onTargetStart(clock, startAt + wholeAt, done, () => update("Whole step"));
}

/** Two examples in a fixed order. Only the starting pitch, direction, timbre
 * and rhythm come from the question. Neither example identifies the answer. */
export function stepExamples(pair: AudioPlan | null) {
  if (pair?.events.length !== 2) return null;
  const [first, second] = pair.events;
  if (!first || !second || second.at <= first.at) return null;
  const a = first.value.note;
  const b = second.value.note;
  if (typeof a !== "number" || typeof b !== "number" || ![1, 2].includes(Math.abs(b - a))) return null;
  const direction = Math.sign(b - a);
  const wholeAt = pair.durationSec + 0.6;
  const example = (size: number, offset: number) => [
    { ...first, at: first.at + offset },
    { ...second, at: second.at + offset, value: { ...second.value, note: a + size * direction } },
  ];
  return {
    label: "Half step, then whole step",
    wholeAt,
    plan: {
      events: [...example(1, 0), ...example(2, wholeAt)],
      durationSec: wholeAt + pair.durationSec,
      preload: pair.preload,
    },
  };
}
