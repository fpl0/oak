import type { OakStrudel } from "@oak/strudel";
import { stopAllAudio } from "../lib/oak.ts";
import { useShell } from "../lib/shell-store.ts";
import { type RecordingFocus, recordingBus } from "./recording-focus.ts";

interface Session {
  sources: AudioScheduledSourceNode[];
  levels: GainNode[];
  input: AudioNode;
  stop: () => void;
}

/** One owner for short, local auditions. Stop silences future scheduled
 * events as well as running ones. A displaced preview never clears the next. */
export function recordingStudy(
  oak: OakStrudel,
  buffer: AudioBuffer,
  id: string,
  label: string,
  focus: RecordingFocus,
  cents: number,
  octaves: number,
  onEnd: () => void,
  schedule: (session: Session) => void,
) {
  if (oak.recorder.recording) throw new Error("Finish the recording first.");
  stopAllAudio();
  const { ctx } = oak;
  const bus = recordingBus(ctx, oak.master.input, buffer);
  bus.focus(focus);
  bus.tune(octaves * 12, cents);
  const sources: AudioScheduledSourceNode[] = [];
  const levels: GainNode[] = [];
  const releaseUi = oak.ui.suppress(id);
  let done = false;
  const item = {
    label: label,
    stop() {
      if (done) return;
      done = true;
      for (const src of sources) {
        src.onended = null;
        src.disconnect();
        try {
          src.stop();
        } catch {
          /* Stopped before scheduling. */
        }
      }
      for (const node of levels) node.disconnect();
      bus.dispose();
      releaseUi();
      oak.coordinator.release(id);
      if (useShell.getState().nowPlaying === item) useShell.getState().setNowPlaying(null);
      onEnd();
    },
  };
  oak.coordinator.claim({ id, kind: "external", stop: item.stop });
  useShell.getState().setNowPlaying(item);
  try {
    schedule({ sources, levels, input: bus.input, stop: item.stop });
    return item.stop;
  } catch (e) {
    item.stop();
    throw e;
  }
}
