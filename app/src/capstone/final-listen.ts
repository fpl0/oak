// Private listening notes follow the sketch, including after release. A choice
// belongs to one pair of performances at one bar. None of these notes are graded.
import { z } from "zod";
import { hashOf } from "../studio/model.ts";

export const FINAL_LISTEN_PREFIX = "oak.capstone.listen.";
export const NOTE_LIMIT = 240;
const plan = z.object({
  intention: z.string().max(NOTE_LIMIT),
  revision: z.string().max(NOTE_LIMIT),
  bar: z.string().regex(/^\d{0,3}$/),
  marked: z.string().nullable(),
  played: z.string().nullable(),
  decisions: z
    .object({
      draft: z.string(),
      earlier: z.number().int().positive(),
      bar: z.number().int().nonnegative(),
      choice: z.enum(["current", "earlier", "same"]),
      reason: z.string().max(NOTE_LIMIT),
    })
    .array()
    .optional(),
});
export type ListenNotes = z.infer<typeof plan>;
export type ListeningDecision = NonNullable<ListenNotes["decisions"]>[number];
export const NO_NOTES: ListenNotes = { intention: "", revision: "", bar: "", marked: null, played: null };

// A save may still be pending while the music plays. Compare the draft itself,
// including tempo and arrangement edits, without putting the code in storage.
export function draftStamp(code: string): string {
  return `${code.length}.${hashOf(code)}`;
}

export function readNotes(sketch: string): ListenNotes {
  try {
    const raw = localStorage.getItem(FINAL_LISTEN_PREFIX + sketch);
    return raw ? plan.parse(JSON.parse(raw)) : NO_NOTES;
  } catch {
    return NO_NOTES;
  }
}

export function writeNotes(sketch: string, notes: ListenNotes): boolean {
  try {
    const key = FINAL_LISTEN_PREFIX + sketch;
    if (notes.intention || notes.revision || notes.bar || notes.played || notes.decisions?.length)
      localStorage.setItem(key, JSON.stringify(notes));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function markerPrompt(
  notes: ListenNotes,
  stamp: string,
  bars: number | null,
  pickup = false,
): string | null {
  if (!notes.bar) return notes.revision.trim() ? "Add a bar number or mark the moment as it plays." : null;
  if (!pickup && Number(notes.bar) < 1) return "Start counting at bar 1.";
  if (bars !== null && Number(notes.bar) > bars)
    return `This draft ends at bar ${bars}. Move the marker to the change.`;
  if (notes.marked !== stamp) return `You edited the draft. Is bar ${notes.bar} still the right spot?`;
  return null;
}

export { type Boundary, type Transition, transitions } from "../lib/transitions.ts";
