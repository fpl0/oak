import type { KeySpec } from "@oak/content-kit";
import type { PlaybackHandle } from "@oak/strudel";
import { formatScaleName, keyDisplay, stepToMidi, tonicDisplay } from "@oak/theory";
import { useEffect, useMemo, useRef, useState } from "react";
import { getOak, onAudioStop } from "../lib/oak.ts";
import { toneName } from "../lib/tone-name.ts";
import { Button } from "../ui/kit/Button.tsx";
import { SegmentedControl } from "../ui/kit/Controls.tsx";
import { PitchKeyboard } from "./PitchKeyboard.tsx";
import { compareKeys, partOctave, referenceScale, referenceStep } from "./reference-scale.ts";
import { keySounds, partSound, playReference } from "./reference-sound.ts";

/** A small piano alongside the transcription. No target, suggested pitch,
 * grading data or editor access. The learner can play with the recording. */
export function ReferenceKeys({
  starter,
  draft,
  keySpec,
  onPlayed,
}: {
  starter: string;
  draft: string;
  keySpec: KeySpec;
  onPlayed?: () => void;
}) {
  const home = partOctave(starter);
  const { tonic, mode } = keySpec;
  const reference = useMemo(() => referenceScale(draft, { tonic, mode }, home), [draft, tonic, mode, home]);
  const scale = reference?.scale;
  const instrument = useMemo(() => partSound(starter), [starter]);
  const [match, setMatch] = useState(false);
  const sound = match && instrument ? instrument : "piano";
  const [octave, setOctave] = useState(home);
  const [last, setLast] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [candidate, setCandidate] = useState<number | null>(null);
  const keyboard = useRef<HTMLFieldSetElement>(null);
  const pair = useRef<PlaybackHandle | null>(null);
  const [notice, setNotice] = useState("");
  const pending = useRef(0);
  const stop = () => {
    pending.current++;
    pair.current?.stop();
    pair.current = null;
  };
  const changeAnchor = (note: number | null) => {
    stop();
    setAnchor(note);
    setCandidate(null);
    const key = note ?? last;
    const preferred =
      key !== null && keyboard.current?.querySelector<HTMLButtonElement>(`[data-key="${key}"]`);
    (preferred || keyboard.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]'))?.focus();
  };
  const latest = useRef(onPlayed);
  latest.current = onPlayed;
  useEffect(
    () => () => {
      pending.current++;
      pair.current?.stop();
    },
    [],
  );
  if (!starter.includes("note(") && !starter.includes(".scale(")) return null;
  const low = (octave + 1) * 12;
  const name = (midi: number) => toneName(midi, scale ?? keySpec).toLowerCase();
  const root = scale ? tonicDisplay(scale.tonic) + (scale.octave ?? 3) : null;
  const zero = scale ? stepToMidi(0, scale) : null;
  const scaleLabel = scale ? keyDisplay(scale).replace(" ", `${scale.octave ?? 3} `) : null;
  const token = last !== null && scale ? referenceStep(last, scale) : null;
  const accidental = token?.match(/[#b]$/)?.[0];
  const keyLabel = (midi: number) => (scale ? `${name(midi)} (${referenceStep(midi, scale)})` : name(midi));
  const play = async (midi: number, single = false) => {
    stop();
    const seq = pending.current;
    const unsubscribe = onAudioStop(new AbortController(), () => {
      if (seq === pending.current) stop();
    });
    setNotice("");
    try {
      const oak = await getOak();
      const together = anchor !== null && !single;
      const played = await playReference(
        oak,
        midi,
        sound,
        () => seq === pending.current,
        together
          ? {
              from: anchor,
              play(plan) {
                pair.current = oak.playEvents(plan, { exclusive: false });
              },
            }
          : undefined,
      );
      if (!played || seq !== pending.current) return;
      if (played !== sound) {
        setMatch(false);
        setNotice(`${keySounds[sound]} couldn’t load. The piano played the same note.`);
      }
      setLast(midi);
      if (together) setCandidate(midi);
      latest.current?.();
    } catch {
      if (seq === pending.current) setNotice("The key didn’t sound. Check your audio and try again.");
    } finally {
      unsubscribe();
    }
  };
  const shift = (by: number) => {
    stop();
    setOctave((o) => o + by);
  };
  return (
    <details
      className="text-sm"
      onToggle={(e) => {
        if (!e.currentTarget.open) stop();
      }}
    >
      <summary className="w-fit cursor-pointer font-medium text-accent">Try the keys</summary>
      <div className="mt-2 flex flex-col gap-2">
        <p className="text-text-2">
          Play a key and listen for a match.{" "}
          {reference?.source === "draft" ? (
            <>
              Type the step inside <code>n("…")</code>.
            </>
          ) : reference ? (
            <>
              Type the name inside <code>note("…")</code>.
            </>
          ) : (
            <>
              A key can have different steps in different scales. Use one fixed scale on a single part to see{" "}
              <code>n</code> steps.
            </>
          )}{" "}
          {root && (
            <span className="whitespace-nowrap">
              {zero !== null && zero >= low && zero <= low + 12 && (
                <span
                  aria-hidden
                  className="mr-1 inline-block size-1.5 rounded-full bg-accent align-middle"
                />
              )}
              Step 0 is {root}.
            </span>
          )}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-1">
          <Button size="sm" disabled={octave === 1} onClick={() => shift(-1)}>
            Lower octave
          </Button>
          <span>
            {name(low)} – {name(low + 12)}
          </span>
          <Button size="sm" disabled={octave === 6} onClick={() => shift(1)}>
            Higher octave
          </Button>
        </div>
        <PitchKeyboard
          keyboard={keyboard}
          label="Reference piano"
          low={low}
          name={name}
          play={play}
          anchor={zero}
          anchorLabel="Home note, step 0"
          selectedNote={last}
        />
        <div className="flex flex-wrap items-center justify-between gap-1">
          {instrument ? (
            <SegmentedControl
              label="Reference sound"
              size="sm"
              value={sound}
              options={[
                { label: "Piano", value: "piano" },
                { label: `${keySounds[instrument]} (part)`, value: instrument },
              ]}
              onChange={(next) => {
                if (sound === next) return;
                stop();
                setNotice("");
                setMatch(next === instrument);
              }}
            />
          ) : (
            <span className="text-text-2">Piano</span>
          )}
          <Button size="sm" disabled={last === null} onClick={() => last !== null && void play(last, true)}>
            Replay {last !== null ? name(last) : "key"}
          </Button>
        </div>
        <div
          role="status"
          aria-atomic="true"
          className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 empty:hidden"
        >
          {last !== null && (
            <>
              <span>
                Last key <strong className="font-mono">{name(last)}</strong>
                {token && scale && (
                  <>
                    {" "}
                    · <strong className="font-mono">{token.replace("-", "−")}</strong> in {scaleLabel}
                  </>
                )}
              </span>
              {reference?.source === "activity" ? (
                <code className="text-xs">note("{name(last)}")</code>
              ) : (
                token &&
                scale && (
                  <code className="break-all text-xs">
                    n("{token}").scale("{formatScaleName(scale, scale.octave ?? 3)}")
                  </code>
                )
              )}
              {accidental && (
                <span className="basis-full text-xs text-text-2">
                  Outside this scale. Each <code>{accidental}</code>{" "}
                  {accidental === "#" ? "raises" : "lowers"} the step by one semitone.
                </span>
              )}
            </>
          )}
        </div>
        {last !== null && (
          <div className="space-y-1">
            <div className="flex flex-wrap gap-1">
              {last !== anchor && (
                <Button size="sm" onClick={() => changeAnchor(last)}>
                  Use {name(last)} as starting note
                </Button>
              )}
              {anchor !== null && candidate !== null && (
                <Button size="sm" onClick={() => void play(candidate)}>
                  Hear pair again
                </Button>
              )}
              {anchor !== null && (
                <Button variant="link" size="sm" onClick={() => changeAnchor(null)}>
                  Clear starting note
                </Button>
              )}
            </div>
            {anchor === null ? (
              <p className="text-xs text-text-2">Keep one note and try different jumps from it.</p>
            ) : (
              <>
                <p className="text-xs text-text-2">
                  Each key plays after {name(anchor)}. Listen for a smaller or wider jump. Replay plays one
                  key alone.
                </p>
                <p aria-live="polite" aria-atomic="true" className="text-text">
                  {candidate !== null && (
                    <>
                      <strong className="font-mono">
                        {keyLabel(anchor)} → {keyLabel(candidate)}
                      </strong>
                      <span className="block text-xs">
                        {compareKeys(anchor, candidate, scale ?? keySpec)}
                      </span>
                    </>
                  )}
                </p>
              </>
            )}
          </div>
        )}
        <p className="text-xs text-text-2">
          Move with ← or → and press Enter to play. Your draft stays as you wrote it.
        </p>
        {notice && <p role="alert">{notice}</p>}
      </div>
    </details>
  );
}
