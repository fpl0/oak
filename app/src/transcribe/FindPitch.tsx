import type { KeySpec } from "@oak/content-kit";
import { pcOf } from "@oak/theory";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { peekOak } from "../lib/oak.ts";
import { useTutorContext } from "../tutor/context.ts";
import { prepareQuestion } from "../tutor/drafts.ts";
import { Button } from "../ui/kit/Button.tsx";
import { PitchSteps, pitchKeys } from "../ui/PitchSteps.tsx";
import { ChordMatch, type PitchSpan, PitchSpanControls } from "./ChordMatch.tsx";
import { toneName } from "./pitch.ts";
import { type Audition, auditionPitch, NOTE_TONES, type NoteTone } from "./pitch-audition.ts";
import { afterAttack, atPitch, type ChordTry, type PitchGuess, pitchDistance } from "./pitch-pair.ts";
import { pitchPractice } from "./pitch-practice.ts";
import { adjacentBar, chordWindow, type PitchGrid, type PitchWindow, pitchWindow } from "./pitch-window.ts";
import { TwoGuesses } from "./TwoGuesses.tsx";
import type { TranscribeTransport } from "./transport.ts";

const notes = Array.from({ length: 73 }, (_, i) => 24 + i);
interface Props {
  onListen(): void;
  source: PitchGrid;
  currentKey: KeySpec | null;
  transport: TranscribeTransport;
  buffer: AudioBuffer;
}

/** The learner picks both the moment and the pitch. Nothing here tries to
 * identify the recording or write a note into the editor. */
export function FindPitch({ onListen, source, currentKey, transport, buffer }: Props) {
  const { state } = transport;
  const tutorReady = useTutorContext(
    (s) =>
      s.availability === "ready" && s.subject?.thread.subjectKind === "transcription" && s.subject.tutorOpen,
  );
  const [midi, setMidi] = useState(
    () => (state.recordingFocus === "low" ? 36 : 60) + (currentKey ? pcOf(currentKey.tonic) : 0),
  );
  const [span, setSpan] = useState<PitchSpan>({ skipAttack: false });
  const [chord, setChord] = useState<ChordTry | null>(null);
  // Regrouping changes a step's label but keeps its time and the learner's pitch.
  const [reference, setKept] = useState<{ startS: number; midi: number } | null>(null);
  const keptWindow = reference && pitchWindow(source, reference.startS);
  const kept = reference && keptWindow ? { window: keptWindow, midi: reference.midi } : null;
  const grouping = source.grouping?.join("+");
  const [raiseBass, setRaiseBass] = useState(false);
  const [tone, setTone] = useState<NoteTone>("Soft");
  const [at, setAt] = useState<number | null>(null);
  const [active, setActive] = useState<Audition | null>(null);
  const [message, setMessage] = useState("");
  const request = useRef(0);
  const stop = useRef<(() => void) | null>(null);
  const cancel = () => {
    request.current++;
    stop.current?.();
    stop.current = null;
    setActive(null);
  };
  useEffect(
    () => () => {
      request.current++;
      stop.current?.();
    },
    [transport, buffer, state.recordingFocus, state.cents, grouping],
  );
  const position =
    state.beatPreview?.startS ?? (state.playing ? state.time : (state.loop?.startS ?? state.time));
  const here = () => pitchWindow(source, position) ?? pitchWindow(source, source.grid.downbeatS);
  const selected = (at !== null ? pitchWindow(source, at) : null) ?? here();
  if (!selected) return null;
  const step = (direction: number) => pitchWindow(source, selected.startS, direction);
  const previousBar = adjacentBar(source, selected, -1);
  const nextBar = adjacentBar(source, selected, 1);
  const spelling = (n: number) => toneName(n, currentKey).toLowerCase();
  const name = spelling(midi);
  const paired = !chord && kept && kept.window.startS !== selected.startS ? kept : null;
  const low = state.recordingFocus === "low";
  const raised = low && raiseBass;
  const practice = pitchPractice(
    { window: selected, midi },
    currentKey,
    state.recordingFocus ?? "full",
    chord,
    paired,
    raised,
    span,
  );
  const compare = paired ? "pair" : "after";
  const play = async (
    mode: Audition,
    where: PitchWindow | null = selected,
    pitch = midi,
    sound = tone,
    lift = raised,
    voicing = chord,
    currentSpan = span,
    first?: PitchGuess,
  ) => {
    if (!where || pitch < 24 || pitch > 96) return;
    cancel();
    const next = request.current;
    setAt(where.startS);
    setMidi(pitch);
    if (voicing) setChord(atPitch(voicing, pitch));
    setMessage("");
    transport.pause();
    const oak = peekOak();
    try {
      if (!oak || !(await oak.unlock())) throw new Error();
      if (next !== request.current) return;
      setActive(mode);
      const windowFor = (w: PitchWindow) => {
        const extended = chordWindow(source, w, (voicing ?? currentSpan).beats);
        // Chord cues include their own attack trim.
        return !voicing && currentSpan.skipAttack ? afterAttack(extended) : extended;
      };
      onListen();
      stop.current = auditionPitch(oak, buffer, windowFor(where), {
        mode,
        midi: pitch,
        raiseBass: lift,
        tone: sound,
        ...(voicing ? { chord: voicing } : {}),
        ...(first && { first }),
        ...(mode === "pair" && paired ? { kept: { ...paired, window: windowFor(paired.window) } } : {}),
        focus: state.recordingFocus ?? "full",
        cents: state.cents ?? 0,
        onEnd() {
          stop.current = null;
          setActive(null);
        },
      });
    } catch {
      if (next === request.current) {
        setMessage("Couldn’t play that note. Stop any recording and try again.");
        setActive(null);
      }
    }
  };
  const nudge = (delta: number) => void play(compare, selected, midi + delta);
  const keep = () => {
    const following = pitchWindow(source, chordWindow(source, selected, span.beats).endS);
    const next = following ?? step(1) ?? step(-1);
    if (!next) return;
    setKept({ startS: selected.startS, midi });
    void play("alone", next);
  };
  const copy = async (text = name) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(`Copied ${text}. Paste it inside note("…").`);
    } catch {
      setMessage(`Type ${text} inside note("…").`);
    }
  };
  return (
    <section
      className="flex flex-col gap-2 rounded-control border border-border bg-surface p-3"
      aria-label={chord ? "Match a chord" : "Match one pitch"}
      data-testid="find-pitch"
      onKeyDown={pitchKeys(nudge)}
    >
      <p>
        {state.recordingFocus === "low"
          ? "Listen for the low note just after the attack. Try Pure for a rounded bass or Bright if you hear a buzz."
          : chord
            ? "Listen for one voice inside the chord."
            : "Hear one step of the count. Remember the note you’re following."}{" "}
        Choose a pitch to hear the recording followed by your {chord ? "chord" : "note"}. If it’s close, move
        up or down one half step.
        {!chord && " If the whole tune sounds high or low, try Match the recording’s key below."}
      </p>
      {low && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            aria-pressed={raised}
            variant={raised ? "primary" : "secondary"}
            onClick={() => {
              setRaiseBass(!raised);
              void play(compare, selected, midi, tone, !raised);
            }}
          >
            Hear both an octave higher
          </Button>
          <span className="text-sm text-text-2" role="status">
            {raised
              ? chord
                ? "You hear the recording and all your notes an octave higher. Copy keeps the written pitches."
                : `Each recording step plays twice at double speed. You hear ${spelling(midi + 12)}. Keep and copy still use ${name}.`
              : "Try this if the bass is hard to hear. Your written pitch stays the same."}
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {(previousBar || nextBar) && (
          <Button size="sm" disabled={!previousBar} onClick={() => void play("alone", previousBar)}>
            Previous bar
          </Button>
        )}
        <Button
          size="sm"
          disabled={!step(-1)}
          onClick={() => void play("alone", step(-1))}
          aria-label="Previous step of the count"
        >
          <ArrowLeft size={14} aria-hidden /> Earlier
        </Button>
        <span className="font-medium tabular-nums text-text" aria-live="polite">
          {selected.label}
        </span>
        <Button
          size="sm"
          disabled={!step(1)}
          onClick={() => void play("alone", step(1))}
          aria-label="Next step of the count"
        >
          Later <ArrowRight size={14} aria-hidden />
        </Button>
        {(previousBar || nextBar) && (
          <Button size="sm" disabled={!nextBar} onClick={() => void play("alone", nextBar)}>
            Next bar
          </Button>
        )}
        <Button
          size="sm"
          onClick={() => void play("alone")}
          aria-pressed={active === "alone"}
          variant={active === "alone" ? "primary" : "secondary"}
        >
          {(chord ?? span).beats ? "Hear this span" : "Hear this step"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void play("alone", here())}>
          From {state.loop && !state.playing ? "loop start" : "playhead"}
        </Button>
        {!chord && (
          <PitchSpanControls
            span={span}
            change={(next) => {
              setSpan(next);
              void play(compare, selected, midi, tone, raised, null, next);
            }}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PitchSteps midi={midi} min={24} max={96} nudge={nudge}>
          <select
            aria-label="Try this pitch"
            className="rounded-control border border-border bg-control px-2 py-1 text-text"
            value={midi}
            onChange={(e) => void play(compare, selected, Number(e.target.value))}
          >
            {notes.map((n) => (
              <option key={n} value={n}>
                {toneName(n, currentKey)}
              </option>
            ))}
          </select>
        </PitchSteps>
        <label className="flex items-center gap-1">
          Tone
          <select
            value={tone}
            className="rounded-control border border-border bg-control px-2 py-1 text-text"
            onChange={(e) => {
              const next = e.target.value as NoteTone;
              setTone(next);
              void play(compare, selected, midi, next);
            }}
          >
            {NOTE_TONES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          aria-pressed={active === "after"}
          variant={active === "after" ? "primary" : "secondary"}
          onClick={() => void play("after")}
        >
          Recording then {chord ? "my notes" : name}
        </Button>
        <Button
          size="sm"
          aria-pressed={active === "together"}
          variant={active === "together" ? "primary" : "secondary"}
          onClick={() => void play("together")}
        >
          Together
        </Button>
        {!chord && (
          <Button size="sm" variant="ghost" onClick={() => void copy()}>
            Copy {name}
          </Button>
        )}
        {active && (
          <Button size="sm" onClick={cancel}>
            Stop
          </Button>
        )}
      </div>
      {chord ? (
        <ChordMatch
          chord={chord}
          pitch={midi}
          spelling={spelling}
          change={(next, pitch = midi) => void play("after", selected, pitch, tone, raised, next)}
          compare={() => void play("chord")}
          playing={active === "chord"}
          copy={(text) => void copy(text)}
          close={() => {
            cancel();
            setMessage("");
            setChord(null);
          }}
        />
      ) : (
        <div className="flex flex-col gap-2 border-t border-border pt-2">
          {kept && (
            <p aria-live="polite">
              Kept <code>{spelling(kept.midi)}</code> at {kept.window.label}.{" "}
              {paired ? (
                <>Your pair is {pitchDistance(kept.midi, midi)}. Does the recording make the same move?</>
              ) : (
                "Choose another step of the count."
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {kept && (
              <Button
                size="sm"
                aria-pressed={active === "pair"}
                variant={active === "pair" ? "primary" : "secondary"}
                disabled={!paired}
                onClick={() => void play("pair")}
              >
                Compare the pair
              </Button>
            )}
            <Button
              size="sm"
              onClick={keep}
              disabled={(!step(-1) && !step(1)) || (!!kept && !paired && kept.midi === midi)}
            >
              {kept ? `Keep ${name} instead` : "Keep this note"}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                cancel();
                setMessage("");
                setAt(selected.startS);
                setChord({ held: [midi], muted: [], ...span });
              }}
            >
              Build a chord
            </Button>
            {kept && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  cancel();
                  setKept(null);
                }}
              >
                Clear reference
              </Button>
            )}
          </div>
          <p className="text-sm text-text-2">
            {kept
              ? "Choose a pitch to hear both recorded steps followed by your two notes. Skip over rests with Earlier or Later."
              : "Found one note? Keep it while you work out the next. Try a tone like the instrument you hear."}
          </p>
        </div>
      )}
      <TwoGuesses
        step={`${state.recordingFocus}:${selected.startS}:${!!chord}`}
        current={{ midi, chord }}
        active={active}
        stop={cancel}
        spelling={spelling}
        compare={(mode, a) => void play(mode, selected, midi, tone, raised, chord, span, a)}
        choose={(guess) => {
          const proposal =
            guess.chord && chord ? { ...chord, held: guess.chord.held, muted: guess.chord.muted } : null;
          void play("together", selected, guess.midi, tone, raised, proposal);
        }}
      />
      <p className="text-sm text-text-3">
        On a button here, use ↑ or ↓ for a half step. Hold Shift to move an octave.{" "}
        {raised ? "Both sounds are an octave higher" : "Original speed and key"}
        {state.cents ? " with your fine tuning" : ""}. Your loop and Strudel stay as you left them.
      </p>
      <details className="space-y-1">
        <summary className="w-fit cursor-pointer font-medium text-link">How can I check this by ear?</summary>
        <p>{practice.tryIt}</p>
        {tutorReady && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                cancel();
                prepareQuestion(practice.question);
              }}
            >
              Draft a tutor question
            </Button>
            <span className="text-xs">
              Review the notes, count and listening settings before sending. Your recording stays on this
              device.
            </span>
          </div>
        )}
      </details>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
