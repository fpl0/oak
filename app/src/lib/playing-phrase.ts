import type { OakStrudel, PatternPlayer } from "@oak/strudel";

/** The player schedules the musical boundary, this follows the sound for the on-screen Stop control.
 * A wall-clock timer goes out of sync when the learner changes speed halfway through a bar. */
export function playingPhrase(oak: OakStrudel, player: PatternPlayer, end: number | null, onEnd: () => void) {
  const owner = oak.transport.activeEditorId;
  const ownsBus = () => owner !== null && oak.coordinator.get().activeId === owner;
  let until = end;
  const watch = window.setInterval(() => {
    if (
      !player.playing ||
      (until !== null && oak.transport.activeEditorId === owner && oak.transport.audibleCycle() >= until)
    )
      onEnd();
  }, 50);
  return {
    /** Turn off looping at the next boundary of the current excerpt. */
    finishLoop(bars: number) {
      until = (Math.floor(Math.max(0, oak.transport.cycle()) / bars) + 1) * bars;
      return until;
    },
    continueLoop() {
      until = null;
    },
    close(manual: boolean) {
      window.clearInterval(watch);
      // An interrupted clip must also release sounds already in the scheduler's queue.
      // Never interrupt a recording, a newer player, or the natural decay of a finished phrase.
      if (manual && player.playing && ownsBus() && !oak.recorder.recording) oak.stopAll();
    },
  };
}
