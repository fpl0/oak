import { insidePuzzles } from "../inside-chords.ts";
import { morePuzzles } from "../meter-pieces.ts";
import { meterPuzzles } from "../meter-studies.ts";
import { advanced } from "./advanced.ts";
import { early } from "./early.ts";
import { late } from "./late.ts";
export const puzzles = new Map(
  [...early, ...late, ...advanced, ...meterPuzzles, ...morePuzzles, ...insidePuzzles].map((p) => [p.unit, p]),
);

/** A lesson can have a study of its own. Older unit bookmarks still open the unit study. */
export function listeningChallengeFor(lessonId?: string, unitId?: string) {
  return unitId ?? (lessonId && puzzles.has(lessonId) ? lessonId : lessonId?.split(".")[0]);
}
