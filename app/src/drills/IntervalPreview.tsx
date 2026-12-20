import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Kbd } from "../ui/kit/basics.tsx";
import {
  type IntervalPreviewSetup,
  intervalChallenge,
  intervalContrasts,
  intervalModels,
} from "./interval-preview.ts";
import { useListenSequence } from "./use-listen-sequence.ts";

type Pair = ReturnType<typeof intervalChallenge>;
const examples: Record<string, string> = { i3: "3rd", i5: "5th", i8: "Octave" };
const opening = (item: Pair, split: boolean) => [item.home, item.pair, ...(split ? item.voices : [])];

export function IntervalPreview({
  preview,
  onDone,
}: {
  preview: IntervalPreviewSetup;
  onDone(start: boolean): void;
}) {
  const { together } = preview;
  const [pairs] = useState(() => intervalModels(preview));
  const [contrasts] = useState(() => intervalContrasts(preview));
  const [contrast, setContrast] = useState<(typeof contrasts)[number] | null>(null);
  const first = pairs[0];
  const [item, setItem] = useState(() => first ?? intervalChallenge(preview, 0));
  const [mode, setMode] = useState<"guided" | "blind" | "revealed">("guided");
  const [heard, setHeard] = useState(false);
  const [clips, setClips] = useState(() => opening(item, together));
  const { at, phase, playing, stop, playSequence } = useListenSequence(clips);
  useEffect(() => {
    if (phase === "done" && clips.includes(item.pair)) setHeard(true);
  }, [phase, clips, item]);
  const play = (next: typeof clips) => {
    setClips(next);
    void playSequence(next);
  };
  const choose = (next: Pair, guided: boolean) => {
    setContrast(null);
    setMode(guided ? "guided" : "blind");
    setHeard(false);
    setItem(next);
    play(opening(next, guided && together));
  };
  const recent = useRef<string[]>([]);
  const fresh = () => {
    const next = intervalChallenge(
      preview,
      Math.floor(Math.random() * 0x7fffffff),
      mode === "guided" ? undefined : item.category,
      recent.current,
    );
    recent.current = [...recent.current.slice(-4), next.answer];
    choose(next, false);
  };
  const again = () => play(contrast?.pairs ?? opening(item, false));
  const finish = (start: boolean) => {
    stop();
    onDone(start);
  };
  useHotkeys([
    {
      id: "interval-preview-replay",
      keys: "R",
      scope: "global",
      group: "Drills",
      description: contrast ? "Replay both intervals" : "Replay home and the two notes",
      run: again,
    },
  ]);
  const status =
    phase === "error"
      ? "Sound did not play. Check your audio and try again."
      : phase === "stopped"
        ? "Stopped"
        : phase === "done"
          ? mode === "blind"
            ? heard
              ? "Say both degrees before you check."
              : "Play home and the pair before you check."
            : contrast
              ? "Replay both or compare the endings."
              : "Listen again or compare the notes."
          : (clips[at]?.label ?? "Getting ready…");
  return (
    <Card className="flex flex-col gap-4 p-6" data-testid="interval-preview">
      <div>
        <p className="text-sm text-text-2">
          Unscored · Level {preview.level} · {preview.direction}
        </p>
        <h1 className="text-h2 text-balance">Separate the notes in C major</h1>
        <p className="mt-2 max-w-[60ch] text-text-2">
          Keep home (C, 1, do) in mind.{" "}
          {mode === "guided" && contrasts.length > 0
            ? "Hum the last note of each pair."
            : together
              ? "Hum the lower note of the pair, then listen again for the upper one. Name the lower degree first."
              : "Hum the first note of the pair, then listen again for the second. Name the degrees in the order you hear them."}
        </p>
      </div>
      {mode === "guided" && (
        <div className="flex flex-wrap gap-2">
          {pairs.map((p) => (
            <Button
              key={p.answer}
              variant="ghost"
              aria-pressed={!contrast && p === item}
              onClick={() => choose(p, true)}
            >
              {p.moved ? "Another 5th" : examples[p.category]}
            </Button>
          ))}
        </div>
      )}
      {mode === "guided" && contrasts.length > 0 && (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 text-sm text-text-2">Compare two intervals from the same C.</legend>
          {contrasts.map((c) => (
            <Button
              key={c.label}
              variant="ghost"
              aria-pressed={contrast === c}
              onClick={() => {
                setContrast(c);
                play(c.pairs);
              }}
            >
              {c.label}
            </Button>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button autoFocus icon={<Play className="size-4" aria-hidden />} onClick={again}>
          {contrast ? "Replay both" : "Home and pair"} <Kbd>R</Kbd>
        </Button>
        <Button onClick={stop} disabled={!playing}>
          Stop
        </Button>
        <p role="status" aria-atomic="true" className="font-medium">
          {status}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => play([item.home])}>Home alone</Button>
        {contrast ? (
          <>
            {contrast.pairs.map((c, i) => (
              <Button key={c.label} onClick={() => play([c])}>
                Hear the {contrast.names[i]}
              </Button>
            ))}
            <Button onClick={() => play([contrast.endings])}>Compare the endings</Button>
          </>
        ) : (
          <>
            {item.voices.map((c) => (
              <Button key={c.label} onClick={() => play([c])}>
                {c.label}
              </Button>
            ))}
            <Button onClick={() => play(item.comparisons)}>Compare each with home</Button>
          </>
        )}
      </div>
      <div>
        <div aria-live="polite" aria-atomic="true">
          {contrast ? (
            <p className="mb-1 font-medium">{contrast.hint}</p>
          ) : (
            mode !== "blind" && (
              <p className="mb-1 font-medium" data-testid="interval-degrees">
                {item.answer}
                {item.moved && (
                  <span className="block text-sm font-normal text-text-2">
                    Compare with 1 and 5. Both notes are one step higher and the distance is the same.
                  </span>
                )}
              </p>
            )
          )}
        </div>
        {!contrast && (
          <p className="max-w-[60ch] text-sm text-text-2">
            Imagine stepping down the scale from each note to C. Count both ends to find the degree. Every C
            is 1, high or low.
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {mode === "blind" ? (
            <Button disabled={!heard || playing} onClick={() => setMode("revealed")}>
              Reveal degrees
            </Button>
          ) : (
            !contrast && <Button onClick={() => play(item.walks)}>Hear the steps down to home</Button>
          )}
          <Button onClick={fresh}>{mode === "guided" ? "Try one by ear" : "Try another"}</Button>
          {mode !== "guided" && first && (
            <Button variant="ghost" onClick={() => choose(first, true)}>
              Back to examples
            </Button>
          )}
        </div>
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
