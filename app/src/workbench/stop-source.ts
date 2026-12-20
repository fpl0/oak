import type { EditorHandle, OakStrudel, PatternPlayer } from "@oak/strudel";

// Stopping the scheduler leaves piano releases and the next attack in its lookahead.
// Only clear the bus while this exact source still plays, and never during recording.
export function stopSource(oak: OakStrudel, source: PatternPlayer | EditorHandle | null) {
  if (!source) return;
  const owner = oak.coordinator.get();
  const ours = "id" in source ? owner.activeId === source.id : owner.kind === "pattern-player";
  if (source.playing && ours && !oak.recorder.recording) oak.stopAll();
  source.stop();
}
