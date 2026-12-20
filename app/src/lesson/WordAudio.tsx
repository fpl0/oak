import type { TermEntry } from "@oak/content-kit";
import { useRef, useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { wordClip } from "./word-audio.ts";
import { type WordSound, wordPair } from "./word-contrast.ts";

type Side = 0 | 1;
function draw(previous?: number) {
  const variant =
    previous === undefined
      ? Math.floor(Math.random() * 4)
      : (previous + 1 + Math.floor(Math.random() * 3)) % 4;
  return { variant, answer: Math.random() < 0.5 ? (0 as const) : (1 as const) };
}

/** Optional, ephemeral ear practice. No task code, grading events or hints
 * from the editor, and the blind question carries a neutral audio label. */
export default function WordAudio({ terms, lesson }: { terms: TermEntry[]; lesson?: string }) {
  const [round, setRound] = useState(() => draw());
  const [heard, setHeard] = useState(false);
  const [practised, setPractised] = useState(false);
  const [show, setShow] = useState(false);
  const [picked, pick] = useState<Side | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  const audio = usePreview((id) => {
    if (id === "question") setHeard(true);
  });
  const play = (id: string, label: string, clip: Omit<WordSound, "why">) => {
    const active = audio.playing === id;
    return (
      <Button
        ref={id === "question" ? first : null}
        key={id}
        size="sm"
        variant={!heard || active ? "primary" : "secondary"}
        aria-pressed={active}
        onClick={() =>
          void audio.toggle({
            id,
            name: id === "question" ? "Name it by ear" : label,
            code: clip.code,
            bpm: clip.bpm,
            meter: clip.meter,
            bars: clip.bars,
          })
        }
      >
        {active ? "Stop" : label}
      </Button>
    );
  };
  const error = audio.error && (
    <span className="block text-issue" role="alert">
      {audio.error}
    </span>
  );
  const pair = lesson ? wordPair(lesson, round.variant) : null;
  if (!pair || !lesson) {
    const t = terms[0];
    if (!t) return null;
    const clip = wordClip(t);
    return (
      <span className="mt-2 flex flex-wrap items-center gap-2">
        {play("word", "Hear example", clip)}
        <span className="text-xs text-text-2">
          {audio.loading
            ? "Getting ready…"
            : `${clip.bars} ${clip.bars === 1 ? "bar" : "bars"} · ${clip.meter}`}
        </span>
        {error}
      </span>
    );
  }
  const { answer } = round;
  const other = answer === 0 ? 1 : 0;
  const solo = pair.sounds[answer].melody;
  const checked = picked !== null;
  const label = (index: Side) => terms[index]?.term;
  return (
    <span className="mt-1 flex flex-col gap-2" data-testid="word-test">
      <span>{pair.prompt}</span>
      <span className="flex flex-wrap gap-2">
        {play("question", checked ? `Hear ${label(answer)}` : "Play example", pair.sounds[answer])}
        {checked && play("other", `Hear ${label(other)}`, pair.sounds[other])}
        {(checked || (practised && heard)) &&
          solo &&
          play("solo", "Hear the high line alone", { ...pair.sounds[answer], code: solo })}
      </span>
      <span className="text-text-2" role="status">
        {audio.loading ? (
          "Getting ready…"
        ) : audio.playing ? (
          "Playing…"
        ) : checked ? (
          <>
            <strong>
              {picked === answer ? "You got it." : `You chose ${label(other)}.`} You heard {label(answer)}.
            </strong>{" "}
            {pair.sounds[answer].why}
          </>
        ) : show ? (
          "Which term fits?"
        ) : heard ? (
          "Name it to yourself before looking at the choices."
        ) : (
          "Listen to the end. This is optional practice."
        )}
      </span>
      {error}
      {!checked && heard && (
        <span className="flex flex-wrap gap-2">
          {show ? (
            ([0, 1] as const).map((index) => (
              <Button
                size="sm"
                key={index}
                onClick={() => {
                  audio.stop();
                  pick(index);
                }}
              >
                {label(index)}
              </Button>
            ))
          ) : (
            <Button size="sm" onClick={() => setShow(true)}>
              Show two terms
            </Button>
          )}
        </span>
      )}
      {checked && (
        <>
          <span>Try it in your own music. {pair.tryIt}</span>
          <span>
            <Button
              size="sm"
              onClick={() => {
                audio.stop();
                audio.clearError();
                pick(null);
                setPractised(true);
                setHeard(false);
                setShow(false);
                setRound(draw(round.variant));
                first.current?.focus();
              }}
            >
              Try a fresh example
            </Button>
          </span>
        </>
      )}
    </span>
  );
}
