import { lintOak } from "@oak/grader";
import { useMemo } from "react";
import { useContent } from "../lib/content.ts";
import { studioLint } from "../studio/model.ts";
import { type StarterSong, templateSketchBody } from "../studio/templates.ts";

/** Oak supplied the backing, its arrangement and instrument words. Keep
 * preview permissions local to this copy and its versions. No course credit.
 * A learner's reflection is plain version text, never executable code. */
export function usePracticeCopy(song: StarterSong) {
  const { data } = useContent();
  const flags = useMemo(() => {
    const preview = lintOak(song.code, studioLint(new Set(), song.meter, song.key), data?.toolbox ?? []);
    return { lockedTools: [], previewTools: [...preview.locked] };
  }, [song.code, song.meter, song.key, data?.toolbox]);
  return {
    ...templateSketchBody(song, song.name, null),
    ...(song.id.startsWith("write-") ? { originId: song.id } : {}),
    flags,
  };
}
