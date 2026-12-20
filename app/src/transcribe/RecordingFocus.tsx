import type { PracticeTool, TranscriptionDetail } from "@oak/api";
import type { KeySpec, MeterId } from "@oak/content-kit";
import { ArrowLeft, ArrowRight, Repeat2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranscriptionSettings } from "../lib/queries.ts";
import { Button } from "../ui/kit/Button.tsx";
import { FindPitch } from "./FindPitch.tsx";
import { type BarGrid, type GridFeel, type Loop, loopLabel } from "./grid.ts";
import { RecordingCount } from "./RecordingCount.tsx";
import { type BeatPair, beatPair, FOCUS_NAMES, type RecordingFocus as Focus } from "./recording-focus.ts";
import { TapPhrase } from "./TapPhrase.tsx";
import type { TranscribeTransport, TransportState } from "./transport.ts";

const PARTS = Object.keys(FOCUS_NAMES) as Focus[];

const label = (p: BeatPair) => `bar ${p.bar}, beat ${p.beat} · two beats`;

export function useListeningTools(practice: TranscriptionDetail | null) {
  const { mutate, isError } = useTranscriptionSettings();
  const tried = useRef(new Set<PracticeTool>());
  const remember = useCallback(
    (tool: PracticeTool) => {
      if (
        !practice ||
        tried.current.has(tool) ||
        practice.settings?.listeningTools?.some((t) => t.tool === tool)
      )
        return;
      tried.current.add(tool);
      mutate(
        { params: { id: practice.id }, body: { useTool: tool } },
        { onError: () => tried.current.delete(tool) },
      );
    },
    [practice, mutate],
  );
  return { remember, isError };
}

export function RecordingFocus({
  listening,
  transport,
  state,
  grid,
  meter,
  grouping,
  onKeep,
  buffer,
  currentKey,
  busy,
  onUseCount,
  editorId,
  untouchedStarter,
  bars,
  feel,
}: {
  listening: ReturnType<typeof useListeningTools>;
  editorId: string;
  untouchedStarter: string | null;
  bars: number;
  buffer: AudioBuffer | null;
  currentKey: KeySpec | null;
  feel: GridFeel;
  transport: TranscribeTransport;
  state: TransportState;
  grid: BarGrid | null;
  meter: MeterId | null;
  grouping: readonly number[] | undefined;
  onKeep(loop: Loop): Promise<void>;
  onUseCount(meter: MeterId, bpm: number, grouping: number[] | null): void;
  busy: boolean;
}) {
  // Adopting a different count remounts its preview, so keep the focus request here.
  const returnToCount = useRef(false);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { remember, isError } = listening;
  const slow = state.playing && state.side !== "mine" && state.rate < 1;
  useEffect(() => {
    if (slow) remember("slow");
  }, [remember, slow]);
  if (!transport.setRecordingFocus || !transport.hearReading) return null;
  const part = state.recordingFocus ?? "full";
  const active =
    grid && state.beatPreview
      ? beatPair(grid, meter, state.durationS, state.beatPreview.startS, 0, grouping)
      : null;
  const at = active?.loop.startS ?? (!state.playing && state.loop ? state.loop.startS : state.time);
  const pair = (offset: number) =>
    grid ? beatPair(grid, meter, state.durationS, at, offset, grouping) : null;
  const choose = (p: Focus) => {
    if (state.side === "mine") transport.setSide("source");
    transport.setRecordingFocus?.(p);
    if (p !== "full") remember("filter");
  };
  const play = async (span: BeatPair | null) => {
    if (!span) return;
    setError(null);
    const message = await transport.hearReading?.({
      label: label(span),
      loop: span.loop,
      code: null,
      beats: true,
    });
    if (message) setError(message);
  };
  const pending = !!state.draftShift || (!!state.reading && !active);
  const blocked = pending && state.side === "mine";
  return (
    <section aria-label="Listen closely" className="flex flex-col gap-1 px-1 text-sm text-text-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-text-3">Recording</span>
        <fieldset aria-label="Recording sound" className="flex flex-wrap gap-1">
          {PARTS.map((id) => (
            <button
              type="button"
              key={id}
              className="rounded-control border border-transparent px-2 py-1 hover:bg-control-hover aria-pressed:border-accent/40 aria-pressed:bg-lane-in aria-pressed:text-accent disabled:opacity-50"
              aria-pressed={id === part}
              onClick={() => choose(id)}
              disabled={blocked}
            >
              {FOCUS_NAMES[id]}
            </button>
          ))}
        </fieldset>
        {grid && !pending && buffer && (
          <RecordingCount
            key={`${grid.downbeatS}/${grid.barSec}/${meter}/${feel}/${grouping?.join("+")}`}
            busy={busy}
            transport={transport}
            meter={meter ?? "4/4"}
            grouping={grouping}
            grid={grid}
            buffer={buffer}
            feel={feel}
            onListen={() => remember("click")}
            returnToCount={returnToCount}
            onUse={onUseCount}
          />
        )}
        {grid && !pending && buffer && (
          <TapPhrase
            key={`${grid.downbeatS}/${grid.barSec}/${meter}/${feel}/${!!grid.pickupFraction}`}
            buffer={buffer}
            transport={transport}
            grid={grid}
            meter={meter ?? "4/4"}
            grouping={grouping}
            feel={feel}
            onListen={() => remember("taps")}
            focus={part}
            editorId={editorId}
            untouchedStarter={untouchedStarter}
            bars={bars}
          />
        )}
        {grid && !pending && buffer && (
          <Button size="sm" aria-expanded={finding} onClick={() => setFinding((v) => !v)}>
            {finding ? "Close pitch match" : "Find one note"}
          </Button>
        )}
        {grid && !pending && (
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {active && (
              <Button
                size="sm"
                aria-label="One beat earlier"
                disabled={!pair(-1)}
                onClick={() => void play(pair(-1))}
              >
                <ArrowLeft size={14} aria-hidden /> Earlier
              </Button>
            )}
            <Button
              size="sm"
              variant={active ? "primary" : "secondary"}
              disabled={!active && !pair(0)}
              onClick={() => (active ? transport.finishReading?.() : void play(pair(0)))}
            >
              <Repeat2 aria-hidden size={15} />
              {active ? "Stop and return" : "Loop two beats"}
            </Button>
            {active && (
              <Button
                size="sm"
                aria-label="One beat later"
                disabled={!pair(1)}
                onClick={() => void play(pair(1))}
              >
                Later <ArrowRight size={14} aria-hidden />
              </Button>
            )}
            {active && (
              <Button
                size="sm"
                onClick={() =>
                  void onKeep(active.loop).catch(() =>
                    setError("Couldn’t play the saved loop. Press Play to try again."),
                  )
                }
              >
                Keep these beats
              </Button>
            )}
          </div>
        )}
      </div>
      {active ? (
        <p aria-live="polite">
          From {label(active)}.{" "}
          {state.loop ? `Your saved loop is still ${loopLabel(state.loop, grid)}. ` : ""}Keep these beats to
          use them for comparison.
        </p>
      ) : grid && !pending && !pair(0) ? (
        <p>Move earlier to hear two whole beats.</p>
      ) : null}
      {part !== "full" && (
        <p>
          {part === "low"
            ? "Higher sounds fade and the bass comes forward. Follow the lowest moving note, then find it again in Full sound."
            : part === "middle"
              ? "The bass and high notes fade. Try following one inner voice, then check it again in Full sound. Other instruments in the same range can still come through."
              : "Low sounds fade. Follow one voice through the chord change, then try it in Full sound."}{" "}
          Only the recording changes.
        </p>
      )}
      {grid && !pending && buffer && finding && (
        <FindPitch
          key={[grid.downbeatS, grid.barSec, grid.pickupFraction, meter, feel].join(":")}
          source={{ grid, duration: state.durationS, meter, feel, grouping }}
          onListen={() => remember("pitch")}
          currentKey={currentKey}
          buffer={buffer}
          transport={transport}
        />
      )}
      {error && <p role="status">{error}</p>}
      {isError && <p role="status">Couldn’t save which listening tools you tried.</p>}
    </section>
  );
}
