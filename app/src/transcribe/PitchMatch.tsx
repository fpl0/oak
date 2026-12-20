import type { KeySpec } from "@oak/content-kit";
import type { PlaybackHandle } from "@oak/strudel";
import { pcOf } from "@oak/theory";
import { Minus, Plus, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getOak } from "../lib/oak.ts";
import { Button } from "../ui/kit/Button.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { glyph, keyName } from "../workbench/key-tools.ts";
import {
  canonicalTonic,
  type HomeMode,
  homeChord,
  shiftedDraft,
  toneName,
  tonicPitchClass,
  writtenPitches,
} from "./pitch.ts";
import type { TranscribeTransport, TransportState } from "./transport.ts";

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const tones = Array.from({ length: 61 }, (_, i) => i + 36);

/** A tuning note can sound over a loop without taking over its clock.
 * The pitch slider changes only the hidden draft player. Applying the
 * movement is a separate, ordinary edit that never touches the recording. */
export function PitchMatch({
  transport,
  state,
  currentKey,
  code,
  read,
  write,
  setKey,
  busy,
  gridReady,
  onListen,
}: {
  transport: TranscribeTransport;
  state: TransportState;
  currentKey: KeySpec | null;
  code: string;
  read(): string;
  write(code: string): void;
  setKey(key: KeySpec): void;
  busy: boolean;
  gridReady: boolean;
  onListen(): void;
}) {
  const [tone, setTone] = useState(() => (currentKey ? 60 + pcOf(currentKey.tonic) : 69));
  const [open, setOpen] = useState(false);
  const request = useRef(0);
  const toneRequest = useRef(0);
  const chordPlayer = useRef<PlaybackHandle | null>(null);
  const [chordMode, setChordMode] = useState<HomeMode | null>(null);
  const [hearingChord, setHearingChord] = useState(false);
  const stopChord = () => {
    toneRequest.current++;
    chordPlayer.current?.stop();
    chordPlayer.current = null;
    setHearingChord(false);
  };
  const delta = state.draftShift ?? 0;
  const tonic = canonicalTonic(tone, currentKey?.mode ?? "major");
  const triad = chordMode ? homeChord(tone, chordMode) : null;
  const movedKey = triad?.key ?? ({ tonic, mode: currentKey?.mode ?? "major" } as KeySpec);
  const selected =
    currentKey !== null &&
    tonicPitchClass(currentKey.tonic) === tonicPitchClass(movedKey.tonic) &&
    currentKey.mode === movedKey.mode;
  const written = useMemo(() => (open && gridReady ? writtenPitches(code) : []), [code, open, gridReady]);
  const [picked, setPicked] = useState<number | null>(null);
  const from = written.find((note) => note.midi === picked) ?? written[0];
  const preview = (next: number) => {
    setMessage("");
    transport.setDraftShift?.(next);
  };
  const shifted = useMemo(
    () => (delta ? shiftedDraft(code, delta, currentKey) : null),
    [code, delta, currentKey],
  );
  const [last, setLast] = useState<{ before: string; after: string } | null>(null);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState("");
  const shiftedSource = state.semitones !== 0 || !!state.cents;

  useEffect(
    () => () => {
      request.current++;
      toneRequest.current++;
      chordPlayer.current?.stop();
      transport.setDraftShift?.(0);
      transport.setRecordingMix?.(1);
    },
    [transport],
  );

  const reset = () => {
    request.current++;
    stopChord();
    setChordMode(null);
    setStarting(false);
    setMessage("");
    transport.setDraftShift?.(0);
  };
  useEffect(() => {
    if (shiftedSource) {
      stopChord();
      setChordMode(null);
    }
  }, [shiftedSource]);
  const tryChord = async (mode: HomeMode) => {
    stopChord();
    if (hearingChord && chordMode === mode) return;
    const seq = toneRequest.current;
    setChordMode(mode);
    setHearingChord(true);
    try {
      const oak = await getOak();
      if (!(await oak.unlock())) throw Error();
      if (seq !== toneRequest.current) return;
      const player = oak.playEvents(homeChord(tone, mode).plan, { exclusive: false });
      onListen();
      chordPlayer.current = player;
      await player.done;
    } catch {
      if (seq === toneRequest.current) toast.error("Couldn’t play the chord", "Try the tuning note again.");
    } finally {
      if (seq === toneRequest.current) {
        chordPlayer.current = null;
        setHearingChord(false);
      }
    }
  };
  const hear = async (midi: number) => {
    stopChord();
    if (midi !== tone) setChordMode(null);
    const seq = ++toneRequest.current;
    setTone(midi);
    try {
      const oak = await getOak();
      if (seq !== toneRequest.current) return;
      oak.playNote({ s: "triangle", note: midi, dur: 1.15, gain: 0.27 });
      onListen();
    } catch {
      if (seq === toneRequest.current)
        toast.error("Couldn’t play the tuning note", "Try opening the recording again.");
    }
  };
  const playSource = async () => {
    if (state.playing && state.side === "source") {
      transport.pause();
      return;
    }
    const seq = ++request.current;
    setStarting(true);
    try {
      transport.pause();
      transport.setSide("source");
      if (transport.state.loop) transport.seek(transport.state.loop.startS);
      await transport.play();
    } catch {
      if (seq === request.current)
        toast.error("Couldn’t start the recording", "Try playing from the waveform.");
    } finally {
      if (seq === request.current) setStarting(false);
    }
  };
  const compare = async () => {
    if (state.playing && state.side === "both") {
      transport.pause();
      return;
    }
    const seq = ++request.current;
    setStarting(true);
    setMessage("");
    try {
      const draft = read();
      transport.pause();
      await transport.setMineCode(draft);
      if (seq !== request.current || read() !== draft) return;
      const problem = transport.state.mineBlocked;
      if (problem) {
        setMessage(problem);
        return;
      }
      if (transport.state.loop) transport.seek(transport.state.loop.startS);
      transport.setSide("both");
      await transport.play();
      if (seq === request.current && transport.state.draftShift) onListen();
    } catch {
      if (seq === request.current) setMessage("The comparison couldn’t start. Try playing each side first.");
    } finally {
      if (seq === request.current) setStarting(false);
    }
  };
  const apply = (before: string, after: string, undo = false) => {
    if (read() !== before || !after) {
      setMessage("The draft has changed. Check the notes, then try again.");
      return;
    }
    transport.pause();
    reset();
    write(after);
    void transport.setMineCode(after);
    setLast(undo ? null : { before, after });
    setMessage(
      undo
        ? "Pitch edit undone."
        : "Draft moved. Check the project key, then save a version when it sounds right.",
    );
  };
  return (
    <details
      className="rounded-card border border-border bg-surface px-4 py-3 text-sm"
      data-testid="pitch-match"
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        if (!e.currentTarget.open) {
          reset();
          transport.setRecordingMix?.(1);
        }
      }}
    >
      <summary className="cursor-pointer font-medium">Match the recording’s key</summary>
      {open && (
        <div className="mt-3 grid gap-4 @min-[54rem]:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <p>
              Loop the ending. Try a tuning note against the bass, then the melody. The two parts can start on
              different notes. Which note feels settled at the end?
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => void playSource()} disabled={starting || !state.ready}>
                {state.playing && state.side === "source"
                  ? "Pause source"
                  : state.loop
                    ? "Play source loop"
                    : "Play source"}
              </Button>
              <span className="text-text-2">Try a note while it plays.</span>
            </div>
            {shiftedSource ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-text-2">The recording is shifted. Compare at its original pitch first.</p>
                <Button
                  size="sm"
                  onClick={() => {
                    transport.setSemitones(0);
                    transport.setCents(0);
                  }}
                >
                  Restore original pitch
                </Button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    aria-label="Hear a half step lower"
                    disabled={tone <= 36}
                    onClick={() => void hear(tone - 1)}
                  >
                    <Minus className="size-4" aria-hidden />
                  </Button>
                  <select
                    aria-label="Tuning note"
                    className="rounded-control border border-border bg-surface px-2 py-1 font-mono"
                    value={tone}
                    onChange={(e) => void hear(Number(e.target.value))}
                  >
                    {tones.map((midi) => (
                      <option key={midi} value={midi}>
                        {glyph(toneName(midi))}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    aria-label="Hear a half step higher"
                    disabled={tone >= 96}
                    onClick={() => void hear(tone + 1)}
                  >
                    <Plus className="size-4" aria-hidden />
                  </Button>
                  <Button
                    size="sm"
                    icon={<Volume2 className="size-4" aria-hidden />}
                    onClick={() => void hear(tone)}
                  >
                    Hear {glyph(toneName(tone))}
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(["major", "minor"] as const).map((mode) => (
                    <Button
                      key={mode}
                      size="sm"
                      aria-pressed={chordMode === mode}
                      onClick={() => void tryChord(mode)}
                    >
                      {hearingChord && chordMode === mode ? "Stop" : `Hear ${mode}`}
                    </Button>
                  ))}
                  <Button size="sm" disabled={busy || selected} onClick={() => setKey(movedKey)}>
                    {triad ? `Use ${keyName(movedKey)}` : `Use ${glyph(tonic)} as home`}
                  </Button>
                  <span className="text-text-2">
                    {selected ? "Current key" : "Sets the project key to"}{" "}
                    {keyName(selected && currentKey ? currentKey : movedKey)}.
                  </span>
                </div>
                <p className="text-text-2">
                  {triad
                    ? `${triad.names.map(glyph).join(" · ")}. Listen for ${glyph(triad.names[1] ?? "")} in the middle, then for all three notes together. Which chord fits the landing?`
                    : "Try major and minor over the ending. The middle note moves by a half step. A song can end away from home, so check the opening too."}
                </p>
              </>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <p>Right shape, wrong pitch? Try moving just your draft. The recording stays put.</p>
            {!gridReady ? (
              <p className="text-text-2">Set the tempo and mark bar 1 to play both parts in time.</p>
            ) : (
              !shiftedSource && (
                <>
                  {from && (
                    <div className="flex flex-wrap items-center gap-2">
                      Move
                      <select
                        className="rounded-control border border-border bg-surface px-2 py-1 font-mono"
                        aria-label="Written note"
                        value={from.midi}
                        onChange={(e) => setPicked(Number(e.target.value))}
                      >
                        {written.map(({ midi, word }) => (
                          <option key={midi} value={midi}>
                            {word}
                          </option>
                        ))}
                      </select>
                      to
                      <select
                        className="rounded-control border border-border bg-surface px-2 py-1 font-mono"
                        aria-label="Try this note instead"
                        value={delta}
                        onChange={(e) => preview(Number(e.target.value))}
                      >
                        {Array.from({ length: 25 }, (_, i) => i - 12).map((step) => {
                          const note = from.midi + step;
                          return (
                            <option key={step} value={step} disabled={note < 12 || note > 119}>
                              {glyph(toneName(note, currentKey))}
                            </option>
                          );
                        })}
                      </select>
                      <span className="text-text-2">All pitched parts move together.</span>
                    </div>
                  )}
                  <label className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">Draft pitch</span>
                    <input
                      aria-label="Draft pitch"
                      className="max-w-full flex-1 accent-[var(--oak-accent)]"
                      type="range"
                      min={-12}
                      max={12}
                      step={1}
                      value={delta}
                      aria-valuetext={`${signed(delta)} half steps`}
                      onChange={(e) => preview(Number(e.target.value))}
                    />
                    <span className="font-mono tabular-nums">
                      {signed(delta)} {Math.abs(delta) === 1 ? "half step" : "half steps"}
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="primary" loading={starting} onClick={() => void compare()}>
                      {state.playing && state.side === "both" ? "Pause both" : "Hear both"}
                    </Button>
                    {delta !== 0 && (
                      <Button size="sm" onClick={reset}>
                        Reset preview
                      </Button>
                    )}
                    {shifted && (
                      <Button size="sm" onClick={() => apply(code, shifted)}>
                        Apply to draft
                      </Button>
                    )}
                    {delta === 0 && last && code === last.after && (
                      <Button size="sm" onClick={() => apply(last.after, last.before, true)}>
                        Undo pitch edit
                      </Button>
                    )}
                  </div>
                  <p className="text-text-2">
                    {delta !== 0
                      ? shifted
                        ? "Preview only. Apply moves written notes and scale roots together. Your drums and key setting stay as written."
                        : "Preview only. Edit this pattern by hand. Oak can move simple note names and scale roots together."
                      : "Try matching one note, then listen for a second one that blends. One half step takes you to the next piano key."}
                  </p>
                  {transport.setRecordingMix && state.side === "both" && (
                    <div className="flex flex-col gap-1">
                      <label className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        Recording in Both
                        <input
                          type="range"
                          aria-label="Recording in Both"
                          className="max-w-full flex-1 accent-[var(--oak-accent)]"
                          min={10}
                          max={100}
                          step={5}
                          value={Math.round(100 * (state.recordingMix ?? 1))}
                          aria-valuetext={`${Math.round(100 * (state.recordingMix ?? 1))}%`}
                          onChange={(e) => transport.setRecordingMix?.(Number(e.target.value) / 100)}
                        />
                        <span className="font-mono tabular-nums">
                          {Math.round(100 * (state.recordingMix ?? 1))}%
                        </span>
                      </label>
                      <p className="text-text-2">
                        Matching tones can get quieter together. Lower the recording to hear your line.
                        Closing this panel restores the level.
                      </p>
                    </div>
                  )}
                  {message && <p role="status">{message}</p>}
                </>
              )
            )}
          </div>
        </div>
      )}
    </details>
  );
}
