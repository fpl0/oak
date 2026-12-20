import { ChevronLeft, ChevronRight, Volume2 } from "lucide-react";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { HighlightBus } from "./highlight-bus.ts";
import type { ViewEvent } from "./model.ts";
import type { ScaleStep } from "./scale-guide.ts";

/**
 * Follow a pointed or selected note, including a selection in the code.
 * Playback doesn't move the controls out from under a student or cause
 * the screen reader to announce a new pitch on every beat.
 */
export function ScaleGuide({
  steps,
  bus,
  audition,
}: {
  steps: ReadonlyMap<string, ScaleStep>;
  bus: HighlightBus;
  audition: ((e: ViewEvent) => void) | undefined;
}) {
  const notes = useMemo(() => [...steps.values()], [steps]);
  const subscribe = useCallback((cb: () => void) => bus.subscribe(cb), [bus]);
  const current = useSyncExternalStore(subscribe, () => {
    const { hover, selected } = bus.get();
    const active = hover.events.length ? hover.events : selected.events;
    // A band note, chord or drum has no place in this n() part. The
    // previously selected pitch would be a wrong answer for that note.
    return active.find((id) => steps.has(id)) ?? active[0];
  });
  const i = current === undefined ? 0 : notes.findIndex((s) => s.event.id === current);
  const step = notes[i];
  const select = (index: number) => {
    const note = notes[(index + notes.length) % notes.length];
    if (note) bus.select({ events: [note.event.id] }, "scale-guide");
  };
  return (
    <fieldset
      aria-label="Strudel steps and scale degrees"
      className="oak-scale-guide"
      data-testid="scale-guide"
    >
      {notes.length > 1 || !step ? (
        <span className="oak-scale-nav">
          <button type="button" aria-label="Previous scale note" onClick={() => select(Math.max(0, i) - 1)}>
            <ChevronLeft size={16} aria-hidden />
          </button>
          <span aria-hidden>
            Note {step ? i + 1 : "–"}/{notes.length}
            {step && ` · bar ${step.event.bar}`}
          </span>
          <button type="button" aria-label="Next scale note" onClick={() => select(i + 1)}>
            <ChevronRight size={16} aria-hidden />
          </button>
        </span>
      ) : null}
      <span className="oak-scale-reading" aria-live="polite" aria-atomic="true">
        {step ? (
          <>
            <span className="sr-only">
              Note {i + 1} of {notes.length}, bar {step.event.bar}, beat {step.event.beatLabel}.{" "}
            </span>
            <span className="oak-scale-key">
              {step.event.track} · {step.key}
            </span>
            <span className="oak-scale-link">
              <code>n("{step.token}")</code>
              <span aria-hidden>→</span>
              <span>
                degree <strong>{step.degree}</strong>
              </span>
              <span aria-hidden>→</span>
              <strong>{step.note}</strong>
            </span>
          </>
        ) : (
          <span>
            Use the arrows to find a note written with <code>n()</code>.
          </span>
        )}
      </span>
      {step && audition ? (
        <button
          type="button"
          className="oak-scale-hear"
          aria-label={`Hear ${step.note}`}
          onClick={() => {
            select(i);
            audition(step.event);
          }}
        >
          <Volume2 size={15} aria-hidden />
          Hear
        </button>
      ) : null}
    </fieldset>
  );
}
