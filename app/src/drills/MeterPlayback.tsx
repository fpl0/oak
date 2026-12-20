import { clsx } from "clsx";
import { Fragment, useEffect, useState } from "react";
import { type MeterCount, meterPosition } from "./meter-choice.ts";
import { useLive } from "./runtime.ts";

/** This comparison keeps an eighth note constant across two different bars.
 * A fresh N press replaces the playhead. Never advance on a wall-clock timer. */
export function MeterPlayback({ counts }: { counts: MeterCount[] }) {
  const playhead = useLive((s) => s.playhead);
  const [cursor, setCursor] = useState<{ index: number; tick: number } | null>(null);
  useEffect(() => {
    setCursor(null);
    if (!playhead) return;
    let raf = 0;
    let last: typeof cursor = null;
    const update = () => {
      const current = meterPosition(counts, playhead.clock() - playhead.start);
      if (current?.tick !== last?.tick || current?.index !== last?.index) {
        setCursor(current);
        last = current;
      }
      raf = requestAnimationFrame(update);
    };
    update();
    return () => cancelAnimationFrame(raf);
  }, [playhead, counts]);

  const index = cursor?.index ?? 0;
  const count = counts[index];
  if (!count) return null;
  const word = (i: number, text: string, accent: boolean) => (
    <span
      data-active={cursor?.tick === i ? "true" : undefined}
      className={clsx(
        "inline-block min-w-5 rounded px-1",
        accent && "font-semibold",
        cursor?.tick === i && "bg-accent text-on-accent underline underline-offset-2",
      )}
    >
      {text}
    </span>
  );
  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-wrap items-baseline justify-center gap-x-4">
        <span data-testid="stage-text" className="font-medium text-text">
          {index === 0 ? "First count" : "Second count"} · {count.label}
        </span>
        <span data-testid="trial-details" className="text-sm text-text-3">
          Kick, rim, hi-hat
        </span>
      </p>
      <p data-testid="trial-fact" className="text-text tabular-nums">
        {count.ticks.map((t, i) => (
          <Fragment key={t.at}>
            {i > 0 && (t.accent ? " · " : " ")}
            {word(i, t.word, t.accent)}
          </Fragment>
        ))}
        <span aria-hidden> ↺ </span>
        <span className="sr-only"> back to </span>
        {word(count.ticks.length, "1", true)}
      </p>
    </div>
  );
}
