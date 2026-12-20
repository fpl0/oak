// Pick a task the learner has already reached. Some skills arrive as demonstrations in an earlier
// unit (e.g. timbre in U00), then have their hands-on exercise in the unit that checks them.
import {
  type CheckpointOutcome,
  type LessonDef,
  type LessonMeta,
  type StepDef,
  type SyllabusDef,
  skillOf,
} from "@oak/api";

export function practiceLesson(
  syllabus: SyllabusDef,
  completed: ReadonlySet<string>,
  cpId: string,
  skillId: string,
): LessonMeta | undefined {
  const covers = new Set(syllabus.checkpoints.find((c) => c.id === cpId)?.covers);
  const lessons = syllabus.units.flatMap((u) => u.lessons.filter((l) => completed.has(l.id)));
  const introduces = (l: LessonMeta) => l.introduces.some((s) => s === skillId);
  const practises = (l: LessonMeta) => l.practises.some((s) => s === skillId);
  const here = syllabus.units
    .filter((u) => covers.has(u.id))
    .flatMap((u) => u.lessons.filter((l) => completed.has(l.id)));
  return here.find(introduces) ?? here.find(practises) ?? lessons.find(introduces) ?? lessons.find(practises);
}

/** Prefer a checked answer. A guided investigation or comparison still gives the learner something to try. */
export function practiceStep(lesson: LessonDef, skillId: string): StepDef | undefined {
  let best: StepDef | undefined;
  let weight = 0;
  for (const step of lesson.steps) {
    const exercise = step.exercise;
    if (
      !exercise ||
      step.optional ||
      ["listen", "sing", "all", "generator", "code-make", "compose-brief"].includes(exercise.kind)
    )
      continue;
    const match = exercise.skills.find((s) => skillOf(s.skill) === skillId);
    if (!match) continue;
    if (!best || (step.graded && !best.graded) || (!!step.graded === !!best.graded && match.w > weight)) {
      best = step;
      weight = match.w;
    }
  }
  return best;
}

/** Old hand-ins sometimes show a set count without a family. No such set can play. */
export function practiceLine({ familyId, sets }: CheckpointOutcome["repairQueue"][number]): string {
  return familyId && sets > 0
    ? `${sets} short ${sets === 1 ? "set" : "sets"} queued for warm-ups.`
    : "No warm-up sets scheduled.";
}

/** After a soft pass there is no repair queue. Offer the same exercises as optional revisits,
 * weakest first. Practice-level scores (singing, tapping, ear work) have their own route. */
export function practiceRows(outcome: CheckpointOutcome) {
  if (outcome.passed) return [];
  if (outcome.softPass)
    return outcome.perSkill
      .filter((s) => s.role === "gating" && !s.ok)
      .sort((a, b) => a.mean - b.mean)
      .map(({ skillId }) => ({ skillId, line: null }));
  return outcome.repairQueue.map((entry) => ({ skillId: entry.skillId, line: practiceLine(entry) }));
}

export function nextStep(outcome: CheckpointOutcome, name: (id: string) => string): string | null {
  const first = outcome.repairQueue[0];
  if (!first || outcome.passed || outcome.softPass) return null;
  const aboveFloor = outcome.perSkill.every((s) => s.role !== "gating" || s.ok);
  return aboveFloor
    ? `You cleared 70% in each counted skill. To reach 85% overall, start with ${name(first.skillId)}.`
    : `Start with ${name(first.skillId)}. Try the checkpoint again on another day.`;
}
