import type { ListeningRecall, ListeningTake } from "@oak/api";

export function writingProgress(records: readonly ListeningRecall[], today: string) {
  const rows = records
    .filter((item) => item.take !== undefined)
    .sort((a, b) =>
      // Practice the oldest due part first. Where nothing is due yet, show
      // the last completed work rather than an arbitrary syllabus order.
      a.nextDay <= today || b.nextDay <= today
        ? a.nextDay.localeCompare(b.nextDay) || a.unit.localeCompare(b.unit)
        : b.lastDay.localeCompare(a.lastDay) ||
          a.nextDay.localeCompare(b.nextDay) ||
          a.unit.localeCompare(b.unit),
    );
  const independent = rows.filter((item) => item.result === "independent");
  return {
    rows,
    independent: independent.length,
    guided: rows.filter((item) => item.result === "guided").length,
    retry: rows.filter((item) => item.result === "retry").length,
    blank: independent.filter((item) => item.setup === "blank" && item.supports?.length === 0).length,
  };
}

/** Keep the next review in sight. A second exercise from the same sitting
 * should also be easy to resume, even if an older review is due first. */
export function visibleExercises(rows: ListeningRecall[], today: string) {
  const visible = rows.filter((item, index) => !index || item.lastDay === today).slice(0, 3);
  return { visible, other: rows.filter((item) => !visible.includes(item)) };
}

export function firstMatches(records: readonly ListeningTake[], unit: string, count: number) {
  const rows = records.filter((r) => r.unit === unit && r.take < count).sort((a, b) => a.take - b.take);
  const completed = rows.filter((r) => r.matchedDay && r.result !== "retry");
  const byEar = completed.filter((r) => r.result === "independent");
  return {
    rows,
    complete: completed.length,
    byEar: byEar.length,
    blank: byEar.filter((r) => r.setup === "blank" && r.supports?.length === 0).length,
  };
}
