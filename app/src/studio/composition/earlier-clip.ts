import type { SketchVersion } from "@oak/api";
import { useQuery } from "@tanstack/react-query";
import type { previewOfSketch } from "../../session/sketch-preview.ts";
import { readPiece } from "../piece-read.ts";
import { emptyScore } from "../studio-tools.ts";

type Preview = ReturnType<typeof previewOfSketch> | null;

/** Before entrance times were saved, four bars could pass before the first
 * sound. Recover the timing locally only for a playable, unaccompanied
 * sketch longer than the excerpt. Never rewrite a saved version. */
export function useEarlierClip(source: Preview, version?: SketchVersion) {
  const saved = version?.analysis;
  const draft =
    source?.kind === "ready" &&
    !source.draft.band &&
    !saved?.entrances &&
    version &&
    !version.flags.reviewBeforeRun &&
    source.draft.lessonCtx.loopBars > Math.min(4, source.bars) &&
    !emptyScore(source.draft.code)
      ? source.draft
      : null;
  const lookup = useQuery({
    queryKey: [
      "earlier-entrances",
      version?.sketchId,
      version?.version,
      version?.createdAt,
      draft?.lessonCtx.loopBars,
    ],
    enabled: !!draft,
    staleTime: Infinity,
    queryFn: async () => {
      if (!draft) return null;
      const { meter, key, loopBars } = draft.lessonCtx;
      const piece = await readPiece(draft.code, { meter, key, bars: loopBars, keepLength: true });
      return piece?.analysis ?? null;
    },
  });
  const reading = !!draft && lookup.isPending;
  return { reading, clip: reading ? null : earlierClip(source, draft ? lookup.data : saved) };
}

/** Preserve the original count-in unless the entire excerpt would be silent.
 * Entrances describe the learner's parts only. A Band can play before them. */
function earlierClip(source: Preview, analysis?: SketchVersion["analysis"]) {
  if (source?.kind !== "ready") return null;
  const { draft, fromBar } = source;
  const bars = Math.min(4, source.bars);
  if (!draft.band) {
    const entrances = analysis?.entrances;
    if (emptyScore(draft.code) || entrances?.length === 0) return null;
    const end = draft.lessonCtx.loopBars;
    const first = entrances?.reduce((start, { onset: [n, d] }) => Math.min(start, Math.floor(n / d)), end);
    if (first !== undefined && first >= fromBar + bars && first < end)
      return { draft, fromBar: first, bars: Math.min(bars, end - first) };
  }
  return { draft, fromBar, bars };
}
