import type { Exercise } from "@oak/api";
import type { InputRuntime } from "./inputs.tsx";

export function extraReplays(ex: Exercise, rt: InputRuntime | InputRuntime[]): number {
  // Every question in an all-step has its own included plays. Calculate
  // excess per question at Check time, after the last Listen gesture.
  if (Array.isArray(rt))
    return ex.kind === "all"
      ? rt.reduce((n, r, i) => {
          const part = ex.parts[i];
          return n + (part ? extraReplays(part, r) : 0);
        }, 0)
      : 0;
  const replays = "cue" in ex && ex.cue ? ex.cue.replays : -1;
  return replays < 0 ? 0 : Math.max(0, rt.plays - 1 - replays);
}

/** Replaying the target as feedback counts towards a later retry only.
 * The already checked attempt is unaffected. */
export function recordTargetPlay(runtime: InputRuntime) {
  runtime.plays += 1;
  runtime.onPlaysChange?.(runtime.plays);
}
