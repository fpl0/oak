import type { KeySpec } from "@oak/content-kit";
import { parseNote, tempoLine } from "@oak/theory";
import { toneName } from "../../lib/tone-name.ts";
import { compareKeys } from "../reference-scale.ts";
import { METER } from "./music.ts";

export const drills = {
  octave: { title: "Same pitch or octave", moves: [12, 0, -12, 0, -12, 12, 0, 12, -12, 12, -12, 0, 0] },
  step: { title: "One or two half steps", moves: [2, -1, -2, 1, -1, 1, 2, -2, 1, -2, 2, -1, 2] },
  leap: { title: "Larger jumps", moves: [-3, 5, 4, -7, 7, -4, -5, 3, -4, -3, 7, -5, 4] },
  mix: { title: "Any distance", moves: [0, 7, -2, -12, 2, -3, 12, 4, 1, -5, -7, -1, 5, 3, -4, -2, 7] },
};
export type Family = keyof typeof drills;
const roots = [60, 64, 69, 55, 67, 62, 65, 57, 72, 59, 71];
const instruments = ["vibes", "cleangtr", "piano"] as const;
const key: KeySpec = { tonic: "C", mode: "major" };
const bpm = 82;
export const token = (m: number) => toneName(m, key).toLowerCase();
export const low = 36;
export const high = 96;

export function jump(family: Family, index: number, move = false) {
  const pattern = drills[family].moves;
  const step = pattern[index % pattern.length] ?? 0;
  // Use diatonic spellings so a first step is always a second.
  // C–B and E–F teach the two places where a white key is a half step away.
  const choices = roots.filter((n) => [0, 2, 4, 5, 7, 9, 11].includes((n + step) % 12));
  const from =
    choices[(index + (move ? Math.max(1, Math.floor(choices.length / 2)) : 0)) % choices.length] ?? 60;
  const to = from + step;
  const sound = instruments[(index + Number(move)) % instruments.length] ?? "piano";
  return { from, to, sound, name: compareKeys(from, to, key) };
}
export type Jump = ReturnType<typeof jump>;

export function pitchGuess(entry: string) {
  const n = parseNote(entry);
  if (!n) return { issue: "Write one pitch with its octave, such as a4, bb4 or f#4." };
  if (n.defaultedOctave)
    return { issue: "Add the octave number. In Strudel a bare note defaults to octave 3." };
  if (n.midi < low || n.midi > high) return { issue: "Choose a piano note between C2 and C7." };
  return { midi: n.midi };
}

export function hearMove({ from, to }: Jump, candidate: number): string {
  const miss = candidate - to;
  if (!miss) return "";
  const direction = (x: number) => (x === from ? "stays level" : x > from ? "rises" : "falls");
  if (direction(candidate) !== direction(to))
    return `Your pair ${direction(candidate)}. The other pair ${direction(to)}. Listen on piano and trace the change with your hand.`;
  if (miss % 12 === 0)
    return `The letter matches. Try the same note an octave ${miss > 0 ? "lower" : "higher"}.`;
  if (Math.abs(miss) === 1)
    return `You’re a half step ${miss > 0 ? "high" : "low"}. Move to the next piano key, black or white.`;
  const size = Math.abs(candidate - from) > Math.abs(to - from) ? "wider" : "narrower";
  return `The direction matches. Your jump is ${size}. Move your second pitch ${miss > 0 ? "down" : "up"} and listen again.`;
}

export type Example = "start" | "jump" | "piano" | "mine" | "compare";
// Only canonical pitches from the parsed learner note or this exercise go
// into the score. The source changes colour. Both response notes use piano.
export function jumpClip({ from, to, sound }: Jump, example: Example, pitch?: number) {
  const bar = (n: number, s: string) =>
    `note("${token(from)} ${token(n)} ~").s("piano ${s} piano").gain(.72)`;
  const piano = (n: number) => `note("${token(from)} ${token(n)} ~").s("piano").gain(.72)`;
  const other = bar(to, sound);
  const own = piano(pitch ?? from);
  const line =
    example === "start"
      ? `note("${token(from)} ~ ~").s("piano").gain(.72)`
      : example === "mine"
        ? own
        : example === "piano"
          ? piano(to)
          : example === "compare"
            ? `arrange([1, ${other}], [1, ${own}])`
            : other;
  return {
    key,
    meter: METER as typeof METER,
    bpm,
    bars: example === "compare" ? 2 : 1,
    // Sampled notes otherwise ring across the second pitch and the written rest.
    // At 82 BPM these settings leave about 90 ms of silence before the next beat.
    code: `${tempoLine(bpm, METER)}\nmelody: ${line}.clip(.78).release(.07)`,
  };
}
