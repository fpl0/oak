// A pitch edit is a normal, undoable document change. Only recognisable,
// complete note literals are changed. Durations, subdivisions and rests stay put.
import { parseNote } from "@oak/theory";

const SHARPS = "C C# D D# E F F# G G# A A# B".split(" ");
const FLATS = "C Db D Eb E F Gb G Ab A Bb B".split(" ");

export interface PitchEdit {
  from: number;
  to: number;
  insert: string;
}

/** Offsets are relative to the body of one note string. A caret touches
 * either edge of a note. A nonempty selection must cover whole pitches. */
export function shiftNotes(body: string, from: number, to: number, steps: number): PitchEdit[] {
  const edits: PitchEdit[] = [];
  for (const match of body.matchAll(/(?<![\w#:.+-])[a-gA-G][#bsf]{0,2}-?\d+(?![\w#.])/g)) {
    const name = match[0];
    const start = match.index;
    const end = start + name.length;
    if (from === to ? from < start || from > end : from >= end || to <= start) continue;
    if (from !== to && (from > start || to < end)) return [];
    const pitch = parseNote(name);
    if (!pitch) return [];
    const midi = pitch.midi + steps;
    if (midi < 0 || midi > 127) return [];
    let insert: string;
    if (steps % 12 === 0) {
      insert = name.replace(/-?\d+$/, String(pitch.oct + steps / 12));
    } else {
      const spellings = pitch.alt < 0 || (pitch.alt === 0 && steps < 0) ? FLATS : SHARPS;
      const pc = spellings[midi % 12] as string;
      insert = (/^[a-g]/.test(name) ? pc.toLowerCase() : pc) + (Math.floor(midi / 12) - 1);
    }
    edits.push({ from: start, to: end, insert });
  }
  return edits;
}
