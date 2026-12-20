import type { LearnerProfile, LessonDef, StepDef } from "@oak/api";
import { trialAudio } from "@oak/drills";
import { openCategories, stimulusTrial } from "./grading.ts";

/** One normal-speed listen for the original guided batch, including each cue.
 * The planner already caches this batch. Redraws and retries never change the
 * estimate or reveal the duration of a replacement question. */
export function listeningSeconds(
  def: LessonDef,
  step: StepDef,
  profile: LearnerProfile,
  completed: ReadonlySet<string>,
): number | null {
  const ex = step.exercise;
  const count = step.earTrials;
  if (!count || !ex || ex.params || !("stimulus" in ex) || ex.stimulus?.src !== "generator") return null;
  const open = openCategories(ex.stimulus.family, def.id, (id) => completed.has(id));
  let seconds = 0;
  for (let i = 0; i < count; i++) {
    const trial = stimulusTrial(ex, def.id, i, profile, open, count);
    if (!trial) return null;
    const { cue, stimulus } = trialAudio(trial, ex.key ?? def.key ?? undefined);
    seconds += (cue?.durationSec ?? 0) + stimulus.durationSec;
  }
  return seconds;
}

/** Derive time left from question count alone. Individual clip lengths can
 * identify a meter or form. Hide the estimate entirely for a final question. */
export function earTiming(seconds: number | null, total: number, answered: number) {
  const remaining = total - answered;
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 60 || remaining < 2) return null;
  const halves = Math.max(1, Math.round((seconds * remaining) / total / 30));
  const duration = halves === 1 ? "30 sec" : `${Math.floor(halves / 2)}${halves % 2 ? "½" : ""} min`;
  return {
    halfway: answered === Math.ceil(total / 2),
    label: `About ${duration} of audio ${answered ? "left" : "total"} (one play each).`,
  };
}
