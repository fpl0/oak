// One playback claim spans the whole preview, including the gaps. A stop or
// replacement must cancel future examples too, even if a cue has just ended.
import type { AudioPlan } from "@oak/drills";
import type { PlaybackHandle } from "@oak/strudel";
import { useEffect, useId, useRef, useState } from "react";
import {
  interruptListeningPlan,
  onTargetStart,
  requireListeningSound,
  stopListeningPlan,
} from "../lib/listening-plan.ts";
import { getOak } from "../lib/oak.ts";
import { playSettled, preloadSpec } from "./runtime.ts";

interface Clip {
  example: AudioPlan;
  cue?: AudioPlan | null;
  countInSec?: number;
  targetSounds?: readonly string[];
  gapSec: number;
}

type Phase = "loading" | "cue" | "counting" | "example" | "gap" | "done" | "stopped" | "error";
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function useListenSequence(items: readonly Clip[]) {
  const [at, setAt] = useState(-1);
  const [phase, setPhase] = useState<Phase>("loading");
  const cancel = useRef<(() => void) | null>(null);
  const id = useId();
  const stop = () => {
    cancel.current?.();
    setPhase("stopped");
  };
  const playSequence = async (sequence: readonly Clip[]) => {
    cancel.current?.();
    if (!sequence.length) return;
    setPhase("loading");
    setAt(-1);
    let active = true;
    let clip: PlaybackHandle | null = null;
    let release: (() => void) | undefined;
    let silence: (() => void) | undefined;
    function finish(cut: boolean) {
      if (!active) return;
      active = false;
      if (cut && silence) silence();
      else clip?.stop();
      release?.();
      cancel.current = null;
    }
    cancel.current = () => finish(true);
    try {
      const oak = await getOak();
      if (!active) return;
      interruptListeningPlan(oak);
      release = oak.coordinator.claim({
        id: `listen:${id}`,
        kind: "plan",
        stop: () => {
          if (!active) return;
          finish(false);
          setPhase("stopped");
        },
      });
      silence = stopListeningPlan(oak, { stop: () => clip?.stop() }, { trackRelease: true });
      if (!(await oak.unlock())) throw new Error("Audio is suspended");
      if (!active) return;
      const sounds = [
        ...new Set(sequence.flatMap((it) => [...(it.cue?.preload ?? []), ...it.example.preload])),
      ];
      const { missing } = await oak.preload(preloadSpec(sounds));
      const play = async (plan: AudioPlan, countInSec = 0) => {
        const h = playSettled(oak, plan, { at: oak.ctx.currentTime + 0.1, exclusive: false });
        clip = h;
        if (countInSec > 0)
          onTargetStart(oak.ctx, h.startTime + countInSec, h.done, () => {
            if (active && clip === h) setPhase("example");
          });
        await h.done;
        if (active && oak.ctx.currentTime < h.startTime + plan.durationSec - 0.1)
          throw new Error("Playback ended early");
        clip = null;
      };
      for (const [i, it] of sequence.entries()) {
        if (!active) return;
        requireListeningSound(it.targetSounds ?? it.example.preload, missing);
        setAt(i);
        if (it.cue) {
          requireListeningSound(it.cue.preload, missing);
          setPhase("cue");
          await play(it.cue);
          if (!active) return;
          await wait(400);
        }
        if (!active) return;
        setPhase(it.countInSec ? "counting" : "example");
        await play(it.example, it.countInSec);
        if (!active) return;
        setPhase("gap");
        await wait(it.gapSec * 1000);
      }
      if (active) setPhase("done");
    } catch {
      if (active) setPhase("error");
    } finally {
      finish(false);
    }
  };

  const playAll = () => playSequence(items);
  useEffect(() => {
    void playAll();
    return () => cancel.current?.();
    // Auto-play only the opening sequence. Later selections are explicit.
  }, []);

  return {
    at,
    phase,
    playing: items.length > 0 && !["done", "stopped", "error"].includes(phase),
    stop,
    playAll,
    playSequence,
  };
}
