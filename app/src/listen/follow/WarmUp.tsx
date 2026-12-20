import { Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getOak, onAudioStop } from "../../lib/oak.ts";
import { usePreview } from "../../lib/use-preview.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { PitchSteps, pitchKeys } from "../../ui/PitchSteps.tsx";
import { PitchKeyboard } from "../PitchKeyboard.tsx";
import { playReference } from "../reference-sound.ts";
import {
  drills,
  type Example,
  type Family,
  hearMove,
  high,
  jump,
  jumpClip,
  low,
  pitchGuess,
  token,
} from "./jumps.ts";

const intro: Record<Family, string> = {
  octave:
    "A piano and a bell can play the same pitch. Listen past the change of sound. An octave keeps the letter and changes the number by one.",
  step: "A half step moves to the very next piano key, black or white. E to F and B to C take one half step. C to D takes two.",
  leap: "Trace the gap with a finger. Is the next note close or far? Count the piano keys you pass, including the key you reach.",
  mix: "First decide whether the pitch goes up, down or stays the same. Keep the first sound in mind as you search for the second.",
};
const voices = { piano: "piano", vibes: "vibraphone", cleangtr: "guitar" };

export function WarmUp({ startOpen = false }: { startOpen?: boolean }) {
  const [expanded, expand] = useState(startOpen);
  const [family, choose] = useState<Family>("octave");
  const [index, next] = useState(0);
  const [moving, move] = useState(false);
  const [entry, write] = useState("");
  const [heard, listen] = useState(false);
  const [sampled, tryNote] = useState<number | null>(null);
  const [checks, count] = useState(0);
  const [checked, save] = useState<number | null>(null);
  const [helped, mark] = useState(false);
  const [keys, usedKeys] = useState(false);
  const [keyError, alert] = useState("");
  const keyJob = useRef(0);
  useEffect(
    () => () => {
      keyJob.current++;
    },
    [],
  );
  const resetKey = () => {
    keyJob.current++;
    alert("");
  };
  const drawer = useRef<HTMLDetailsElement>(null);
  const title = useRef<HTMLElement>(null);
  const aid = useRef<Example | null>(null);
  const target = jump(family, index, moving);
  const ok = checked === target.to;
  const audio = usePreview(
    (id) => {
      if (id === "jump" || id === "start") listen(true);
      if (id.startsWith("mine-") || id.startsWith("compare-")) tryNote(Number(id.split("-")[1]));
    },
    (position) => {
      if (
        !ok &&
        position >= 1 / 3 &&
        (aid.current === "piano" || aid.current === "compare" || (moving && aid.current === "jump"))
      )
        mark(true);
    },
  );
  const { midi, issue } = pitchGuess(entry);
  const miss = checked !== null && !ok;
  function fresh(which: Family, n: number, repeat: boolean) {
    resetKey();
    usedKeys(false);
    audio.stop();
    audio.clearError();
    choose(which);
    next(n);
    move(repeat);
    write("");
    listen(false);
    tryNote(null);
    count(0);
    save(null);
    mark(false);
  }
  function edit(text: string) {
    resetKey();
    audio.stop();
    audio.clearError();
    write(text);
    tryNote(null);
    save(null);
  }
  async function tryKey(n: number) {
    edit(token(n));
    usedKeys(true);
    const id = keyJob.current;
    const unsubscribe = onAudioStop(new AbortController(), () => {
      if (id === keyJob.current) resetKey();
    });
    try {
      await playReference(await getOak(), n, "piano", () => id === keyJob.current);
    } catch {
      if (keyJob.current === id) alert("This key didn’t sound. Try playing the pair.");
    } finally {
      unsubscribe();
    }
  }
  function play(example: Example, n = midi) {
    resetKey();
    aid.current = example;
    const id = example === "mine" || example === "compare" ? `${example}-${n}` : example;
    void audio.toggle({ id, name: "Two-note warm-up", ...jumpClip(target, example, n) });
  }
  function button(id: Example, label: string, disabled = false) {
    const active = audio.playing?.split("-")[0] === id;
    return (
      <Button
        size="sm"
        disabled={disabled && !active}
        icon={active ? <Square size={14} aria-hidden /> : <Play size={14} aria-hidden />}
        onClick={() => play(id)}
      >
        {active ? "Stop" : label}
      </Button>
    );
  }
  const nudge = (by: number) => {
    const pitch = (midi ?? target.from) + by;
    if (pitch < low || pitch > high) return;
    edit(token(pitch));
    play("mine", pitch);
  };
  const ready = heard && midi !== undefined && sampled === midi && !audio.playing && checked === null;
  const anchor = token(target.from);
  const current = audio.playing?.split("-")[0];
  return (
    <details
      open={expanded}
      ref={drawer}
      className="rounded-control border border-border px-3 py-2"
      onToggle={(e) => {
        expand(e.currentTarget.open);
        if (!e.currentTarget.open) {
          resetKey();
          audio.stop();
        }
      }}
    >
      <summary className="cursor-pointer font-medium" ref={title}>
        Warm up with two notes
      </summary>
      <div className="mt-2 space-y-3">
        <label className="flex flex-wrap items-center gap-2">
          Practise
          <select
            className="h-8 max-w-full rounded-control border border-control-border bg-control px-2 text-sm text-text"
            value={family}
            onChange={(e) => fresh(e.currentTarget.value as Family, 0, false)}
          >
            {Object.entries(drills).map(([v, d]) => (
              <option key={v} value={v}>
                {d.title}
              </option>
            ))}
          </select>
        </label>
        <p className="text-text-2">
          {moving
            ? `Start on ${anchor} this time. Keep the same direction and distance. Try to play the pair before hearing it.`
            : intro[family]}
        </p>
        <p>
          {moving
            ? "Hear the new start."
            : `The piano starts on ${anchor}. Find the note that follows on ${voices[target.sound]}.`}
        </p>
        <div className="flex flex-wrap gap-2">
          {moving && button("start", `Hear ${anchor}`)}
          {button(
            "jump",
            moving ? (ok ? "Hear it on the new instrument" : "Hear the new pair") : "Hear two notes",
          )}
          {(checks > 0 || ok) && button("piano", "Both on piano")}
        </div>
        {heard && (
          <>
            <label className="flex flex-wrap items-center gap-2">
              <span>Second pitch</span>
              <span className="inline-flex items-center gap-1 font-mono">
                note("{anchor}
                <input
                  aria-label="Second pitch"
                  maxLength={5}
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={entry}
                  placeholder="…"
                  className="h-8 w-16 rounded-control border border-control-border bg-control px-1 text-center text-text"
                  onChange={(e) => edit(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && midi !== undefined) {
                      e.preventDefault();
                      play("mine");
                    }
                  }}
                />
                ~")
              </span>
            </label>
            {!entry && (
              <p className="text-text-2">
                Write a letter and an octave number, like g4. The ~ gives you a beat to listen.
              </p>
            )}
            {entry && issue && <p role="status">{issue}</p>}
            <details
              className="space-y-2"
              onToggle={(e) => {
                if (e.currentTarget.open && !ok) usedKeys(true);
              }}
            >
              <summary className="cursor-pointer text-link">Count on the piano</summary>
              <p className="text-sm text-text-2">
                Start at the dot on {anchor}. Each key counts as one half step, including black keys. Choose a
                key to try it in your pair.
              </p>
              <PitchKeyboard
                label="Piano for this jump"
                initial={12}
                low={target.from - 12}
                span={24}
                anchor={target.from}
                anchorLabel="Starting pitch"
                selectedNote={midi ?? null}
                name={token}
                play={tryKey}
              />
              {midi !== undefined && (
                <p role="status">
                  {anchor} → {token(midi)} ·{" "}
                  {midi === target.from
                    ? "Same pitch"
                    : `${midi > target.from ? "Up" : "Down"} ${Math.abs(midi - target.from)} half step${Math.abs(midi - target.from) === 1 ? "" : "s"}`}
                </p>
              )}
              {keyError && <p role="alert">{keyError}</p>}
            </details>
            <div className="flex flex-wrap items-center gap-2">
              {button("mine", "Play my pair", midi === undefined)}
              {button("compare", "Theirs then mine", midi === undefined)}
              <Button
                size="sm"
                variant="primary"
                disabled={!ready}
                onClick={() => {
                  if (!ready || midi === undefined) return;
                  save(midi);
                  count(checks + 1);
                }}
              >
                Check note
              </Button>
            </div>
            {current === "compare" && !audio.loading && (
              <p>{audio.bar === 0 ? "Listen to the example" : "Now your pair"}</p>
            )}
            {miss && <p role="status">{hearMove(target, checked)}</p>}
            {checks > 0 && !ok && (
              <fieldset className="flex flex-wrap items-center gap-2" onKeyDown={pitchKeys(nudge)}>
                <legend className="mb-1">Try another key. Each step plays your pair.</legend>
                <PitchSteps min={low} max={high} midi={midi ?? target.from} nudge={nudge}>
                  <span className="font-mono">{token(midi ?? target.from)}</span>
                </PitchSteps>
              </fieldset>
            )}
            {ok && (
              <p role="status" className="text-text">
                <strong>
                  {anchor} → {token(target.to)} · {target.name}.
                </strong>{" "}
                {checks === 1 ? "Matched on the first check." : `Matched after ${checks} checks.`}{" "}
                {helped
                  ? "You used a listening comparison."
                  : moving
                    ? "You carried the jump to a new pitch before hearing the answer."
                    : ""}
                {keys && " You used the keyboard."}
              </p>
            )}
          </>
        )}
        {audio.error && <p role="alert">{audio.error}</p>}
        <div className="flex flex-wrap gap-2">
          {ok && !moving && (
            <Button size="sm" onClick={() => fresh(family, index, true)}>
              Move to a new starting note
            </Button>
          )}
          <Button size="sm" variant="link" onClick={() => fresh(family, index + 1, false)}>
            Try another pair
          </Button>
          <Button
            size="sm"
            variant="link"
            onClick={() => {
              if (drawer.current) drawer.current.open = false;
              title.current?.focus();
            }}
          >
            Back to three notes
          </Button>
        </div>
      </div>
    </details>
  );
}
