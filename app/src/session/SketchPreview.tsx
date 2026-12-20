// A saved sketch can be heard without moving into Studio or changing today's session.
import { Link } from "@tanstack/react-router";
import { Play, Square } from "lucide-react";
import { type Ref, useEffect, useImperativeHandle, useRef } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { meterLabel, studioTempo } from "../studio/model.ts";
import { Button } from "../ui/kit/Button.tsx";
import { previewRange } from "./sketch-preview.ts";
import { useSketchSource } from "./use-sketch-source.ts";

interface Props {
  id: string;
  title?: string;
  recap?: boolean;
  ref?: Ref<{ stop(): void }>;
}

export default function SketchPreview({ id, title, recap = false, ref }: Props) {
  const { detail, version, source, pending, failed, retry } = useSketchSource(id, recap);
  const name = detail?.title?.trim() || title?.trim() || "Your last sketch";
  const clip =
    source?.kind === "ready"
      ? {
          id: `sketch/${id}/${version?.version}`,
          name,
          bars: source.bars,
          fromBar: source.fromBar,
          draft: source.draft,
        }
      : null;
  const preview = usePreview();
  const left = useRef(false);
  useImperativeHandle(ref, () => ({
    stop() {
      left.current = true;
      preview.stop();
    },
  }));
  // A return card starts once when the source arrives. Stop, Continue, replacing the version,
  // and leaving the page also cancel any pending audio unlock or sample warm-up.
  useEffect(() => {
    if (recap && clip && !left.current) void preview.toggle(clip);
    return preview.stop;
  }, [recap, clip?.id]);

  const playing = preview.playing !== null;
  const action = preview.loading ? "Cancel" : playing ? "Stop" : "Play";
  const info = clip?.draft.lessonCtx;
  const error = failed
    ? "Couldn’t load the preview."
    : source?.kind === "review"
      ? "Review the imported code in Studio before playing it."
      : source?.kind === "empty"
        ? "Open in Studio to add music."
        : source?.kind === "missing"
          ? "This backing is unavailable. Open the sketch in Studio."
          : !pending && !source
            ? "This version is unavailable."
            : preview.error;
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <Link
            to="/studio/$sketchId"
            params={{ sketchId: id }}
            className="font-medium text-link underline-offset-2 hover:underline [overflow-wrap:anywhere]"
          >
            {name}
          </Link>
          {info && clip && (
            <p className="text-sm text-text-3">
              {meterLabel(info.meter, version?.analysis?.countGrouping)} ·{" "}
              {studioTempo(info.defaultBpm, info.meter)}
              {" · "}
              {previewRange(clip.fromBar, clip.bars, info.loopBars, !!info.pickupStart)}
            </p>
          )}
        </div>
        {clip && (
          <Button
            className="shrink-0"
            size={recap ? "md" : "sm"}
            data-testid={recap ? "recap-play" : "last-sketch-play"}
            data-state={preview.loading ? "loading" : playing ? "playing" : "idle"}
            aria-label={`${action} ${name}`}
            onClick={() => (playing ? preview.stop() : void preview.toggle(clip))}
            icon={
              playing ? <Square aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />
            }
          >
            {action}
          </Button>
        )}
      </div>
      {(pending || error) && (
        <p role="status" className="text-sm text-text-2">
          {error ?? "Loading the sketch…"}{" "}
          {failed && (
            <button className="underline" type="button" onClick={retry}>
              Try again
            </button>
          )}
        </p>
      )}
    </div>
  );
}
