import type { MeterId } from "@oak/content-kit";
import type { EditorHandle } from "@oak/strudel";
import { useNavigate } from "@tanstack/react-router";
import { Music2, X } from "lucide-react";
import { useEffect } from "react";
import { errorWords } from "../lib/error-words.ts";
import { lintInBrowser } from "../lib/grader-client.ts";
import { type DraftClock, usePreview } from "../lib/use-preview.ts";
import { currentSessionId } from "../session/store.ts";
import { Button, IconButton } from "../ui/kit/Button.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { studioLint } from "./model.ts";
import { blankStartBody } from "./starts.ts";
import {
  addLine,
  addPianoScale,
  compareStarter,
  describeEnding,
  emptyScore,
  FIRST_NOTES,
  firstLine,
  pianoEnding,
  starterPhrase,
  starterPlan,
} from "./studio-tools.ts";
import { useStartSketch } from "./use-start-sketch.ts";

export function FirstMelody() {
  const create = useStartSketch();
  const navigate = useNavigate();
  const begin = async () => {
    if (create.isPending) return;
    const base = blankStartBody(null, {
      title: "Four notes",
      sessionId: currentSessionId(),
      bpm: 90,
      meter: "4/4",
    });
    try {
      const code = addLine("setcpm(90/4)", FIRST_NOTES);
      const preview = await lintInBrowser(code, studioLint(new Set(), "4/4", null)).catch(() => null);
      const result = await create.mutateAsync({
        body: { ...base, code, flags: { lockedTools: [], previewTools: [...(preview?.locked ?? [])] } },
        bars: 1,
        followPhrase: true,
      });
      void navigate({ to: "/studio/$sketchId", params: { sketchId: result.sketch.id } });
    } catch (error) {
      toast.error("Couldn't start the melody", errorWords(error));
    }
  };
  return (
    <Button
      variant="primary"
      size="lg"
      icon={<Music2 aria-hidden className="size-4" />}
      onClick={begin}
      disabled={create.isPending}
    >
      Try four notes
    </Button>
  );
}

interface Props {
  follow: DraftClock;
  code: string;
  editor: EditorHandle | null;
  apply(code: string): boolean;
  playing: boolean;
  lastPlayed: string | null;
  savedEdit: boolean;
  opening: boolean;
  layers: boolean;
  onGrow?(): void;
  onReply?(): void;
  fourBars?: boolean;
  meter: MeterId;
  start: string;
  onClose(): void;
  onMatch(): void;
}

/** All actions operate on the live editor. A first listen is optional, never a gate. */
export function FirstNotes({
  follow,
  code,
  editor,
  playing,
  apply,
  lastPlayed,
  savedEdit,
  start,
  opening,
  meter,
  layers,
  onGrow,
  onReply,
  fourBars,
  onClose,
  onMatch,
}: Props) {
  const preview = usePreview();
  const plan = starterPlan(meter);
  const initial = opening ? pianoEnding(start) : null;
  const end = initial ? pianoEnding(code) : null;
  useEffect(() => {
    preview.stop();
  }, [code]);
  const comparison = compareStarter(code, meter);
  const baseline = comparison?.original;
  const target = firstLine(code, meter);
  const empty = emptyScore(code);
  const returning = savedEdit && lastPlayed === null;
  const heard = !empty && (lastPlayed === code || returning);
  const phrase = starterPhrase(code, meter);
  const noHeight = phrase && phrase.pitch !== "~" && !/\d$/.test(phrase.pitch);
  const endedLow = noHeight && heard && phrase ? phrase.pitch.toLowerCase() : null;
  const select = (range: { from: number; to: number }) => {
    if (!editor || editor.disposed || editor.getCode() !== code) return;
    preview.stop();
    editor.focusRanges([range]);
    editor.view.focus();
  };
  const add = (line: string) => {
    if (!editor || editor.disposed || editor.getCode() !== code) return;
    preview.stop();
    const next = addLine(code, line);
    apply(next);
  };
  const again = playing ? "Press Stop, then Play" : "Press Play";
  const newEnding = initial && end && (initial.cell !== end.cell || initial.first !== end.first);
  const endingMessage =
    end &&
    (heard && newEnding
      ? describeEnding(initial, end)
      : newEnding
        ? `${again} to hear your new ending with the other parts. Play also saves your edit.`
        : (heard
            ? playing
              ? "Press Stop. "
              : ""
            : "Press Play below the code. Listen for the piano in bar 4, then press Stop. ") +
          "Select the last note in mel, type " +
          end.next +
          " and press Play again. Will it sound higher or lower?");
  if (layers && phrase?.beat) {
    const from = code.lastIndexOf("~");
    return (
      <section
        aria-label="Two parts"
        data-testid="first-beat"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-accent/25 bg-lane-in px-4 py-3 text-sm"
      >
        <div className="min-w-[min(100%,16rem)] flex-1">
          <h2 className="mb-1 font-sans font-semibold">Hear the space in the beat</h2>
          <p aria-live="polite">
            {phrase.beat === "gap" ? (
              <>
                Press S beside Drums to listen to that part alone. <code>bd</code> is the kick drum,{" "}
                <code>hh</code> is the hi-hat and <code>~</code> leaves {plan.unit} {plan.gap} silent. Clear
                solo, replace <code>~</code> with <code>bd</code> and play again.
              </>
            ) : heard ? (
              `${playing ? "Press Stop. " : ""}${plan.kicks === 2 ? "Two kicks now. " : `${plan.kicks} kicks now. `}Which beat gives the piano more space? ${onReply ? "Copy your melody into a second bar and change its ending. The drums will keep playing the same beat." : "Try putting a rest somewhere else."}`
            ) : (
              `${again} to hear the extra kick.`
            )}
          </p>
        </div>
        {phrase.beat === "gap" && (
          <Button disabled={!editor} onClick={() => select({ from, to: from + 1 })}>
            Select ~
          </Button>
        )}
        {onReply && heard && (
          <Button disabled={!editor || playing} onClick={onReply}>
            Answer over this beat
          </Button>
        )}
        <IconButton label="Dismiss beat tip" icon={<X aria-hidden className="size-4" />} onClick={onClose} />
      </section>
    );
  }
  const pitchMessage =
    endedLow &&
    `You wrote ${endedLow}. Strudel plays that as ${endedLow}3. Try ${endedLow}4 and listen for the same note one octave higher.`;
  const scaled = !opening && !empty ? addPianoScale(code) : null;
  const message =
    (empty &&
      /\/\/.*\b(?:n|note|s)\s*\(/.test(code) &&
      "Strudel skips everything after // on a line. Move your part to a new line and press Play.") ||
    (scaled &&
      'To play the numbers as notes, add .scale("C4:major") after n(…). You’ll hear 0 as C, 1 as D and 2 as E. Then press Play.') ||
    (phrase?.beat && `${again} to hear the drums under your melody.`) ||
    pitchMessage ||
    endingMessage ||
    (heard &&
      onGrow &&
      (fourBars
        ? "Keep your four bars. Could the second phrase trace the first one backwards?"
        : "Keep these two bars as your opening. Imagine a reply, bring the opening back, then give it a new ending.")) ||
    (returning &&
      baseline &&
      "Compare your saved ending with the original. Listen to the last note of each. Which one would you keep?") ||
    (empty
      ? `The tempo sets the speed. Choose “Add ${plan.count} notes” for one note per ${plan.unit}, then press Play below the code.`
      : target
        ? heard
          ? playing
            ? "Press Stop. Can you pick out the highest note? It’s the last one, g4."
            : "Make the last note lower. Select g4 in Strudel, type c4, then press Play."
          : "Press Play below the code. Each name in the quotes is a note. Follow them from left to right, then press Stop."
        : heard
          ? comparison
            ? playing
              ? "Listen through the end of the bar. Did the last note move or disappear? Press Stop to compare."
              : `${comparison.effect} Which ending would you keep?`
            : "Try changing just one sound or note. Predict how it will sound, then play it again."
          : `${again} to hear your edit. A successful play saves a version you can return to.`);
  return (
    <section
      aria-label="First notes"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-accent/25 bg-lane-in px-4 py-3 text-sm"
      data-testid="first-notes"
    >
      <div className="min-w-[min(100%,16rem)] flex-1">
        <h2 className="mb-1 font-sans font-semibold">
          {end
            ? heard && newEnding
              ? "Listen back"
              : "Change the piano ending"
            : empty
              ? "Start a melody"
              : target
                ? heard
                  ? "Change one note"
                  : "Hear the line"
                : heard
                  ? "Listen back"
                  : "Try your edit"}
        </h2>
        <p aria-live="polite">{message}</p>
        {preview.error && (
          <p role="alert" className="text-issue">
            {preview.error}
          </p>
        )}
      </div>
      {end ? (
        <>
          {newEnding && (
            <Button
              disabled={!editor || playing}
              onClick={() => {
                if (editor && !editor.disposed && code === editor.getCode())
                  void preview.toggle({
                    id: "old-ending",
                    name: "Original piano ending",
                    draft: { ...editor.recordingSource(), code: start },
                    fromBar: 3,
                    bars: 2,
                    mutes: { muted: new Set(), solo: "mel" },
                  });
              }}
            >
              {preview.playing === "old-ending" ? "Stop original" : "Hear original"}
            </Button>
          )}
          <Button
            disabled={!editor || playing}
            onClick={() => {
              if (editor && !editor.disposed && code === editor.getCode())
                void preview.toggle({
                  id: "ending",
                  name: "Piano ending",
                  follow,
                  draft: editor.recordingSource(),
                  fromBar: 3,
                  bars: 2,
                  mutes: { muted: new Set(), solo: "mel" },
                });
            }}
          >
            {preview.playing === "ending" ? "Stop piano" : newEnding ? "Hear mine" : "Piano ending"}
          </Button>
          <Button disabled={!editor} onClick={() => select(end)}>
            Select last note
          </Button>
        </>
      ) : scaled ? (
        <Button
          disabled={!editor}
          onClick={() => {
            if (!editor || editor.disposed || editor.getCode() !== code) return;
            preview.stop();
            apply(scaled);
          }}
        >
          Add C major scale
        </Button>
      ) : empty ? (
        <Button disabled={!editor} onClick={() => add(plan.melody)}>
          Add {plan.count} notes
        </Button>
      ) : endedLow && phrase ? (
        <Button disabled={!editor} onClick={() => select(phrase.range)}>
          Select {phrase.pitch}
        </Button>
      ) : target ? (
        <Button disabled={!editor} onClick={() => select(target)}>
          Select g4
        </Button>
      ) : (
        baseline &&
        heard && (
          <>
            {(["original", "mine"] as const).map((id) => (
              <Button
                key={id}
                disabled={playing || !editor}
                onClick={() => {
                  if (editor && !editor.disposed && editor.getCode() === code)
                    void preview.toggle({
                      id,
                      ...(id === "mine" && { follow }),
                      name: id === "original" ? "First melody" : "My ending",
                      draft: { ...editor.recordingSource(), code: id === "original" ? baseline : code },
                      bars: 1,
                    });
                }}
              >
                {id === "original"
                  ? preview.playing === id
                    ? "Stop original"
                    : "Hear original"
                  : preview.playing === id
                    ? "Stop mine"
                    : "Hear mine"}
              </Button>
            ))}
            {!playing && !/\bdrums\s*:/.test(code) && (
              <>
                <Button disabled={!editor} onClick={onMatch}>
                  Match a new ending
                </Button>
                <Button disabled={!editor} onClick={() => add(plan.beat)}>
                  Add a beat
                </Button>
              </>
            )}
          </>
        )
      )}
      {onGrow && heard && (
        <Button size="sm" onClick={onGrow}>
          {fourBars ? "Answer four bars" : "Turn two bars into eight"}
        </Button>
      )}
      <IconButton label="Dismiss first notes" icon={<X aria-hidden className="size-4" />} onClick={onClose} />
    </section>
  );
}
