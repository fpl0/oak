import { labelledLines, type MeterId } from "@oak/content-kit";
import { METERS, noteToMidi } from "@oak/theory";

export interface TwoBarEdit {
  action: "repeat" | "stretch" | "select" | "repair";
  code: string;
  from: number;
  to: number;
}

// Only lift plain notes out of a practice line. Keep the sketch's own
// instrument and reject a rhythm or transformation we cannot preserve.
const practiceLine = /(?:mel:[ \t]*)?note\("([^"\n]+)"\)(?:\.s\("[\w-]+"\))?/;
const pulse = /^(?:[a-g](?:s|f|b|#)?[0-8]|~)$/i;

export function practiceNotes(line: string, meter: MeterId): string | null {
  const text = line.trim();
  const match = practiceLine.exec(text);
  if (!match?.[1] || text !== match[0]) return null;
  const notes = match[1].trim();
  const cells = notes.split(/\s+/);
  if (
    cells.length !== METERS[meter].unitsPerBar ||
    !cells.every((cell) => pulse.test(cell)) ||
    !/[a-g]/i.test(notes)
  )
    return null;
  return notes;
}

/** Place the learner's own phrase only where Copy into bar 2 would add new notes. */
export function practiceAnswer(code: string, meter: MeterId, line: string): TwoBarEdit | null {
  const edit = twoBarEdit(code, meter);
  const notes = practiceNotes(line, meter);
  if (!notes || edit?.action !== "repeat") return null;
  const next = edit.code.slice(0, edit.from) + notes + edit.code.slice(edit.to);
  return { ...edit, code: next, to: edit.from + notes.length };
}

/** A whole practice line pasted into the selected notes creates nested
 * quotes. Offer a repair only when its notes fill exactly bar two. */
export function pastedAnswer(code: string, meter: MeterId): TwoBarEdit | null {
  if (!code.includes(".slow(2)") || !/note\("[^"\n]+note\("/.test(code)) return null;
  for (const match of code.matchAll(new RegExp(practiceLine, "g"))) {
    const notes = practiceNotes(match[0], meter);
    if (!notes) continue;
    const at = match.index;
    const next = code.slice(0, at) + notes + code.slice(at + match[0].length);
    const edit = twoBarEdit(next, meter);
    if (edit?.action === "select" && edit.from === at && edit.to === at + notes.length)
      return { ...edit, action: "repair" };
  }
  return null;
}

/** One plain melody, one slot per pulse. Keep every other character intact,
 * including effects, rests, other lines and any notes already in bar two. */
export function twoBarEdit(code: string, meter: MeterId): TwoBarEdit | null {
  const voices = labelledLines(code).filter((l) => l.label === "mel");
  const part = voices[0];
  if (voices.length !== 1 || !part || part.muted) return null;
  const line =
    /^mel:[ \t]*note\("([^"\n]+)"\)((?:[ \t]*\.(?:s\("[\w-]+"\)|slow\(2\)|(?:gain|lpf|room)\([\d.]+\)))*)[ \t]*;?[ \t]*(?:\/\/[^\n]*)?$/.exec(
      part.text,
    );
  const text = line?.[1];
  if (!line || !text) return null;
  const cells = Array.from(text.matchAll(/\S+/g));
  const n = METERS[meter].unitsPerBar;
  if ((cells.length !== n && cells.length !== n * 2) || !cells.every((cell) => pulse.test(cell[0])))
    return null;
  const duplicate = cells.length === n;
  const stretchCount = line[2]?.match(/\.slow\(2\)/g)?.length ?? 0;
  if (stretchCount > 1) return null;
  const doubleLength = stretchCount === 1;
  if (doubleLength && duplicate) return null;
  const notesStart = part.from + part.text.indexOf('"') + 1;
  const notesEnd = notesStart + text.length;
  const tail = notesEnd + 2 + (line[2]?.length ?? 0);
  const copy = duplicate ? ` ${text.trim()}` : "";
  const first = cells[n];
  const last = cells.at(-1);
  if (!last) return null;
  const from = first ? notesStart + first.index : notesEnd + 1;
  const to = duplicate ? notesEnd + copy.length : notesStart + last.index + last[0].length;
  if (doubleLength) return { action: "select", code, from, to };
  return {
    action: duplicate ? "repeat" : "stretch",
    code: `${code.slice(0, notesEnd) + copy + code.slice(notesEnd, tail)}.slow(2)${code.slice(tail)}`,
    from,
    to,
  };
}

/** A single editable landing for the first reply. Keep the rest of the
 * second bar, any other parts and the first bar exactly as written. */
export function replyEnding(edit: TwoBarEdit) {
  if (edit.action !== "select" && edit.action !== "repeat") return null;
  const { code, from, to } = edit;
  const call = code
    .slice(code.lastIndexOf('"', from - 1) + 1, from)
    .trim()
    .split(/\s+/);
  const reply = code.slice(from, to).split(/\s+/);
  const last = reply.at(-1);
  const original = call.at(-1);
  if (!last || !original || call.length !== reply.length) return null;
  const pitch = (n: string) => (n === "~" ? null : noteToMidi(n));
  const a = pitch(original),
    b = pitch(last);
  const same = call.every((n, i) => pitch(n) === pitch(reply[i] ?? "~"));
  const idea = b === 64 ? "c4" : "e4";
  const message = same
    ? `The melody repeats. Imagine a different ending. In bar 2, replace the final ${last} with ${idea} or ${last === "~" ? "g4" : "~ for a rest"}.`
    : a === b
      ? "The answer changes, then ends the same way. Where do you first hear the difference?"
      : b === null
        ? "The answer leaves a gap at the end. Listen for the space before the first note returns."
        : a === null
          ? "The answer fills the final rest. Sing both endings. Which gives you time to breathe?"
          : `Bar 2 ends ${b > a ? "higher" : "lower"} than bar 1. Which sounds more settled?`;
  return { message, selection: { ...edit, from: to - last.length } };
}
