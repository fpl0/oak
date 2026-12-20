// Oak 2.0 W3 (PLAN §4 S6): the sketchbook's Habits tab (`/studio?habits=1`). The server's sentences about what the
// learner's own sketches share, as a plain list: no counts as goals, no charts, nothing to tick (W3 fidelity rule 1).
// Oak's starting lines and defaults are never read as a habit (X16).
import type { Habits } from "@oak/api";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Play, Sparkles, Square } from "lucide-react";
import { useState } from "react";
import { usePreview } from "../../lib/use-preview.ts";
import { useSketchSource } from "../../session/use-sketch-source.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { Card, EmptyState } from "../../ui/kit/basics.tsx";
import { ErrorState, LoadingState } from "../../ui/kit/QueryState.tsx";
import { notBuilt, useHabits } from "./habits-queries.ts";
import { HABIT_WORDS } from "./model.ts";

export function HabitsTab() {
  const q = useHabits();
  const [expanded, setExpanded] = useState<string | null>(null);
  if (q.isPending) return <LoadingState />;
  if (q.isError)
    return notBuilt(q.error) ? (
      <p className="text-text-2" data-testid="habits-not-yet">
        {HABIT_WORDS.notYet}
      </p>
    ) : (
      <ErrorState error={q.error} onRetry={() => void q.refetch()} />
    );
  const habits = q.data.habits;
  return (
    <div className="flex flex-col gap-3" data-testid="habits-tab">
      <p className="max-w-[70ch] text-text-2">
        {HABIT_WORDS.intro} {habits.some((h) => h.examples?.length) && HABIT_WORDS.listen}
      </p>
      {habits.length === 0 ? (
        <EmptyState icon={<Sparkles aria-hidden />} title={HABIT_WORDS.empty} />
      ) : (
        <Card className="p-4">
          <ul className="flex flex-col divide-y divide-border" data-testid="habits-list">
            {habits.map(({ id, text, examples }) => {
              const open = expanded === text;
              const sentence = (
                <span data-testid="habit" data-habit={id}>
                  {text}
                </span>
              );
              return (
                <li key={text} className="py-2">
                  {examples?.length ? (
                    <>
                      <button
                        type="button"
                        className="flex items-center justify-between gap-3 w-full text-left py-1 hover:text-link"
                        aria-expanded={open}
                        onClick={() => setExpanded(open ? null : text)}
                      >
                        {sentence}
                        <ChevronDown
                          aria-hidden
                          className={`size-4 shrink-0 text-text-3 ${open ? "rotate-180" : ""}`}
                        />
                      </button>
                      {open && (
                        <div className="space-y-2 py-2" data-testid="habit-examples">
                          {examples.map((example, i) => (
                            <HabitExample
                              key={`${example.sketchId}/${example.version}`}
                              example={example}
                              side={i === 0 ? "A" : "B"}
                            />
                          ))}
                          <p className="text-sm text-text-2">{HABIT_WORDS.compare}</p>
                        </div>
                      )}
                    </>
                  ) : (
                    sentence
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}

type Example = NonNullable<Habits["habits"][number]["examples"]>[number];

// Only fetch a pair when opened. Use the short saved-sketch preview and keep
// playback opt-in. Changing to another habit unmounts and stops both players.
function HabitExample({ example, side }: { example: Example; side: "A" | "B" }) {
  const { sketchId, version: expected } = example;
  const { detail, version, source, pending, failed, retry } = useSketchSource(sketchId, true);
  if (pending) return <p className="text-sm text-text-2">Loading the sketch…</p>;
  if (failed)
    return (
      <p role="status" className="text-sm text-text-2">
        Couldn’t load the example.{" "}
        <button className="underline" type="button" onClick={retry}>
          Try again
        </button>
      </p>
    );
  if (!detail || detail.archived || version?.version !== expected)
    return (
      <p role="status" className="text-sm text-text-2">
        This sketch changed. Reopen Habits for fresh examples.
      </p>
    );
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-text-3">{side}</span>
      <Link
        to="/studio/$sketchId"
        params={{ sketchId }}
        className="font-medium text-link underline-offset-2 hover:underline [overflow-wrap:anywhere]"
      >
        {detail.title}
      </Link>
      <span className="text-xs text-text-3">v{expected}</span>
      {source?.kind === "ready" ? (
        <PlayExample
          side={side}
          clip={{
            id: `sketch/${sketchId}/${expected}`,
            name: detail.title,
            bars: source.bars,
            fromBar: source.fromBar,
            draft: source.draft,
          }}
        />
      ) : (
        <span className="ml-auto text-sm text-text-2">Open in Studio to review</span>
      )}
    </div>
  );
}

function PlayExample({
  clip,
  side,
}: {
  clip: Parameters<ReturnType<typeof usePreview>["toggle"]>[0];
  side: string;
}) {
  const preview = usePreview();
  const playing = preview.playing !== null;
  const action = preview.loading ? "Cancel" : playing ? "Stop" : "Play";
  return (
    <div className="ml-auto">
      <Button
        size="sm"
        aria-label={`${action} ${clip.name}, example ${side}`}
        icon={playing ? <Square aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
        onClick={() => void preview.toggle(clip)}
      >
        {action}
      </Button>
      {preview.error && (
        <p className="text-sm text-text-2" role="status">
          {preview.error}
        </p>
      )}
    </div>
  );
}
