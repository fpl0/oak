// Recording a performance through the @oak/strudel recorder (MediaRecorder on the master bus, UI sounds
// suppressed), for a capstone release and an album track's re-recording. No grader import: unit-testable.
// Oak 2.0 W4 F5: every take comes back normalised to the album's loudness (`normalize.ts`), once, here: both callers
// (`ReleaseDialog`, `TrackPage`) record through this function.
import type { EditorHandle, OakStrudel, Recording } from "@oak/strudel";
import { performanceWindow } from "../lib/pickup.ts";
import { normalizeRecording } from "./normalize.ts";

/** The album gets a fresh scheduler. Evaluating through the live editor hands
 * playback back to its practice loop, mutes, simplified sounds and speed.
 * Warm the first section before starting the recorder on the player's clock. */
export async function recordPerformance(
  oak: OakStrudel,
  handle: EditorHandle,
  bars: number,
  signal?: AbortSignal,
): Promise<Recording> {
  const { code, ...source } = handle.recordingSource();
  const span = performanceWindow(0, bars, source.lessonCtx?.pickupStart);
  const checkActive = () => {
    signal?.throwIfAborted();
    if (handle.disposed) throw new Error("The editor was closed.");
  };
  checkActive();
  if (oak.recorder.recording) throw new Error("A take is already in progress.");
  await oak.unlock();
  checkActive();
  oak.stopAll();
  const player = oak.createPatternPlayer();
  let capturing = false;
  let interrupted = false;
  let unwatch: (() => void) | undefined;
  let listen: ReturnType<typeof setInterval> | undefined;
  let peak = 0;
  let owner: string | null = null;
  const silenceRelease = () => {
    // A long piano sample may outlast the recorded fade. Never cut the next player's sound.
    if (owner && oak.coordinator.get().activeId === owner && !oak.recorder.recording) {
      owner = null;
      if (!isSilentTake(oak.master.level().peak)) oak.stopAll();
    }
  };
  const cancel = () => {
    if (capturing) oak.recorder.cancel();
    silenceRelease();
    player.stop();
  };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    player.setEnd(span.bars);
    const ran = await player.load(code, {
      ...source,
      bars,
      cps: 0,
      ...(span.from && { fromBar: span.from }),
    });
    checkActive();
    if (!ran.ok) throw new Error(PIECE_DOES_NOT_RUN);
    if (ran.diagnostics.some((d) => d.id === "eval.band-failed"))
      throw new Error("The Band couldn’t play. Try the piece once before recording.");
    if (oak.coordinator.get().activeId !== null || oak.recorder.recording)
      throw new Error("Stop the other player before recording.");
    const recording = oak.recorder.record({ bars: span.bars, tailSec: 1.5 });
    capturing = true;
    listen = setInterval(() => {
      peak = Math.max(peak, oak.master.level().peak);
    }, 40);
    // Attach both rejection handlers immediately. Stop can arrive before
    // the scheduler's asynchronous start has resolved.
    const [take] = await Promise.all([
      recording,
      player.play().then(() => {
        checkActive();
        const id = oak.coordinator.get().activeId;
        if (!id || !player.playing) throw new Error("The player couldn’t start.");
        owner = id;
        unwatch = oak.coordinator.subscribe((state) => {
          if (capturing && state.activeId !== id) {
            interrupted = true;
            oak.recorder.cancel();
          }
        });
      }),
    ]);
    capturing = false;
    peak = Math.max(peak, oak.master.level().peak);
    checkActive();
    if (isSilentTake(peak)) throw new Error(SILENT_TAKE);
    // Recording starts before play so the attack is never missed. Measure this take's lead-in
    // against the same AudioContext clock instead of detecting silence or assuming a fixed delay.
    const leadIn = take.startAt === undefined ? 0 : oak.transport.timeOfCycle(0) - take.startAt;
    const normalized = await normalizeRecording(take, oak.ctx, leadIn);
    checkActive();
    return normalized;
  } catch (e) {
    if (capturing) oak.recorder.cancel();
    if (interrupted && !signal?.aborted)
      throw new Error("Playback changed during the take. Record again from the beginning.");
    throw e;
  } finally {
    signal?.removeEventListener("abort", cancel);
    unwatch?.();
    clearInterval(listen);
    silenceRelease();
    player.dispose();
  }
}

/** A take of code that does not evaluate (the editor shows the error). */
export const PIECE_DOES_NOT_RUN = "The piece doesn't run. Run it, fix the error it shows, then record again.";

/** Peak (linear, post-limiter) below which a take counts as silence: −70 dBFS. */
export const SILENT_PEAK = 10 ** (-70 / 20);
export const SILENT_TAKE =
  "The take was silent: no sound reached the recorder. Play the whole piece once and check that you can hear it, then record again.";
export function isSilentTake(peak: number): boolean {
  return !(peak >= SILENT_PEAK);
}
