import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { videoWords, WORDS } from "./compare.ts";

export function StepPlayer({
  src,
  path,
  fromSec,
  toSec,
}: {
  src: string;
  path: string;
  fromSec: number;
  toSec: number;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    setError(false);
    el.pause();
    if (el.readyState >= 1) el.currentTime = fromSec;
    let frame = 0;
    const bound = () => {
      if (el.currentTime >= toSec) {
        el.pause();
        if (el.currentTime !== toSec) el.currentTime = toSec;
      } else if (el.currentTime < fromSec) el.currentTime = fromSec;
    };
    const tick = () => {
      bound();
      if (!el.paused) frame = requestAnimationFrame(tick);
    };
    const play = () => {
      if (el.currentTime >= toSec || el.currentTime < fromSec) el.currentTime = fromSec;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
    };
    const pause = () => cancelAnimationFrame(frame);
    el.addEventListener("play", play);
    el.addEventListener("pause", pause);
    el.addEventListener("timeupdate", bound);
    el.addEventListener("seeking", bound);
    return () => {
      cancelAnimationFrame(frame);
      el.pause();
      el.removeEventListener("play", play);
      el.removeEventListener("pause", pause);
      el.removeEventListener("timeupdate", bound);
      el.removeEventListener("seeking", bound);
    };
  }, [src, fromSec, toSec]);
  return (
    <div className="space-y-3">
      {/* The creator's source has no local caption file; native controls retain keyboard access. */}
      {/* biome-ignore lint/a11y/useMediaCaption: the local source video has no authored caption track */}
      <video
        ref={video}
        src={src}
        controls
        preload="metadata"
        aria-label={WORDS.video}
        className="aspect-video w-full rounded-panel bg-surface-2"
        onLoadedMetadata={() => {
          if (video.current) video.current.currentTime = fromSec;
        }}
        onError={() => setError(true)}
      />
      {error ? (
        <p role="alert">{videoWords(path)}</p>
      ) : (
        <Button
          onClick={() => {
            const el = video.current;
            if (!el) return;
            el.currentTime = fromSec;
            void el.play().catch(() => setError(true));
          }}
        >
          {WORDS.replay}
        </Button>
      )}
    </div>
  );
}
