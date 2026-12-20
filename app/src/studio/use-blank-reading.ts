import { hashSeed, type SketchVersion } from "@oak/api";
import { useQuery } from "@tanstack/react-query";
import { BSIDE_NOTE } from "./draft.ts";
import { analysisForSave } from "./piece-read.ts";
import { emptyScore } from "./studio-tools.ts";

/** Older blank sketches measured only the first four bars. Re-read just the
 * opened or compared version, extending its preview without rewriting history. */
export function useBlankReading(v: SketchVersion | null | undefined) {
  const eligible =
    v &&
    !v.flags.reviewBeforeRun &&
    !v.band &&
    !v.takeState &&
    !v.analysis?.pickup &&
    v.note !== BSIDE_NOTE &&
    (v.analysis?.bars ?? 4) <= 4 &&
    !emptyScore(v.code) &&
    !/\barrange\s*\(/.test(v.code);
  const { data } = useQuery({
    queryKey: ["studio-blank-reading", v?.sketchId, v?.version, v?.createdAt, v && hashSeed(v.code)],
    enabled: !!eligible,
    staleTime: Infinity,
    queryFn: () =>
      eligible
        ? analysisForSave(v.code, {
            meter: v.meter ?? "4/4",
            key: v.key,
            defaultBpm: v.bpm,
            bars: 4,
            followPhrase: true,
          })
        : null,
  });
  return eligible && data && data.bars > 4 ? data : null;
}
