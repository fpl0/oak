// A private listening check, independent of the microphone and the review schedule.
import { useEffect, useRef, useState } from "react";
import { notesPlan } from "../drills/plans.ts";
import { Button } from "../ui/kit/Button.tsx";
import { type Playing, playPlan } from "./audio.ts";
import { type Move, memoryPair, moves, nextComparison } from "./pitch-memory.ts";

export function QuietPitch({ midi, onDone }: { midi: number; onDone(): void }) {
  const [move, setMove] = useState<Move | null>(null);
  const [choice, choose] = useState<Move | null>(null);
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useRef<Playing | null>(null);
  const active = useRef<AbortController | null>(null);
  const stop = () => {
    active.current?.abort();
    active.current = null;
    player.current?.stop();
    player.current = null;
  };
  useEffect(
    () => () => {
      active.current?.abort();
      player.current?.stop();
    },
    [],
  );
  const play = async (next: Move, referenceOnly = false) => {
    stop();
    const controller = new AbortController();
    active.current = controller;
    setMove(next);
    setPlaying(true);
    setFailed(false);
    try {
      const pair = await playPlan(
        referenceOnly ? notesPlan([midi], 0.85) : memoryPair(midi, next),
        controller.signal,
      );
      if (controller.signal.aborted) {
        pair.stop();
        return;
      }
      player.current = pair;
      await pair.done;
      if (!controller.signal.aborted) setHeard(true);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) {
        setPlaying(false);
        player.current = null;
      }
    }
  };
  const again = () => {
    choose(null);
    setHeard(false);
    void play(nextComparison(move));
  };
  return (
    <section
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3"
      data-testid="sing-quiet"
    >
      <p>Remember the first piano note through the silence. Is the next note lower, the same or higher?</p>
      <div className="flex flex-wrap gap-2">
        <Button
          data-testid="hear-it"
          data-playing={playing ? "1" : "0"}
          onClick={() => {
            if (playing) {
              stop();
              setPlaying(false);
            } else if (move) void play(move);
            else again();
          }}
        >
          {playing ? "Stop" : move ? "Play the pair again" : "Play the pair"}
        </Button>
        {choice && move && !playing && (
          <Button variant="secondary" onClick={() => void play(move, true)}>
            Hear the first note alone
          </Button>
        )}
        {choice && !playing && (
          <Button variant="secondary" onClick={again}>
            Another comparison
          </Button>
        )}
      </div>
      {failed && <p role="alert">The piano didn’t start. Try playing the pair again.</p>}
      <fieldset className="flex flex-wrap gap-2" aria-label="The second note">
        {moves.map((m) => (
          <Button
            key={m}
            variant={choice === m ? "primary" : "secondary"}
            disabled={!heard || playing || !!choice}
            aria-pressed={choice === m}
            onClick={() => {
              choose(m);
              onDone();
            }}
          >
            {m}
          </Button>
        ))}
      </fieldset>
      {choice && move && (
        <p role="status" data-testid="quiet-verdict">
          {choice === move ? "You heard it. " : "Listen once more. "}
          {move === "Same"
            ? "Both notes have the same pitch. Try holding the first note in your head as the second begins."
            : `The second note is a whole step ${move.toLowerCase()}. Trace that move with your hand as you replay the pair.`}
        </p>
      )}
      <p className="text-sm text-text-2">Listening practice only. Your microphone stays off.</p>
    </section>
  );
}
