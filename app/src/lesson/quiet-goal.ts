import type { LessonDef } from "@oak/api";
import { LESSON_AIMS } from "../lib/lesson-aims.ts";

/** A quiet echo is mental rehearsal. Keep the optional voice goal separate from what was assessed. */
export function practiceAim(lesson: LessonDef, quiet = false): string {
  if (!quiet || !lesson.canDo.some((id) => id.startsWith("cd.sing."))) return lesson.objective;
  const aim = LESSON_AIMS[lesson.id];
  return aim
    ? `${aim[0]} ${aim[1]}`
    : "Practise hearing the notes in your head, then check against the music.";
}
export function voiceGoal(statement: string) {
  const aim = statement.replace(/^I can /, "");
  return aim.charAt(0).toUpperCase() + aim.slice(1);
}
