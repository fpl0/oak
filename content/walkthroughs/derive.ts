import type { LessonId, UnitId, WalkthroughDef } from "@oak/content-kit";
import { syllabus } from "../syllabus.ts";
import { toolboxById, unlockSites } from "../toolbox.ts";

const lessons = syllabus.units.flatMap((unit) =>
  unit.lessons.map((lesson) => ({ id: lesson.id, unit: unit.id })),
);
// Match the map's order: core defaultOrder first, then the remaining lessons in unit order.
const order = new Map(
  [...new Set<string>([...syllabus.defaultOrder, ...lessons.map((lesson) => lesson.id)])].map((id, i) => [
    id,
    i,
  ]),
);
lessons.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

function unlockLessons(id: string): LessonId[] {
  const entry = toolboxById.get(id);
  if (!entry) throw new Error(`Unknown walkthrough tool ${id}`);
  const sites = new Set<string>(unlockSites(entry));
  return lessons.filter((lesson) => sites.has(lesson.id)).map((lesson) => lesson.id);
}

/** Unit of the latest unlock-site lesson; requires at least one such lesson. */
export function placementUnit(toolsUsed: readonly string[]): UnitId {
  const sites = new Set(toolsUsed.flatMap(unlockLessons));
  const latest = lessons.findLast((lesson) => sites.has(lesson.id));
  if (!latest) throw new Error("Walkthrough placement requires an unlock-site lesson");
  return latest.unit;
}

/** Access depends on unlocked tools; prerequisite links omit lessons already completed. */
export function walkthroughAccess(
  def: WalkthroughDef,
  unlocked: ReadonlySet<string>,
  completedLessons: ReadonlySet<string>,
): { open: boolean; knowFirst: LessonId[] } {
  const locked = new Set(def.steps.flatMap((step) => step.toolsUsed).filter((id) => !unlocked.has(id)));
  const firstLessons = new Set([...locked].flatMap((id) => unlockLessons(id).slice(0, 1)));
  return {
    open: locked.size === 0,
    knowFirst: lessons
      .filter((lesson) => firstLessons.has(lesson.id) && !completedLessons.has(lesson.id))
      .map((lesson) => lesson.id),
  };
}
