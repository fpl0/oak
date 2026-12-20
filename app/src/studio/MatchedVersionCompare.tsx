// Oak 2.0 W4 F5: Studio's version compare (slot `matched-compare`, place `aside`). When the history's Compare picks a
// version, the draft now and that version are rendered offline, each with its own Band and key as SketchEditor builds
// them, and played A/B at matched loudness: louder often sounds better, so Oak takes that out of the comparison.
// Hidden while Jam is on (Jam waits on every compare, W1 fidelity rule 2).
import { useEffect, useRef } from "react";
import { bands } from "../../../content/bands/index.ts";
import { versionBandOf } from "../capstone/export.ts";
import { useCourseProgress } from "../lib/queries.ts";
import { appWorkbenchServices } from "../lib/workbench-services.ts";
import { MatchedCompare } from "../listen/MatchedCompare.tsx";
import { MATCHED_COMPARE_LINE } from "../listen/matched.ts";
import { ServicesGate } from "../workbench/ServicesGate.tsx";
import type { EditorSlotProps } from "./editor-slots.ts";
import { bandReached } from "./model.ts";

export function MatchedVersionCompare({
  compareWith,
  liveCode,
  version,
  keySpec,
  jam,
  meter,
  loopBars,
  liveBand,
  livePreview,
  versionPreview,
}: EditorSlotProps) {
  const progress = useCourseProgress();
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!compareWith || jam) return;
    const element = panel.current;
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: "nearest" });
  }, [compareWith?.version, jam]);
  if (jam || !compareWith) return null;
  const now = livePreview?.();
  const then = versionPreview?.(compareWith);
  if ((liveBand?.song && now?.kind !== "ready") || (compareWith.band?.song && then?.kind !== "ready"))
    return (
      <p className="text-sm text-text-2">
        A saved song backing is unavailable. Open the version to check it before comparing.
      </p>
    );
  const context = (source: typeof now) =>
    source?.kind === "ready"
      ? {
          defaultBpm: source.draft.lessonCtx.defaultBpm,
          band: source.draft.band,
          loopBars: source.bars,
          ...(source.draft.lessonCtx.pickupStart && { pickupStart: source.draft.lessonCtx.pickupStart }),
          ...(source.draft.band?.song && { fromBar: source.fromBar }),
        }
      : {};
  const reached = bandReached(progress.data);
  const setupOf = (band: unknown, key: typeof keySpec) =>
    versionBandOf(band, key, { bands, reached, capstone: null });
  return (
    <section
      aria-label="Compare with an earlier version"
      ref={panel}
      tabIndex={-1}
      className="flex flex-col gap-1.5 rounded-card border border-border bg-surface px-3 py-2.5 text-sm"
      data-testid="matched-version-compare"
    >
      {/* The aside sits outside the editor's ServicesGate; the compare renders through the adapter. */}
      <ServicesGate load={appWorkbenchServices} auto>
        <MatchedCompare
          testId="versions-compare"
          loopVersions
          sides={[
            {
              id: "now",
              label: "now",
              code: liveCode,
              band: setupOf(liveBand === undefined ? version.band : liveBand, keySpec),
              key: keySpec,
              meter,
              ...(loopBars ? { loopBars } : {}),
              ...context(now),
            },
            {
              id: `v${compareWith.version}`,
              label: `version ${compareWith.version}`,
              code: compareWith.code,
              band: setupOf(compareWith.band, compareWith.key),
              key: compareWith.key,
              meter: compareWith.meter ?? "4/4",
              ...(compareWith.analysis?.bars ? { loopBars: compareWith.analysis.bars } : {}),
              ...context(then),
            },
          ]}
        />
      </ServicesGate>
      <p className="text-text-3">{MATCHED_COMPARE_LINE}</p>
    </section>
  );
}
