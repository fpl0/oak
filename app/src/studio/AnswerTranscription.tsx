import type { SketchVersion } from "@oak/api";
import { normalize } from "@oak/grader";
import type { EditorHandle } from "@oak/strudel";
import { useEffect, useMemo, useState } from "react";
import { analyzeCode } from "../lib/grader-client.ts";
import { barNames, practiceStarts } from "../lib/practice-starts.ts";
import { previewOfSketch } from "../session/sketch-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { AskAboutMusic } from "./AskAboutMusic.tsx";
import type { EditorSlotProps } from "./editor-slots.ts";
import { endingBars } from "./ending-bars.ts";
import { emptyScore } from "./studio-tools.ts";
import { BackToBack } from "./variation/BackToBack.tsx";
import type { SequenceItem } from "./variation/sequence.ts";

type Source = Extract<ReturnType<typeof previewOfSketch>, { kind: "ready" }>;

function answerExcerpt(source: Source, label: string): SequenceItem {
  const { code, ...context } = source.draft;
  const { bars, fromBar } = source;
  return {
    id: label,
    label,
    bars,
    context,
    code,
    meter: context.lessonCtx.meter,
    fromBar,
  };
}

// Select an excerpt for each take independently, without changing either score.
async function endingOf(part: SequenceItem, signal: AbortSignal) {
  const { meter, context, code } = part;
  const from = part.fromBar ?? 0;
  const end = from + part.bars;
  const read = await analyzeCode(
    code,
    { mode: "capstone", meter, bars: end, lint: context?.lint ?? null },
    signal,
  );
  if (!read.ok) throw Error(part.label);
  const clip = endingBars(normalize(read, { meter }).all, from, end);
  return clip && { ...part, ...clip };
}

function EndingComparison({ parts, playLabel }: { parts: SequenceItem[]; playLabel: string }) {
  // Remounted on a change of code or musical context. A late read cannot
  // switch the excerpt out from under a newer draft.
  const [clips, setClips] = useState<Awaited<ReturnType<typeof endingOf>>[] | "error" | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const ready = [];
        for (const part of parts) {
          ready.push(await endingOf(part, ctrl.signal));
          if (ctrl.signal.aborted) return;
        }
        setClips(ready);
      } catch {
        if (!ctrl.signal.aborted) setClips("error");
      }
    }, 180);
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, []);
  if (!clips) return <p role="status">Finding the last notes…</p>;
  if (clips === "error") return <p role="status">Check the code or switch back to the full piece.</p>;
  const sounding = clips.filter((clip) => clip !== null);
  if (sounding.length !== parts.length)
    return <p role="status">{clips[0] ? "Your answer" : "The transcription"} has no notes to compare yet.</p>;
  return (
    <>
      <p className="text-sm text-text-2">{sounding.map((c) => `${c.label} · ${barNames(c)}`).join(" → ")}</p>
      <BackToBack items={sounding} playLabel={playLabel} />
    </>
  );
}

/** The first version is the learner’s own transcription. Opening the guide
 * never plays it or overwrites later work. Edits share the Studio undo history. */
export function AnswerTranscription({
  original,
  named,
  preview,
  code,
  playing,
  editor,
  apply,
  explain,
}: {
  original: SketchVersion;
  named: SketchVersion | null;
  preview: EditorSlotProps["livePreview"];
  code: string;
  playing: boolean;
  editor: EditorHandle | null;
  apply(code: string): boolean;
  explain(): void;
}) {
  const [open, setOpen] = useState(false);
  const [label, choose] = useState("");
  const [ending, setEnding] = useState(false);
  const [started, setStarted] = useState<string | null>(null);
  const first = useMemo(() => previewOfSketch(original, { recap: false }), [original]);
  const starts = useMemo(
    () =>
      practiceStarts(original.code, original.bpm ?? 90, original.meter ?? "4/4").filter(
        (s) => s.label !== null,
      ),
    [original],
  );
  const windows = starts.find((s) => s.label === label)?.section?.passages;
  if (first.kind !== "ready" || !first.draft.code.trim() || original.band) return null;
  const untouched = original.code === code;
  const kept = !untouched && named?.note?.trim() && named.code === code && named.version > 1 ? named : null;
  const now = open && !untouched && started !== code && !emptyScore(code) ? preview?.() : null;
  const answer = now?.kind === "ready" ? now : null;
  const parts = [answerExcerpt(first, "Transcription"), ...(answer ? [answerExcerpt(answer, "Answer")] : [])];
  const playLabel = answer ? "Transcription then answer" : "Hear my transcription";
  const canCompareEndings = parts.some((p) => p.bars > 2);
  const start = () => {
    if (!editor || editor.disposed || original.code !== editor.getCode() || playing) return;
    const part = starts.find((s) => s.label === label);
    if (label && !part) return;
    const text = part?.code ?? "";
    if (!apply(text) || editor.getCode() !== text) return;
    setStarted(text);
    const select = part?.range ?? { from: 0, to: 0 };
    editor.view.dispatch({ selection: { anchor: select.from, head: select.to }, scrollIntoView: true });
    editor.view.focus();
  };
  return (
    <details
      className="mt-1 border-t border-border pt-2"
      onToggle={(e) => setOpen(e.currentTarget.open)}
      data-testid="answer-transcription"
    >
      <summary className="cursor-pointer font-medium">
        {kept ? `Your answer · v${kept.version}` : "Write an answer"}
      </summary>
      {open && (
        <div className="mt-2 flex flex-col gap-2">
          {kept ? (
            <p role="status" className="break-words">
              Saved v{kept.version} · <q>{kept.note}</q>
            </p>
          ) : (
            <p>
              Listen to your transcription. Keep one idea you can tap or trace. How would a second musician
              answer it?
            </p>
          )}
          {canCompareEndings && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="accent-accent"
                checked={ending}
                onChange={(e) => setEnding(e.target.checked)}
              />{" "}
              Hear the ending · up to two bars
            </label>
          )}
          {ending && canCompareEndings ? (
            <EndingComparison
              key={JSON.stringify(
                parts.map((p) => [p.code, p.meter, p.fromBar, p.bars, p.context?.lessonCtx]),
              )}
              parts={parts}
              playLabel={playLabel}
            />
          ) : (
            <BackToBack items={parts} playLabel={playLabel} />
          )}
          <div>
            <AskAboutMusic kind={answer ? "revision" : "answer"} />
          </div>
          {untouched ? (
            <>
              {starts.length > 0 && (
                <select
                  aria-label="Where to start my answer"
                  value={label}
                  onChange={(e) => choose(e.target.value)}
                  className="h-8 min-w-0 max-w-full rounded-control border border-border bg-surface px-2 text-text"
                >
                  <option value="">Blank editor</option>
                  {starts.map((s) => (
                    <option key={s.label} value={s.label ?? ""}>
                      Clear just {s.label}
                    </option>
                  ))}
                </select>
              )}
              <p className="text-text-2">
                {windows &&
                  windows.length > 0 &&
                  `This pattern plays in ${windows.map(barNames).join(", ")}. `}
                {label
                  ? "Keep the other parts and replace the selected rest."
                  : "Clear the notes and keep the tempo, meter and key."}{" "}
                Your transcription stays in v1. Undo brings it back.
              </p>
              <Button size="sm" onClick={start} disabled={playing || !editor || editor.disposed}>
                {label ? "Make room for my part" : "Start an answer from blank"}
              </Button>
            </>
          ) : kept ? (
            <p className="text-text-2">
              Listen again. Can you hear the choice you described? Edit to try another answer.
            </p>
          ) : answer ? (
            <>
              <p>
                Try a second ending. Which version answers the first phrase more clearly? Comparing is a
                preview. Save your choice below and name the sound that made you decide.
              </p>
              <Button size="sm" onClick={explain}>
                Save and explain my choice
              </Button>
            </>
          ) : (
            <p className="text-text-2">
              Try the rhythm on different notes, then leave a space before the last sound. Play to hear your
              answer.
            </p>
          )}
        </div>
      )}
    </details>
  );
}
