import type { LintContext } from "@oak/content-kit";
import { useEffect, useRef, useState } from "react";
import { analyzeCode } from "../../lib/grader-client.ts";
import { onAudioStop } from "../../lib/oak.ts";
import { phraseEvents } from "./compare.ts";
import { type WritingBand, writingSong } from "./phrase.ts";
import { barCount, MAX_REPLY, replyPeriod } from "./reply-length.ts";
import type { WritingStudy } from "./types.ts";

interface Estimate {
  pattern: string;
  bars: number | null;
  issue?: string;
}

/** Never offer a save for a different length than the one the learner heard.
 * A long or freely changing pattern needs an explicit ending. */
export function useReplyLength(
  band: WritingBand,
  study: WritingStudy,
  lint: LintContext,
  line: string | null,
  chosen?: { length: number; setLength?(n: number): void },
) {
  const [manual, setManual] = useState(0);
  const length = chosen?.length ?? manual;
  const setLength = chosen?.setLength ?? setManual;
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const ctx = useRef(lint);
  ctx.current = lint;
  const meter = band.meter ?? "4/4";
  let pattern = "";
  let issue = "";
  if (line !== null) {
    try {
      pattern = writingSong(band, study, line, { solo: true }).code;
    } catch (e) {
      issue = e instanceof Error ? e.message : "Write a line first.";
    }
  }
  useEffect(() => {
    if (!pattern || length) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await analyzeCode(
          pattern,
          { mode: "lesson", bars: MAX_REPLY * 2, lint: ctx.current, meter },
          controller.signal,
        );
        if (!result.ok) throw Error(result.error.message);
        const bars = replyPeriod(phraseEvents(result, meter), band.bars);
        if (!controller.signal.aborted) setEstimate({ pattern, bars });
      } catch (e) {
        if (!controller.signal.aborted)
          setEstimate({
            pattern,
            bars: null,
            issue: e instanceof Error ? e.message : "Check the line and try again.",
          });
      }
    }, 190);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [pattern, meter, band.bars, length]);
  useEffect(() => {
    if (line === null) setManual(0);
  }, [line === null]);
  const detected = estimate?.pattern === pattern ? estimate : null;
  const auto = detected?.bars;
  const loading = !length && !!pattern && !detected;
  const bars = length || auto || band.bars;
  const message =
    issue ||
    (!length && detected
      ? (detected.issue ??
        (auto === null ? "Your pattern keeps changing. Choose how many bars of it to play and save." : ""))
      : "");
  return { bars, length, setLength, message, loading, ready: line === null || (!message && !loading) };
}

/** Cmd/Ctrl+Enter often arrives while the worker is still counting the
 * last edit. Honour it once, while focus is still in that same editor. */
export function usePlayAfterCount(span: ReturnType<typeof useReplyLength>, play: () => void) {
  const waiting = useRef<{ editor: Element | null; until: number; unsubscribe(): void } | null>(null);
  const clear = () => {
    waiting.current?.unsubscribe();
    waiting.current = null;
  };
  useEffect(() => clear, []);
  useEffect(() => {
    const next = waiting.current;
    if (!next || span.loading) return;
    clear();
    if (span.ready && performance.now() <= next.until && next.editor === document.activeElement) play();
  });
  return {
    clear,
    run() {
      clear();
      if (span.loading) {
        waiting.current = {
          editor: document.activeElement,
          until: performance.now() + 2500,
          unsubscribe: onAudioStop(new AbortController(), clear),
        };
      } else if (span.ready) play();
    },
  };
}

export function ReplyLength({
  span,
  onChange,
}: {
  span: ReturnType<typeof useReplyLength>;
  onChange(): void;
}) {
  return (
    <div className="space-y-1 text-sm text-text-2">
      <label className="flex flex-wrap items-center gap-2">
        Reply length
        <select
          aria-label="Reply length"
          value={span.length}
          onChange={(e) => {
            onChange();
            span.setLength(Number(e.target.value));
          }}
          className="rounded-control border border-control-border bg-control px-2 py-1 text-text"
        >
          <option value={0}>
            {span.loading
              ? "Counting…"
              : span.message || span.length
                ? "Auto"
                : `Auto · ${barCount(span.bars)}`}
          </option>
          {Array.from({ length: MAX_REPLY }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {barCount(i + 1)}
            </option>
          ))}
        </select>
      </label>
      {span.message ? (
        <p>{span.message}</p>
      ) : span.length > 0 ? (
        <p>Play and save only the first {span.bars === 1 ? "bar" : barCount(span.bars)} of your reply.</p>
      ) : null}
    </div>
  );
}
