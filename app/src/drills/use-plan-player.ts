// A one-at-a-time player for plans the learner asks for outside the machine's own stages (dictation's
// "Play mine" and A/B at the bar). A new play stops the previous one; unmounting stops everything.
import type { AudioPlan } from "@oak/drills";
import type { PlaybackHandle } from "@oak/strudel";
import { useCallback, useEffect, useRef, useState } from "react";
import { errorWords } from "../lib/error-words.ts";
import {
  interruptListeningPlan,
  onTargetStart,
  requireListeningSound,
  stopListeningPlan,
} from "../lib/listening-plan.ts";
import { getOak, onAudioStop } from "../lib/oak.ts";
import { toast } from "../ui/kit/Toast.tsx";
import { playSettled, preloadSpec } from "./runtime.ts";

export function usePlanPlayer(): {
  playing: string | null;
  play(id: string, plan: AudioPlan, onStart?: () => void, onDone?: (ok: boolean) => void): void;
  stop(): void;
} {
  const handle = useRef<PlaybackHandle | null>(null);
  const request = useRef<AbortController | null>(null);
  const doneRef = useRef<((ok: boolean) => void) | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const stop = useCallback(() => {
    request.current?.abort();
    request.current = null;
    handle.current?.stop();
    handle.current = null;
    setPlaying(null);
    const cb = doneRef.current;
    doneRef.current = null;
    cb?.(true);
  }, []);
  useEffect(
    () => () => {
      request.current?.abort();
      handle.current?.stop();
      doneRef.current = null;
    },
    [],
  );
  const play = (id: string, plan: AudioPlan, onStart?: () => void, onDone?: (ok: boolean) => void) => {
    stop();
    if (plan.events.length === 0) {
      onDone?.(true);
      return;
    }
    // Stop all audio must also cancel requests that are still loading.
    const mine = new AbortController();
    request.current = mine;
    doneRef.current = onDone ?? null;
    const unsubscribe = onAudioStop(mine, stop);
    setPlaying(id);
    void (async () => {
      let ok = true;
      try {
        const oak = await getOak();
        if (mine.signal.aborted) return;
        if (!(await oak.unlock())) throw new Error("Audio is suspended");
        if (mine.signal.aborted) return;
        if (plan.preload.length > 0) {
          const report = await oak.preload(preloadSpec(plan.preload));
          requireListeningSound(plan.preload, report.missing);
        }
        if (mine.signal.aborted) return;
        interruptListeningPlan(oak);
        const h = playSettled(oak, plan, { at: oak.ctx.currentTime + 0.1 });
        handle.current = { ...h, stop: stopListeningPlan(oak, h, { trackRelease: true }) };
        if (onStart)
          onTargetStart(oak.ctx, h.startTime, h.done, () => {
            if (!mine.signal.aborted) onStart();
          });
        await h.done;
      } catch (error) {
        ok = false;
        if (!mine.signal.aborted) toast.error("Sound did not start", errorWords(error));
      } finally {
        unsubscribe();
        if (!mine.signal.aborted) {
          request.current = null;
          handle.current = null;
          setPlaying(null);
          const cb = doneRef.current;
          doneRef.current = null;
          cb?.(ok);
        }
      }
    })();
  };
  return { playing, play, stop };
}
