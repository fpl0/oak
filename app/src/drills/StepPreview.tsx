import { Play } from "lucide-react";
import { useState } from "react";
import { useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Kbd } from "../ui/kit/basics.tsx";
import { stepPreview } from "./step-preview.ts";
import { useListenSequence } from "./use-listen-sequence.ts";

/** Practice only. No trial is drawn or started until the learner leaves for the set. */
export function StepPreview({ descending, onDone }: { descending: boolean; onDone(start: boolean): void }) {
  const [pairs] = useState(() => stepPreview(descending));
  const [alternate, setAlternate] = useState(false);
  const pair = pairs[alternate ? 1 : 0];
  const [clips, setClips] = useState([pair.half, pair.whole]);
  const [hidden, setHidden] = useState<typeof pair.half | null>(null);
  const [revealed, setRevealed] = useState(false);
  const { at, phase, playing, stop, playSequence } = useListenSequence(clips);
  const play = (...next: typeof clips) => {
    setHidden(null);
    setClips(next);
    void playSequence(next);
  };
  const tryPair = (clip = Math.random() < 0.5 ? pair.half : pair.whole) => {
    // Keep the sound but remove both cues to the answer: the label and
    // the object identity used to light the demonstration buttons.
    play({ ...clip, label: "Which step did you hear?" });
    setHidden(clip);
    setRevealed(false);
  };
  const compare = () => play(pair.half, pair.whole);
  const change = () => {
    const next = pairs[alternate ? 0 : 1];
    setAlternate(!alternate);
    play(next.half, next.whole);
  };
  const finish = (start: boolean) => {
    stop();
    onDone(start);
  };
  useHotkeys([
    {
      id: "step-compare",
      keys: "R",
      scope: "global",
      group: "Drills",
      description: hidden ? "Replay the pair" : "Play the half step, then the whole step",
      run: hidden ? () => tryPair(hidden) : compare,
    },
  ]);
  const current = playing && phase !== "loading" ? clips[at] : null;
  const status =
    phase === "error"
      ? "Sound did not play. Check your audio and try again."
      : phase === "stopped"
        ? "Stopped"
        : phase === "done"
          ? hidden
            ? revealed
              ? hidden.label
              : "Which step did you hear?"
            : "Listen again or start the set."
          : (current?.label ?? "Getting ready…");
  return (
    <Card className="flex flex-col gap-5 p-6" data-testid="step-preview">
      <div>
        <p className="text-sm text-text-2">Just listen · Unscored</p>
        <h1 className="text-h2">Half step or whole step?</h1>
        <p className="mt-2 max-w-[60ch] text-text-2">
          Both pairs start on the same note. Hum along, or imagine the hum. Feel how little your voice moves
          for the half step. Can you hear the whole step go one key farther?
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button autoFocus onClick={compare} icon={<Play aria-hidden className="size-4" />}>
          Play both {!hidden && <Kbd>R</Kbd>}
        </Button>
        <Button onClick={change}>
          {descending ? (alternate ? "Try going up" : "Try going down") : "New starting note"}
        </Button>
        <Button onClick={stop} disabled={!playing}>
          Stop
        </Button>
        <p role="status" aria-atomic="true" className="font-medium">
          {status}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Button aria-pressed={current === pair.half} onClick={() => play(pair.half)}>
            Half step
          </Button>
          <p className="mt-1 text-text-2">Move to the next piano key, black or white.</p>
        </div>
        <div>
          <Button aria-pressed={current === pair.whole} onClick={() => play(pair.whole)}>
            Whole step
          </Button>
          <p className="mt-1 text-text-2">Skip one key. The move is twice as big.</p>
        </div>
      </div>
      <div>
        <Button onClick={() => play(pair.between, pair.whole)}>Hear the key in between</Button>
        <p className="mt-1 max-w-[60ch] text-text-2">
          Two half steps reach the same note as one whole step. Listen for the middle note, then imagine it
          when the piano skips it.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {hidden && !revealed ? (
          <>
            <Button onClick={() => tryPair(hidden)}>
              Replay the pair <Kbd>R</Kbd>
            </Button>
            <Button disabled={phase !== "done"} onClick={() => setRevealed(true)}>
              Reveal the step
            </Button>
            <p className="text-sm text-text-2">Say half or whole before you look.</p>
          </>
        ) : (
          <>
            <Button onClick={() => tryPair()}>{hidden ? "Try another" : "Try one by ear"}</Button>
            <p className="text-sm text-text-2">Same starting note. Listen for the distance.</p>
          </>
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
