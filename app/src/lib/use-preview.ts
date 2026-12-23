import type { EditorHandle, MuteMap, PatternPlayer } from "@oak/strudel";
import { useEffect, useRef, useState } from "react";
import { interruptListeningPlan, stopListeningPlan } from "./listening-plan.ts";
import { getOak } from "./oak.ts";
import { performanceWindow } from "./pickup.ts";
import { type AuthoredClip, previewContext } from "./preview-context.ts";
import { useShell } from "./shell-store.ts";

/** Optional clock for an audition of the visible draft. A hidden target
 * never drives this clock or shows its pitches on the learner’s roll. */
export type DraftClock = {
  current: { followDraft?(code: string, cycle: number | null, stop: () => void): void } | null;
};

type Clip = { id: string; name: string; bars: number; fromBar?: number; loop?: boolean } & (
  | AuthoredClip
  | { draft: ReturnType<EditorHandle["recordingSource"]>; mutes?: MuteMap; follow?: DraftClock }
);

// A preview belongs to the screen that started it. Stop also cancels a load in flight, even if the
// user switches clips or pages before the sample pack is ready.
export function usePreview(onFinish?: (id: string) => void, onPosition?: (bars: number) => void) {
  const [bar, setBar] = useState(0);
  const [active, setActive] = useState<{ id: string; loading: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<null | { id: string; stop(): void }>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;
  const stop = () => current.current?.stop();
  useEffect(() => () => current.current?.stop(), []);
  const toggle = async (clip: Clip) => {
    const same = current.current?.id === clip.id;
    stop();
    setError(null);
    if (same) return;
    const shell = useShell.getState();
    shell.nowPlaying?.stop();
    let player: PatternPlayer | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;
    let cutTail: (() => void) | undefined;
    const item = {
      id: clip.id,
      label: clip.name,
      stop: () => {
        if (cancelled) return;
        cancelled = true;
        clearInterval(timer);
        if ("draft" in clip) clip.follow?.current?.followDraft?.(clip.draft.code, null, item.stop);
        cutTail?.();
        player?.dispose();
        if (useShell.getState().nowPlaying === item) shell.setNowPlaying(null);
        if (current.current === item) {
          current.current = null;
          setActive(null);
        }
      },
    };
    current.current = item;
    shell.setNowPlaying(item);
    setBar(0);
    setActive({ id: clip.id, loading: true });
    try {
      const oak = await getOak();
      if (cancelled) return;
      if (!(await oak.unlock()))
        throw new Error("Oak couldn’t connect to your audio output. Try playing it again.");
      if (cancelled) return;
      // The hidden player can also play an editor draft at the tempo set in its code
      // (cps: 0), with the original lint, key and backing but no practice aids.
      const { code, ...options } =
        "draft" in clip
          ? { ...clip.draft, cps: 0 }
          : {
              code: typeof clip.code === "string" ? clip.code : clip.code(oak.sounds()),
              ...previewContext(clip),
              ...(clip.backing ? { band: await clip.backing() } : {}),
            };
      if (cancelled) return;
      // load() warms the actual pitches and variations in this excerpt.
      // A name-only pass here would fetch the entire instrument for n().scale().
      player = oak.createPatternPlayer();
      const span = performanceWindow(
        clip.fromBar ?? 0,
        clip.bars,
        "draft" in clip ? clip.draft.lessonCtx.pickupStart : 0,
      );
      const result = await player.load(code, {
        bars: clip.bars,
        ...(span.from ? { fromBar: span.from } : {}),
        ...options,
      });
      if (cancelled) return;
      if (!result.ok)
        throw new Error(
          result.diagnostics.find((d) => d.severity === "error")?.message ?? "The score could not be played.",
        );
      if (result.diagnostics.some((d) => d.id === "eval.band-failed"))
        throw new Error("The Band couldn’t play. Try the piece in the editor first.");
      if ("draft" in clip && clip.mutes) player.setMutes(clip.mutes);
      // Schedule the boundary in the player, even if a background tab delays the display timer.
      if (clip.loop) player.setLoop({ fromBar: span.from, bars: span.bars });
      else player.setEnd(span.bars);
      interruptListeningPlan(oak);
      await player.play();
      if (cancelled) {
        player.stop();
        interruptListeningPlan(oak);
        return;
      }
      setActive({ id: clip.id, loading: false });
      const source = oak.transport.activeEditorId;
      // A manual stop or A/B switch must also silence voices already queued
      // by the scheduler. Never cut the next player's sound or a recording.
      if (player.playing && source && oak.coordinator.get().activeId === source)
        cutTail = stopListeningPlan(oak, player, { kind: "pattern-player", trackRelease: true });
      timer = setInterval(() => {
        if (!player?.playing) {
          item.stop();
          return;
        }
        // The scheduler runs ahead to queue samples. Draw the step the learner actually hears,
        // accounting for output latency and their calibrated visual offset.
        const pos =
          oak.transport.activeEditorId === source ? oak.transport.audibleCycle() : player.position();
        if (!clip.loop && pos >= span.bars) {
          // A complete phrase can ring out. An isolated mix must stay
          // isolated even when the learner lets both clips play to the end.
          if (!("draft" in clip && clip.mutes)) cutTail = undefined;
          item.stop();
          onFinishRef.current?.(clip.id);
        } else {
          const currentBar = clip.loop ? pos % span.bars : pos;
          setBar(Math.max(0, Math.floor(currentBar)));
          if (currentBar >= 0) {
            onPositionRef.current?.(currentBar);
            if ("draft" in clip)
              clip.follow?.current?.followDraft?.(clip.draft.code, span.from + currentBar, item.stop);
          }
        }
      }, 50);
    } catch (e) {
      if (cancelled) return;
      item.stop();
      setError(e instanceof Error ? e.message : "Try starting the sound again.");
    }
  };
  return {
    toggle,
    stop,
    clearError: () => setError(null),
    bar,
    playing: active?.id ?? null,
    loading: active?.loading ?? false,
    error,
  };
}
