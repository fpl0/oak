import type { EditorHandle, MuteMap } from "@oak/strudel";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { BackToBack } from "../studio/variation/BackToBack.tsx";
import type { SequenceItem } from "../studio/variation/sequence.ts";
import { Button } from "../ui/kit/Button.tsx";
import type { WorkbenchModel } from "./model.ts";
import { barChoices, outsideNotes } from "./outside-notes.ts";

export function ChordToneGuide({
  model,
  editor,
  playing,
  mutes,
  pin,
}: {
  model: WorkbenchModel;
  editor: EditorHandle;
  playing: boolean;
  mutes: MuteMap;
  pin(value: PinnedBar): void;
}) {
  const points = useMemo(() => outsideNotes(model), [model]);
  const [selected, choose] = useState(0);
  const audio = usePreview();
  const stopAudio = useRef(audio.stop);
  stopAudio.current = audio.stop;
  const point = points[selected] ?? points[0];
  const uses = useMemo(() => (point ? barChoices(model, point.note) : null), [model, point]);
  const visible = Boolean(point && uses);
  useEffect(() => {
    if (!visible) stopAudio.current();
  }, [visible]);
  if (!point || !uses) return null;
  const play = () => {
    if (audio.playing) {
      audio.stop();
      return;
    }
    if (playing || editor.disposed || editor.getCode() !== model.code) return;
    void audio.toggle({
      id: point.note.id,
      name: point.label,
      draft: editor.recordingSource(),
      bars: point.bars,
      fromBar: point.from,
      mutes,
    });
  };
  const select = () => {
    if (editor.disposed || editor.getCode() !== model.code) return;
    const first = point.note.primary[0];
    if (first) {
      pin({
        before: editor.recordingSource(),
        token: first,
        locations: uses.bars,
        from: point.from,
        bars: point.bars,
        bar: point.note.bar,
        label: point.label,
        pickup: !!model.pickup,
      });
      editor.focusRanges([first]);
      editor.view.focus();
    }
  };
  return (
    <details
      className="oak-chord-guide my-1 rounded-control border border-border bg-surface px-3 py-2 text-sm"
      data-testid="outside-notes"
      onToggle={(e) => {
        if (!e.currentTarget.open) audio.stop();
      }}
    >
      <summary className="cursor-pointer font-medium">
        {points.length === 1
          ? "One strong beat outside the chord"
          : `${points.length} strong beats outside the chord`}{" "}
        · {point.label}
      </summary>
      {uses.count > 1 && (
        <p className="mt-2 text-text-2">
          This note appears {uses.count} times in the passage.{" "}
          {uses.bars.length > 1
            ? `Editing it affects ${uses.bars.length} bars. Check each chord after the change.`
            : "Editing it changes every repeat in this bar."}
          {uses.bars.length > 1 && uses.bars.length <= 8 && ` ${uses.bars.map((b) => b.label).join(" / ")}`}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {points.length > 1 && (
          <select
            className="h-8 max-w-full rounded-control border border-border bg-surface px-2 text-text"
            aria-label="Note outside the chord"
            value={points.indexOf(point)}
            onChange={(e) => {
              audio.stop();
              choose(Number(e.currentTarget.value));
            }}
          >
            {points.map((p, i) => (
              <option key={p.note.id} value={i}>
                {p.label}
              </option>
            ))}
          </select>
        )}
        <Button size="sm" onClick={play} disabled={!audio.playing && playing}>
          {audio.playing ? "Stop" : point.bars > 1 ? "Hear both bars" : "Hear this bar"}
        </Button>
        {point.note.primary.length > 0 && (
          <Button size="sm" onClick={select}>
            Select {point.name} in Strudel
          </Button>
        )}
      </div>
      <p className="mt-2">
        {point.name} is {/^[aeiou]/.test(point.role) ? "an" : "a"} {point.role}.
        {point.landing && ` It moves to ${point.landing}${point.settles ? ", a chord tone" : ""}.`}{" "}
        {point.question}
      </p>
      <p className="mt-1 text-text-2">
        Try a note from the chord, play again, then undo. Keep the version that suits the phrase.
      </p>
      {audio.error && <p role="alert">{audio.error}</p>}
    </details>
  );
}

export interface PinnedBar {
  locations: ReturnType<typeof barChoices>["bars"];
  before: ReturnType<EditorHandle["recordingSource"]>;
  token: { from: number; to: number };
  from: number;
  bars: number;
  bar: number;
  label: string;
  pickup: boolean;
}

/** Selecting a note to try an alternative keeps the comparison available
 * even if the new pitch is a chord tone and the guide no longer lists it. */
export function BarReplay({
  pin,
  model,
  editor,
  playing,
  mutes,
  done,
}: {
  pin: PinnedBar;
  model: WorkbenchModel;
  editor: EditorHandle;
  playing: boolean;
  mutes: MuteMap;
  done(): void;
}) {
  const audio = usePreview();
  const stopAudio = useRef(audio.stop);
  stopAudio.current = audio.stop;
  const [comparing, setComparing] = useState(false);
  const [selected, choose] = useState(pin.from);
  const places = pin.locations.filter((p) => p.from < model.bars);
  const from = places.some((p) => p.from === selected) ? selected : pin.from;
  const hidden =
    editor.disposed ||
    // Undo followed by an unrelated edit must not bring back a comparison
    // of this note. A redo of the same token is still a valid comparison.
    pin.before.code === model.code ||
    !model.code.startsWith(pin.before.code.slice(0, pin.token.from)) ||
    !model.code.endsWith(pin.before.code.slice(pin.token.to)) ||
    model.code.length < pin.before.code.length - (pin.token.to - pin.token.from) ||
    pin.from >= model.bars ||
    pin.before.lessonCtx.meter !== model.meter.id ||
    pin.pickup !== !!model.pickup;
  useEffect(() => {
    if (hidden) stopAudio.current();
  }, [hidden]);
  if (hidden) return null;
  const bars = Math.min(pin.bars, model.bars - from);
  const items: SequenceItem[] = [pin.before, editor.recordingSource()].map(({ code, ...context }, i) => ({
    id: String(i),
    label: i === 0 ? "Before" : "After",
    bars,
    fromBar: from,
    meter: context.lessonCtx.meter,
    code,
    context,
    mutes,
  }));
  function play() {
    if (audio.playing) return audio.stop();
    if (playing || editor.disposed || editor.getCode() !== model.code) return;
    void audio.toggle({
      id: "after",
      name: "After",
      draft: editor.recordingSource(),
      bars,
      fromBar: from,
      mutes,
    });
  }
  return (
    <div
      data-testid="bar-replay"
      className="my-1 flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-sm"
    >
      <span>
        {places.length > 1 ? "Selected in Strudel" : "Before your edit"} · {pin.label}
      </span>
      {places.length > 1 && (
        <label className="flex items-center gap-2">
          Compare in
          <select
            aria-label="Compare this edit in"
            value={from}
            disabled={comparing || !!audio.playing}
            className="h-8 rounded-control border border-border bg-surface px-2 text-text"
            onChange={(e) => choose(Number(e.target.value))}
          >
            {places.map((p) => (
              <option key={p.from} value={p.from}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <Button size="sm" onClick={play} disabled={!audio.playing && (playing || comparing)}>
        {audio.playing ? "Stop" : bars > 1 ? "Hear both bars" : "Hear this bar"}
      </Button>
      <BackToBack
        items={playing || audio.playing ? [] : items}
        playLabel="Before then after"
        onCurrent={(i) => setComparing(i !== null)}
      />
      <Button size="sm" variant="link" onClick={done}>
        Done comparing
      </Button>
      {audio.error && <p role="alert">{audio.error}</p>}
    </div>
  );
}
