import type { KeySpec } from "@oak/content-kit";
import { degreeOf, noteToMidi, spellMidi } from "@oak/theory";

export const TONICS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] as const;
export function toneName(midi: number, key?: KeySpec | null) {
  // Keep the readable spelling from the project (e.g. C♯ in A major). Avoid
  // double accidentals and octave crossings the Strudel mini parser cannot read.
  if (key) {
    const pitch = spellMidi(midi, { key });
    // A natural passing note should still be E or B in E-flat. Reserve Fb,
    // Cb, E# and B# for keys whose own scale actually uses that spelling.
    if (/^(Fb|Cb|E#|B#)/.test(pitch.name) && typeof degreeOf(midi, key).step !== "number")
      return toneName(midi);
    if (/^[A-G][b#]?\d$/.test(pitch.name) && noteToMidi(pitch.name) === midi) return pitch.name;
  }
  return String(TONICS[midi % 12]) + String(Math.floor(midi / 12) - 1);
}
