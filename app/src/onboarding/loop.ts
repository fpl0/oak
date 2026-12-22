// The four musicians enter in turn, then the learner edits the ending in the melody.
import type { CodeRange } from "@oak/content-kit";

import { ONBOARDING_LOOP } from "../../../content/lib/first-loop.ts";

export { LOOP_BPM, ONBOARDING_LOOP } from "../../../content/lib/first-loop.ts";

export type Layer = "drums" | "bass" | "chords" | "mel";

export interface LayerInfo {
  id: Layer;
  /** The musician, in plain words. */
  name: string;
  /** The 1-based bar of the build-up in which it comes in (ux §8: bass 2, chords 3, melody 5). */
  entersAtBar: number;
  /** The lesson whose tools this line is written with ("you'll unlock this"); checked against content/toolbox.ts. */
  unlockLesson: string;
  /** The call the learner will write themselves then. */
  tool: string;
}

export const LAYERS: readonly LayerInfo[] = [
  { id: "drums", name: "Drums", entersAtBar: 1, unlockLesson: "U01.L01", tool: "s()" },
  { id: "bass", name: "Bass", entersAtBar: 2, unlockLesson: "U02.L01", tool: "note()" },
  { id: "chords", name: "Chords", entersAtBar: 3, unlockLesson: "U05.L08", tool: "chord()" },
  { id: "mel", name: "Melody", entersAtBar: 5, unlockLesson: "U03.L02", tool: "n()" },
];

export function playerName(id: string) {
  return id === "mel" ? "Piano" : (LAYERS.find((l) => l.id === id)?.name ?? id);
}

/** The labels still silent in 0-based bar `bar` of the build-up (everything plays from bar index 4 on). */
export function mutedAt(bar: number): Layer[] {
  return LAYERS.filter((l) => bar < l.entersAtBar - 1).map((l) => l.id);
}

/** Bars of the build-up before the whole band plays. */
export const BUILD_BARS = Math.max(...LAYERS.map((l) => l.entersAtBar)) - 1;

/** The offsets of each labelled line (for lighting a line as it enters). */
export function lineRanges(code: string): Partial<Record<Layer, CodeRange>> {
  const out: Partial<Record<Layer, CodeRange>> = {};
  let at = 0;
  for (const line of code.split("\n")) {
    const m = /^(drums|bass|chords|mel):/.exec(line);
    if (m) out[m[1] as Layer] = { from: at, to: at + line.length };
    at += line.length + 1;
  }
  return out;
}

/** The first four bars of the scheduler's timeline, also used to warm each entry ahead of time. */
export const ENTRANCES: ReadonlyMap<string, number> = new Map(LAYERS.map((l) => [l.id, l.entersAtBar - 1]));

// Only text inside the box can change. Keeping its boundaries anchored to the starter finds the whole
// edit even if the learner clears it or pastes a second number or a nested pattern.
const slot = ONBOARDING_LOOP.lastIndexOf("[4 ~ ~ ~]") + 1;
const before = ONBOARDING_LOOP.slice(0, slot);
const after = ONBOARDING_LOOP.slice(slot + 1);

export function editableRange(code: string): CodeRange | null {
  if (!code.startsWith(before) || !code.endsWith(after)) return null;
  return { from: before.length, to: code.length - after.length };
}

export function readEdit(code: string): { text: string; value: number | null } {
  const range = editableRange(code);
  const text = range ? code.slice(range.from, range.to) : "";
  return { text, value: /^[0-7]$/.test(text) ? Number(text) : null };
}

/** The loop with `value` in the editable slot. */
export function withEdit(code: string, value: number | string): string {
  const r = editableRange(code);
  if (!r) return code;
  return code.slice(0, r.from) + String(value) + code.slice(r.to);
}

/** Play the edited ending followed by the return home. The whole arrangement advances by three bars. */
export function endingPreview(value: number, pianoOnly = false): string {
  return withEdit(ONBOARDING_LOOP, value)
    .split("\n")
    .filter((line) => !pianoOnly || !/^\w+: /.test(line) || line.startsWith("mel:"))
    .map((line) => (/^\w+: /.test(line) ? `${line}.early(3)` : line))
    .join("\n");
}

/** The starter's value in the slot (4: the melody ends on G over the G chord). */
export const STARTER_VALUE = 4;

/** Degree-1 numbers of the C major scale from C4: what `n(v).scale("C4:major")` plays (checked headless). */
export const SLOT_MIDI: readonly number[] = [60, 62, 64, 65, 67, 69, 71, 72];
export const SLOT_NAMES = ["C", "D", "E", "F", "G", "A", "B", "C"] as const;

/** Distinguish the two Cs without asking a new learner to read octave numbers. */
export function slotName(n: number) {
  if (n === 0) return "low C";
  if (n === 7) return "high C";
  return SLOT_NAMES[n];
}

export interface Reaction {
  /** The learner's number and the note it plays, in words. */
  title: string;
  /** Two short sentences about what they hear; true for this loop (G chord under bar 4, home on C). */
  body: string;
  /** What to listen for when it comes round again. */
  listen: string;
}

/**
 * The deterministic reaction keyed by the chosen number (ux §8 `onb.react`, 8 variants): no tutor needed.
 * Bar 4 plays G B D (the G chord) over a G in the bass; the loop then starts again on C. No theory words are
 * taught here (content/specs U00 voice rule): numbers, "home", lean, rest.
 */
export const REACTIONS: Readonly<Record<number, Reaction>> = {
  0: {
    title: "0 plays C, the note the loop calls home",
    body: "The piano reaches C a bar before the bass. The softer keyboard underneath plays B, the nearest note below C.",
    listen: "Hum C through the gap. Can you hear the tension ease when the bass reaches C too?",
  },
  1: {
    title: "1 plays D, a step above home",
    body: "The softer keyboard plays a D too. Listen for your piano note inside that chord.",
    listen: "Hum the last note into the first. Which ending gives the piano a bigger jump?",
  },
  2: {
    title: "2 plays E, a note from the next chord",
    body: "The keyboard plays G, B and D under your E. When the loop begins again, E is part of the chord.",
    listen: "Hum E across the change. Where does it sound most settled?",
  },
  3: {
    title: "3 plays F above a low G",
    body: "The keyboard plays B while your piano plays F. Those two notes together can sound tense.",
    listen: "Sing F down to E while the piano goes up to G. Can you hear your E in the new chord?",
  },
  4: {
    title: "4 brings back the original G",
    body: "G matches the bass in bar 4. It’s also the first note you hear when the tune begins again.",
    listen: "Try 3 or 5. Which way does the piano move when the loop starts again?",
  },
  5: {
    title: "5 plays A, bright and open",
    body: "The piano rises a step above the original G. The bass stays on G under both versions.",
    listen: "Sing the A, wait through the gap, then step back down with the piano when it restarts.",
  },
  6: {
    title: "6 plays B, leaning up toward home",
    body: "B sits just below C. You might expect the piano to take that tiny step up, but it goes down to G.",
    listen: "Try singing B up to C. Listen for the bass to reach C as the loop comes around.",
  },
  7: {
    title: "7 plays C again, an octave higher",
    body: "Seven steps above 0 you find C again. Listen for the same high C in bar 3.",
    listen: "Try 0 next. Can you hum the same ending in both places?",
  },
};

/** Whether the edit counts as a change (contracts: the unchanged starter fails with `code.unchanged`). */
export function isChanged(value: number | null): value is number {
  return value !== null && value !== STARTER_VALUE;
}

/** The melody's pattern, between `n("<` and `>")`: what Sketch 001 lets the learner change ("change anything"). */
export function melodyRange(code: string): CodeRange | null {
  const mel = lineRanges(code).mel;
  if (!mel) return null;
  const line = code.slice(mel.from, mel.to);
  const open = line.indexOf('n("<');
  const close = line.indexOf('>")', open);
  if (open < 0 || close < 0) return null;
  return { from: mel.from + open + 4, to: mel.from + close };
}

/** The bar-two shortcut should never select the whole melody if a learner changes its structure. */
export function secondGroup(code: string): CodeRange | null {
  const range = melodyRange(code);
  if (!range) return null;
  const second = code.slice(range.from, range.to).match(/^\s*\[[^[\]]*\]\s*\[[^[\]]*\]/);
  if (!second) return null;
  const from = range.from + second[0].lastIndexOf("[") + 1;
  return { from, to: range.from + second[0].length - 1 };
}

/** A simple group occupies one bar in the starter. Compare the whole phrase if it was regrouped. */
export function sketchComparison(before: string, after: string) {
  function barsOf(code: string) {
    const range = melodyRange(code);
    if (!range) return null;
    const phrase = code.slice(range.from, range.to).trim();
    if (!/^(?:\[[~\d\s-]+\]\s*){4}$/.test(phrase)) return null;
    return (
      phrase
        .match(/\[[^\]]+\]/g)
        ?.map((bar) => bar.replace(/\s+/g, " ").replace(/\[ /g, "[").replace(/ \]/g, "]")) ?? null
    );
  }
  if (before === after) return null;
  const a = barsOf(before);
  const b = barsOf(after);
  if (!a || !b) return { fromBar: 0, bars: 4 };
  const fromBar = a.findIndex((group, i) => group !== b[i]);
  if (fromBar < 0) return null;
  const last = a.findLastIndex((group, i) => group !== b[i]);
  return { fromBar, bars: last - fromBar + 1 };
}
