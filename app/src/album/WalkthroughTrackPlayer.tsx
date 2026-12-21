import { useEffect, useRef, useState } from "react";
import { exportErrorText } from "../capstone/export.ts";
import { callApi } from "../lib/api.ts";
import { Button } from "../ui/kit/Button.tsx";
import { renderWalkthroughTrack, WalkthroughFilesError } from "../walkthrough/album-render.ts";
import { claimAlbumAudio } from "./audio-claim.ts";
import { pauseOtherAudio } from "./SideARecord.tsx";

/** A walkthrough release has no recorded take: render its frozen code, then play the resulting WAV. */
export function WalkthroughTrackPlayer({
  trackId,
  version,
  walkthroughId,
}: {
  trackId: string;
  version: number;
  walkthroughId: string;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const abort = useRef<AbortController | null>(null);
  const releaseClaim = useRef<(() => void) | null>(null);
  const url = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const release = () => {
    releaseClaim.current?.();
    releaseClaim.current = null;
  };
  const cleanup = (el: HTMLAudioElement | null = audio.current) => {
    release();
    abort.current?.abort();
    el?.pause();
    el?.removeAttribute("src");
    el?.load();
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  };
  useEffect(() => {
    setBusy(false);
    setError(null);
    const el = audio.current;
    return () => cleanup(el);
  }, [trackId, version, walkthroughId]);
  const play = async () => {
    cleanup();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy(true);
    setError(null);
    try {
      const source = await callApi("album.source", { params: { id: trackId, v: String(version) } });
      ctrl.signal.throwIfAborted();
      const piece = await renderWalkthroughTrack(walkthroughId, source, { signal: ctrl.signal });
      ctrl.signal.throwIfAborted();
      const el = audio.current;
      if (!el) return;
      url.current = URL.createObjectURL(piece.wavBlob());
      el.src = url.current;
      pauseOtherAudio(el);
      releaseClaim.current = claimAlbumAudio(
        `album:walkthrough:${trackId}`,
        `Released version ${version}`,
        () => cleanup(el),
      );
      await el.play();
    } catch (e) {
      release();
      if (!ctrl.signal.aborted) setError(e instanceof WalkthroughFilesError ? e.message : exportErrorText(e));
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  };
  return (
    <div className="space-y-2" data-testid="walkthrough-track-player">
      <Button onClick={() => void play()} loading={busy}>
        Play version {version} as released
      </Button>
      {busy && (
        <Button
          variant="ghost"
          onClick={() => {
            cleanup();
            setBusy(false);
          }}
        >
          Cancel
        </Button>
      )}
      {/* biome-ignore lint/a11y/useMediaCaption: instrumental music rendered from the released code. */}
      <audio
        ref={audio}
        controls
        aria-label={`Released version ${version}`}
        onPlay={() => {
          pauseOtherAudio(audio.current);
          if (!releaseClaim.current) {
            releaseClaim.current = claimAlbumAudio(
              `album:walkthrough:${trackId}`,
              `Released version ${version}`,
              () => audio.current?.pause(),
            );
          }
        }}
        onPause={release}
        onEnded={release}
      />
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
