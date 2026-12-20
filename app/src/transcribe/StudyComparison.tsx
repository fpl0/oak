import type { TranscriptionDetail } from "@oak/api";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { Card } from "../ui/kit/basics.tsx";
import type { BarPractice } from "./bar-practice.ts";
import { ReferenceStaff } from "./ReferenceView.tsx";
import { scorePassage } from "./score-passage.ts";
import type { SongGiven } from "./song.ts";
import { type Study, studyComparisons } from "./study.ts";
import type { Side } from "./transport.ts";

/** Place the link beside the result on narrow screens too, where the editor is above the checks. */
export function StudyLink({ study }: { study: Study }) {
  if (studyComparisons(study).length === 0) return null;
  return (
    <a className="text-sm text-accent underline underline-offset-2" href="#study-comparison">
      {study.source
        ? "Listen back or see the full Strudel score"
        : "Replay a checked passage or see its notes"}
    </a>
  );
}

/** Compare only the music that has been heard and checked. Keep the source as text so the
 * learner can switch between Source and Mine without ever replacing the working draft. */
export function StudyComparison({
  project,
  given,
  onLoopSpan,
  practice,
  active,
  getCode,
  side,
  playing,
}: {
  practice?: BarPractice | null;
  active?: { bar: number; end: number } | null;
  getCode?(): string;
  side?: Side | undefined;
  playing?: boolean;
  project: TranscriptionDetail;
  given: SongGiven;
  onLoopSpan(span: readonly [number, number]): void;
}) {
  const [choice, choose] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => practice?.finish("passage"), [practice]);
  const study = project.study;
  const parts = useMemo(() => (study ? studyComparisons(study) : []), [study]);
  if (!study) return null;
  const current = parts.find((part) => part.key === choice) ?? parts.at(-1);
  if (!current) return null;
  const phrase = study.phrases.findIndex(([from, to]) => from === current.span[0] && to === current.span[1]);
  const next = phrase >= 0 && current.layer === "melody" ? study.phrases[phrase + 1] : undefined;
  const hear = async ([from, to]: [number, number], which: "source" | "mine") => {
    if (!practice || !getCode) return;
    setError(null);
    const problem = await practice.hear(from, which, getCode(), to);
    if (problem) setError(problem);
  };
  return (
    <Card
      id="study-comparison"
      tabIndex={-1}
      className="flex scroll-mt-20 flex-col gap-3 p-4 text-sm"
      data-testid="study-comparison"
    >
      <h3 className="text-h3">Listen back</h3>
      <p className="text-text-2">
        Tap the rhythm of the part from memory before you replay it. Compare the full source with your current
        draft at the same speed. Where do they first differ?
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Checked passage"
          className="min-w-0 max-w-full rounded-md border border-border bg-transparent px-2 py-1.5"
          value={current.key}
          onChange={(e) => {
            practice?.finish("passage");
            setError(null);
            choose(e.target.value);
          }}
        >
          {parts.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        {practice && getCode ? (
          <>
            <Button size="sm" onClick={() => void hear(current.span, "source")}>
              Hear source
            </Button>
            <Button size="sm" onClick={() => void hear(current.span, "mine")}>
              Hear my draft
            </Button>
          </>
        ) : (
          <Button size="sm" onClick={() => onLoopSpan(current.span)}>
            Loop bars {current.span[0]}–{current.span[1]}
          </Button>
        )}
      </div>
      {next && practice && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Predict the next opening. Where does it take a different turn?</span>
          <Button size="sm" onClick={() => void hear(next, "source")}>
            Hear bars {next[0]}–{next[1]}
          </Button>
        </div>
      )}
      {active && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="status">
            {!playing ? "Paused" : side === "source" ? "Source" : side === "mine" ? "Mine" : "Both"} · bars{" "}
            {active.bar}–{active.end}
          </p>
          <Button size="sm" variant="ghost" onClick={() => practice?.finish("passage")}>
            Stop and return
          </Button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {project.stimulus ? (
        <details key={current.key} open={current.shown} data-testid="study-notes">
          <summary className="cursor-pointer font-medium">
            Score for bars {current.span[0]}–{current.span[1]}
          </summary>
          <ScoreSpan project={project} given={given} layer={current.layer} span={current.span} />
        </details>
      ) : null}
      {study.source ? (
        <details data-testid="study-source">
          <summary className="cursor-pointer font-medium">Original Strudel score</summary>
          <p className="my-2 text-text-2">
            {study.shown.length
              ? "This run included a shown answer. Try a different tune from memory before opening its score."
              : "You passed each check. Play the whole draft in Mine to hear how later edits fit with the opening."}
          </p>
          <pre className="max-w-full whitespace-pre-wrap break-words rounded-md bg-surface-2 p-3 font-mono text-xs leading-relaxed">
            {study.source}
          </pre>
        </details>
      ) : (
        <p className="text-text-3">The full Strudel score opens when each check has passed or been shown.</p>
      )}
    </Card>
  );
}

export function ScoreSpan({
  project,
  given,
  span,
  layer,
}: {
  project: TranscriptionDetail;
  given: SongGiven;
  span: [number, number];
  layer: "melody" | "bass" | "chords";
}) {
  const passage = useMemo(() => scorePassage(project, given, span, layer), [project, given, span, layer]);
  return (
    <Card className="flex flex-col gap-2 p-4" data-testid="reference">
      <h3 className="font-sans text-sm font-semibold text-text-2">
        {project.study ? "Score · bars" : "Shown: bars"} {span[0]}–{span[1]}
        {layer === "melody" ? "" : layer === "bass" ? ", the bass" : ", bass and chords"}
      </h3>
      {passage.excerpt.phrasePickup ? (
        <p className="text-sm text-text-2">
          Listen for the pickup into bar {span[0]}. The loop starts{" "}
          {span[0] === 1 ? "in the pickup bar" : `on beat 1 of bar ${span[0] - 1}`}.
        </p>
      ) : null}
      <ReferenceStaff key={`${layer}/${span.join("-")}`} {...passage} />
    </Card>
  );
}
