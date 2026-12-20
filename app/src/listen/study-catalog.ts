import type { ListeningRecall, ListeningTake } from "@oak/api";
import { firstMatches } from "./writing-progress.ts";

export type StudyMode = "compare" | "rebuild" | "write";
const tracks: Record<string, string> = { U: "Core", J: "Jazz", R: "Rhythm", A: "Arrangement & Sound" };

function origin(unit: string) {
  const [chapter = "", suffix = ""] = unit.split(".");
  const track = tracks[chapter.charAt(0)] ?? "Other";
  const name = chapter.startsWith("U") ? `Unit ${Number(chapter.slice(1))}` : `${track} · ${chapter}`;
  // Extra meter studies (R2.58 etc.) use a meter suffix, not a lesson number.
  const lesson = /^L(\d+)$/.exec(suffix);
  return { track, source: lesson ? `${name} · Lesson ${Number(lesson[1])}` : name };
}

const reviewLabel = { independent: "Matched by ear", guided: "Matched with help", retry: "Try again" };

/** Saved listening reviews and first matches are different records. Compare has neither.
 * Keep the original index for links, lesson bookmarks and the next challenge. */
export function studyCatalog(
  entries: readonly { unit: string; takeCount: number }[],
  mode: StudyMode,
  current: number,
  history: readonly ListeningRecall[] | undefined,
  takes?: readonly ListeningTake[],
) {
  const known = history !== undefined && (mode !== "write" || takes !== undefined);
  const rows = entries.map(({ unit, takeCount }, index) => {
    const { track, source } = origin(unit);
    const row = (status: string, detail: string, saved = false) => ({
      index,
      track,
      source,
      status,
      detail,
      saved,
    });
    if (!known) return row("", "");
    const rebuild = history.find((r) => r.unit === unit && r.take === undefined);
    const writing = history.find((r) => r.unit === unit && r.take !== undefined && r.take < takeCount);
    const empty = row("No saved result", "No saved result yet");
    if (mode === "compare") {
      if (!rebuild && !writing) return row("No saved practice", "");
      const work =
        rebuild && writing ? "Rebuild and writing results" : rebuild ? "Rebuild result" : "Writing result";
      return row("Saved practice", `${work} saved`, true);
    }
    const review = mode === "write" ? writing : rebuild;
    if (mode === "write") {
      const first = firstMatches(takes ?? [], unit, takeCount);
      if (first.complete) {
        const guided = first.complete - first.byEar;
        const detail = `First matches · ${first.complete} of ${takeCount} takes matched${guided ? `, ${guided} with help` : ""}`;
        const latest =
          review?.result === "retry"
            ? " · Review to retry"
            : review?.take !== undefined && first.complete === takeCount
              ? ` · Latest review · Take ${review.take + 1} ${review.result === "guided" ? "with help" : "by ear"}`
              : "";
        return row("Matched takes", detail + latest, true);
      }
      if (first.rows.length && !review) return row("Tried", "No matched takes yet", true);
    }
    if (!review) return empty;
    return row(
      review.result === "retry" ? "Tried" : "Matched",
      `Saved review · ${reviewLabel[review.result]}`,
      true,
    );
  });
  const saved = rows.filter((r) => r.saved).length;
  const groups = new Map<string, number[]>();
  for (const row of rows) {
    const label = saved ? `${row.track} · ${row.status}` : row.track;
    const items = groups.get(label) ?? [];
    items.push(row.index);
    groups.set(label, items);
  }
  const next = saved
    ? [...rows.slice(current + 1), ...rows.slice(0, current)].find((r) => !r.saved)
    : undefined;
  return { groups, selected: rows[current], saved: known ? saved : null, next: next?.index };
}
