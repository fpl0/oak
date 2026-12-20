import { useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import { type Audition, type Contrast, guessNotes, type PitchGuess } from "./pitch-pair.ts";

interface Props {
  current: PitchGuess;
  step: string;
  active: Audition | null;
  spelling(n: number): string;
  compare(mode: Contrast, a: PitchGuess): void;
  choose(guess: PitchGuess): void;
  stop(): void;
}

/** One selected moment, two readings. Nothing is analysed, sent or written to
 * the draft. Each step has its own A until the panel closes. */
export function TwoGuesses({ step, current, active, spelling, compare, choose, stop }: Props) {
  // Keep the disclosure open while moving around. A belongs to a
  // particular sound, beat and part, even if you leave and come back.
  const [held, setHeld] = useState(() => new Map<string, PitchGuess>());
  const first = held.get(step) ?? null;
  const setFirst = (guess: PitchGuess | null) =>
    setHeld((previous) => {
      const next = new Map(previous);
      if (guess) next.set(step, guess);
      else next.delete(step);
      return next;
    });
  const describe = (guess: PitchGuess) => guessNotes(guess).map(spelling).join(" + ");
  const a = first ? describe(first) : null;
  const b = describe(current);
  const comparing = active === "overlay" || active === "separate";
  const finish = (guess: PitchGuess) => {
    setFirst(null);
    choose(guess);
  };
  return (
    <details
      className="space-y-2"
      data-testid="two-guesses"
      onToggle={(e) => {
        if (!e.currentTarget.open && comparing) stop();
      }}
    >
      <summary className="w-fit cursor-pointer font-medium text-link">
        Compare two guesses{first ? ` · A is ${a}` : ""}
      </summary>
      {first ? (
        <>
          <p className="text-sm text-text-2">
            A · <strong>{a}</strong> &nbsp; B · <strong>{b}</strong>
          </p>
          {a === b ? (
            <p>
              Use the pitch controls above to try B. Move one note by a half step or an octave. A stays with
              this step if you move away and come back while Find one note is open.
            </p>
          ) : (
            <>
              <p>
                Listen to the same instant twice. With both sounds together, does either guess blur the note
                or make it easier to follow?
              </p>
              <div className="flex flex-wrap gap-2">
                {(["separate", "overlay"] as const).map((mode) => (
                  <Button
                    key={mode}
                    size="sm"
                    aria-pressed={active === mode}
                    onClick={() => (active === mode ? stop() : compare(mode, first))}
                  >
                    {active === mode
                      ? "Stop comparison"
                      : mode === "overlay"
                        ? "A then B over recording"
                        : "Recording, A, recording, B"}
                  </Button>
                ))}
              </div>
              <p className="text-sm text-text-2">
                Name one difference you heard. Try your choice in the whole phrase before you copy it.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => finish(first)}>
                  Use A · {a}
                </Button>
                <Button size="sm" onClick={() => finish(current)}>
                  Use B · {b}
                </Button>
              </div>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              stop();
              setFirst(null);
            }}
          >
            Clear A
          </Button>
        </>
      ) : (
        <>
          <p>
            Unsure of a note? Keep one possibility here and listen to a second over the same recording. Each
            step keeps its own A. Only the notes you can hear count.
          </p>
          <Button
            size="sm"
            onClick={() => {
              stop();
              setFirst(current);
            }}
          >
            Set A · {b}
          </Button>
        </>
      )}
    </details>
  );
}
