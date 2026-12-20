import { tempoLine } from "@oak/theory";
import type { StarterSong } from "../../studio/templates.ts";
import type { Rebuild } from "./types.ts";

export function solve(puzzle: Rebuild) {
  return puzzle.slots.map((slot) => slot.answer);
}

export function completeLine(puzzle: Rebuild, answers: readonly string[]) {
  let index = 0;
  return puzzle.line.replaceAll("{{}}", () => {
    const value = answers[index];
    if (value === undefined || !puzzle.slots[index]?.choices.includes(value))
      throw new Error("Choose a sound for every gap first.");
    index++;
    return value;
  });
}

/** Only an author's fixed fragments are inserted into the code. Tempo changes affect the full band. */
export function score(
  puzzle: Rebuild,
  answers: readonly string[],
  mix: "full" | "solo" | "band" = "full",
  slow = false,
): StarterSong {
  const bpm = slow ? Math.round(puzzle.bpm * 0.75) : puzzle.bpm;
  return {
    id: `rebuild-${puzzle.unit}`,
    name: puzzle.name,
    meter: puzzle.meter ?? "4/4",
    bpm,
    bars: puzzle.bars,
    key: puzzle.key ?? { tonic: "C", mode: "major" },
    about: puzzle.cue,
    hint: puzzle.tryIt,
    code: [
      tempoLine(bpm, puzzle.meter ?? "4/4"),
      "",
      ...(mix === "solo" ? [] : puzzle.band),
      ...(mix === "band" ? [] : ["", completeLine(puzzle, answers)]),
    ].join("\n"),
  };
}
