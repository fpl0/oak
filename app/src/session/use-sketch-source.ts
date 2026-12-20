// Keep the context paired with the exact code that was saved. The return player can shorten
// its excerpt without shortening the draft handed to the next editor.
import type { SketchVersion } from "@oak/api";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { capstoneContentQuery } from "../capstone/content.ts";
import { songMakeOf } from "../lesson/song-make.ts";
import { apiQuery, useCourseProgress } from "../lib/queries.ts";
import { useUnitSong } from "../song/hooks.ts";
import { readLength, studioLength } from "../studio/draft.ts";
import { bandReached } from "../studio/model.ts";
import { previewOfSketch } from "./sketch-preview.ts";

/** An accompaniment is reconstructed from the IDs each version saved. In Studio,
 * earlier versions may still belong to the song when a later one stands alone. */
export function useSketchSong(origin: string | null, versions: readonly SketchVersion[]) {
  const song = versions.find((v) => !v.flags.reviewBeforeRun && v.band?.song)?.band?.song;
  const needsTakes = versions.some((v) => !v.flags.reviewBeforeRun && v.band?.song?.takeIds.length);
  const takes = useUnitSong(needsTakes && song ? song.unitId : null);
  const ctx = useMemo(() => {
    const make = origin && song ? songMakeOf(origin) : null;
    return make ? { ...make, takes: takes.data?.takes ?? [] } : null;
  }, [origin, song, takes.data]);
  return {
    ctx,
    pending: needsTakes && takes.isPending,
    failed: needsTakes && takes.isError,
    retry: takes.refetch,
  };
}

export function useSketchSource(id: string | null, recap = false) {
  const sketch = useQuery({
    ...apiQuery("sketches.get", { params: { id: id ?? "" } }),
    enabled: !!id,
  });
  const detail = sketch.data;
  const version = detail?.versions.find((v) => v.version === detail.currentVersion);
  const stored = version?.flags.reviewBeforeRun ? null : version?.band;
  const needBand = !!stored && !stored.song;
  const context = useQuery({ ...capstoneContentQuery, enabled: needBand });
  const progress = useCourseProgress();
  const song = useSketchSong(detail?.originId ?? null, version ? [version] : []);
  const pending =
    (!!id && sketch.isPending) || (needBand && (context.isPending || progress.isPending)) || song.pending;
  const failed = sketch.isError || (needBand && (context.isError || progress.isError)) || song.failed;
  const source = useMemo(() => {
    if (!detail || !version || pending || failed) return null;
    const capstone =
      detail.originKind === "capstone"
        ? (context.data?.capstones.find((c) => c.id === detail.originId) ?? null)
        : null;
    const bandBars = context.data?.bands.find((b) => b.id === stored?.bandId)?.bars;
    const studioBars = studioLength(detail.versions, readLength(detail.id), bandBars);
    return previewOfSketch(version, {
      recap,
      studioBars: detail.originKind === "capstone" ? (version.analysis?.bars ?? studioBars) : studioBars,
      ...(needBand &&
        context.data && {
          band: { bands: context.data.bands, capstone, reached: bandReached(progress.data) },
        }),
      ...(song.ctx && { song: song.ctx }),
    });
  }, [detail, version, pending, failed, stored, recap, needBand, context.data, progress.data, song.ctx]);
  const retry = () => {
    if (sketch.isError) void sketch.refetch();
    if (needBand && context.isError) void context.refetch();
    if (needBand && progress.isError) void progress.refetch();
    if (song.failed) void song.retry();
  };
  return { detail, version, source, pending, failed, retry };
}
