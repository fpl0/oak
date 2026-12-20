import type { MeterId, NEvent } from "@oak/content-kit";
import type { EditorHandle } from "@oak/strudel";
import { PieceRenderError, renderPiece } from "@oak/strudel/offline";
import { bpmToCps, cpsToBpm, METERS } from "@oak/theory";
import { Headphones, Play, Square } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { practiceTempo } from "../lib/meter.ts";
import { stopAllAudio } from "../lib/oak.ts";
import { useShell } from "../lib/shell-store.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import { useWorkbenchServices } from "../workbench/services.tsx";
import {
  type FourBars,
  listenAgain,
  opening,
  question,
  type RhythmProject,
  rehearsalChannel,
} from "./count-through.ts";

interface Props {
  project: RhythmProject;
  meter: MeterId;
  code: string;
  bars: number;
  notes: readonly NEvent[];
  editor(): EditorHandle | null;
}

type Take = "gap" | "full";

export function CountThrough(props: Props) {
  const [open, setOpen] = useState(false);
  // Keep the checklist in place during each keystroke. A new draft must
  // have been heard by the live check before its rehearsal can start.
  const ready = props.notes.length > 0;
  useEffect(() => {
    if (!ready) setOpen(false);
  }, [ready]);
  return (
    <>
      <Button
        className="self-start"
        variant="link"
        size="sm"
        icon={<Headphones aria-hidden className="size-4" />}
        disabled={!ready}
        onClick={() => setOpen(true)}
      >
        Count through a silent bar
      </Button>
      <Dialog
        open={open && ready}
        title="Count through a silent bar"
        className="backdrop:bg-bg!"
        onClose={() => setOpen(false)}
      >
        <Rehearsal {...props} />
      </Dialog>
    </>
  );
}

// The dialog owns the entire performance, including any render in flight.
// A close, a new edit, a take or another player disposes of the rehearsal.
function Rehearsal({ project, code, meter, bars, notes, editor }: Props) {
  const id = useId();
  const { oak } = useWorkbenchServices();
  const [active, setActive] = useState<Take | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [heardGap, setHeardGap] = useState(false);
  const [clip, setClip] = useState<FourBars | null>(null);
  const current = useRef<{ stop(): void } | null>(null);
  useEffect(() => () => current.current?.stop(), []);

  const play = async (take: Take) => {
    if (current.current) return current.current.stop();
    const draft = editor()?.recordingSource();
    if (!draft || draft.code !== code || draft.lessonCtx.meter !== meter || !oak.lint(code, draft.lint).ok) {
      setError("Play the draft in the editor first, then try again.");
      return;
    }
    if (oak.recorder.recording) {
      setError("Finish the recording first.");
      return;
    }
    stopAllAudio();
    setError("");
    setActive(take);
    setLoading(true);
    const ctrl = new AbortController();
    const { signal } = ctrl;
    let src: AudioBufferSourceNode | undefined;
    const restore = oak.ui.suppress("count-through");
    const item = {
      label: "Count through a silent bar",
      stop() {
        if (signal.aborted) return;
        ctrl.abort();
        if (src) {
          src.onended = null;
          src.disconnect();
          src.stop();
        }
        restore();
        oak.coordinator.release(id);
        if (useShell.getState().nowPlaying === item) useShell.getState().setNowPlaying(null);
        current.current = null;
        setActive(null);
        setLoading(false);
      },
    };
    current.current = item;
    useShell.getState().setNowPlaying(item);
    oak.coordinator.claim({ id, kind: "external", stop: item.stop });
    try {
      if (!(await oak.unlock())) throw new Error("Audio unavailable");
      if (signal.aborted) return;
      const music =
        clip ??
        opening(
          await renderPiece({
            code,
            defaultCps: bpmToCps(draft.lessonCtx.defaultBpm, meter),
            loopBars: 4,
            key: draft.lessonCtx.key,
            band: draft.band,
            signal,
          }),
        );
      if (signal.aborted) return;
      if (editor()?.getCode() !== code || oak.recorder.recording) return item.stop();
      setClip(music);
      const buffer = oak.ctx.createBuffer(2, music.left.length, music.sampleRate);
      buffer.copyToChannel(rehearsalChannel(music.left, music, take === "gap"), 0);
      buffer.copyToChannel(rehearsalChannel(music.right, music, take === "gap"), 1);
      const node = oak.ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(oak.master.input);
      node.onended = () => {
        if (!signal.aborted && take === "gap") setHeardGap(true);
        item.stop();
      };
      node.start(oak.ctx.currentTime + 0.08);
      src = node;
      setLoading(false);
    } catch (e) {
      if (signal.aborted) return;
      item.stop();
      setError(
        e instanceof PieceRenderError && e.code === "silent"
          ? "The opening is silent. Try a drum hit in the first bar."
          : "The rehearsal couldn’t play. Check the sounds and tempo in the editor, then try again.",
      );
    }
  };

  const button = (take: Take, label: string) => {
    const playing = active === take;
    return (
      <Button
        size="sm"
        variant={take === "gap" ? "primary" : "secondary"}
        disabled={active !== null && !playing}
        onClick={() => void play(take)}
        icon={playing ? <Square aria-hidden className="size-3" /> : <Play aria-hidden className="size-3" />}
      >
        {playing ? (loading ? "Cancel" : "Stop") : label}
      </Button>
    );
  };
  return (
    <div className="space-y-3">
      <p>
        Listen for two bars. Count {METERS[meter].unitsPerBar} beats through the silent third bar. Clap on
        beat 1 of bar 4.
      </p>
      <p>{question[project]}</p>
      <div className="flex flex-wrap gap-2">
        {button("gap", "Mute bar 3")}
        {button("full", "Hear all four bars")}
      </div>
      <p className="text-sm text-text-2">
        {clip && `${practiceTempo(Math.round(cpsToBpm(clip.cps, meter) * 10) / 10, meter)} · `}
        Optional practice. Your draft and recording stay unchanged.
      </p>
      <div role="status" className="text-sm">
        {loading ? "Preparing your draft…" : heardGap && !active ? listenAgain(project, notes, bars) : null}
      </div>
      {error && (
        <p role="alert" className="text-sm text-issue">
          {error}
        </p>
      )}
    </div>
  );
}
