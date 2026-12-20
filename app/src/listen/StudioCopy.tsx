import type { Goal } from "@oak/api";
import { SketchCopy } from "../studio/SketchCopy.tsx";
import type { StarterSong } from "../studio/templates.ts";
import { usePracticeCopy } from "./use-practice-copy.ts";

/** Saving from a lesson leaves the exercise and the learner's editor intact. */
export function StudioCopy({
  projectGoal,
  song,
  cue,
  inLesson,
  stop,
  advance,
  saveLabel,
  note,
}: {
  projectGoal?: Goal | undefined;
  song: StarterSong;
  cue: string;
  inLesson: boolean;
  stop(): void;
  advance?(): void;
  saveLabel?: string;
  note?: string;
}) {
  const body = usePracticeCopy(song);
  return (
    <SketchCopy
      projectGoal={projectGoal}
      body={{
        ...body,
        code: song.id.startsWith("write-") ? body.code : `${body.code}\n// Try this: ${song.hint}`,
        note: [body.note, note?.trim(), song.hint].filter(Boolean).join("\n"),
      }}
      bars={song.bars}
      hint={song.hint}
      about={song.about}
      cue={cue}
      inLesson={inLesson}
      stop={stop}
      {...(advance ? { advance } : {})}
      saveLabel={saveLabel}
    />
  );
}
