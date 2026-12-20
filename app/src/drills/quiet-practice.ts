import type { FamilyDef } from "@oak/api";

/**
 * What free practice of a sung family does in Quiet mode: a family with a listening half (guide tones: "which voice
 * moves") runs, its sung trials heard in the head (`listening`); a family that is only sung waits (`waits`). Null
 * when the family needs no microphone or Quiet mode is off.
 */
export function quietPracticeOf(
  def: Pick<FamilyDef, "mic" | "alsoKind">,
  quiet: boolean,
): "listening" | "waits" | null {
  if (!quiet || def.mic !== true) return null;
  return def.alsoKind === "perceptual" ? "listening" : "waits";
}

/** Whether the Quiet-mode Space ("I heard it") shortcut is registered and active for this trial state. */
export function quietHeardShortcut(state: {
  imagining: boolean;
  quietSing: boolean;
  targetFailed: boolean;
  presenting: boolean;
  answering: boolean;
}): { registered: boolean; active: boolean } {
  return {
    registered: state.imagining || state.quietSing,
    active:
      state.imagining || (state.quietSing && !state.targetFailed && (state.presenting || state.answering)),
  };
}
