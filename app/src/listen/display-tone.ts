import type { KeySpec } from "@oak/content-kit";
import { toneName } from "../lib/tone-name.ts";

/** Pitch name formatted with Unicode accidentals (`F♯4`, `B♭3`) for prose and headings. Keep `toneName` for Strudel code spans. */
export function displayToneName(midi: number, key?: KeySpec | null): string {
  return toneName(midi, key).replace(/#/g, "♯").replace(/b/g, "♭");
}
