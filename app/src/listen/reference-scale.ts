import { chainLinks, type KeySpec, SOUND_LINKS } from "@oak/content-kit";
import {
  degreeOf,
  formatScaleName,
  intervalBetween,
  parseScaleName,
  type ScaleRef,
  scaleDefOf,
  stepToMidi,
} from "@oak/theory";
import { spokenInterval } from "../answers/normalize.ts";
import { toneName } from "../lib/tone-name.ts";

export function partOctave(starter: string) {
  return starter.startsWith("bass:") ? 2 : starter.startsWith("chords:") ? 3 : 4;
}

export type ReferenceScale = {
  source: "draft" | "activity";
  scale: ScaleRef;
};

const unchanged = new Set(["fast", "slow", "swingBy", "swing", "early", "late", "rev", "struct"]);

/** Only the visible part and the activity's declared key. A patterned scale, a stack or an
 * operation that can change pitch has no single reliable translation from piano key to n. */
export function referenceScale(draft: string, key: KeySpec, octave: number): ReferenceScale | null {
  const part = draft.trim().replace(/^[a-zA-Z_$][\w$]*\s*:\s*/, "");
  const links = chainLinks(part);
  if (!links) return null;
  let input: "note" | "n" | null = null;
  let argument: string | null = null;
  for (const { name, args } of links) {
    if (/\.scale\s*\(/.test(args)) return null;
    if (name === "note" || name === "n") {
      if (input) return null;
      input = name;
    } else if (name === "scale") {
      if (input !== "n" || argument !== null) return null;
      argument = args;
    } else if (!unchanged.has(name) && (!SOUND_LINKS.has(name) || name === "voicing" || name === "dict"))
      return null;
  }
  if (input === "note") {
    // The activity names a key, not a sounding register. Use the same fixed starting octave
    // as the part's piano, independent of the octave being explored now.
    const scale = parseScaleName(formatScaleName(key, octave));
    return scale ? { source: "activity", scale } : null;
  }
  if (!argument) return null;
  // Strudel accepts upper-case mode names, but only a lower-case b means flat.
  const literal = /^(['"`])([a-gA-G][b#]?\d?(?::[a-zA-Z]+)+)\1$/.exec(argument)?.[2];
  const scale = literal ? parseScaleName(literal.toLowerCase()) : null;
  return scale ? { source: "draft", scale } : null;
}

/** degreeOf gives the scale step in one octave. Preserve any chromatic suffix and
 * move by the actual size of this scale, even below zero or across C. */
export function referenceStep(midi: number, scale: ScaleRef) {
  const step = degreeOf(midi, scale).step;
  const octave = (midi - stepToMidi(step, scale)) / 12;
  const index = Number.parseInt(String(step), 10) + octave * scaleDefOf(scale.mode).degrees.length;
  return String(index) + String(step).replace(/^\d+/, "");
}

/** The interval label follows the actual spellings above the keys, including
 * chromatic notes outside the scale. Ordinary pitch gaps need no theory terms. */
export function compareKeys(from: number, to: number, key: KeySpec) {
  if (from === to) return "Same pitch";
  const distance = Math.abs(to - from);
  const delta = `${to > from ? "Up" : "Down"} ${distance} ${distance === 1 ? "semitone" : "semitones"}`;
  if (distance > 12) return delta;
  try {
    return `${delta} · ${spokenInterval(intervalBetween(toneName(from, key), toneName(to, key)))}`;
  } catch {
    return delta;
  }
}
