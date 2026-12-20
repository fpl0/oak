// A pitch reference for a personally imported recording. No attempt to guess a key
// from the audio. The learner decides whether the note sounds settled.
import type { KeySpec } from "@oak/content-kit";
import type { AudioPlan } from "@oak/drills";
import { chordNotes, chordOf, noteToMidi, pcOf } from "@oak/theory";
import { type AnyNode, parse } from "acorn";
import { TONICS, toneName } from "../lib/tone-name.ts";

export { TONICS, toneName } from "../lib/tone-name.ts";

export type HomeMode = "major" | "minor";

const MINOR_TONICS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"] as const;
const MAJOR_MODES = new Set<KeySpec["mode"]>(["major", "lydian", "mixolydian", "major pentatonic"]);

/** Canonical 12 tonics for a mode: flat-side (Db, Ab) for major-family modes, sharp-side (C#, G#) for minor-family modes. */
export function tonicsForMode(mode: KeySpec["mode"] = "major"): readonly string[] {
  return MAJOR_MODES.has(mode) ? TONICS : MINOR_TONICS;
}

/** Mode-aware canonical tonic spelling for a MIDI note or pitch class. */
export function canonicalTonic(midi: number, mode: KeySpec["mode"] = "major"): string {
  const list = tonicsForMode(mode);
  return list[((midi % 12) + 12) % 12] ?? "C";
}

export function tonicPitchClass(tonic: string): number | null {
  try {
    return pcOf(tonic);
  } catch {
    return null;
  }
}

/** Selectable tonics for a mode: the canonical 12 plus any valid enharmonic already set on the project. */
export function selectableTonics(
  mode: KeySpec["mode"] = "major",
  current?: string | null,
): readonly string[] {
  const list = tonicsForMode(mode);
  if (!current || list.includes(current)) return list;
  const pc = tonicPitchClass(current);
  if (pc === null) return list;
  return [...list.slice(0, pc + 1), current, ...list.slice(pc + 1)];
}

/** Hear the changing note by itself within a broken chord, then in context.
 * The root and fifth, rhythm, timbre and volume are identical for both modes. */
export function homeChord(midi: number, mode: HomeMode) {
  const key: KeySpec = { tonic: canonicalTonic(midi, mode), mode };
  const notes = [midi, midi + (mode === "major" ? 4 : 3), midi + 7];
  const names = chordNotes(chordOf(key.tonic, mode === "major" ? "maj" : "min"));
  const plan: AudioPlan = {
    events: [
      ...notes.map((note, i) => ({ at: i * 0.36, dur: 0.31, value: { s: "triangle", gain: 0.21, note } })),
      ...notes.map((note) => ({ at: 1.26, dur: 0.85, value: { s: "triangle", gain: 0.15, note } })),
    ],
    preload: [],
    durationSec: 2.11,
  };
  return { key, plan, names };
}

function shiftNote(note: string, delta: number, key: KeySpec | null) {
  const pitch = noteToMidi(note);
  if (pitch === null || pitch + delta < 12 || pitch + delta > 119) return null;
  return toneName(pitch + delta, key)
    .toLowerCase()
    .replace("#", "s");
}

function movedLiteral(raw: string, kind: "note" | "scale", delta: number, key: KeySpec | null) {
  // Transpose a simple scale root, leaving its mode and degree pattern intact.
  // Never search for notes inside a chord name or change a duration number.
  if (kind === "scale") {
    const root = /^([A-Ga-g][bsf#]?\d)(?=[: ])[^\n<>{}()[\]"'!?/\\]+$/.exec(raw)?.[1];
    if (!root) return null;
    const midi = noteToMidi(root);
    if (midi === null || midi + delta < 12 || midi + delta > 119) return null;
    return toneName(midi + delta, key) + raw.slice(root.length);
  }
  let ok = true;
  const moved = raw.replace(/[^\s[\]<>,~@!*?]+/g, (token, index: number) => {
    if (index > 0 && "@!*?".includes(raw[index - 1] ?? "") && /^\d+(?:\.\d+)?$/.test(token)) return token;
    const shifted = shiftNote(token, delta, key);
    if (!shifted) ok = false;
    return shifted ?? token;
  });
  return ok ? moved : null;
}

function draftLiterals(code: string) {
  const literals: { from: number; to: number; raw: string; kind: "note" | "scale" }[] = [];
  let ok = true;
  function visit(node: AnyNode) {
    if (!ok) return;
    if (node.type === "CallExpression") {
      const fn = node.callee;
      const name =
        fn.type === "Identifier"
          ? fn.name
          : fn.type === "MemberExpression" && !fn.computed && fn.property.type === "Identifier"
            ? fn.property.name
            : null;
      if (
        name === null ||
        [
          "freq",
          "chord",
          "voicing",
          "rootNotes",
          "midinote",
          "transpose",
          "scaleTranspose",
          "voicings",
          "key",
          "midi",
          "set",
          "soundfont",
        ].includes(name)
      ) {
        ok = false;
        return;
      }
      if (name === "note" || name === "scale") {
        const arg = node.arguments[0];
        if (
          node.arguments.length !== 1 ||
          !arg ||
          arg.type !== "Literal" ||
          typeof arg.value !== "string" ||
          code.slice(arg.start + 1, arg.end - 1) !== arg.value
        ) {
          ok = false;
          return;
        }
        literals.push({ from: arg.start + 1, to: arg.end - 1, raw: arg.value, kind: name });
      }
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) visit(item);
      } else if (child && typeof child === "object" && "type" in child) visit(child as AnyNode);
    }
  }
  try {
    visit(parse(code, { ecmaVersion: "latest" }));
  } catch {
    return null;
  }
  return ok ? literals.sort((a, b) => a.from - b.from) : null;
}

/** Only notes the learner wrote are anchors. A scale root may never sound.
 * Keep the original spelling beside the matching token in the editor. */
export function writtenPitches(code: string) {
  const pitches = new Map<number, string>();
  for (const { raw, kind } of draftLiterals(code) ?? []) {
    if (movedLiteral(raw, kind, 0, null) === null) return [];
    if (kind !== "note") continue;
    for (const word of raw.match(/[^\s[\]<>,~@!*?]+/g) ?? []) {
      const midi = noteToMidi(word);
      if (midi !== null && !pitches.has(midi)) pitches.set(midi, word);
    }
  }
  return [...pitches].map(([midi, word]) => ({ midi, word }));
}

/** One undoable edit for notes written directly in note("…") and n().scale("…").
 * Leave effects, comments, labelled tracks, drums and the rhythmic marks in place.
 * More elaborate expressions remain available to audition but are changed by hand.
 */
export function shiftedDraft(code: string, delta: number, key: KeySpec | null = null): string | null {
  if (!Number.isInteger(delta) || !delta || Math.abs(delta) > 12) return null;
  const edits: { from: number; to: number; value: string }[] = [];
  const literals = draftLiterals(code);
  if (!literals) return null;
  for (const { from, to, raw, kind } of literals) {
    const value = movedLiteral(raw, kind, delta, key);
    if (value === null) return null;
    if (value !== raw) edits.push({ from, to, value });
  }
  if (!edits.length) return null;
  let out = code;
  for (const { from, to, value } of edits.sort((a, b) => b.from - a.from))
    out = out.slice(0, from) + value + out.slice(to);
  return out;
}
