import type { EditorHandle } from "@oak/strudel";
import { useEffect, useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { AskAboutMusic } from "./AskAboutMusic.tsx";
import { type Ending, hearEnding } from "./ending.ts";

export function MatchEnding({
  trial,
  editor,
  code,
  playing,
  lastPlayed,
  apply,
  finish,
  explain,
}: {
  trial: Ending;
  editor: EditorHandle | null;
  code: string;
  playing: boolean;
  lastPlayed: string | null;
  apply(code: string): boolean;
  finish(): void;
  explain(): void;
}) {
  const preview = usePreview();
  const [hintFor, setHintFor] = useState("");
  const answer = hearEnding(trial, code);
  const heard = answer?.changed && lastPlayed === code;
  const matched = !playing && heard && answer.match;
  const hint = hintFor === code;
  const listen = (earlier = false) => {
    if (!editor || editor.disposed || playing) return;
    void preview.toggle({
      id: earlier ? "earlier" : "ending",
      name: earlier ? "My earlier ending" : "New piano ending",
      draft: { ...editor.recordingSource(), code: earlier ? trial.earlier : trial.reference },
      bars: 1,
    });
  };
  useEffect(() => {
    listen();
  }, [trial]);
  const select = () => {
    if (!answer || !editor || editor.disposed || editor.getCode() !== code) return;
    editor.focusRanges([answer.range]);
    editor.view.focus();
  };
  const message = !answer
    ? "Keep the first notes and the piano line as they were. To carry on with a different melody, choose Finish."
    : matched
      ? `You found ${answer.pitch}. Play through the join. Would you keep this ending or your earlier one?`
      : playing
        ? "Hear the last note, then press Stop to compare."
        : heard
          ? hint
            ? answer.hint
            : "That ending sounds different. Listen again. Does your last note need to move up or down?"
          : "Listen to the last note. Select it in Strudel, try c4, d4, e4, f4, g4 or a4, then press Play to hear and save your guess.";
  return (
    <section
      aria-label="Match a new ending"
      className="flex flex-wrap items-center gap-2 rounded-card border border-accent/25 bg-lane-in px-4 py-3 text-sm"
    >
      <div className="min-w-[min(100%,16rem)] flex-1">
        <h2 className="mb-1 font-sans font-semibold">{matched ? "The notes match" : "Match a new ending"}</h2>
        <p role="status">{message}</p>
        {preview.error && (
          <p role="alert" className="text-issue">
            {preview.error}
          </p>
        )}
      </div>
      <Button disabled={!editor || playing} onClick={() => listen()}>
        {preview.playing === "ending" ? "Stop example" : "Hear new ending"}
      </Button>
      {matched && (
        <Button disabled={!editor} onClick={() => listen(true)}>
          {preview.playing === "earlier" ? "Stop earlier ending" : "Hear my earlier ending"}
        </Button>
      )}
      {!matched && answer && (
        <Button disabled={!editor || playing} onClick={select}>
          Select last note
        </Button>
      )}
      {heard &&
        !matched &&
        !playing &&
        (hint ? (
          <AskAboutMusic kind="ending" />
        ) : (
          <Button size="sm" onClick={() => setHintFor(code)}>
            Higher or lower?
          </Button>
        ))}
      {matched && (
        <Button
          disabled={playing}
          onClick={() => {
            finish();
            explain();
          }}
        >
          Explain my choice
        </Button>
      )}
      {answer?.changed && (
        <Button
          size="sm"
          disabled={playing || !editor}
          onClick={() => {
            if (!editor || editor.disposed || editor.getCode() !== code) return;
            if (apply(answer.restore)) finish();
          }}
        >
          Restore my ending
        </Button>
      )}
      <Button size="sm" variant="link" onClick={finish}>
        {matched ? "Keep this ending" : "Finish"}
      </Button>
    </section>
  );
}
