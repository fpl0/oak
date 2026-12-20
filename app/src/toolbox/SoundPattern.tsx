import { Play, Square } from "lucide-react";
import { useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { barsClip, patternClip, soundPattern } from "./sound-pattern.ts";

interface SoundPatternProps {
  toolId: string;
  /** Only the Toolbox offers a new sketch. Listening hints stay in the current exercise. */
  onOpen?: (code: string) => void;
  opening?: boolean;
}

export function SoundPattern(props: SoundPatternProps) {
  const pattern = soundPattern(props.toolId);
  return pattern ? <Compare key={props.toolId} {...props} pattern={pattern} /> : null;
}

function Compare({
  pattern,
  onOpen,
  opening = false,
}: SoundPatternProps & {
  pattern: NonNullable<ReturnType<typeof soundPattern>>;
}) {
  const [beat, setBeat] = useState(0);
  const preview = usePreview(undefined, (position) => setBeat(Math.floor(position * 4)));
  const one = patternClip(pattern, false);
  const four = patternClip(pattern, true);
  const bars = barsClip(pattern);
  return (
    <section
      aria-label={pattern.title}
      className="flex min-w-0 flex-col gap-2 rounded-card border border-border bg-surface p-3 text-sm text-text"
      data-testid="sound-pattern"
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="font-semibold">{pattern.title}</h3>
        {onOpen && (
          <Button
            size="sm"
            variant="link"
            loading={opening}
            onClick={() => {
              preview.stop();
              onOpen(four.code);
            }}
          >
            Edit four values in Studio
          </Button>
        )}
      </div>
      <p className="text-text-2">
        F plays on all four beats. Add one number for the whole bar or four numbers in double quotes, one per
        beat.
      </p>
      {[one, four, bars].map((clip) => {
        const grouped = clip === bars;
        const values = grouped ? bars.values : clip === four ? pattern.values : null;
        const current = grouped ? Math.min(1, Math.floor(beat / 4)) : Math.min(3, beat);
        const active = preview.playing === clip.id;
        const action = active ? (preview.loading ? "Cancel" : "Stop") : "Hear";
        return (
          <div key={clip.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button
              size="sm"
              className="min-w-36"
              variant={active ? "primary" : "secondary"}
              aria-pressed={active}
              icon={
                active ? <Square aria-hidden className="size-3" /> : <Play aria-hidden className="size-3" />
              }
              disabled={opening}
              onClick={() => {
                setBeat(0);
                void preview.toggle(clip);
              }}
            >
              {action} {grouped ? "two bars" : values ? "four values" : "one value"}
            </Button>
            <code className="min-w-0 font-mono [overflow-wrap:anywhere]">
              {values ? (
                <>
                  {`.${pattern.method}("${grouped ? "<" : ""}`}
                  {values.map((value, i) => (
                    <span key={`${i}:${value}`}>
                      {i > 0 && " "}
                      <span
                        className="rounded-sm aria-[current=step]:bg-accent aria-[current=step]:text-on-accent"
                        aria-current={active && !preview.loading && current === i ? "step" : undefined}
                      >
                        {value}
                      </span>
                    </span>
                  ))}
                  {grouped ? '>")' : '")'}
                </>
              ) : (
                clip.suffix
              )}
            </code>
          </div>
        );
      })}
      <p className="text-text-2">
        With <code>{"< >"}</code>, each number lasts a whole bar. Without them, the four values share one bar.{" "}
        {pattern.listen}
      </p>
      {preview.error && (
        <p role="alert" className="text-issue">
          {preview.error}
        </p>
      )}
    </section>
  );
}
