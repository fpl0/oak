import type { FamilyDef } from "@oak/api";
import { Play, Volume2 } from "lucide-react";
import { useState } from "react";
import { useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Kbd } from "../ui/kit/basics.tsx";
import { anchorChallenge, anchorExamples, type MajorPreview } from "./degree-anchor.ts";
import { useListenSequence } from "./use-listen-sequence.ts";

/** A fixed, labelled demonstration. No learner trial, microphone or session is opened. */
type Props = { def: FamilyDef; preview: MajorPreview; onDone(start: boolean): void };
export function DegreeAnchor({ def, preview, onDone }: Props) {
  const [blind, setBlind] = useState(false);
  return blind ? (
    <ByEar def={def} preview={preview} onDone={onDone} back={() => setBlind(false)} />
  ) : (
    <Pairs third={preview.third} onDone={onDone} tryOne={() => setBlind(true)} />
  );
}

function Pairs({ third, onDone, tryOne }: { third: boolean; onDone: Props["onDone"]; tryOne(): void }) {
  const [examples] = useState(() => anchorExamples(third));
  const [clips, setClips] = useState(examples.all);
  const { at, phase, playing, stop, playSequence } = useListenSequence(clips);
  const active = playing ? clips[at] : null;
  const icon = (current: boolean) =>
    current ? <Volume2 className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />;
  const play = (next: typeof clips) => {
    setClips(next);
    void playSequence(next);
  };
  const again = () => play(examples.all);
  const finish = (start: boolean) => {
    stop();
    onDone(start);
  };
  useHotkeys([
    {
      id: "degree-anchor-replay",
      keys: "R",
      scope: "global",
      group: "Drills",
      description: "Play the home comparisons again",
      run: again,
    },
  ]);
  const status =
    phase === "error"
      ? "Sound did not play. Check your audio and try again."
      : phase === "stopped"
        ? "Stopped"
        : phase === "done"
          ? "Choose a pair to hear again or start the set."
          : (active?.label ?? "Getting ready…");
  return (
    <Card className="flex flex-col gap-5 p-6" data-testid="degree-anchor">
      <div>
        <p className="text-sm text-text-2">Just listen · Unscored</p>
        <h1 className="text-h2">Compare scale degrees in C major</h1>
        <p className="mt-2 max-w-[60ch] text-text-2">
          The chords set the key. Each pair starts on home (1). Hum that first note or hold it in your mind.
          Both 5 and a higher 1 go up. Can you hear which one lands back on home?
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button autoFocus onClick={again} icon={<Play className="size-4" aria-hidden />}>
          Play all <Kbd>R</Kbd>
        </Button>
        <Button
          aria-current={active === examples.home ? "true" : undefined}
          icon={icon(active === examples.home)}
          onClick={() => play([examples.home])}
        >
          Home alone
        </Button>
        <Button onClick={stop} disabled={!playing}>
          Stop
        </Button>
        <p className="font-medium" role="status" aria-atomic="true">
          {status}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {examples.pairs.map((pair) => (
          <div key={pair.label}>
            <Button
              aria-current={active === pair ? "true" : undefined}
              icon={icon(active === pair)}
              variant={active === pair ? "primary" : "secondary"}
              onClick={() => play([pair])}
            >
              {pair.label}
            </Button>
            <p className="mt-1 text-text-2">{pair.hint}</p>
          </div>
        ))}
      </div>
      <p className="max-w-[60ch] text-sm text-text-2">
        Here the chords return to home. In the set they can end away from home, so keep 1 in mind as the
        chords change.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="lg"
          onClick={() => {
            stop();
            tryOne();
          }}
        >
          Try one by ear
        </Button>
        <Button size="lg" variant="primary" onClick={() => finish(true)}>
          Start the set
        </Button>
        <Button size="lg" variant="ghost" onClick={() => finish(false)}>
          Back to setup
        </Button>
      </div>
    </Card>
  );
}

function ByEar({ def, preview, onDone, back }: Props & { back(): void }) {
  const next = () =>
    anchorChallenge(
      def,
      preview,
      Math.floor(Math.random() * 0x7fffffff),
      Math.floor(Math.random() * (preview.third ? 3 : 2)),
    );
  const [item, setItem] = useState(next);
  const [clips, setClips] = useState(item.full);
  const [revealed, setRevealed] = useState(false);
  const { at, phase, playing, stop, playSequence } = useListenSequence(clips);
  const play = (sequence: typeof clips) => {
    setClips(sequence);
    void playSequence(sequence);
  };
  const again = () => play(item.full);
  const fresh = () => {
    const another = next();
    setItem(another);
    setRevealed(false);
    play(another.full);
  };
  useHotkeys([
    {
      id: "degree-blind-replay",
      keys: "R",
      scope: "global",
      group: "Drills",
      description: "Repeat home, chords and last note",
      run: again,
    },
  ]);
  const status =
    phase === "error"
      ? "Sound did not play. Check your audio and try again."
      : phase === "stopped"
        ? "Stopped"
        : phase === "done"
          ? revealed
            ? `You heard ${item.caption}. ${item.hint}`
            : "Say your answer, then reveal the degree."
          : (clips[at]?.label ?? "Getting ready…");
  return (
    <Card className="flex flex-col gap-5 p-6" data-testid="degree-anchor">
      <div>
        <p className="text-sm text-text-2">By ear · Unscored</p>
        <h1 className="text-h2">Keep home in mind · {item.key}</h1>
        <p className="mt-2 max-w-[60ch] text-text-2">
          Hum the first note (1) through the chords. Is the last note {preview.third ? "1, 3 or 5" : "1 or 5"}
          ?{" "}
          {preview.categories.some((c) => c === "ctx.sharp-keys" || c === "ctx.flat-keys")
            ? "In other keys, the last note can be below home."
            : "Listen for home at the same pitch or one octave higher."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button autoFocus onClick={again} icon={<Play className="size-4" aria-hidden />}>
          Play again <Kbd>R</Kbd>
        </Button>
        <Button onClick={() => play([item.pair])}>Home and target</Button>
        <Button onClick={() => play(item.full.slice(1))}>Without the first note</Button>
        <Button onClick={stop} disabled={!playing}>
          Stop
        </Button>
      </div>
      <p className="font-medium" role="status" aria-atomic="true">
        {status}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={phase !== "done" || revealed} onClick={() => setRevealed(true)}>
          Reveal degree
        </Button>
        {revealed && item.steps.example.events.length > 1 && (
          <Button onClick={() => play([item.steps])}>Hear each step from home</Button>
        )}
        <Button onClick={fresh}>Try another</Button>
        <Button
          variant="ghost"
          onClick={() => {
            stop();
            back();
          }}
        >
          Back to pairs
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            stop();
            onDone(true);
          }}
        >
          Start the set
        </Button>
      </div>
    </Card>
  );
}
