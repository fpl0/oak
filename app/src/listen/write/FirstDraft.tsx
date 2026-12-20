import type { LintContext } from "@oak/content-kit";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { lineEvents } from "./check.ts";
import type { WritingBand } from "./phrase.ts";
import { changedBars, type Revision } from "./revision.ts";
import type { WritingStudy } from "./types.ts";

// This comparison never blocks a match, playback or grading. It can be
// recomputed after a reload without persisting an answer key or event list.
export function useFirstRevision(
  band: WritingBand,
  study: WritingStudy,
  lint: LintContext,
  first: string | undefined,
  match: string | null,
) {
  const [result, setResult] = useState<{ pair: string; bars: Revision[]; selected: number } | null>(null);
  const pair =
    first && match && first !== match ? JSON.stringify([study.unit, band.meter, first, match]) : "";
  const compare = useEffectEvent(async (key: string, signal: AbortSignal) => {
    if (!first || !match) return;
    try {
      const before = await lineEvents(band, study, lint, signal, first);
      const after = await lineEvents(band, study, lint, signal, match);
      const bars = changedBars(before, after, band, study.detail);
      if (!signal.aborted) setResult({ pair: key, bars, selected: 0 });
    } catch {
      /* Stale tab data should never stop the next task. */
    }
  });
  useEffect(() => {
    if (!pair) return;
    const controller = new AbortController();
    void compare(pair, controller.signal);
    return () => controller.abort();
  }, [pair]);
  const choice = result?.pair === pair && result.bars[result.selected];
  if (!choice) return null;
  return {
    ...choice,
    summary: `First draft to match · ${result.bars[0]?.note}`,
    bars: result.bars,
    select: (selected: number) => setResult({ ...result, selected }),
  };
}

export function FirstDraft({
  revision,
  first,
  match,
  children,
  history,
  stop,
}: {
  revision: NonNullable<ReturnType<typeof useFirstRevision>>;
  stop: () => void;
  history: string | null;
  first: string;
  match: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label="Your transcription"
      className="min-w-0 space-y-1 border-t border-border pt-2 text-sm text-text-2"
    >
      <h4 className="font-medium text-text">How you matched the recording</h4>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <div className="min-w-40">{children}</div>
        {revision.bars.length > 1 ? (
          <select
            aria-label="Changed bar to compare"
            value={revision.bars.findIndex((b) => b.bar === revision.bar)}
            onChange={(e) => {
              stop();
              revision.select(Number(e.target.value));
            }}
            className="rounded-control border border-control-border bg-control px-2 py-1 text-text"
          >
            {revision.bars.map(({ bar }, i) => (
              <option value={i} key={bar}>
                Bar {bar + 1}
              </option>
            ))}
          </select>
        ) : (
          <span>Bar {revision.bar + 1}</span>
        )}
      </div>
      <p>
        First draft to match · {revision.location} · {revision.prompt}
      </p>
      <details>
        <summary className="cursor-pointer text-link">Compare the two lines of Strudel</summary>
        <p className="mt-1 text-text">{revision.note}</p>
        {history && <p className="mt-1 whitespace-pre-line">{history}</p>}
        <p className="mt-2 text-xs">First draft</p>
        <code className="block whitespace-pre-wrap break-all">{first}</code>
        <p className="mt-2 text-xs">Match</p>
        <code className="block whitespace-pre-wrap break-all">{match}</code>
      </details>
    </section>
  );
}
