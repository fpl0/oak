import type { ToolEntry } from "@oak/content-kit";
import { useEffect, useRef } from "react";
import { peekOak } from "../lib/oak.ts";
import { useShell } from "../lib/shell-store.ts";
import { usePreview } from "../lib/use-preview.ts";
import { ARPEGGIO_LEAD_MS, CEREMONY_MAX_MS } from "../session/ceremony-model.ts";
import { toolClip } from "./material.ts";
import { unlockArpeggio } from "./model.ts";

/** Each short preview owns its eight-second window, including any intro and loading.
 * Only explicit button presses may wake sound. The Coda still draws in silence. */
export function useUnlockPreview(onPosition?: (bars: number) => void, onFinish?: () => void) {
  const preview = usePreview(onFinish, onPosition);
  const cancel = useRef<(() => void) | null>(null);
  const stop = () => {
    cancel.current?.();
    preview.stop();
  };
  useEffect(() => () => cancel.current?.(), []);

  const play = (tool: ToolEntry, intro = false) => {
    stop();
    preview.clearError();
    const oak = peekOak();
    if (intro && !oak) return;
    const clip = toolClip(tool, "unlock");
    const timers: ReturnType<typeof setTimeout>[] = [];
    const deadline = performance.now() + CEREMONY_MAX_MS;
    const lead = { label: clip.name, stop };
    const clearLead = () => {
      if (useShell.getState().nowPlaying === lead) useShell.getState().setNowPlaying(null);
    };
    cancel.current = () => {
      cancel.current = null;
      clearLead();
      for (const timer of timers) clearTimeout(timer);
    };
    const begin = () => {
      clearLead();
      if (!clip.code.trim() || performance.now() >= deadline) return;
      void preview.toggle(clip);
      timers.push(setTimeout(stop, deadline - performance.now()));
    };
    if (intro && oak) {
      // Cancel pending blips and the handoff on Skip, a panic stop, or another preview.
      useShell.getState().nowPlaying?.stop();
      useShell.getState().setNowPlaying(lead);
      for (const { midi, at, dur } of unlockArpeggio()) {
        timers.push(
          setTimeout(() => {
            if (performance.now() >= deadline) return;
            try {
              oak.ui.play([{ midi, dur }]);
            } catch {
              // The UI tone is optional. The example can still play.
            }
          }, at * 1000),
        );
      }
      timers.push(setTimeout(begin, ARPEGGIO_LEAD_MS));
    } else begin();
  };
  return { play, stop, playing: preview.playing, loading: preview.loading, error: preview.error };
}
