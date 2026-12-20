import type { Trial } from "@oak/api";
import { trialAudio } from "@oak/drills";
import { degreeSemis, tonicMidi } from "../answers/scale.ts";
import { keyName } from "./passive.ts";
import { keyOfTrial, notesPlan, sequence, targetMidisOf } from "./plans.ts";

/** Some major-key contexts stop on V. Point only to a bass note in the
 * given chords. This guide must be independent of the unheard question. */
export function homeCueLocation(trial: Trial<unknown>): "first" | "last" | null {
  if (trial.family !== "fam.deg.fet-major" || trial.level !== 1) return null;
  const key = keyOfTrial(trial);
  if (key?.mode !== "major") return null;
  const bass = new Map<number, number>();
  for (const e of trial.events) {
    if (e.track !== "chords" || e.midi === null) continue;
    const at = e.onset[0] / e.onset[1];
    if (at >= Number(trial.params.cueBars)) continue;
    bass.set(at, Math.min(e.midi, bass.get(at) ?? Infinity));
  }
  if (bass.size < 2) return null;
  const root = tonicMidi(key.tonic) % 12;
  if ((bass.get(Math.max(...bass.keys())) ?? -1) % 12 === root) return "last";
  return (bass.get(0) ?? -1) % 12 === root ? "first" : null;
}

/** One finished question, with an explicit reference at the start of
 * both pairs. Preserve the register actually heard, including lower sol
 * and the higher tonic at the top of the introductory octave. */
export function degreeComparison(trial: Trial<unknown>, expected: string, chosen: string) {
  const cuePosition = homeCueLocation(trial);
  const key = keyOfTrial(trial);
  if (!cuePosition || !key || expected === chosen || !/^[135]$/.test(chosen) || !/^[135]$/.test(expected))
    return null;
  const home = tonicMidi(key.tonic);
  const [target, ...more] = targetMidisOf(trial);
  if (target === undefined || more.length || (target - home + 12) % 12 !== degreeSemis(expected)) return null;
  const cue = trialAudio(trial, key).cue;
  if (!cue) return null;
  const alt = home + degreeSemis(chosen);
  const contrast = alt > 72 ? alt - 12 : alt;
  const pairLabel = (midi: number, degree: string) => {
    if (midi === home) return "1 to 1";
    if (midi === home + 12) return "1 to higher 1";
    return `1 ${midi < home ? "down" : "up"} to ${degree}`;
  };
  const clip = (midis: number[]) => {
    const model = notesPlan(midis, 0.82, "piano", 0.8);
    for (const e of model.events) e.value.release = 0.045;
    return model;
  };
  return {
    key: keyName(key),
    cuePosition,
    chords: sequence([cue, clip([home])], 0.16),
    target: clip([home, target]),
    chosen: clip([home, contrast]),
    targetLabel: pairLabel(target, expected),
    chosenLabel: pairLabel(contrast, chosen),
  };
}
