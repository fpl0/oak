import { labelledLines, type MeterId, studioStarter } from "@oak/content-kit";
import { METERS, noteToMidi } from "@oak/theory";
import { melodyRange } from "../onboarding/loop.ts";

/** Display only. The availability of panels never grants progress or overrides the code checks. */
export type StudioStage = "notes" | "layers" | "harmony" | "arrangement" | "production";
export const STUDIO_VIEW_KEY = "oak.studio.tools";
export const stages: readonly StudioStage[] = ["notes", "layers", "harmony", "arrangement", "production"];

export const stageNames: Record<StudioStage, string> = {
  notes: "First notes",
  layers: "Parts and loops",
  harmony: "Melody and chords",
  arrangement: "Song form",
  production: "Sound and performance",
};

/** Open at the level of the learner or their material, whichever is further along.
 * Use the last played version rather than moving controls while someone types. */
export function studioStage(
  completed: ReadonlySet<string>,
  code: string,
  hasBand: boolean,
  supplied = "",
): StudioStage {
  const learned = (unit: number) =>
    [...completed].some((id) => {
      const prefix = /^U(\d{2})\.L\d+$/.exec(id);
      return prefix && Number(prefix[1]) >= unit;
    });
  // Looking at a supplied backing is different from deciding to arrange one.
  // Read only the lines the musician added or changed.
  const source = supplied ? new Set(supplied.split("\n").map((line) => line.trim())) : null;
  const clean = code
    .split("\n")
    .filter((line) => !source?.has(line.trim()))
    .join("\n")
    .replace(/\/\/[^\n]*/g, "");
  if (
    learned(13) ||
    [...completed].some((id) => /^[JRA]\d\.L/.test(id)) ||
    /\.(?:scope|fscope|lpenv|delay|distort)\s*\(/.test(clean)
  )
    return "production";
  if (learned(9) || /\barrange\s*\(/.test(clean)) return "arrangement";
  if (learned(5) || /\b(?:chord|voicing)\s*\(|\bchords\s*:/.test(clean)) return "harmony";
  if (
    hasBand ||
    learned(2) ||
    [...completed].some((id) => /^U01\.L(?:0[4-9]|[1-9]\d)$/.test(id)) ||
    labelledLines(code).filter((l) => !l.muted).length >=
      Math.max(2, labelledLines(supplied).filter((l) => !l.muted).length + 1)
  )
    return "layers";
  return "notes";
}

export function visibleAt(stage: StudioStage, first: StudioStage) {
  return stages.indexOf(stage) >= stages.indexOf(first);
}

/** The tools associated with each listening task are grouped in the same places at every level. */
const firstAppearance: Record<string, StudioStage> = {
  "make-blank": "layers",
  "tempo-try": "layers",
  "erase-pass": "layers",
  "matched-compare": "notes",
  transforms: "harmony",
  variation: "harmony",
  "sounds-like": "arrangement",
  "sound-tools": "production",
  // The Catalog panel only exists on sketches the learner created from that reference.
  "catalog-lines": "notes",
  cards: "arrangement",
  "commit-guard": "production",
  "finish-anyway": "arrangement",
};
export function showSlot(stage: StudioStage, id: string, hasCards = false) {
  if (id === "cards" && hasCards) return true;
  return visibleAt(stage, firstAppearance[id] ?? "production");
}

export function starterPlan(meter: MeterId) {
  return studioStarter(METERS[meter]);
}
export const FIRST_NOTES = starterPlan("4/4").melody;
export const FIRST_BEAT = starterPlan("4/4").beat;

/** Leave handwritten code and comments exactly as they are. */
export function emptyScore(code: string) {
  const body = code.replace(/\/\/[^\n]*/g, "").trim();
  return !body || /^setcp[ms]\(\s*\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?\s*\)\s*;?$/.test(body);
}
export function addLine(code: string, line: string) {
  return `${code.trimEnd() + (code.trimEnd() ? "\n\n" : "") + line}\n`;
}

/** The first game of call and answer works on an actual Strudel note, not a second representation. */
export function firstLine(code: string, meter: MeterId = "4/4") {
  const { melody } = starterPlan(meter);
  const start = code.lastIndexOf(melody);
  if (
    start < 0 ||
    code.slice(code.lastIndexOf("\n", start) + 1, start).trim() ||
    !emptyScore(code.slice(0, start)) ||
    code.slice(start + melody.length).trim()
  )
    return null;
  const from = start + melody.indexOf("g4");
  return { from, to: from + 2 };
}

/** A safe single-digit ending in the saved first piano part. Never select
 * the octave in C4, an effect, a rest or a number in a different voice. */
export function pianoEnding(code: string) {
  const part = melodyRange(code);
  if (!part || !code.slice(part.to).startsWith('>").scale("C4:major").s("piano")')) return null;
  const melody = code.slice(part.from, part.to);
  if (!/^\s*(?:\[(?:[0-7~]\s+)*[0-7~]\]\s*){4}$/.test(melody)) return null;
  const last = /\[((?:[0-7~]\s+){3}[0-7~])\]\s*$/.exec(melody);
  if (!last?.[1]) return null;
  const note = /[0-7](?=[\s~]*$)/.exec(last[1]);
  if (!note) return null;
  const from = part.from + last.index + 1 + note.index;
  const value = Number(note[0]);
  const first = Number(/[0-7]/.exec(melody)?.[0]);
  return {
    from,
    to: from + 1,
    value,
    first,
    note: "CDEFGABC"[value],
    next: value === 0 ? 7 : 0,
    cell: last[1],
  };
}

type PianoEnding = NonNullable<ReturnType<typeof pianoEnding>>;

export function describeEnding(original: PianoEnding, now: PianoEnding) {
  const pitch =
    now.value === 7
      ? "7 plays C, one octave above the C at 0."
      : now.value === 0 && original.value === 7
        ? "0 plays C, one octave below the C at 7."
        : `${now.value} plays ${now.note}.`;
  const returnToStart = ({ value, first }: PianoEnding) =>
    first > value ? "rises" : first < value ? "falls" : "repeats the note";
  const before = returnToStart(original),
    after = returnToStart(now);
  if (before !== after)
    return `${pitch} As the loop starts again, the original ${before} and yours ${after}. Listen through the join.`;
  if (original.value === now.value) return `${pitch} The last note stayed the same. What changed around it?`;
  return `${pitch} Your last note is ${now.value > original.value ? "higher" : "lower"} than before. Trace it into the first note.`;
}

/** In the opening sketch n() counts places in C major. Without a scale,
 * the same numbers can select samples. Only offer the edit for the simple
 * piano line learners meet first, never a drum, comment or longer chain. */
export function addPianoScale(code: string): string | null {
  if (code.includes("/*") || code.includes("`")) return null;
  const piano =
    /^([ \t]*(?:\w+[ \t]*:[ \t]*)?n\([ \t]*(?:"[\d ~[\]<>@!*.-]+"|'[\d ~[\]<>@!*.-]+'|\d+)[ \t]*\))(?=[ \t]*\.s\([ \t]*["']piano["'][ \t]*\)(?:\.gain\([.\d]+\))?[ \t]*;?[ \t]*(?:\/\/.*)?$)/m;
  const match = piano.exec(code);
  if (!match || !/\d/.test(match[0].slice(match[0].indexOf("(")))) return null;
  const at = match.index + match[0].length;
  if (/^\s*\./.test(code.slice(at).split("\n").slice(1).join("\n"))) return null;
  return `${code.slice(0, at)}.scale("C4:major")${code.slice(at)}`;
}

/** The bridge from a single note to two parts. Only the literal teaching
 * pattern qualifies. Never point into a comment or a hand-written pattern. */
export function starterPhrase(code: string, meter: MeterId = "4/4") {
  const plan = starterPlan(meter);
  const from = plan.melody.indexOf("g4");
  const prefix = plan.melody.slice(0, from);
  const line = code.lastIndexOf(prefix);
  if (
    line < 0 ||
    code.slice(code.lastIndexOf("\n", line) + 1, line).trim() ||
    !emptyScore(code.slice(0, line))
  )
    return null;
  const found = /^(~|[a-gA-G](?:s|f|#|b)?[0-8]?)"\)\.s\("piano"\)\s*$/m.exec(code.slice(line + from));
  if (!found?.[1] || found.index !== 0) return null;
  const rest = code.slice(line + from + found[0].length).trim();
  const gap = rest === plan.beat;
  const filled = rest === plan.beat.replace("~", "bd");
  if (rest && !gap && !filled) return null;
  return {
    pitch: found[1],
    range: { from: line + from, to: line + from + found[1].length },
    beat: gap ? "gap" : filled ? "filled" : null,
  };
}

/** Keep the tempo and any comments the learner has changed. Only the last
 * beat should differ between these auditions. Every first phrase opens on C4. */
export function compareStarter(code: string, meter: MeterId) {
  const part = starterPhrase(code, meter);
  if (!part || part.beat || part.pitch === "g4") return null;
  const { pitch, range } = part;
  const original = `${code.slice(0, range.from)}g4${code.slice(range.to)}`;
  if (pitch === "~")
    return { original, effect: "You left the last beat silent. Listen for the gap before C4 comes back." };
  const n = noteToMidi(pitch);
  if (n === null) return null;
  const direction =
    n === 67
      ? "You kept the pitch of G4."
      : `${pitch[0]?.toUpperCase()}${pitch.slice(1)} is ${n < 67 ? "lower" : "higher"} than G4.`;
  const join =
    n === 60
      ? "C4 now repeats as the loop starts again."
      : `Listen for the ${n < 60 ? "rise" : "fall"} to C4 as the loop starts again.`;
  return { original, effect: `${direction} ${join}` };
}
