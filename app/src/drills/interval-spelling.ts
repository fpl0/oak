import type { Trial } from "@oak/api";
import { type AudioPlan, INTERVAL_WORDS } from "@oak/drills";
import { noteToMidi, parseInterval, pcOf, spelledPitchClass } from "@oak/theory";
import { displayNote } from "../answers/normalize.ts";
import type { TrialOutcome } from "./model.ts";

/** Unscored practice after a correct spelling. Both intervals share the written root and direction. */
export function spellingComparison(
  trial: Trial,
  outcome: Pick<TrialOutcome, "result" | "revealed"> | undefined,
  taught: boolean,
): { description: string; plan: AudioPlan } | null {
  if (
    trial.family !== "fam.int.spell" ||
    !taught ||
    !outcome?.result.correct ||
    outcome.revealed ||
    outcome.result.skipped
  )
    return null;
  const { root, interval, direction } = trial.params;
  if (typeof interval !== "string" || !/^[Mm][2367]$/.test(interval) || typeof root !== "string") return null;
  const first = noteToMidi(`${root}4`);
  if (first === null || (direction !== "above" && direction !== "below")) return null;
  const sign = direction === "above" ? 1 : -1;
  const number = interval.slice(1);
  const minor = parseInterval(`m${number}`);
  if (!minor) return null;
  const distance = minor.semitones;
  const notes = [first, first + sign * distance, first, first + sign * (distance + 1)];
  const timing = [0, 0.6, 1.6, 2.2];
  return {
    description: `First the ${INTERVAL_WORDS[`m${number}`]} (${distance} half step${distance === 1 ? "" : "s"}), then the ${INTERVAL_WORDS[`M${number}`]} (${distance + 1} half steps). Listen for the wider gap.`,
    plan: {
      events: notes.map((note, i) => ({
        at: timing[i] as number,
        dur: 0.41,
        value: { s: "piano", note, gain: 0.7, release: 0.06 },
      })),
      durationSec: 2.8,
      preload: ["piano"],
    },
  };
}

/** After an answer or reveal only. In a guided retry the target spelling stays hidden. */
export function intervalSpelling(trial: Trial, written?: string): string | null {
  if (trial.family !== "fam.int.spell") return null;
  const { root, interval, direction } = trial.params;
  const name = typeof interval === "string" && INTERVAL_WORDS[interval];
  const size = typeof interval === "string" && parseInterval(interval);
  const target = spelledPitchClass(trial.expected.text?.[0] ?? "");
  const start = typeof root === "string" && spelledPitchClass(root);
  if (!name || !size || !target || !start || (direction !== "above" && direction !== "below")) return null;

  const got = written && spelledPitchClass(written);
  let cue = "";
  if (got && got !== target) {
    const change = (pcOf(target) - pcOf(got) + 12) % 12;
    if (!change) cue = "Your pitch is right. The interval needs a different letter. ";
    else if (target[0] === got[0]) {
      cue = "Your letter is right. ";
      if (change === 1) cue += "Raise it by one half step. ";
      if (change === 11) cue += "Lower it by one half step. ";
    }
  }
  const up = direction === "above";
  const letters = "ABCDEFG";
  const first = letters.indexOf(start.charAt(0));
  const path = Array.from({ length: size.num }, (_, i) => letters[(((first + (up ? i : -i)) % 7) + 7) % 7]);
  const count = `Count ${up ? "up" : "down"} ${size.num} letters including both ends (${path.join("–")}).`;
  const distance = `${size.semitones} half step${size.semitones === 1 ? "" : "s"}`;
  return `${cue}${count} A${/^[aeiou]/.test(name) ? "n" : ""} ${name} spans ${distance} from ${displayNote(start)}, giving ${displayNote(target)}.`;
}
