import type { TranscriptionDetail } from "@oak/api";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card } from "../ui/kit/basics.tsx";
import {
  type ColourBar,
  type ColourChoice,
  type ColourClip,
  colourBars,
  colourClip,
  colourRound,
  colourStages,
  drawColourChoices,
} from "./chord-colour.ts";
import type { SongGiven } from "./song.ts";

export function ChordColour({ project, given }: { project: TranscriptionDetail; given: SongGiven }) {
  const { study, stimulus } = project;
  const bars = useMemo(
    () => (study && stimulus ? colourBars(study, stimulus.events, given) : []),
    [study, stimulus, given],
  );
  if (!bars.length) return null;
  return (
    <ColourPractice key={`${project.id}.${bars.map((b) => b.bar).join("-")}`} bars={bars} given={given} />
  );
}

function ColourPractice({ bars, given }: { bars: ColourBar[]; given: SongGiven }) {
  const [round, setRound] = useState<ReturnType<typeof colourRound>>(null);
  const [heard, setHeard] = useState(false);
  const [hint, setHint] = useState<"thirds" | "lift" | "band" | null>(null);
  const [retry, setRetry] = useState(false);
  const [choice, choose] = useState<ColourChoice | null>(null);
  const play = useRef<HTMLButtonElement>(null);
  const audio = usePreview((id) => {
    if (id === "all") setHeard(true);
  });
  useEffect(() => {
    if (
      (audio.playing === "thirds" || audio.playing === "lift" || audio.playing === "band") &&
      !audio.loading &&
      !choice
    )
      setHint(audio.playing);
  }, [audio.playing, audio.loading, choice]);
  const switchRound = (next: boolean, repeat = false) => {
    audio.stop();
    audio.clearError();
    choose(null);
    setHeard(false);
    setHint(null);
    setRetry(repeat);
    setRound(
      repeat && round ? drawColourChoices(round) : next ? colourRound(bars, round ?? undefined) : null,
    );
    if (next && round) play.current?.focus();
  };
  const button = (id: ColourClip, label: string) => {
    const active = audio.playing === id;
    return (
      <Button
        ref={id === "all" ? play : null}
        key={id}
        size="sm"
        variant={active || (id === "all" && !heard) ? "primary" : "secondary"}
        aria-pressed={active}
        onClick={() => {
          if (!round) return;
          if (active) {
            audio.stop();
            return;
          }
          void audio.toggle({
            id,
            name: "Same bass, different chord",
            bpm: given.bpm,
            meter: given.meter,
            key: given.key,
            // These are the same generated ref_ tracks the Workbench plays.
            lint: {
              profile: "studio",
              unlocked: new Set(),
              allowPreview: true,
              meter: given.meter,
              key: given.key,
            },
            ...colourClip(round, id),
          });
        }}
      >
        {active ? "Stop" : label}
      </Button>
    );
  };
  const stage =
    audio.playing === "all" ||
    audio.playing === "thirds" ||
    audio.playing === "lift" ||
    audio.playing === "band"
      ? colourStages[audio.bar]
      : audio.playing;
  const matched = choice && round?.answer === choice;
  const original = round?.target.original;
  const alternate = round?.target.alternate;
  return (
    <Card className="p-4 text-sm" data-testid="chord-colour">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="font-semibold">Same bass, different chord</h3>
        <Button size="sm" variant="link" aria-expanded={!!round} onClick={() => switchRound(!round)}>
          {round ? "Close practice" : "Try by ear"}
        </Button>
      </div>
      {round && original && alternate ? (
        <div className="mt-2 space-y-2">
          <p>
            {retry
              ? "Same bar, full chords. Listen for that third inside the piano sound. The choices may change places."
              : "Listen to one bar of bass and chords from your checked chart. Then hear two held piano chords over the same bass note. Only the third moves by a half step."}
          </p>
          <div className="flex flex-wrap gap-2">
            {button("all", "Play source, A, B")}
            {heard && colourStages.map((id) => button(id, id === "Source" ? "Hear source" : `Hear ${id}`))}
          </div>
          <p role="status" className="text-text-2">
            {audio.loading
              ? "Getting the sound ready…"
              : stage
                ? `${audio.playing === "thirds" ? "Third alone" : audio.playing === "lift" ? "Third brought forward" : audio.playing === "band" ? "In the band" : "Playing"} · ${stage}`
                : choice
                  ? "Play the three sounds again and follow the moving note."
                  : heard
                    ? "Which piano chord matches the source?"
                    : "Hear all three to choose. Your chart and result stay as they are."}
          </p>
          {audio.error && (
            <p role="alert" className="text-issue">
              {audio.error}
            </p>
          )}
          {heard && !choice && (
            <fieldset aria-label="Which piano chord matches the source?" className="flex flex-wrap gap-2">
              {(["A", "B"] as const).map((letter) => (
                <Button
                  size="sm"
                  key={letter}
                  onClick={() => {
                    audio.stop();
                    choose(letter);
                  }}
                >
                  Choose {letter}
                </Button>
              ))}
            </fieldset>
          )}
          {choice && (
            <div role="status" className="space-y-1">
              <p className="font-medium">
                {matched ? "You matched it." : `You chose ${choice}.`} Choice {round.answer} matches bar{" "}
                {round.target.bar} · {original.name}.
              </p>
              <p>
                Over {round.target.root}, {original.third} gives the chord a{" "}
                {original.high ? "major" : "minor"} third. Choice {round.answer === "A" ? "B" : "A"}{" "}
                {original.high ? "lowers" : "raises"} {original.third} to {alternate.third}, making{" "}
                {alternate.name}.
              </p>
              <p className="text-text-2">
                {hint === "lift"
                  ? "You used the higher note over the chord."
                  : hint === "band"
                    ? "You heard both choices in the original instruments."
                    : hint === "thirds"
                      ? "You used the isolated note."
                      : retry
                        ? "You heard the full chords again."
                        : "You tried it in the chord."}{" "}
                Trace that note with your hand, then listen for it back in the band.
              </p>
            </div>
          )}
          {heard && (
            <div className="flex flex-wrap items-center gap-2">
              {button("band", "Hear source, A and B in the band")}
              {button("thirds", "Hear just the thirds")}
              {(choice || hint) && button("lift", "Bring out the third")}
              {(choice || hint) && (
                <Button size="sm" onClick={() => switchRound(true, true)}>
                  Retry full chords
                </Button>
              )}
              {choice && (
                <Button size="sm" variant="primary" onClick={() => switchRound(true)}>
                  Try another bar
                </Button>
              )}
              <p className="text-xs text-text-2">
                {choice || hint
                  ? "Bring out the third adds the higher note over each chord, then lets it drop away."
                  : "Hear each third an octave higher in the same order."}{" "}
                In the band, A and B keep the source’s rhythm and instruments. Your chart and score stay
                unchanged.
              </p>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-1 text-text-2">
          Can you hear a one-note change over the same bass? Optional practice on a checked bar.
        </p>
      )}
    </Card>
  );
}
