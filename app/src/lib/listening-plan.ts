import type { OakStrudel } from "@oak/strudel";

/** A successful count-in is not evidence that any of the target sounds loaded.
 * The preloader reports missing sound names even when the promise resolves. */
export function requireListeningSound(targets: readonly string[], missing: readonly string[]): void {
  if (
    targets.length > 0 &&
    targets.every((s) => missing.includes(s) || missing.includes(s.replace(/:\d+$/, "")))
  )
    throw new Error("The sound could not be loaded. Check the audio status and try again.");
}

type Owner = ReturnType<OakStrudel["coordinator"]["get"]>;
type ListeningPlan = { id: string; release?: Owner };
const listening = new WeakMap<OakStrudel, ListeningPlan>();
const SILENT_PEAK = 0.0001;

/** Call before claiming the bus. After the new claim, the old player can
 * no longer silence its held notes without cutting the replacement too. */
export function interruptListeningPlan(oak: OakStrudel): void {
  const plan = listening.get(oak);
  if (!plan) return;
  listening.delete(oak);
  if (oak.recorder.recording) return;
  const owner = oak.coordinator.get();
  // The coordinator publishes a new snapshot at every change of owner. Another player
  // starting and finishing invalidates this release even if the bus is idle again.
  // A remounted panel can reuse a previous player's ID. Once playback
  // finished, only the exact idle snapshot still belongs to that tail.
  const ours = plan.release
    ? plan.release === owner && oak.master.level().peak > SILENT_PEAK
    : owner.activeId === plan.id;
  if (ours) oak.stopAll();
}

/** An exclusive listening player owns the bus until it finishes or another player
 * claims it. Cancelling its queue alone leaves sustained notes ringing. */
export function stopListeningPlan(
  oak: OakStrudel,
  handle: { stop(): void },
  { trackRelease = false, kind = "plan" }: { trackRelease?: boolean; kind?: "plan" | "pattern-player" } = {},
): () => void {
  const owner = oak.coordinator.get();
  if (owner.kind !== kind || owner.activeId === null) return () => handle.stop();
  const plan: ListeningPlan = { id: owner.activeId };
  listening.set(oak, plan);
  if (trackRelease) {
    // Let the final note ring out when idle. A new listening question can still silence
    // the release, even if its instrument has no sampler cut group (e.g. a synth).
    const unsubscribe = oak.coordinator.subscribe((next) => {
      if (next.activeId === plan.id) return;
      unsubscribe();
      if (listening.get(oak) !== plan) return;
      if (next.activeId === null && !oak.recorder.recording && oak.master.level().peak > SILENT_PEAK)
        plan.release = next;
      else listening.delete(oak);
    });
  }
  return () => {
    if (plan === listening.get(oak) && oak.coordinator.get().activeId === plan.id)
      interruptListeningPlan(oak);
    handle.stop();
  };
}

/** Count a replay at the target, after loading and any count-in or home cue.
 * The audio clock pauses with the browser. A replacement also resolves done. */
export function onTargetStart(
  clock: Pick<AudioContext, "currentTime">,
  startAt: number,
  done: Promise<void>,
  heard: () => void,
): void {
  let counted = false;
  let timer: ReturnType<typeof setTimeout>;
  const check = (finished = false) => {
    if (counted) return;
    const remaining = startAt - clock.currentTime;
    if (remaining <= 0) {
      counted = true;
      heard();
    } else if (!finished) timer = setTimeout(check, Math.max(10, remaining * 1000));
  };
  check();
  void done.then(() => {
    clearTimeout(timer);
    check(true);
  });
}
