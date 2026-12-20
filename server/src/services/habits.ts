import { type Habits, OAK_DEFAULTS, OAK_START_NOTES } from "@oak/api";
import type { ServiceContext } from "./context.ts";
import { type HabitItem, summarizeHabits } from "./habits-core.ts";

const copies = [
  ...OAK_START_NOTES,
  "Trying a revision from the tutor's review:",
  "From the form of “",
  "Filled from “",
];

export class HabitsService {
  constructor(private readonly ctx: ServiceContext) {}

  get(): Habits {
    const items: HabitItem[] = [];
    const sketches = this.ctx.repos.sketches;
    // Make copies record the title in their initial note, not a source id.
    const makes = new Set(sketches.list({ origin: "lesson-make" }).map((s) => `From ${s.title}`));
    for (const sketch of sketches.list({ origin: "free", archived: false })) {
      const first = sketches.version(sketch.id, 1);
      if (!first) continue;
      const current =
        sketch.currentVersion === 1 ? first : sketches.version(sketch.id, sketch.currentVersion);
      if (!current || current.flags.reviewBeforeRun) continue;
      // The first note identifies the copied score. Later contributions to it still count.
      const supplied =
        !!sketch.originId?.startsWith("write-") ||
        (!!first.note && (copies.some((prefix) => first.note?.startsWith(prefix)) || makes.has(first.note)));
      items.push({
        ...current,
        start: { code: first.code, bpm: first.bpm, meter: first.meter, key: first.key, supplied },
      });
    }
    return summarizeHabits(items, OAK_DEFAULTS, true);
  }
}
