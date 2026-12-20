import { Link } from "@tanstack/react-router";
import { useLessonSketch } from "../lib/queries.ts";
import { newestTakeOfLesson } from "../song/surfaces-model.ts";
import type { SongMakeHost } from "./song-make.ts";

type Source = "oak" | "earlier" | "draft" | "edit";

/** Recovery can restore an untouched opening (including a tempo adjustment).
 * Such a copy still needs the same warning as the first time we showed it. */
export function makeCopySource(code: string, oak: string, earlier?: string, restored?: string): Source {
  const clean = (text: string) => text.replace(/[ \t]+$/gm, "").trim();
  const current = clean(code);
  if (current === clean(oak)) return "oak";
  if (earlier !== undefined && current === clean(earlier)) return "earlier";
  return code === restored ? "draft" : "edit";
}

const descriptions: Record<Source, string> = {
  oak: "You’re practising with Oak’s starter.",
  earlier: "This starter uses your code from an earlier lesson.",
  draft: "Your unsaved draft is back on this device.",
  edit: "You’re editing a new practice copy.",
};

/** The song points to a particular Studio version. The latest Studio edit
 * can be different, so name that version instead of assuming they match. */
export function MakeReplay({
  lessonId,
  song,
  updated,
  source,
}: {
  lessonId: string;
  song: SongMakeHost | null;
  updated: boolean;
  source: Source;
}) {
  const saved = newestTakeOfLesson(song?.detail ?? null, lessonId);
  const sketch = useLessonSketch(saved ? null : lessonId);
  const id = saved?.sketchId ?? sketch.data?.sketch?.id;
  return (
    <section
      aria-label="Completed lesson"
      className="border-l-2 border-accent pl-3 text-sm text-text-2"
      data-testid="make-replay"
    >
      <p className="font-medium text-text">Lesson complete · Practice</p>
      <p>
        {updated ? "The lesson was updated. Your completion still counts. " : ""}
        {descriptions[source]}
      </p>
      {saved && (
        <p>
          Your last take for this lesson is saved in Studio. Look for v{saved.sketchVersion} under Versions.
        </p>
      )}
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {id ? (
          <Link to="/studio/$sketchId" params={{ sketchId: id }} className="text-link">
            Open saved sketch in Studio
          </Link>
        ) : sketch.isError ? (
          <span>Couldn’t load your earlier sketch.</span>
        ) : sketch.isPending ? (
          <span>Looking for your earlier sketch…</span>
        ) : (
          <span>No unarchived sketch found for this lesson.</span>
        )}
        {song && (
          <Link
            to="/song/$unitId"
            params={{ unitId: song.unitId }}
            hash="song-history-h"
            className="text-link"
          >
            Song history
          </Link>
        )}
      </div>
    </section>
  );
}
