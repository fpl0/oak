import { Check, Play, Volume2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Kbd } from "../ui/kit/basics.tsx";
import { type TriadPreviewSetup, triadExamples } from "./triad-preview.ts";
import { useListenSequence } from "./use-listen-sequence.ts";

/** Free practice only. These fixed models have no connection to a drill session. */
export function TriadPreview({
  preview,
  onDone,
}: {
  preview: TriadPreviewSetup;
  onDone(start: boolean): void;
}) {
  // On D each moving pair uses one shared piano sample, including both altered fifths.
  const [models, setModels] = useState(() => triadExamples(preview.initial, "D"));
  const { pair, root } = models;
  const descriptionId = useId();
  const tryButton = useRef<HTMLButtonElement>(null);
  const [clips, setClips] = useState(models.whole);
  const [blind, setBlind] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const { at, phase, playing, stop, playSequence } = useListenSequence(clips);
  const active = playing ? clips[at] : null;
  const play = (next: typeof clips, hidden: string | null = null) => {
    setBlind(hidden);
    setRevealed(false);
    setClips(next);
    void playSequence(next);
  };
  const choose = (contrast: typeof pair, bass: typeof root) => {
    const next = triadExamples(contrast, bass);
    setModels(next);
    play(next.whole);
  };
  const tryOne = () => {
    const take = Math.random() < 0.5 ? models.first.whole : models.second.whole;
    // While hidden, neither the spoken status nor either button identifies the clip.
    play([{ ...take, label: "Which chord did you hear?" }], take.label);
  };
  const replay = () => play(clips, blind);
  const finish = (start: boolean) => {
    stop();
    onDone(start);
  };
  useHotkeys([
    {
      id: "triad-replay",
      keys: "R",
      scope: "global",
      group: "Drills",
      description: "Replay this unscored example",
      run: replay,
    },
  ]);
  const status =
    phase === "error"
      ? "Sound did not play. Check your audio and try again."
      : phase === "stopped"
        ? "Stopped"
        : phase === "done"
          ? blind
            ? revealed
              ? `You heard ${blind}.`
              : "Which chord did you hear?"
            : "Listen again or start the set."
          : (active?.label ?? "Getting ready…");
  const other = root === "C" ? "D" : "C";
  return (
    <Card className="flex w-full flex-col gap-4 p-4 sm:p-6" data-testid="triad-preview">
      <div>
        <p className="text-sm text-text-2">Just listen · Unscored</p>
        <h1 className="text-h2">Compare triads</h1>
        <p className="mt-1 text-text-2">
          Same piano, same root. The highest note repeats the root. Listen for the one note that moves in
          between.
        </p>
      </div>
      {preview.pairs.length > 1 && (
        <fieldset aria-label="Choose a comparison" className="flex flex-wrap gap-2">
          {preview.pairs.map((option) => (
            <Button
              key={option.title}
              aria-pressed={option === pair}
              variant={option === pair ? "primary" : "secondary"}
              icon={option === pair ? <Check aria-hidden className="size-4" /> : undefined}
              onClick={() => choose(option, root)}
            >
              {option.title}
            </Button>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button autoFocus icon={<Play className="size-4" aria-hidden />} onClick={() => play(models.whole)}>
          Play both
        </Button>
        <Button onClick={() => play(models.focus)}>Root and {models.voice} only</Button>
        <Button disabled={!playing} onClick={stop}>
          Stop
        </Button>
      </div>
      <p className="font-medium" role="status" aria-atomic="true">
        {status}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[models.first, models.second].map(({ whole, focus, spelling }, index) => {
          const current = whole === active || focus === active;
          return (
            <div key={whole.label}>
              <Button
                aria-current={current ? "true" : undefined}
                aria-describedby={`${descriptionId}-${index}`}
                icon={
                  current ? (
                    <Volume2 aria-hidden className="size-4" />
                  ) : (
                    <Play aria-hidden className="size-4" />
                  )
                }
                variant={current ? "primary" : "secondary"}
                onClick={() => play([whole])}
              >
                {whole.label}
              </Button>
              <p className="mt-1 text-lg" aria-hidden>
                {[...spelling, root].map((n, i) => (
                  <span
                    key={i}
                    className={pair.voice === i ? "font-bold underline underline-offset-4" : undefined}
                  >
                    {i ? " " : ""}
                    {n}
                  </span>
                ))}
              </p>
              <p className="sr-only" id={`${descriptionId}-${index}`}>
                From low to high.{" "}
                {spelling.map((n) => n.replace("♭", " flat").replace("♯", " sharp")).join(", ")}, {root}. The{" "}
                {models.voice} changes.
              </p>
            </div>
          );
        })}
      </div>
      <p className="text-text-2">{pair.hint}</p>
      {preview.extra.includes(pair) && (
        <p className="text-sm text-text-2">
          Extra comparison from a lesson you’ve finished. Your starting level stays the same.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => choose(pair, other)}>Use {other} as root</Button>
        <Button ref={tryButton} onClick={tryOne}>
          {blind ? "Try another" : "Try one by ear"}
        </Button>
        <Button onClick={replay}>
          Replay <Kbd>R</Kbd>
        </Button>
        {blind && !revealed && (
          <Button
            disabled={phase !== "done"}
            onClick={() => {
              setRevealed(true);
              tryButton.current?.focus();
            }}
          >
            Reveal the chord
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" size="lg" onClick={() => finish(true)}>
          Start the set
        </Button>
        <Button variant="ghost" size="lg" onClick={() => finish(false)}>
          Back to setup
        </Button>
      </div>
    </Card>
  );
}
