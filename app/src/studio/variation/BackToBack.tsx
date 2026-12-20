// Hear each version in its own meter, tempo, key and backing. A new play freezes its queue.
// Only the audible end of the last requested bar advances the queue. Loading samples, a failed
// start, navigating away or stopping halfway cannot count as listening through a version.
import { OAK_DEFAULTS } from "@oak/content-kit";
import { Play, Square } from "lucide-react";
import { type JSX, useEffect, useRef } from "react";
import { usePreview } from "../../lib/use-preview.ts";
import { playbackLint } from "../../session/playback.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { BACK_TO_BACK_WORDS, type SequenceItem, withGain } from "./sequence.ts";

export function BackToBack({
  items,
  playLabel,
  onCurrent,
  gainOf,
  onPlayed,
  resetKey,
}: {
  items: readonly SequenceItem[];
  playLabel: string;
  onCurrent?(index: number | null): void;
  gainOf?(index: number): number;
  /** Called at an item's full-bar boundary, never for an interrupted or failed item. */
  onPlayed?(item: SequenceItem, index: number): void;
  /** Stops any sounding frozen queue when the caller's underlying code/bar/key changes. */
  resetKey?: string | number;
}): JSX.Element {
  const queue = useRef<readonly SequenceItem[]>([]);
  const last = useRef<number | null>(null);
  const lastLabel = useRef("");
  const completed = useRef(onPlayed);
  completed.current = onPlayed;
  const preview = usePreview((id) => {
    const index = Number(id);
    const item = queue.current[index];
    if (!item) return;
    completed.current?.(item, index);
    play(index + 1);
  });

  function play(index: number) {
    const item = queue.current[index];
    if (!item) return;
    last.current = index;
    lastLabel.current = item.label;
    onCurrent?.(index);
    const context = item.context ?? {
      lessonCtx: {
        meter: item.meter,
        key: OAK_DEFAULTS.key,
        defaultBpm: OAK_DEFAULTS.bpm,
        loopBars: item.bars,
      },
      lint: playbackLint({ meter: item.meter, key: OAK_DEFAULTS.key }),
      band: null,
    };
    void preview.toggle({
      id: String(index),
      name: item.label,
      bars: item.bars,
      fromBar: item.fromBar ?? 0,
      ...(item.mutes && { mutes: item.mutes }),
      draft: { ...context, code: withGain(item.code, gainOf?.(index) ?? 1) },
    });
  }

  const playing = preview.playing !== null;
  const current = playing ? Number(preview.playing) : null;
  const now = current === null ? undefined : queue.current[current];
  const problem = preview.error ? BACK_TO_BACK_WORDS.didNotRun(lastLabel.current) : null;
  const unavailable = items.some((item) => item.unavailable);
  const prevReset = useRef(resetKey);
  useEffect(() => {
    if (prevReset.current === resetKey) return;
    prevReset.current = resetKey;
    queue.current = [];
    preview.stop();
    preview.clearError();
  }, [resetKey]);
  useEffect(() => {
    if (!playing && last.current !== null) {
      last.current = null;
      onCurrent?.(null);
    }
  }, [playing]);
  const onPlay = () => {
    queue.current = items;
    play(0);
  };
  return (
    <div className="flex flex-col gap-2" data-testid="back-to-back">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={playing ? "secondary" : "primary"}
          icon={playing ? <Square aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
          disabled={!playing && (items.length === 0 || unavailable)}
          onClick={playing ? preview.stop : onPlay}
          data-testid={playing ? "back-to-back-stop" : "back-to-back-play"}
        >
          {playing ? BACK_TO_BACK_WORDS.stop : playLabel}
        </Button>
        {now && current !== null ? (
          <span className="text-sm text-text-2" role="status" data-testid="back-to-back-now">
            {BACK_TO_BACK_WORDS.playing(now.label, current, queue.current.length)}
          </span>
        ) : null}
      </div>
      {problem ? (
        <p className="text-sm text-text-2" role="status" data-testid="back-to-back-problem">
          {problem}
        </p>
      ) : null}
      {unavailable && !playing && (
        <p className="text-sm text-text-2">
          A saved backing is unavailable. Open that version to check it before comparing.
        </p>
      )}
    </div>
  );
}
