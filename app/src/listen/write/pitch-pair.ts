import type { NEvent } from "@oak/content-kit";
import { tempoLine } from "@oak/theory";
import { toneName } from "../../lib/tone-name.ts";
import { type Difference, eventPitch, sameNote, soundingEvents } from "./compare.ts";

// A small replay only after a learner has tried the complete phrase.
// The same piano plays the target, then the learner's reading. Both
// start from the last pitch they matched, even across a bar line.
export function pitchPair(reference: readonly NEvent[], response: readonly NEvent[], diff: Difference) {
  if (diff.issue !== "pitch" || !diff.draftId) return null;
  const target = soundingEvents(reference);
  const mine = soundingEvents(response);
  const index = mine.findIndex((e) => e.id === diff.draftId);
  const goal = target[index];
  const played = mine[index];
  const before = target[index - 1],
    anchor = mine[index - 1];
  if (!goal || !played || goal.onset[0] / goal.onset[1] !== diff.at) return null;
  if (index > 0 && (!before || !anchor || !sameNote(before, anchor))) return null;
  const events = [goal, played, ...(before ? [before] : [])];
  for (const e of events) {
    const midi = eventPitch(e);
    if (midi === null || midi < 24 || midi > 108 || !Number.isInteger(midi)) return null;
  }
  const name = (note: NEvent) => toneName(Number(eventPitch(note))).toLowerCase();
  const pattern = (e: NEvent) => `${name(before ?? e)} ${name(e)} ~`;
  const bpm = 76;
  return {
    first: !before,
    bpm,
    bars: 2,
    meter: "3/4" as const,
    code: `${tempoLine(bpm, "3/4")}\nmel: note("<[${pattern(goal)}] [${pattern(played)}]>").s("piano").gain(.72).release(.07)`,
  };
}
