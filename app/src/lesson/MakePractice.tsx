import { scrapCode } from "@oak/content-kit";
import { tempoLine, tempoOfCode } from "@oak/theory";
import { Ear, Play, Square } from "lucide-react";
import { type RefObject, useMemo, useState } from "react";
import { barNames, practiceRange } from "../lib/practice-starts.ts";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { chipName } from "../workbench/chip-words.ts";
import { pieceSpan } from "../workbench/piece-span.ts";
import type { WorkbenchListening } from "../workbench/Workbench.tsx";
import { useStepHost } from "./frame.tsx";
import { type MakePair, type PracticeStart, practiceStarts } from "./make-practice.ts";

function practiceCue(pair: MakePair, chordSource?: string) {
  if (pair.active !== "second" || !pair.range)
    return "Compare the two versions by ear. Only the draft on screen will be saved.";
  if (chordSource)
    return `Replace ~ with chord names inside the quotes. Leave ${chordSource} as it is to keep the backing intact.`;
  return pair.label
    ? "Replace the marked rest with the part you remember. Listen again and check it against the lesson."
    : "Tap or hum a bar before you type. Write one line, play it, then add another.";
}

/** A separate working draft, with the original available by ear during the attempt. */
export function MakePractice({
  pair,
  code,
  listening,
  onStart,
  onFocus,
  onSwitch,
}: {
  pair: MakePair | null;
  code: string;
  listening: RefObject<WorkbenchListening | null>;
  onStart(start: PracticeStart): void;
  onFocus(range: MakePair["range"]): void;
  onSwitch(): void;
}) {
  const h = useStepHost();
  const { meter, defaultBpm, loopBars } = h.workbench.lessonCtx;
  const [index, setIndex] = useState(0);
  const [occurrence, chooseOccurrence] = useState(-1);
  const [window, chooseWindow] = useState(0);
  const { toggle, playing, stop, loading, error } = usePreview();
  const source = pair?.first.code ?? code;
  const starts = useMemo(() => practiceStarts(source, defaultBpm, meter), [source, defaultBpm, meter]);
  if (pair) {
    const second = pair.active === "second";
    const other = second ? "First draft" : "Ear draft";
    const section = pair.section;
    const target = second && pair.label ? (pair.range ?? practiceRange(code, pair.label, !!section)) : null;
    const excerpt = section?.passages[window] ?? section?.passages[0];
    const chordSource =
      !section && pair.label ? starts.find((s) => s.label === pair.label)?.chordSource : undefined;
    const track = section?.track ?? (chordSource ? pair.label : null);
    const solo = second && track ? scrapCode(pair.first.code, track) : null;
    const bpm = tempoOfCode(pair.first.code, meter) ?? defaultBpm;
    // Keep the live editor untouched. The other draft gets the same backing,
    // mutes and loop, even when today's part starts halfway through a song.
    const hearOther = () => {
      const bench = listening.current;
      if (!bench?.editor || bench.editor.disposed) return;
      const { editor } = bench;
      const draft = editor.recordingSource();
      const otherCode = second ? pair.first.code : pair.second.code;
      void toggle({
        id: other,
        name: other,
        draft: { ...draft, code: otherCode },
        mutes: editor.getMutes(),
        fromBar: bench.region?.from ?? 0,
        bars: bench.region?.bars ?? pieceSpan(otherCode, draft.lessonCtx.loopBars),
      });
    };
    const listenInPlace = (alone: boolean) =>
      void toggle({
        id: alone ? "alone" : "in-place",
        name: alone ? "Original part" : "Original section",
        code: alone && solo ? `${tempoLine(bpm, meter)}\n${solo}` : pair.first.code,
        fromBar: excerpt?.fromBar ?? 0,
        bars: excerpt?.bars ?? (chordSource ? loopBars : Math.min(4, loopBars)),
        meter,
        bpm,
        lint: h.workbench.lint,
      });
    return (
      <section
        className="space-y-2 rounded-control border border-border bg-bg p-2.5 text-sm"
        aria-label="Write by ear"
      >
        <p role="status" className="font-medium">
          {second
            ? pair.label
              ? `Ear draft · ${section ? pair.label : chipName(pair.label)}`
              : "Ear draft · From scratch"
            : "First draft"}
        </p>
        <p className="text-text-2">{practiceCue(pair, chordSource)}</p>
        {second && (section || chordSource) && (
          <div className="space-y-1">
            {section && excerpt && (
              <p className="text-text-2">
                {section.passages.length === 1
                  ? `This pattern plays in ${barNames(excerpt)}.`
                  : `This pattern links ${section.passages.map(barNames).join(", ")}. Each edit changes them all.`}
                {section.period < loopBars &&
                  ` This part’s whole sequence repeats every ${section.period} bars.`}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-1">
              {section && section.passages.length > 1 && (
                <select
                  aria-label="Section to hear"
                  value={window}
                  className="h-8 rounded-control border border-border bg-surface px-1"
                  onChange={(e) => {
                    stop();
                    chooseWindow(Number(e.currentTarget.value));
                  }}
                >
                  {section.passages.map((s, i) => (
                    <option key={s.fromBar} value={i}>
                      {barNames(s)}
                    </option>
                  ))}
                </select>
              )}
              {excerpt && (
                <Button size="sm" disabled={h.checking} onClick={() => listenInPlace(false)}>
                  {playing === "in-place" ? "Stop" : `Hear ${barNames(excerpt)}`}
                </Button>
              )}
              {solo && (
                <Button size="sm" disabled={h.checking} onClick={() => listenInPlace(true)}>
                  {playing === "alone" ? "Stop" : "Hear original part alone"}
                </Button>
              )}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            disabled={h.checking}
            icon={
              playing === other ? (
                <Square aria-hidden className="size-3" />
              ) : (
                <Play aria-hidden className="size-3" />
              )
            }
            data-testid="hear-other-draft"
            title="Play the other draft once with the current backing and mix"
            onClick={hearOther}
          >
            {playing === other ? (loading ? "Cancel" : "Stop") : `Hear ${other.toLowerCase()}`}
          </Button>
          {second && (
            <Button size="sm" disabled={h.checking} onClick={() => onFocus(target ?? pair.range)}>
              {target ? "Select my part" : "Back to editor"}
            </Button>
          )}
          <Button
            size="sm"
            disabled={h.checking}
            data-testid="switch-make-draft"
            onClick={() => {
              stop();
              onSwitch();
            }}
          >
            Open {other.toLowerCase()}
          </Button>
        </div>
        {error && (
          <p role="status" className="text-text-2">
            {error}
          </p>
        )}
      </section>
    );
  }
  const selected = starts[index] ?? starts[0];
  if (!selected) return null;
  const start = selected.copies?.[occurrence] ?? selected;
  const linked = selected.section?.passages ?? [];
  return (
    <details className="text-sm" data-testid="make-practice">
      <summary className="cursor-pointer font-medium text-link">
        <Ear aria-hidden className="mr-1 inline size-4" /> Try writing by ear
      </summary>
      <p className="mt-2 text-text-2">
        Play your draft first. Rebuild a part from memory in a second draft. You can switch back until you
        save.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          className="h-8 min-w-0 max-w-full flex-[1_1_10rem] truncate rounded-control border border-border bg-surface px-1"
          aria-label="Start the ear draft with"
          value={starts.indexOf(selected)}
          onChange={(e) => {
            setIndex(Number(e.target.value));
            chooseOccurrence(-1);
          }}
        >
          {starts.map((start, i) => (
            <option key={start.range.from} value={i}>
              {start.label ? `Rest in ${start.label}` : "Tempo only"}
            </option>
          ))}
        </select>
        {start.chordSource && (
          <p className="basis-full text-text-2">
            Only <code>{start.label}</code> gets a rest. The shared progression{" "}
            <code>{start.chordSource}</code> stays in place.
          </p>
        )}
        {selected.copies && (
          <select
            aria-label="Appearances to rebuild"
            value={occurrence}
            className="h-8 min-w-0 max-w-full flex-[1_1_10rem] truncate rounded-control border border-border bg-surface px-1"
            onChange={(e) => chooseOccurrence(Number(e.currentTarget.value))}
          >
            <option value="-1">All appearances</option>
            {linked.map((p, i) => (
              <option key={p.fromBar} value={i}>
                Only {barNames(p)}
              </option>
            ))}
          </select>
        )}
        {linked.length > 0 && (
          <p className="basis-full text-text-2">
            {start !== selected
              ? `Write ${start.label} separately. The other appearances of ${selected.label} stay as they are.`
              : linked.length > 1
                ? `One pattern plays in ${linked.map(barNames).join(", ")}. Editing it changes them all.`
                : `Keep the other parts and rebuild ${linked.map(barNames).join("")}.`}
          </p>
        )}
        <Button
          size="sm"
          disabled={h.checking}
          onClick={() => {
            chooseWindow(0);
            onStart(start);
          }}
          data-testid="start-ear-draft"
        >
          Start ear draft
        </Button>
      </div>
    </details>
  );
}
