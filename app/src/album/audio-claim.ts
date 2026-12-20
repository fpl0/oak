import { onAudioStop, peekOak } from "../lib/oak.ts";
import { type NowPlaying, useShell } from "../lib/shell-store.ts";

/**
 * Registers an album `<audio>` player with the shell's Now Playing bar, global Panic Stop
 * (`onAudioStop`), and the Strudel playback coordinator (when awake). Returns an idempotent
 * release function that cleans up all three without disturbing a newer player's `nowPlaying`.
 */
export function claimAlbumAudio(id: string, label: string, onStop: () => void): () => void {
  let released = false;
  const abort = new AbortController();
  let unsubStop: (() => void) | null = null;
  let releaseCoord: (() => void) | null = null;
  let item: NowPlaying | null = null;
  const release = () => {
    if (released) return;
    released = true;
    unsubStop?.();
    abort.abort();
    releaseCoord?.();
    if (item && useShell.getState().nowPlaying === item) useShell.getState().setNowPlaying(null);
  };
  const stop = () => {
    if (released) return;
    release();
    onStop();
  };
  item = { label, stop };
  unsubStop = onAudioStop(abort, stop);
  releaseCoord = peekOak()?.coordinator.claim({ id, kind: "external", stop }) ?? null;
  if (!released) useShell.getState().setNowPlaying(item);
  return release;
}
