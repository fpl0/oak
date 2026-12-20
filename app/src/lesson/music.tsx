// A static roll or staff of a piece of authored code (an example, a staff to read, a stimulus to look at): the
// Workbench's own analysis path and views, evaluated and drawn, never played from here.
import type { Choice, KeySpec, MeterId, SwingSpec } from "@oak/api";
import type { GraderHost } from "@oak/grader";
import { useEffect, useMemo, useState } from "react";
import { plainMd } from "../answers/widgets/InlineMd.tsx";
import { graderHost } from "../lib/grader-client.ts";
import { WorkbenchClock } from "../workbench/clock.ts";
import { HighlightBus } from "../workbench/highlight-bus.ts";
import { type RollLabelMode, viewLabels } from "../workbench/lens-view.ts";
import { activeAt } from "../workbench/model.ts";
import { PianoRoll } from "../workbench/PianoRoll.tsx";
import { StaffView } from "../workbench/StaffView.tsx";
import { useAnalysis } from "../workbench/use-analysis.ts";
import { useStepHostOptional } from "./frame.tsx";
import { codeMusicSwing } from "./model.ts";

let host: GraderHost | null = null;
export function useGraderHost(): GraderHost | null {
  const [g, setG] = useState<GraderHost | null>(host);
  useEffect(() => {
    if (g) return;
    let live = true;
    void graderHost().then((h) => {
      host = h;
      if (live) setG(h);
    });
    return () => {
      live = false;
    };
  }, [g]);
  return g;
}

/** Use the same clip and number of bars as the option's audition. */
export function choiceMusic(choice: Choice, context?: { meter: MeterId; keySpec: KeySpec }) {
  if (!choice.audio || !choice.thumb) return null;
  return (
    <CodeMusic
      {...context}
      code={choice.audio}
      bars={choice.audioBars ?? 1}
      view={choice.thumb}
      label={`${choice.thumb === "staff" ? "Staff" : "Piano roll"} for ${plainMd(choice.label)}`}
      readingQuestion
    />
  );
}

export function CodeMusic({
  code,
  bars,
  view,
  label,
  meter,
  keySpec,
  swing,
  readingQuestion = false,
  playbackClock,
  tracks,
  focusTrack,
  gutterFallback,
  height,
  compact = false,
  headerTitle,
}: {
  code: string;
  bars: number;
  view: "roll" | "staff" | "lead";
  label: string;
  meter?: MeterId;
  keySpec?: KeySpec | null;
  swing?: SwingSpec | null;
  readingQuestion?: boolean;
  playbackClock?: WorkbenchClock;
  /** Optional track subset to scope a static roll view (e.g. matcher.tracks on target-roll). */
  tracks?: readonly string[];
  /** Optional track to center vertically if the roll overflows. */
  focusTrack?: string | null;
  /** Fallback y-axis gutter labels when the step hides note labels (e.g. "note" on pitched target rolls). */
  gutterFallback?: RollLabelMode;
  /** Optional roll canvas height in px (defaults to 140). */
  height?: number;
  /** Omit outer card chrome/padding when the inner roll already provides its own frame (e.g. target-roll). */
  compact?: boolean;
  /** Optional title folded into the roll's `.oak-view-head` instead of stacking a separate paragraph above. */
  headerTitle?: string;
}) {
  const h = useStepHostOptional();
  const m = meter ?? h?.exercise?.meter ?? h?.env.meter ?? "4/4";
  const key = keySpec ?? h?.exercise?.key ?? h?.env.key ?? null;
  const declaredSwing = codeMusicSwing(swing, h);
  const labels = viewLabels({
    rollLabels: h?.step.ui.rollLabels ?? "none",
    staffLabels: h?.step.ui.staffLabels ?? "none",
    hasKey: !!key,
    lenses: null,
  });
  const gutterLabels = labels.gutter === "none" && gutterFallback ? gutterFallback : labels.gutter;
  const grader = useGraderHost();
  const bus = useMemo(() => new HighlightBus(), []);
  const clock = useMemo(() => playbackClock ?? new WorkbenchClock(), [playbackClock]);
  const lint = useMemo(
    () => ({ profile: "content" as const, unlocked: new Set<never>(), allowPreview: true, meter: m, key }),
    [m, key],
  );
  // Built as a value, not a literal: the Workbench's analysis options grow this wave (lens lines), and a plain
  // static picture asks for none of them.
  const opts = {
    bars,
    meter: m,
    key,
    lint,
    band: null,
    pickup: h?.exercise?.pickup ?? h?.env.pickup ?? null,
    swing: declaredSwing,
    staff: view === "roll" ? (false as const) : view === "lead" ? ("lead" as const) : ("auto" as const),
    staffLabels: "none" as const,
    annotations: { degree: false, solfege: false, noteName: false },
    debounceMs: 0,
  };
  const analysis = useAnalysis(grader, code, opts);
  const displayModel = useMemo(() => {
    if (!analysis.model || view !== "roll" || !tracks?.length) return analysis.model;
    const keep = new Set(tracks);
    const filtered = analysis.model.events.filter((e) => keep.has(e.track));
    if (filtered.length === 0) return analysis.model;
    return { ...analysis.model, events: filtered };
  }, [analysis.model, view, tracks]);
  useEffect(() => {
    const model = analysis.model;
    if (!playbackClock || !model) return;
    return playbackClock.subscribe((frame) => {
      bus.setPlaying(frame.playing ? activeAt(model, frame.audibleCycle) : []);
    });
  }, [analysis.model, playbackClock, bus]);
  return (
    // `oak-workbench` carries the theme's tokens to the roll and staff canvases (Bark as well as Paper).
    <figure
      className={
        compact
          ? "oak-workbench overflow-x-auto"
          : "oak-workbench overflow-x-auto rounded-card border border-border bg-surface p-2"
      }
      aria-label={label}
      data-roll-labels={view === "roll" ? gutterLabels : undefined}
    >
      {displayModel ? (
        view === "roll" ? (
          <PianoRoll
            model={displayModel}
            bus={bus}
            clock={clock}
            stale={false}
            height={height ?? 140}
            labels={gutterLabels}
            readMelody={playbackClock !== undefined}
            noteLabels={labels.note}
            color={labels.color}
            hover={{ degree: labels.note.degree, solfege: labels.note.solfege }}
            focusTrack={focusTrack ?? tracks?.[0] ?? null}
            {...(headerTitle ? { title: headerTitle } : {})}
          />
        ) : (
          <StaffView
            key={readingQuestion ? "question" : "example"}
            model={displayModel}
            bus={bus}
            stale={false}
            readingQuestion={readingQuestion}
            hover={labels.staff}
          />
        )
      ) : (
        <p className="p-2 text-sm text-text-3">
          {headerTitle ? `${headerTitle}: ` : ""}
          {analysis.error ? "This could not be drawn." : "Drawing…"}
        </p>
      )}
    </figure>
  );
}
