import type { LintContext, MeterId, NEvent } from "@oak/content-kit";
import { melodyEvents, normalize } from "@oak/grader";
import { useEffect, useRef, useState } from "react";
import { analyzeCode } from "../lib/grader-client.ts";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { melodyPair } from "./melody-pair.ts";
import { cycleOfBar } from "./song.ts";
import type { TranscribeTransport } from "./transport.ts";

export type PairSource = {
  events: readonly NEvent[];
  bars: number;
  meter: MeterId;
  bpm: number;
  lint: LintContext;
  pickup: boolean;
  transport: TranscribeTransport;
};

export function HearBoth({
  first,
  last,
  layer = "melody",
  source,
  getCode,
  finish,
}: {
  layer?: "melody" | "bass";
  first: number;
  last: number;
  source: PairSource;
  getCode(): string;
  finish(): void;
}) {
  const preview = usePreview();
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [silent, setSilent] = useState({ source: false, draft: false });
  const { meter, transport, lint, bars } = source;
  const length = last - first + 1;
  const stop = () => {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    preview.stop();
  };
  useEffect(() => {
    const unsubscribe = transport.subscribe((state) => {
      if (state.playing) stop();
    });
    return () => {
      unsubscribe();
      request.current?.abort();
      preview.stop();
    };
  }, [transport, first, last]);
  const label =
    first === last
      ? first === 0
        ? "pickup"
        : `bar ${first}`
      : first === 0
        ? "pickup and bar 1"
        : `bars ${first}–${last}`;
  const hear = async () => {
    if (busy || preview.playing) {
      stop();
      return;
    }
    finish();
    transport.pause();
    const code = getCode();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setReason(null);
    preview.clearError();
    try {
      const result = await analyzeCode(code, { mode: "lesson", bars, lint, meter }, controller.signal);
      if (controller.signal.aborted || getCode() !== code) return;
      if (!result.ok) throw new Error(result.error.message);
      // Use the very same inferred role as the matcher. An unlabelled
      // answer or a named instrument can still be the learner's line.
      const events = melodyEvents(normalize(result, { meter }), layer === "bass" ? "@bass" : "@melody").map(
        (event) => ({ ...event, track: layer }),
      );
      const pair = melodyPair(
        source.events,
        events,
        cycleOfBar(first, source.pickup),
        length,
        transport.state.semitones,
        layer,
      );
      if (!pair) throw new Error("No notes from this part in that passage. Try another bar.");
      setSilent({ source: pair.sourceSilent, draft: pair.draftSilent });
      await preview.toggle({
        id: "pair",
        name: layer === "bass" ? "Bass comparison" : "Melody comparison",
        code: pair.code,
        bars: length * 2,
        bpm: source.bpm * transport.state.rate,
        meter,
        lint: { ...lint, allowPreview: true },
      });
    } catch (error) {
      if (!controller.signal.aborted)
        setReason(error instanceof Error ? error.message : "This passage couldn’t play.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  };
  const waiting = busy || preview.loading;
  const mine = preview.bar >= length;
  return (
    <div data-testid="hear-both" className="flex flex-col items-start gap-1">
      <Button size="sm" onClick={() => void hear()}>
        {waiting || preview.playing ? "Stop comparison" : "Compare on one sound"}
      </Button>
      <p role="status">
        {waiting
          ? "Preparing both lines…"
          : preview.playing
            ? (mine ? "Your draft" : "Source") +
              " · " +
              (first + (preview.bar % length) === 0 ? "pickup" : `bar ${first + (preview.bar % length)}`) +
              ((mine ? silent.draft : silent.source) ? " · silent" : "")
            : `Source, then your draft · ${label}. Hear just the ${layer === "bass" ? "bass lines" : "melodies"} in the same tone.`}
      </p>
      {(reason || preview.error) && (
        <p role="alert" className="text-issue">
          {reason || preview.error}
        </p>
      )}
    </div>
  );
}
