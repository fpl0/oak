// Edit only the source leaves of a mini pattern. Amounts, weights,
// Euclidean parameters and repetition counts also look like scale steps.
import type { CodeRange } from "@oak/content-kit";
import { parseNote, type ScaleRef, scaleDefOf, stepToMidi } from "@oak/theory";
import { mini2ast } from "@strudel/mini";
import { type PitchEdit, shiftNotes } from "./note-edit.ts";

interface MiniNode {
  type_: string;
  source_: string | MiniNode | MiniNode[];
  options_?: { ops?: { type_: string }[] };
  location_?: { start: { offset: number }; end: { offset: number } };
}

interface Pitch extends CodeRange {
  text: string;
}
export interface PitchBody {
  body: string;
  start: number;
  kind: "note" | "n";
  scale: ScaleRef | null;
}

function sourcePitches({ body, kind }: PitchBody, from: number, to: number): Pitch[] {
  const result: Pitch[] = [];
  const quoted = `"${body}"`;
  function visit(node: MiniNode): boolean {
    if (node.options_?.ops?.some((op) => op.type_ === "range" || op.type_ === "tail")) return false;
    if (Array.isArray(node.source_)) return node.source_.every(visit);
    if (node.source_ && typeof node.source_ === "object") return visit(node.source_);
    if (node.type_ !== "atom" || !node.location_) return false;
    const a = node.location_.start.offset - 1;
    const raw = body.slice(a, node.location_.end.offset - 1);
    const text = raw.trim();
    const start = a + raw.length - raw.trimStart().length,
      end = start + text.length;
    if (from === to ? from < start || from > end : from >= end || to <= start) return true;
    if (text === "~" || text === "-") return true;
    if (from !== to && (from > start || to < end)) return false;
    if (kind === "n" ? !/^-?\d+[#bsf]*$/.test(text) : !parseNote(text)) return false;
    result.push({ from: start, to: end, text });
    return true;
  }
  try {
    return visit(mini2ast(quoted, 0, quoted)) ? result : [];
  } catch {
    return [];
  }
}

export function pitchEdits(part: PitchBody, from: number, to: number, steps: number): PitchEdit[] {
  if (part.kind === "note") return shiftNotes(part.body, from, to, steps);
  return part.scale ? moveSteps(sourcePitches(part, from, to), part.scale, steps) : [];
}

function moveSteps(pitches: Pitch[], scale: ScaleRef, steps: number): PitchEdit[] {
  const distance = Math.abs(steps) === 12 ? Math.sign(steps) * scaleDefOf(scale.mode).degrees.length : steps;
  const edits: PitchEdit[] = [];
  for (const p of pitches) {
    const insert = p.text.replace(/^-?\d+/, (n) => String(Number(n) + distance));
    if (!/^-?\d+[#bsf]*$/.test(insert)) return [];
    const midi = stepToMidi(insert, scale);
    if (!(midi >= 0 && midi <= 127)) return [];
    edits.push({ from: p.from, to: p.to, insert });
  }
  return edits;
}

export type Variation = { label: string; description: string; text: string };
export function phraseVariations(part: PitchBody, from: number, to: number) {
  if (from === to || (part.kind === "n" && !part.scale)) return null;
  const pitches = sourcePitches(part, from, to);
  if (pitches.length < 2) return null;
  const original = part.body.slice(from, to);
  const variants: Variation[] = [];
  const add = (label: string, description: string, notes: string[]) => {
    if (notes.length !== pitches.length) return;
    let pos = from,
      text = "";
    for (const [i, p] of pitches.entries()) {
      text += part.body.slice(pos, p.from) + notes[i];
      pos = p.to;
    }
    text += part.body.slice(pos, to);
    if (text !== original && !variants.some((v) => v.text === text))
      variants.push({ label, description, text });
  };
  const names = pitches.map((p) => p.text);
  add("Reverse", "Play the pitches in reverse order", names.slice().reverse());
  add("Rotate", "Move the first pitch to the end", names.slice(1).concat(names.slice(0, 1)));
  const unit = part.kind === "n" ? "step" : "semitone";
  for (const direction of [-1, 1]) {
    const edits = part.scale
      ? moveSteps(pitches, part.scale, direction)
      : pitchEdits(part, from, to, direction);
    if (!edits.every((e, i) => e.from === pitches[i]?.from && e.to === pitches[i]?.to)) continue;
    add(
      `${direction > 0 ? "+1" : "−1"} ${unit}`,
      `${direction > 0 ? "Raise" : "Lower"} the phrase by one ${unit}`,
      edits.map((e) => e.insert),
    );
  }
  if (!variants.length) return null;
  return { count: pitches.length, original, variants, from: part.start + from, to: part.start + to };
}
