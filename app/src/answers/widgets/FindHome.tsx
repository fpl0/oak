import { useState } from "react";
import { Button } from "../../ui/kit/Button.tsx";
import { keyName } from "../normalize.ts";
import { KeyboardAnswer } from "./KeyboardPick.tsx";

/** Quiet equivalent of singing a loop's home. A check stays local and
 * never becomes a sung response, a voice grade or a microphone attempt. */
export function FindHome({
  id,
  tonic,
  disabled,
  play,
  listening,
  heard,
  home,
  report,
  problem,
  sing,
}: {
  id: string;
  tonic: number;
  disabled: boolean;
  listening: boolean;
  heard: boolean;
  play(): void;
  home(): void;
  report(correct: boolean): void;
  problem: string | null;
  sing: (() => void) | null;
}) {
  const [picked, setPicked] = useState<number[]>([]);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const canAnswer = !disabled && heard && !listening;
  const check = () => {
    if (picked[0] === undefined || !canAnswer || correct !== null) return;
    const ok = (picked[0] - tonic) % 12 === 0;
    setCorrect(ok);
    report(ok);
  };
  return (
    <div data-testid="find-home" className="flex flex-col gap-2">
      {problem && (
        <p role="alert" className="text-sm text-text-2">
          {problem}
        </p>
      )}
      <p className="text-sm text-text-2">
        Listen to the loop. Hold its resting note in your head, then find it on the keys. Either octave
        counts.
      </p>
      <Button size="sm" className="self-start" onClick={play} disabled={disabled}>
        {listening ? "Stop" : "Play the loop"}
      </Button>
      <KeyboardAnswer
        idBase={id}
        spec={{ ui: "keyboard", mode: "single", range: ["C3", "C5"] }}
        label="Find the note that sounds like home"
        value={picked}
        disabled={!canAnswer}
        onChange={(v) => {
          setPicked(v);
          setCorrect(null);
        }}
        onSubmit={check}
        feedback={{ state: correct === null ? "idle" : correct ? "correct" : "wrong" }}
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!canAnswer || !picked.length || correct !== null} onClick={check}>
          Check the note
        </Button>
        {correct !== null && (
          <Button variant="secondary" size="sm" disabled={!canAnswer} onClick={home}>
            Hear home
          </Button>
        )}
        {sing && (
          <Button variant="ghost" size="sm" disabled={disabled} onClick={sing}>
            Sing it after all
          </Button>
        )}
      </div>
      <p className="text-sm text-text-2" role="status">
        {listening
          ? "Listen for the bass under the final chord."
          : correct === null
            ? heard && !picked.length
              ? "Find the resting note on the keys."
              : ""
            : correct
              ? `${keyName(picked[0] ?? tonic)} is home. Listen again and follow it under the last chord.`
              : "Try another note. Compare the bass under the last chord with home."}
      </p>
    </div>
  );
}
