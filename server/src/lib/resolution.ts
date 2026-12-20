import type { DrillTrialRecord, SungResolution } from "@oak/api";

/** Asking for a resolution can leave a record with every note missed.
 * A partial take still counts with its original grade, even if it missed every target pitch. */
export function voicedResolution(trial: DrillTrialRecord): SungResolution | null {
  const resolution = trial.sungResolution;
  if (
    !resolution ||
    trial.response.skipped ||
    trial.revealed ||
    (trial.modality ?? "normal") !== "normal" ||
    resolution.skipped ||
    resolution.quiet ||
    !resolution.notes?.some((note) => Number.isFinite(note.midi))
  )
    return null;
  return resolution;
}
