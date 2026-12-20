import { labelledLines, type MeterId } from "@oak/content-kit";
import { normalize } from "@oak/grader";
import type { EditorHandle } from "@oak/strudel";
import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeCode } from "../lib/grader-client.ts";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import {
  arrangedParts,
  eightBarSources,
  eightBars,
  fourBarAnswer,
  fourBarPart,
  phrasePart,
  phraseSlots,
  separatePart,
  varyReturn,
} from "./eight-bars.ts";

import { checkGrowth, readArrangement } from "./phrase-check.ts";

interface Actions {
  open: boolean;
  meter: MeterId;
  canSpread: boolean;
  four: boolean;
  cut: boolean;
  code: string;
  editor: EditorHandle | null;
  apply(code: string): boolean;
  setLength(n: number): void;
  playing: boolean;
}

const clips = [
  { id: "question", name: "Call and reply", fromBar: 0 },
  { id: "home", name: "Return and ending", fromBar: 4 },
] as const;

async function read(code: string, meter: MeterId, signal: AbortSignal) {
  const events = await analyzeCode(code, { mode: "capstone", bars: 8, lint: null, meter }, signal);
  if (!events.ok) throw Error(events.error.message);
  return normalize(events, { meter }).all;
}
type Plan = NonNullable<ReturnType<typeof separatePart>>;
type Reading = ReturnType<typeof readArrangement>;
type Checked = Exclude<ReturnType<typeof checkGrowth>, { error: string }>;

export function EightBars({
  code,
  editor,
  apply,
  setLength,
  playing,
  meter,
  canSpread,
  open,
  four,
  cut,
}: Actions) {
  const sources = eightBarSources(code);
  const size = four ? 4 : 2;
  const [picked, pick] = useState<string | undefined>();
  const choices = useMemo(() => arrangedParts(code, size), [code, size]);
  const chosen = choices.find((p) => p.call.name === picked);
  const current = chosen?.call.name;
  const piece = four ? fourBarPart(code, current) : phrasePart(code, current);
  const track = current ?? piece?.call.name;
  const [whole, setWhole] = useState(false);
  const [key, setKey] = useState<number | null>(null);
  const [issue, setIssue] = useState("");
  const focus = useRef<{ code: string; from: number; to: number } | null>(null);
  const preview = usePreview();
  const readyForRead = !!editor && !editor.disposed && editor.getCode() === code;
  const [reading, setReading] = useState<{ code: string; name: string; result: Reading } | null>(null);
  const [choice, setChoice] = useState<{ plan: Plan; check: Checked } | null>(null);
  const [checking, setChecking] = useState(false);
  const work = useRef<AbortController | null>(null);
  const checked = reading?.code === code && reading.name === track ? reading.result : null;
  useEffect(() => {
    setIssue("");
    setChoice(null);
    setChecking(false);
    const ctrl = new AbortController();
    work.current = ctrl;
    const timer = setTimeout(() => {
      if (!piece || !open || !readyForRead) return;
      void read(code, meter, ctrl.signal)
        .then((events) => {
          if (!ctrl.signal.aborted)
            setReading({ code, name: piece.call.name, result: readArrangement(piece, events) });
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setReading(null);
        });
    }, 220);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [code, meter, key, open, readyForRead, four, track]);
  const part = sources.find((p) => p.index === key) ?? sources.find((p) => p.name === "mel") ?? sources[0];
  const ready = readyForRead;
  function arrange(plan: Plan, check: Checked) {
    if (!ready || !apply(plan.code)) {
      setIssue("Wait for the editor to catch up, then try again.");
      return;
    }
    setLength(8);
    pick(plan.edit.call.name);
    const section = plan.target === "ending" && plan.edit.length === 2 ? plan.edit.ending : plan.edit.reply;
    const notes = whole ? phraseSlots(section.expr, section.decl.to - section.expr.length)?.literal : null;
    focus.current = { code: plan.code, ...(notes ?? check.selection) };
    setReading({ code: plan.code, name: plan.edit.call.name, result: check.heard });
  }
  async function grow(index: number | string) {
    const separate = typeof index === "string";
    const plan = separate
      ? separatePart(code, size, index)
      : four
        ? fourBarAnswer(code, index)
        : eightBars(code, index);
    const ctrl = work.current;
    if (!ctrl || !plan || !ready || !open || ctrl.signal.aborted) return;
    setIssue("");
    setChecking(true);
    try {
      const original = await read(code, meter, ctrl.signal);
      if (ctrl.signal.aborted) return;
      const arranged = await read(plan.code, meter, ctrl.signal);
      if (ctrl.signal.aborted || editor?.getCode() !== code) return;
      const check = checkGrowth(plan.edit, original, arranged, plan.target);
      if ("error" in check) {
        setIssue(check.error);
        return;
      }
      if (separate && check.changedAt !== -1) {
        setIssue("Making this part independent would change the sound. Your code is untouched.");
        return;
      }
      if (!separate && (check.changedAt >= 2 || check.shared)) setChoice({ plan, check });
      else arrange(plan, check);
    } catch {
      if (!ctrl.signal.aborted)
        setIssue("Oak couldn’t play both patterns. Check your code with Play before arranging.");
    } finally {
      if (!ctrl.signal.aborted) setChecking(false);
    }
  }
  const select = (span: { from: number; to: number }) => {
    if (!editor || editor.disposed || editor.getCode() !== code) return;
    preview.stop();
    editor.focusRanges([{ from: span.from, to: span.to }]);
    editor.view.focus();
  };
  useEffect(() => {
    preview.stop();
    preview.clearError();
    const planned = focus.current;
    if (planned && planned.code === code && ready) {
      focus.current = null;
      select(planned);
    }
  }, [code, ready]);
  const choosePart = choices.length > 1 && track && (
    <label className="flex items-center gap-2">
      Part to vary
      <select
        className="h-8 rounded-control border border-border bg-control px-2 text-text"
        value={track}
        onChange={(e) => {
          preview.stop();
          pick(e.target.value);
        }}
      >
        {choices.map((p) => (
          <option key={p.call.name} value={p.call.name}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
  if (!piece && chosen?.links.length) {
    return (
      <div className="flex flex-col items-start gap-2 py-2" data-testid="linked-part">
        {choosePart}
        <p>
          <code>{chosen.links.map((link) => link.name).join(" and ")}</code>{" "}
          {chosen.links.length === 1 ? "follows" : "follow"} <code>{chosen.call.name}</code>. Make a copy to
          change the music here while keeping the opening.
        </p>
        <Button
          size="sm"
          disabled={playing || !ready || checking}
          onClick={() => void grow(chosen.call.name)}
        >
          {checking ? "Checking the pattern…" : `Vary ${chosen.name} separately`}
        </Button>
        {issue && <p role="alert">{issue}</p>}
      </div>
    );
  }
  if (!piece) {
    if (!part) return null;
    return (
      <div
        className="flex flex-wrap items-center gap-2 border-t border-border py-2"
        data-testid="start-eight-bars"
      >
        <p className="min-w-[min(100%,19rem)] flex-1">
          {four
            ? "Keep the first four bars. Start the next four with a copy. Turn the melody around or leave a longer rest before it comes home."
            : "Make a short piece. Your two bars return after a reply. Edit the reply and ending separately. The other parts can drop out later."}
        </p>
        {sources.length > 1 && (
          <label className="flex items-center gap-1">
            Part to vary
            <select
              className="h-8 rounded-control border border-border bg-control px-2 text-text"
              value={part.index}
              onChange={(e) => setKey(Number(e.target.value))}
            >
              {sources.map((s) => (
                <option key={s.index} value={s.index}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button
          size="sm"
          id="grow-to-eight"
          disabled={!editor || playing || checking}
          onClick={() => (choice ? arrange(choice.plan, choice.check) : void grow(part.index))}
        >
          {checking
            ? "Checking the pattern…"
            : choice?.check.span
              ? `Use only bars 1–${size}`
              : choice
                ? "Use the repeating bar"
                : four
                  ? "Write a four-bar answer"
                  : "Grow to eight bars"}
        </Button>
        {choice && (
          <div role="status" className="flex w-full flex-wrap items-center gap-2 text-text">
            {choice.check.span && (
              <>
                <span>
                  Your pattern changes in bar {choice.check.changedAt + 1}. The short arrangement would leave
                  out everything after bar {size}.
                </span>
                <Button
                  size="sm"
                  disabled={playing}
                  onClick={() => {
                    if (choice.check.span) setLength(choice.check.span);
                  }}
                >
                  Keep the pattern · show {choice.check.span} bars
                </Button>
              </>
            )}
            {choice.check.shared && (
              <p>
                {four
                  ? "The selected note plays more than once in the reply. Each change affects every repeat."
                  : "The selected note plays in both bars. Changing it will change bars 3 and 4 together."}{" "}
                {canSpread && "Choose Spread over two bars above to give the reply a different last bar."}
              </p>
            )}
            <Button size="sm" variant="link" onClick={() => setChoice(null)}>
              Cancel
            </Button>
          </div>
        )}
        {playing && <span>Stop to arrange.</span>}
        {issue && <p role="alert">{issue}</p>}
      </div>
    );
  }
  const solo = labelledLines(code).filter((l) => !l.muted).length === 1;
  const selection = (part: typeof piece.call, note?: { from: number; to: number }) => {
    const literal = phraseSlots(part.expr, part.decl.to - part.expr.length)?.literal;
    return whole && literal ? literal : (note ?? part);
  };
  const reply = checked?.replyChanged;
  const ending = checked?.endingChanged;
  const hear = (clip: (typeof clips)[number]) => {
    const draft = editor?.recordingSource();
    if (!draft || draft.code !== code) {
      setIssue("Wait for the editor to catch up, then try again.");
      return;
    }
    setIssue("");
    void preview.toggle({ ...clip, bars: 4, draft });
  };
  const warning = cut && (
    <p className="text-text">
      Each <code>[{size}, name]</code> plays only the first {size === 2 ? "two" : "four"} bars of that
      pattern. Later notes stay in the code and won’t sound here.
    </p>
  );
  const selectWhole = (
    <label className="flex flex-wrap items-center gap-2">
      <input
        type="checkbox"
        className="accent-accent"
        checked={whole}
        onChange={(e) => setWhole(e.currentTarget.checked)}
      />
      Select the whole pattern
      <span className="text-xs">
        {whole
          ? "Choose a section to rewrite everything inside its quotes."
          : "Choose a section to edit its last sound."}
      </span>
    </label>
  );
  if (piece.length === 4)
    return (
      <div className="flex flex-col gap-2 py-2" data-testid="four-bar-answer">
        {choosePart}
        <p>
          Each name after <code>const</code> holds music. <code>arrange</code> plays the four-bar call, then
          the reply.
        </p>
        {warning}
        {selectWhole}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => select(selection(piece.call, checked?.call.selected))}>
            1–4 · Call
          </Button>
          <Button size="sm" onClick={() => select(selection(piece.reply, checked?.reply.selected))}>
            5–8 · Reply
          </Button>
        </div>
        <p className="text-text">
          {reply
            ? "Hear where your reply leaves the call. Does the last note feel settled? Press Play to hear and save all eight bars."
            : "Try reversing the pitch direction in the second four bars. Keep the rhythm so the two phrases sound related."}
        </p>
        <div className="flex flex-wrap gap-2">
          {clips.map((clip, i) => (
            <Button
              key={clip.id}
              size="sm"
              disabled={!editor || playing}
              aria-pressed={preview.playing === clip.id}
              onClick={() => hear(clip)}
            >
              {preview.playing === clip.id ? "Stop" : i === 0 ? "Hear call" : "Hear reply"}
            </Button>
          ))}
          <span className="self-center text-xs">
            One pass. Press Play in the editor to save all eight bars.
          </span>
        </div>
        {(issue || preview.error) && <p role="alert">{issue || preview.error}</p>}
      </div>
    );
  return (
    <div className="flex flex-col gap-2 py-2" data-testid="eight-bars">
      {choosePart}
      {warning}
      <p>
        Each name after <code>const</code> holds music. <code>arrange</code> plays them in order.{" "}
        {piece.shared ? (
          <>
            Change <code>{piece.call.name}</code> to change both the opening and its return.
          </>
        ) : piece.conflict ? (
          <>
            Another part repeats the Call here. For one label on the chart, rename{" "}
            <code>{piece.returning?.name}</code> to <code>{piece.variation}</code> in its definition and in{" "}
            <code>arrange</code>.
          </>
        ) : piece.returning ? (
          <>
            Change one note in <code>{piece.returning.name}</code>. What still connects the return to the
            opening?
          </>
        ) : (
          <>Listen to bars 5–6. What still connects them to the opening?</>
        )}
      </p>
      {selectWhole}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => select(selection(piece.call, checked?.call.selected))}>
          {piece.shared ? "1–2 and 5–6 · Call" : "1–2 · Call"}
        </Button>
        <Button size="sm" onClick={() => select(selection(piece.reply, checked?.reply.selected))}>
          3–4 · Reply
        </Button>
        {piece.shared ? (
          <Button
            size="sm"
            disabled={playing || !ready}
            onClick={() => {
              const plan = varyReturn(code, piece.call.name);
              if (!plan || !apply(plan.code)) {
                setIssue("Couldn’t separate the return. Check the names and try again.");
                return;
              }
              setIssue("");
              const move = plan.selection.decl.to - piece.call.decl.to;
              const old = selection(piece.call, checked?.call.selected);
              const shifted = { from: old.from + move, to: old.to + move };
              focus.current = { code: plan.code, from: shifted.from, to: shifted.to };
            }}
          >
            Vary 5–6 separately
          </Button>
        ) : (
          piece.returning && (
            <Button
              size="sm"
              onClick={() =>
                piece.returning && select(selection(piece.returning, checked?.returning.selected))
              }
            >
              5–6 · Return
            </Button>
          )
        )}
        <Button size="sm" onClick={() => select(selection(piece.ending, checked?.ending.selected))}>
          7–8 · Ending
        </Button>
      </div>
      <p className="text-text">
        {!checked
          ? "Listen for where the reply and ending change the opening."
          : !reply && piece.reply.expr !== piece.call.expr
            ? "The reply still sounds like the opening. Select 3–4 · Reply to find a note that plays in these bars."
            : !reply
              ? `Try a new last note or a rest (~) in ${piece.reply.name}. What makes the reply sound different?`
              : !ending
                ? `Change ${piece.ending.name} to bring the piece to a clear stop. Try leaving a little silence after the last sound.`
                : solo
                  ? "Play the return and ending once. What tells you the piece is over? Try a longer last note or a longer rest. Compare both endings by bar in Final listen after you play the piece."
                  : "Play the return and ending once. What tells you the piece is over? After a full play, open Arrange sections to leave one player out of the reply."}
      </p>
      <div className="flex flex-wrap gap-2">
        {clips.map((clip) => (
          <Button
            key={clip.id}
            size="sm"
            disabled={!editor || playing}
            aria-pressed={preview.playing === clip.id}
            onClick={() => hear(clip)}
          >
            {preview.playing === clip.id ? "Stop" : `Hear ${clip.name.toLowerCase()}`}
          </Button>
        ))}
        <span className="self-center text-xs">
          One pass. Press Play in the editor to save all eight bars.
        </span>
      </div>
      {(issue || preview.error) && <p role="alert">{issue || preview.error}</p>}
    </div>
  );
}
