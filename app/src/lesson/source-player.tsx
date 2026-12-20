// The source player of an ear step that is written down part by part (a by-ear transcription, a staged chord
// dictation): the hidden code plays through its own pattern player, at full speed or slower, once or looping,
// and the loop can be narrowed to one bar (wave3.md §0 gap: "the by-ear source loops the whole tune"). Chords are
// heard bass first one bar at a time, so the bar loop is where most of the listening happens. Keys: the bar
// buttons are a radio group (arrow keys move, Space picks); the player never takes a global key.
import type { PatternPlayer } from "@oak/strudel";
import { Play, Repeat, Square } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { interruptListeningPlan } from "../lib/listening-plan.ts";
import { getOak, onAudioStop } from "../lib/oak.ts";
import { playingPhrase } from "../lib/playing-phrase.ts";
import { Button } from "../ui/kit/Button.tsx";

export interface SourcePlayerProps {
  code: string;
  bars: number;
  /** With an anacrusis, cycle zero is the pickup. The first complete bar is always bar 1. */
  pickup?: boolean;
  /** Playback rates offered (1 = full speed); one rate hides the speed buttons. */
  rates: readonly number[];
  /** Offer the one-bar loop (default true when there is more than one bar). */
  barLoop?: boolean;
  /** "Play the tune", "Play the chords" … */
  noun: string;
  /** Called each time playback starts (the cue's replay count). */
  onPlay?(): void;
  testId?: string;
  /** The bar picked from outside (a part's first wrong bar), with 0 for a pickup; `null` = the whole source. */
  focusBar?: number | null;
  /** Offer the missed bar for replay without changing the learner's current loop. */
  practiceBar?: number | null;
}

/** A loop region in 0-based bars: the whole source, or one bar. */
export function loopRegion(
  bars: number,
  bar: number | null,
  pickup = false,
): { fromBar: number; bars: number } {
  const cycle = bar === null ? -1 : bar - (pickup ? 0 : 1);
  if (!Number.isInteger(cycle) || cycle < 0 || cycle >= bars) return { fromBar: 0, bars };
  return { fromBar: cycle, bars: 1 };
}

/** Selection follows focus, including when a group wraps onto another line. */
export function moveSourceRadio(e: KeyboardEvent<HTMLDivElement>) {
  const forward = e.key === "ArrowRight" || e.key === "ArrowDown";
  if (!forward && e.key !== "ArrowLeft" && e.key !== "ArrowUp") return;
  const choices = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
  const i = choices.indexOf(e.target as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  e.stopPropagation();
  const next = choices[(i + (forward ? 1 : choices.length - 1)) % choices.length];
  if (!next || next.ariaDisabled === "true") return;
  next.focus();
  next.click();
}

export function SourcePlayer({
  code,
  bars,
  pickup = false,
  rates: offered,
  barLoop,
  noun,
  onPlay,
  testId = "source-player",
  focusBar = null,
  practiceBar = null,
}: SourcePlayerProps) {
  const rates = offered.length > 0 ? offered : [1];
  const [rate, setRate] = useState(rates[0] ?? 1);
  const [loop, setLoop] = useState(true);
  const [bar, setBar] = useState<number | null>(focusBar);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const run = useRef(0);
  const player = useRef<PatternPlayer | null>(null);
  const phrase = useRef<ReturnType<typeof playingPhrase> | null>(null);
  const stopController = useRef<AbortController | null>(null);
  const offStop = useRef<(() => void) | null>(null);
  const showBars = (barLoop ?? true) && bars > 1;
  useEffect(() => {
    // Changing between the whole tune and an isolated part keeps the same bar,
    // rate and repeat setting. Restart that excerpt if the learner was listening.
    setFailed(false);
    setLoading(false);
    if (playing) void play(bar);
    return () => {
      run.current++;
      offStop.current?.();
      offStop.current = null;
      stopController.current?.abort();
      stopController.current = null;
      phrase.current?.close(true);
      phrase.current = null;
      player.current?.dispose();
      player.current = null;
    };
  }, [code]);
  useEffect(() => {
    if (focusBar !== null) pickBar(focusBar);
  }, [focusBar]);
  const stop = (manual = true) => {
    run.current++;
    offStop.current?.();
    offStop.current = null;
    stopController.current?.abort();
    stopController.current = null;
    phrase.current?.close(manual);
    phrase.current = null;
    player.current?.stop();
    setLoading(false);
    setPlaying(false);
  };
  const play = async (target?: number | null) => {
    if (loading) return;
    if (playing) {
      stop();
      if (target === undefined) return;
    }
    const region = loopRegion(bars, target === undefined ? bar : target, pickup);
    const ticket = ++run.current;
    offStop.current?.();
    stopController.current?.abort();
    const controller = new AbortController();
    stopController.current = controller;
    offStop.current = onAudioStop(controller, () => {
      if (ticket === run.current) stop(true);
    });
    setLoading(true);
    setFailed(false);
    try {
      const oak = await getOak();
      if (!(await oak.unlock())) throw new Error("audio locked");
      if (ticket !== run.current) return;
      player.current ??= oak.createPatternPlayer();
      const p = player.current;
      // Narrow before loading so a later bar warms its own samples. A selected
      // bar in Once mode starts at beat one and cannot leak a second downbeat.
      p.setLoop(loop ? region : { ...region, untilBar: region.bars });
      const out = await p.load(code, { bars, cps: 0 });
      if (ticket !== run.current) return;
      if (!out.ok) throw new Error("the source did not run");
      interruptListeningPlan(oak);
      p.setRate(rate);
      await p.play();
      if (ticket !== run.current) {
        if (phrase.current === null) p.stop();
        return;
      }
      if (!p.playing) return;
      phrase.current = playingPhrase(oak, p, loop ? null : region.bars, () => stop(false));
      setPlaying(true);
      onPlay?.();
    } catch {
      if (ticket !== run.current) return;
      offStop.current?.();
      offStop.current = null;
      stopController.current?.abort();
      stopController.current = null;
      player.current?.stop();
      setFailed(true);
      setPlaying(false);
    } finally {
      if (ticket === run.current) setLoading(false);
    }
  };
  const pickRate = (r: number) => {
    setRate(r);
    player.current?.setRate(r);
  };
  const toggleLoop = () => {
    const next = !loop;
    setLoop(next);
    if (!phrase.current) return;
    const region = loopRegion(bars, bar, pickup);
    if (next) {
      phrase.current.continueLoop();
      player.current?.setLoop(region);
    } else player.current?.setLoop({ ...region, untilBar: phrase.current.finishLoop(region.bars) });
  };
  function pickBar(b: number | null) {
    if (bar === b) return;
    setBar(b);
    if (!playing) return;
    if (loop) player.current?.setLoop(loopRegion(bars, b, pickup));
    else void play(b);
  }
  const choices: (number | null)[] = [null, ...Array.from({ length: bars }, (_, i) => i + (pickup ? 0 : 1))];
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-border px-3 py-3"
      data-testid={testId}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          aria-busy={loading || undefined}
          icon={
            playing || loading ? (
              <Square aria-hidden className="size-4" />
            ) : (
              <Play aria-hidden className="size-4" />
            )
          }
          onClick={() => (loading ? stop() : void play())}
          data-testid="play-source"
          data-playing={playing ? "1" : "0"}
        >
          {loading ? "Cancel loading" : playing ? `Stop the ${noun}` : `Play the ${noun}`}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={loop}
          icon={<Repeat aria-hidden className="size-4" />}
          onClick={toggleLoop}
          data-testid="loop-source"
          disabled={loading}
        >
          {loop ? "Looping" : "Once"}
        </Button>
      </div>
      {showBars && practiceBar !== null && choices.includes(practiceBar) && (
        <Button
          size="sm"
          disabled={loading}
          data-testid="listen-again"
          onClick={() => {
            setBar(practiceBar);
            void play(practiceBar);
          }}
          icon={<Repeat aria-hidden className="size-3.5" />}
        >
          Listen to {practiceBar === 0 ? "the pickup" : `bar ${practiceBar}`}
        </Button>
      )}
      {showBars && (
        <div
          role="radiogroup"
          aria-label="Bars to hear"
          onKeyDown={moveSourceRadio}
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="mr-1 text-sm text-text-2">Bars</span>
          {choices.map((b) => (
            <Button
              key={b ?? "all"}
              size="sm"
              role="radio"
              aria-disabled={loading || undefined}
              aria-label={b === null ? "All bars" : b === 0 ? "Pickup" : `Bar ${b}`}
              aria-checked={bar === b}
              variant={bar === b ? "primary" : "secondary"}
              onClick={() => !loading && pickBar(b)}
              tabIndex={bar === b ? 0 : -1}
              data-testid={b === null ? "loop-bar-all" : `loop-bar-${b}`}
            >
              {b === null ? "All" : b === 0 ? "Pickup" : b}
            </Button>
          ))}
        </div>
      )}
      {rates.length > 1 && (
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">Speed</legend>
          <span className="text-sm text-text-2">Speed</span>
          {rates.map((r) => (
            <Button
              key={r}
              disabled={loading}
              size="sm"
              variant={r === rate ? "primary" : "secondary"}
              aria-pressed={r === rate}
              onClick={() => pickRate(r)}
              data-testid={`rate-${r}`}
            >
              {r === 1 ? "Full" : `${Math.round(r * 100)}%`}
            </Button>
          ))}
        </fieldset>
      )}
      {failed && (
        <p role="status" className="text-sm text-text-2">
          The sound did not start. Check the audio status and press Play to try again.
        </p>
      )}
    </div>
  );
}
