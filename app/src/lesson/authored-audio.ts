import { type EvalSuccess, toNEvent } from "@oak/grader";

/** Keep the end of a fade even when a note is too quiet to count towards a
 * grade. Keep the original touch too, since a soft stroke can select a
 * different sample. Only the sound and timing of these notes are used. */
export function authoredEvents(source: EvalSuccess) {
  return source.events.flatMap((e) => {
    const note = toNEvent(e);
    if (note.gain <= 0) return [];
    if (e.velocity != null) note.controls = { ...note.controls, velocity: e.velocity };
    return [note];
  });
}
