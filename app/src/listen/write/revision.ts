import type { NEvent } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { toneName } from "../../lib/tone-name.ts";
import { type Difference, eventPitch, firstDifference, soundingEvents, where } from "./compare.ts";
import type { WritingBand } from "./phrase.ts";
import type { WritingStudy } from "./types.ts";

const changes = {
  early: ["Moved a sound later", "Count into the sound. How much more space do you hear?"],
  late: ["Moved a sound earlier", "Tap the beat. Which version gets to the sound first?"],
  missing: ["Added a sound", "Tap only the attack you added. How does it change the motion?"],
  extra: ["Left out a sound", "Keep tapping through the gap. What becomes easier to hear?"],
  pitch: ["Changed the pitch", "Trace the changed note with your hand. Higher or lower?"],
  drum: ["Changed the sound", "Listen to the start of each sound. Which one cuts through?"],
  length: ["Changed a note’s length", "Lift a finger when the note ends. Which one leaves more space?"],
  gain: ["Changed an accent", "Tap the accents. Which hit stands out now?"],
  room: ["Changed the echo", "Listen past the attack. Which sound hangs in the air?"],
  cutoff: ["Changed the filter", "Listen for the brighter sound. Which version brings out the top?"],
} satisfies Record<Exclude<Difference["issue"], "silent">, [string, string]>;

// Use only the learner’s two performances, after a match. Never show the
// hidden recording, and never describe a change in notation as a change in sound.
export function firstRevision(
  before: readonly NEvent[],
  match: readonly NEvent[],
  band: WritingBand,
  detail?: WritingStudy["detail"],
) {
  const meter = band.meter ?? "4/4";
  const beforePlayed = soundingEvents(before);
  const matchPlayed = soundingEvents(match);
  if (!beforePlayed.length || !matchPlayed.length) return null;
  const diff = firstDifference(matchPlayed, beforePlayed, detail, meter);
  if (!diff || diff.issue === "silent") return null;
  return describeChange(diff.issue, diff.at, beforePlayed, matchPlayed, band);
}

function describeChange(
  issue: Exclude<Difference["issue"], "silent">,
  at: number,
  before: readonly NEvent[],
  match: readonly NEvent[],
  band: WritingBand,
) {
  const meter = band.meter ?? "4/4";
  const [title, prompt] = changes[issue];
  const attack = (events: readonly NEvent[]) =>
    events
      .filter((e) => Math.abs(e.onset[0] / e.onset[1] - at) <= 1 / (24 * METERS[meter].unitsPerBar))
      .sort((a, b) => Number(eventPitch(a)) - Number(eventPitch(b)))
      .map((e) => {
        const pitch = eventPitch(e);
        if (pitch === null) return e.s ?? e.drum ?? "hit";
        return Number.isInteger(pitch) ? toneName(pitch, band.key) : "between keys";
      })
      .join(" + ");
  const a = attack(before);
  const b = attack(match);
  const compare =
    a !== b && (a + b).length <= 55 && ["pitch", "drum", "missing", "extra"].includes(issue)
      ? `${a || "no attack"} → ${b || "no attack"}`
      : "";
  const location = where(at, meter);
  return {
    bar: Math.floor(at),
    location,
    prompt,
    note: [location, title, compare].filter(Boolean).join(" · "),
  };
}
export type Revision = ReturnType<typeof describeChange>;

/** Compare only the attacks heard in each solo replay. An entirely empty
 * first play gives no basis for comparison. An empty bar can be deliberate. */
export function changedBars(
  before: readonly NEvent[],
  match: readonly NEvent[],
  band: WritingBand,
  detail?: WritingStudy["detail"],
): Revision[] {
  const a = soundingEvents(before);
  const b = soundingEvents(match);
  if (!a.length || !b.length) return [];
  const changes: Revision[] = [];
  for (let bar = 0; bar < band.bars; bar++) {
    const inside = (e: NEvent) => Math.floor(e.onset[0] / e.onset[1]) === bar;
    const left = a.filter(inside),
      right = b.filter(inside);
    if (right.length && left.length) {
      const diff = firstRevision(left, right, band, detail);
      if (diff) changes.push(diff);
    } else {
      const first = left[0] ?? right[0];
      if (first)
        changes.push(
          describeChange(
            left.length ? "extra" : "missing",
            first.onset[0] / first.onset[1],
            left,
            right,
            band,
          ),
        );
    }
  }
  return changes;
}
