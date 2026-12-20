import type { MeterId } from "@oak/content-kit";
import type { EditorHandle } from "@oak/strudel";
import { type Ref, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { useCommandSource } from "../lib/commands.ts";
import { type DraftClock, usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { EightBars } from "./EightBars.tsx";
import { fourBarPart, phrasePart } from "./eight-bars.ts";
import { starterPlan } from "./studio-tools.ts";
import { pastedAnswer, practiceAnswer, replyEnding, type TwoBarEdit, twoBarEdit } from "./two-bars.ts";

interface Props {
  follow: DraftClock;
  independent?: boolean;
  growable?: boolean;
  cut?: boolean;
  code: string;
  editor: EditorHandle | null;
  practice: Ref<(line?: string) => boolean>;
  meter: MeterId;
  length: number;
  apply(code: string): boolean;
  setLength(length: number): void;
  reveal(): void;
  playing: boolean;
  open: boolean;
  onOpen(open: boolean): void;
}

/** Length sets the listening window. Changing that number never rewrites music. */
export function TwoBars({
  independent,
  follow,
  growable,
  cut,
  code,
  editor,
  practice,
  meter,
  length,
  apply,
  setLength,
  reveal,
  playing,
  open,
  onOpen,
}: Props) {
  const panel = useRef<HTMLDetailsElement>(null);
  const plan = starterPlan(meter);
  const edit = useMemo(() => twoBarEdit(code, meter) ?? pastedAnswer(code, meter), [code, meter]);
  const ending = edit && edit.action === "select" && length === 2 ? replyEnding(edit) : null;
  const preview = usePreview();
  useEffect(() => {
    preview.stop();
    preview.clearError();
  }, [code, open, length]);
  const long = useMemo(() => !!independent && !!fourBarPart(code), [independent, code]);
  const shaped = useMemo(() => !!independent && (long || !!phrasePart(code)), [independent, long, code]);
  const four = long || (!shaped && !!growable && length === 4);
  // A short melody can be one layer of a much longer piece. Only offer
  // edits that fit the current view, including the guided four-to-eight expansion.
  const lengthHelp = length > 2 && !(length === 4 && growable && !shaped) && !(length === 8 && shaped);
  // Each expansion is one editor transaction. Follow it through Undo and Redo only while
  // the length still matches the setting that came with that transaction.
  const expansion = useRef<{
    before: string;
    after: string;
    initial: number;
    bars: number;
    expanded: boolean;
  } | null>(null);
  useEffect(() => {
    const saved = expansion.current;
    if (!saved) return;
    const was = saved.expanded ? saved.bars : saved.initial;
    if (length !== was) {
      expansion.current = null;
      return;
    }
    if (saved.expanded ? code === saved.before : code === saved.after) {
      saved.expanded = !saved.expanded;
      setLength(saved.expanded ? saved.bars : saved.initial);
    }
  }, [code, length, setLength]);
  const expose = () => {
    reveal();
    onOpen(true);
    requestAnimationFrame(() => {
      panel.current?.querySelector("summary")?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "nearest" });
    });
  };
  const action = lengthHelp
    ? "How length works"
    : edit?.action === "repair"
      ? "Fix the paste in bar 2"
      : shaped
        ? "Shape eight bars"
        : four
          ? "Answer four bars"
          : growable
            ? "Turn two bars into eight"
            : "Write two bars";
  useCommandSource("studio-phrase", [
    {
      id: "act:two-bars",
      title: lengthHelp ? "How length works in Studio" : `${action} in Strudel`,
      hint: lengthHelp
        ? `The ${length}-bar view and repeating parts`
        : four
          ? "Keep the first four, then vary them"
          : shaped || growable
            ? "Call, reply, return and ending"
            : "Length, notes and .slow(2)",
      keywords: lengthHelp
        ? ["length", "bars", "phrase", "loop", "repeat"]
        : [
            "eight bars",
            "8 bars",
            "grow",
            "arrange",
            "reply",
            "ending",
            "two bars",
            "2 bars",
            "bars",
            "melody",
            "length",
            "phrase",
            "loop",
            "longer",
            "slow",
          ],
      group: "Actions",
      run: expose,
    },
  ]);
  const begin = (next: TwoBarEdit | null, fromPractice = false) => {
    if (length > 2 || !next || !editor || editor.disposed || editor.getCode() !== code) return false;
    if (next.code !== code) {
      if (!apply(next.code)) return false;
      if (length !== 2)
        expansion.current = { before: code, after: next.code, initial: length, bars: 2, expanded: true };
    }
    if (length !== 2) setLength(2);
    const select = () => {
      if (editor.disposed || editor.getCode() !== next.code) return;
      editor.focusRanges([{ from: next.from, to: next.to }]);
      editor.view.focus();
    };
    if (fromPractice) {
      reveal();
      onOpen(true);
      // The native drawer returns focus to its opener when it closes.
      requestAnimationFrame(select);
    } else select();
    return true;
  };
  useImperativeHandle(practice, () => (line) => {
    if (line !== undefined) return begin(practiceAnswer(code, meter, line), true);
    if (edit?.action !== "repeat" || length !== 1 || playing) return false;
    const last = replyEnding(edit);
    return !!last && begin(last.selection, true);
  });
  return (
    <details
      ref={panel}
      open={open}
      onToggle={(e) => onOpen(e.currentTarget.open)}
      className="text-sm text-text-2 open:basis-full"
      data-testid="two-bars"
    >
      <summary className="cursor-pointer rounded-control py-1 text-link">{action}</summary>
      {lengthHelp && (
        <p className="pb-1 pt-2">
          Length sets the view to {length} bars. A one-bar part repeats {length} times in this view. Changing
          Length leaves your code unchanged. To work on a two-bar idea, choose 2 bars.
        </p>
      )}
      {!lengthHelp && !shaped && !four && (
        <div className="flex flex-wrap items-center gap-3 pb-1 pt-2">
          <div className="min-w-[min(100%,20rem)] flex-1">
            {edit?.action === "repair" ? (
              <p>A whole line landed inside the quotes. Keep your first bar and your instrument.</p>
            ) : growable && (edit?.action === "select" || !edit) ? (
              <p>
                {ending
                  ? ending.message
                  : "You have room for two bars. Play them once and pick a sound you want to keep."}
              </p>
            ) : (
              <p>
                Length sets the view. In a plain sequence like <code>note("c4 e4")</code>, both notes still
                share one bar. Add <code>.slow(2)</code> to spread that sequence over two bars. Other parts
                keep their speed.
              </p>
            )}
            <p className="mt-1 text-text">
              {!edit && growable ? null : !edit ? (
                <>
                  Try a simple line with {plan.count} notes in each half.{" "}
                  <code className="inline-block max-w-full whitespace-normal">{`mel: note("${plan.notes} ${plan.notes.split(" ").reverse().join(" ")}").slow(2)`}</code>
                </>
              ) : edit.action === "repair" ? (
                <>
                  Use <code>{edit.code.slice(edit.from, edit.to)}</code> for bar 2, then press Play.
                </>
              ) : edit.action === "select" ? (
                ending && growable ? (
                  preview.playing ? (
                    preview.loading ? (
                      "Starting…"
                    ) : preview.bar === 0 ? (
                      "Bar 1 · Listen for the opening."
                    ) : (
                      "Bar 2 · Listen for the reply."
                    )
                  ) : playing ? (
                    "Press Stop to compare."
                  ) : (
                    "Hear both bars to compare. Press Play to save your edit."
                  )
                ) : (
                  `Change one note in bar 2 or use ~ for a rest. If you paste, copy only the notes and rests inside the quotes. ${playing ? "Stop and play again." : "Press Play and listen for the answer."}`
                )
              ) : edit.action === "stretch" ? (
                "Your line already has two halves. Keep every note and put the second half in bar 2."
              ) : (
                "Imagine an answer to your melody. Copy the first bar, then rewrite the selected notes in bar 2."
              )}
            </p>
          </div>
          {ending && growable && (
            <>
              <Button disabled={!editor} onClick={() => begin(ending.selection)}>
                Select final step
              </Button>
              <Button
                disabled={!editor || playing}
                onClick={() => {
                  if (!editor || editor.disposed || editor.getCode() !== code) return;
                  void preview.toggle({
                    id: "two-bars",
                    name: "Melody and reply",
                    follow,
                    bars: 2,
                    draft: editor.recordingSource(),
                  });
                }}
              >
                {preview.playing ? "Stop both bars" : "Hear both bars"}
              </Button>
              {preview.error && (
                <p role="alert" className="text-issue">
                  {preview.error}
                </p>
              )}
            </>
          )}
          {edit && (
            <Button disabled={!editor} onClick={() => begin(edit)}>
              {edit.action === "repair"
                ? "Use just the notes"
                : edit.action === "repeat"
                  ? "Copy into bar 2"
                  : edit.action === "stretch"
                    ? "Spread over two bars"
                    : "Select bar 2"}
            </Button>
          )}
        </div>
      )}
      {!lengthHelp && independent && (length === 2 || shaped || four) && (
        <EightBars
          code={code}
          meter={meter}
          open={open}
          canSpread={edit?.action === "stretch"}
          cut={!!cut}
          four={four}
          editor={editor}
          playing={playing}
          setLength={setLength}
          apply={(next) => {
            if (!apply(next)) return false;
            if (!shaped && (length === 2 || length === 4))
              expansion.current = { before: code, after: next, initial: length, bars: 8, expanded: true };
            return true;
          }}
        />
      )}
    </details>
  );
}
