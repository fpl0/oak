import { clsx } from "clsx";
import { useEffect, useState } from "react";
import { countPosition, type countReview } from "./count-review.ts";
import { useLive } from "./runtime.ts";

/** Mount only in feedback. The first bar establishes the pulse without a clap. */
export function CountPlayback({
  review,
  playing,
}: {
  review: NonNullable<ReturnType<typeof countReview>>;
  playing: "slow" | "original" | null;
}) {
  const playhead = useLive((s) => s.playhead);
  const [cursor, setCursor] = useState<ReturnType<typeof countPosition>>(null);
  useEffect(() => {
    setCursor(null);
    if (!playhead || !playing) return;
    let raf = 0;
    let last: typeof cursor = null;
    const update = () => {
      const current = countPosition(review.steps, playhead.clock() - playhead.start, playhead.cps);
      if (current?.step !== last?.step || current?.bar !== last?.bar) {
        setCursor(current);
        last = current;
      }
      raf = requestAnimationFrame(update);
    };
    update();
    return () => cancelAnimationFrame(raf);
  }, [playhead, playing, review.steps]);

  return (
    <div className="flex flex-col gap-2" data-testid="count-review">
      <div aria-hidden className="flex flex-wrap items-baseline justify-center gap-2 text-text tabular-nums">
        <span data-testid="count-bar" className="text-sm text-text-2">
          Bar {cursor?.bar ?? 2}
        </span>
        {review.groups.map((group) => (
          <span key={group[0]?.label} className="inline-flex rounded bg-surface-2 p-1">
            {group.map(({ word, label, index }, i) => {
              const active = cursor?.step === index;
              const clap = cursor?.bar !== 1 && index === review.clap;
              return (
                <span
                  key={label}
                  data-active={active || undefined}
                  data-clap={clap || undefined}
                  className={clsx(
                    "min-w-6 rounded px-1",
                    i === 0 && "font-bold",
                    clap && "ring-2 ring-accent",
                    active && "bg-accent text-on-accent underline underline-offset-2",
                  )}
                >
                  {word}
                </span>
              );
            })}
          </span>
        ))}
      </div>
      <p className="text-sm text-text-2" data-testid="stage-text">
        {playing === "original"
          ? "Original speed. Count along with the hi-hat."
          : "Hear the answer at 75% speed. Each click marks a beat. The outline marks the clap."}
      </p>
    </div>
  );
}
