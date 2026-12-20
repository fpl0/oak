import { constDecls, labelledLines } from "@oak/content-kit";
import type { EditorHandle } from "@oak/strudel";
import { X } from "lucide-react";
import { usePreview } from "../lib/use-preview.ts";
import { Button, IconButton } from "../ui/kit/Button.tsx";

/** Only show the two extracts while the learner's arrangement still has the
 * form that came across from Write by ear. Arbitrary music remains editable. */
export function answerParts(code: string) {
  const part = labelledLines(code).find((line) => !line.muted && /^\w+:\s*arrange\(/.test(line.text));
  if (!part) return null;
  const m = /^\w+:\s*arrange\(\[(\d+),\s*(\w+)\],\s*\[(\d+),\s*(\w+)\]\)\s*;?$/.exec(part.text);
  if (!m || m[2] !== `${part.label}Call` || m[4] !== `${part.label}Reply`) return null;
  const first = Number(m[1]),
    last = Number(m[3]);
  if (first <= 0 || last <= 0 || first + last > 64) return null;
  const constants = constDecls(code);
  const reply = constants.find((c) => c.name === m[4]);
  if (!reply || !constants.some((c) => c.name === m[2])) return null;
  // Highlight the pitches or hits only, leaving the voice and its settings in place.
  const body = /^const\s+\w+\s*=\s*(?:note|n|s|sound)\(\s*(["'])([^"'\\\n]+)\1\s*\)/.exec(reply.text);
  const from = reply.from + (body ? reply.text.indexOf(body[1] ?? '"') + 1 : reply.text.indexOf("=") + 1);
  return {
    first,
    last,
    range: { from, to: body ? from + (body[2]?.length ?? 0) : reply.to },
    name: reply.name,
    label: part.label,
  };
}

export function AnswerGuide({
  editor,
  code,
  onClose,
  playing,
  loop,
  fromListening,
  explain,
  reason,
}: {
  editor: EditorHandle | null;
  code: string;
  onClose(): void;
  playing: boolean;
  loop: string | null;
  fromListening: string | undefined;
  explain: (() => void) | null;
  reason: string | undefined;
}) {
  const p = usePreview();
  const parts = answerParts(code);
  if (!parts) return null;
  const ready = !!editor && !editor.disposed && !playing;
  function hear(id: string, name: string, fromBar: number, bars: number) {
    if (!editor || editor.disposed || editor.getCode() !== code) return;
    void p.toggle({
      id,
      name,
      fromBar,
      bars,
      draft: editor.recordingSource(),
      mutes: { muted: new Set(), solo: null },
    });
  }
  return (
    <section
      aria-label="Call and answer"
      className="flex flex-wrap items-center gap-2 rounded-card border border-accent/25 bg-lane-in px-4 py-3 text-sm"
    >
      <p className="min-w-0 flex-[1_1_26ch]">
        Change one sound in <code>{parts.name}</code>.{" "}
        {loop
          ? `Play saves edits and repeats ${loop}. Hear both plays the call and reply once.`
          : "Press Play to hear the call and reply, then stop to revise. Play saves your edits."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!ready} onClick={() => hear("call", "Call", 0, parts.first)}>
          {p.playing === "call" ? "Stop call" : "Hear call"}
        </Button>
        <Button size="sm" disabled={!ready} onClick={() => hear("reply", "Reply", parts.first, parts.last)}>
          {p.playing === "reply" ? "Stop reply" : "Hear reply"}
        </Button>
        {loop && (
          <Button
            size="sm"
            disabled={!ready}
            onClick={() => hear("both", "Call and reply", 0, parts.first + parts.last)}
          >
            {p.playing === "both" ? "Stop both" : "Hear both"}
          </Button>
        )}
        <Button
          size="sm"
          disabled={!editor}
          onClick={() => {
            if (!editor || editor.disposed || editor.getCode() !== code) return;
            p.stop();
            editor.focusRanges([parts.range]);
            editor.view.focus();
          }}
        >
          Select my reply
        </Button>
        {explain && !reason && (
          <Button
            size="sm"
            onClick={() => {
              p.stop();
              explain();
            }}
          >
            Save and explain my choice
          </Button>
        )}
      </div>
      <IconButton
        label="Dismiss call and answer"
        icon={<X aria-hidden className="size-4" />}
        onClick={onClose}
      />
      {fromListening && (
        <details className="w-full text-text-2">
          <summary className="cursor-pointer">From the listening room</summary>
          <p className="whitespace-pre-wrap pt-1 [overflow-wrap:anywhere]">{fromListening}</p>
        </details>
      )}
      {reason && (
        <details className="w-full text-text-2">
          <summary className="cursor-pointer">Why I kept this version</summary>
          <p className="whitespace-pre-wrap pt-1 [overflow-wrap:anywhere]">{reason}</p>
        </details>
      )}
      {p.error && (
        <p role="alert" className="text-issue">
          {p.error}
        </p>
      )}
    </section>
  );
}
