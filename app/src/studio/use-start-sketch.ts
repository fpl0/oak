import type { SketchCreate } from "@oak/api";
import { METER_GROUPINGS, type PickupSpec } from "@oak/content-kit";
import { useMutation } from "@tanstack/react-query";
import { useSketchCreate } from "../lib/queries.ts";
import { writeLength } from "./draft.ts";
import { analysisForSave } from "./piece-read.ts";

/** A copy from a lesson, record or kit has a known listening span. Even if the
 * notes repeat after one bar, another browser should open the full phrase. */
export function useStartSketch() {
  const create = useSketchCreate();
  return useMutation({
    mutationFn: async ({
      body,
      bars,
      pickup,
      countGrouping,
      followPhrase = false,
    }: {
      body: SketchCreate;
      bars?: number | null;
      pickup?: PickupSpec | null;
      countGrouping?: number[] | undefined;
      followPhrase?: boolean;
    }) => {
      const lead = pickup ?? body.analysis?.pickup;
      const reading =
        bars && body.meter && !body.flags.reviewBeforeRun && body.analysis?.bars !== bars
          ? await analysisForSave(body.code, {
              meter: body.meter,
              key: body.key,
              defaultBpm: body.bpm,
              bars,
              minimumBars: bars,
              ...(lead ? { pickup: lead } : {}),
            })
          : null;
      const analysis = reading ?? body.analysis;
      // Preserve the learner's count in the saved reading, without editing their Strudel.
      const accents =
        body.meter && countGrouping
          ? METER_GROUPINGS[body.meter]?.find((g) => g.join("+") === countGrouping.join("+"))
          : undefined;
      const saved = await create.mutateAsync({
        body:
          analysis && accents
            ? { ...body, analysis: { ...analysis, countGrouping: [...accents] } }
            : reading
              ? { ...body, analysis: reading }
              : body,
      });
      if (bars && !followPhrase) writeLength(saved.sketch.id, bars);
      return saved;
    },
  });
}
