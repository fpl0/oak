import { type RefObject, useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import type { WorkbenchListening, WorkbenchMusic } from "../workbench/Workbench.tsx";
import { readBar } from "./bar-reading.ts";

export function BarReading({
  music,
  listening,
  tool,
}: {
  music: WorkbenchMusic;
  listening: RefObject<WorkbenchListening | null>;
  tool: string;
}) {
  const { model, select } = music;
  const [bar, setBar] = useState(1);
  const [track, setTrack] = useState(model.tracks[0] ?? "");
  const audio = usePreview();
  const part = model.tracks.includes(track) ? track : (model.tracks[0] ?? "");
  const { attacks, cue } = readBar(model.events, part, bar, tool);
  const listen = (solo: string | null) => {
    const editor = listening.current?.editor;
    if (!editor || editor.disposed || editor.getCode() !== model.code) return;
    void audio.toggle({
      id: solo ? "part" : "mix",
      name: `${solo ?? "Your version"} · bar ${bar}`,
      draft: editor.recordingSource(),
      fromBar: bar - 1,
      bars: 1,
      mutes: { muted: new Set(), solo },
      follow: listening,
    });
  };
  return (
    <details
      className="w-full rounded-lg border border-border p-3 text-sm text-text-2"
      onToggle={(e) => {
        if (!e.currentTarget.open) audio.stop();
      }}
    >
      <summary className="cursor-pointer font-semibold text-text">Check a bar by ear</summary>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          className="rounded border border-border bg-surface p-1"
          aria-label="Bar to check"
          value={bar}
          onChange={(e) => {
            audio.stop();
            setBar(Number(e.target.value));
          }}
        >
          {Array.from({ length: model.bars }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              Bar {i + 1}
            </option>
          ))}
        </select>
        {model.tracks.length > 1 && (
          <select
            className="max-w-40 rounded border border-border bg-surface p-1"
            aria-label="Part to check"
            value={part}
            onChange={(e) => {
              audio.stop();
              setTrack(e.target.value);
            }}
          >
            {model.tracks.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        )}
        {model.tracks.length > 1 && (
          <Button size="sm" onClick={() => listen(part)}>
            {audio.playing === "part" ? "Stop part" : "Hear part alone"}
          </Button>
        )}
        <Button size="sm" onClick={() => listen(null)}>
          {audio.playing === "mix" ? "Stop bar" : "Hear full bar"}
        </Button>
      </div>
      {audio.error && (
        <p role="alert" className="text-danger">
          {audio.error}
        </p>
      )}
      <p className="mt-2">
        {attacks.length > 0 && (
          <strong>
            {attacks.length} {attacks.length === 1 ? "start" : "starts"} in {part}.{" "}
          </strong>
        )}
        {cue}
      </p>
      {attacks.length > 0 && (
        <>
          <p className="mt-1 text-xs">
            Choose a count to find it in your code. These are the written starts before effects.
          </p>
          <div className="mt-2 flex max-h-36 flex-wrap gap-1 overflow-auto">
            {attacks.map((a) => (
              <button
                key={a.onset}
                type="button"
                onClick={() => select(a.ids)}
                className="rounded border border-border px-2 py-1 text-left hover:bg-surface-2"
              >
                <strong className="mr-2 text-text">{a.beat}</strong>
                {a.name}
              </button>
            ))}
          </div>
        </>
      )}
    </details>
  );
}
