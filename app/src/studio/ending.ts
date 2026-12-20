import type { MeterId } from "@oak/content-kit";
import { noteToMidi } from "@oak/theory";
import { starterPhrase } from "./studio-tools.ts";

const options = ["c4", "d4", "e4", "f4", "g4", "a4"];
export type Ending = {
  meter: MeterId;
  wanted: string;
  previous: string;
  reference: string;
  earlier: string;
};

function replace(code: string, range: { from: number; to: number }, pitch: string) {
  return code.slice(0, range.from) + pitch + code.slice(range.to);
}

/** Change one sound in the exact line the learner just played. The original
 * G4 and their edit have already been heard, so neither is a fresh target. */
export function newEnding(
  code: string,
  meter: MeterId,
  random = Math.random,
  recent: readonly string[] = [],
): Ending | null {
  const part = starterPhrase(code, meter);
  if (!part || part.beat) return null;
  const previous = part.pitch;
  const pitches = options.filter((p) => p !== "g4" && noteToMidi(p) !== noteToMidi(previous));
  // Work backwards through recent guesses and examples. Prefer an unheard
  // pitch, then the least recent one when the learner has tried them all.
  let choices = pitches;
  for (const pitch of recent) {
    if (choices.length === 1) break;
    choices = choices.filter((p) => noteToMidi(p) !== noteToMidi(pitch));
  }
  const wanted = choices[Math.floor(random() * choices.length)];
  if (!wanted) return null;
  return { meter, previous, wanted, earlier: code, reference: replace(code, part.range, wanted) };
}

export function hearEnding(trial: Ending, code: string) {
  const part = starterPhrase(code, trial.meter);
  if (!part || part.beat) return null;
  const midi = noteToMidi(part.pitch);
  const target = Number(noteToMidi(trial.wanted));
  const match = midi === target;
  const hint =
    midi === null
      ? "Your last beat is silent. Try a note there."
      : Math.abs(midi - target) === 12
        ? "You have the note name. Listen for the same note an octave " +
          (midi < target ? "higher." : "lower.")
        : `Your ending is ${midi < target ? "lower" : "higher"}. Try the next note ${midi < target ? "up" : "down"}.`;
  return {
    ...part,
    match,
    changed: part.pitch !== trial.previous,
    hint: match ? "" : hint,
    // Preserve changes to comments and tempo. A different melody, part
    // or instrument makes this a fresh composition. Leave it alone.
    restore: replace(code, part.range, trial.previous),
  };
}
