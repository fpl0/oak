import type { KeySpec } from "@oak/content-kit";
import type { EditorHandle } from "@oak/strudel";
import { useState } from "react";
import { formatKey } from "../lib/format.ts";
import { toneName } from "../lib/tone-name.ts";
import { Button } from "../ui/kit/Button.tsx";
import { AskAboutMusic } from "./AskAboutMusic.tsx";
import {
  type bassStarts,
  type ChordChoice,
  chordChoices,
  chordOverBass,
  chordTargets,
} from "./chord-choices.ts";
import type { EditorSlotProps } from "./editor-slots.ts";
import { BackToBack } from "./variation/BackToBack.tsx";
import type { SequenceItem } from "./variation/sequence.ts";

interface Props {
  code: string;
  editor: EditorHandle | null;
  anchors: Record<number, number>;
  bass: ReturnType<typeof bassStarts>;
  study(): void;
  keySpec: KeySpec | null;
  preview: EditorSlotProps["livePreview"];
  apply(code: string): boolean;
  playing: boolean;
}

const selectClass = "h-8 max-w-full rounded-control border border-border bg-surface px-2 text-sm text-text";

/** All the alternatives are private previews until the learner chooses a bar
 * to keep. They use the actual sketch, including its tempo and meter. */
export function TryChords({ code, editor, anchors, bass, study, keySpec, preview, apply, playing }: Props) {
  const [picked, pick] = useState<number | null>(null);
  const [line, chooseLine] = useState("");
  const [choice, choose] = useState({ a: "", b: "" });
  const [lead, leadIn] = useState(false);
  const [sounding, sound] = useState<number | null>(null);
  const [last, remember] = useState<{ code: string; message: string } | null>(null);
  const [problem, warn] = useState(false);
  const source = preview?.();
  if (!source) return null;
  const bars = source.kind === "ready" ? source.bars : 1;
  const bar = Math.min(picked ?? bars, bars);
  const anchor = anchors[bar];
  const { palette, choices, a, b } = chordChoices(keySpec, anchor);
  const targets = chordTargets(code, bars, bar, choices);
  const target = targets.find((t) => t.label === line) ?? targets[0];
  const one = choices.find((c) => c.symbol === choice.a) ?? a;
  const two = choices.find((c) => c.symbol === choice.b) ?? b;
  if (!one || !two || source.kind !== "ready") return null;
  const busy = playing || sounding !== null;
  const low = bass[bar];
  const soundName = (chord: ChordChoice) =>
    low && Math.abs(low.onset - (bar - 1)) < 0.00001 ? chordOverBass(chord, low.midi, palette) : chord.label;
  const { code: _original, ...context } = source.draft;
  const items: SequenceItem[] = [];
  const both = bar > 1 && lead;
  function put(which: ChordChoice) {
    if (!target || !editor || editor.disposed || busy || editor.getCode() !== code) return;
    const updated = target.change(which);
    if (!apply(updated)) {
      warn(true);
      return;
    }
    warn(false);
    remember({
      code: updated,
      message: `Bar ${bar} now has ${which.label}. Undo brings back your previous bar.`,
    });
  }
  const lines = (
    [
      ["a", one],
      ["b", two],
    ] as const
  ).map(([id, chord]) => {
    const name = id.toUpperCase();
    if (target && one !== two && !playing)
      items.push({
        id,
        label: `${name} · ${soundName(chord)}`,
        context,
        code: target.change(chord),
        fromBar: source.fromBar + bar - 1 - Number(both),
        bars: both ? 2 : 1,
        meter: context.lessonCtx.meter,
      });
    return (
      <div key={id} className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <strong>{name}</strong>
          <select
            className={selectClass}
            value={chord.symbol}
            aria-label={`Chord ${name}`}
            disabled={busy}
            onChange={(e) => choose({ a: one.symbol, b: two.symbol, [id]: e.currentTarget.value })}
          >
            {choices.map((c) => (
              <option key={c.symbol} value={c.symbol}>
                {c.label} · {c.pitches.join(" ")}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          onClick={() => put(chord)}
          disabled={busy || !editor || !target || target.change(chord) === code}
        >
          Use {name}
        </Button>
      </div>
    );
  });
  return (
    <section
      className="mt-2 flex flex-col gap-2 rounded-card border border-border bg-surface p-3 text-sm"
      aria-label="Try chords"
      data-testid="try-chords"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-medium">Same music, two chords</h3>
        <select
          aria-label="Bar to harmonise"
          value={bar}
          className={selectClass}
          disabled={busy}
          onChange={(e) => {
            pick(Number(e.currentTarget.value));
            choose({ a: "", b: "" });
          }}
        >
          {Array.from({ length: bars }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              Bar {i + 1}
            </option>
          ))}
        </select>
        {targets.length > 1 && (
          <select
            aria-label="Chord line"
            value={target?.label}
            disabled={busy}
            onChange={(e) => chooseLine(e.currentTarget.value)}
            className={selectClass}
          >
            {targets.map((t) => (
              <option key={t.label} value={t.label}>
                {t.label}
              </option>
            ))}
          </select>
        )}
        {bar > 1 && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={lead}
              disabled={busy}
              onChange={(e) => leadIn(e.currentTarget.checked)}
            />
            Include the previous bar
          </label>
        )}
      </div>
      {target ? (
        <>
          <p className="text-text-2">
            {anchor !== undefined && one.shares && two.shares
              ? `Listen for ${toneName(anchor, keySpec)} in your melody. Its note name is in both chords. ${bar === bars ? "Which ending feels more settled?" : "Which chord makes the note stand out?"}`
              : "Listen to the same bar twice. Which chord makes you want the music to carry on?"}{" "}
            {palette.mode === "minor"
              ? `Choices in ${formatKey(palette)}, including a major V.`
              : `Choices in ${formatKey(palette)}.`}
            {!keySpec && " Choose a key above to change them."}
          </p>
          {low && (
            <p className="text-text-2">
              Your bass stays the same.{" "}
              {Math.abs(low.onset - (bar - 1)) < 0.00001 ? (
                <>
                  With {toneName(low.midi, palette)} underneath, A starts on <strong>{soundName(one)}</strong>{" "}
                  and B on <strong>{soundName(two)}</strong>.
                  {(soundName(one) !== one.label || soundName(two) !== two.label) &&
                    " The note after the slash is the bass."}
                  {low.moving && " Follow it as it moves."}
                </>
              ) : (
                <>Listen for {toneName(low.midi, palette)} coming in after the chord.</>
              )}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {lines}
            <BackToBack
              items={items}
              playLabel="Hear A then B"
              onCurrent={sound}
              resetKey={`${code}\0${bar}\0${keySpec ? `${keySpec.tonic}:${keySpec.mode}` : ""}`}
            />
            <AskAboutMusic kind="chords" />
          </div>
          <p className="text-text-2">
            {playing
              ? "Stop playback to compare. "
              : one === two
                ? "Choose different chords to compare. "
                : ""}
            {target.add
              ? `Use A or B to add one held chord in bar ${bar}. Other bars stay empty on the new line.`
              : `Use A or B to replace bar ${bar} of ${target.label} with one held chord.`}{" "}
            {target.symbols ? "Strudel chooses the pitches." : "In note(), commas play notes together."}
          </p>
          {last?.code === code && (
            <div className="flex flex-wrap items-center gap-2">
              <p role="status">{last.message}</p>
              <Button size="sm" onClick={study} disabled={busy}>
                See chord tones
              </Button>
            </div>
          )}
          {problem && <p role="alert">Couldn’t update the editor. Your code is unchanged.</p>}
        </>
      ) : (
        <p className="text-text-2">
          Use a named melody line and a simple chord pattern for one-bar edits. Try{" "}
          <code>chords: note("&lt;[c3,e3,g3] ~&gt;")</code> for a chord and a bar of space. Keep complex
          patterns in the editor.
        </p>
      )}
    </section>
  );
}
