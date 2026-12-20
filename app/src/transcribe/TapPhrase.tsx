import type { MeterId } from "@oak/content-kit";
import { useEffect, useRef, useState } from "react";
import { editableEditor } from "../lib/editors.ts";
import { peekOak } from "../lib/oak.ts";
import { Button } from "../ui/kit/Button.tsx";
import { auditionCount } from "./count-audition.ts";
import { type BarGrid, formatRate, type GridFeel } from "./grid.ts";
import { countedSpan } from "./recording-count.ts";
import { FOCUS_NAMES, type RecordingFocus } from "./recording-focus.ts";
import { retimeBar } from "./retime-taps.ts";
import { nearestTap, type TapVoice, tapPlan, tappedBar, tappedLine, withTaps } from "./tapped-line.ts";
import type { TranscribeTransport } from "./transport.ts";

export function TapPhrase({
  onListen,
  buffer,
  transport,
  grid,
  meter,
  grouping,
  feel,
  focus,
  editorId,
  untouchedStarter,
  bars,
}: {
  onListen(): void;
  buffer: AudioBuffer;
  transport: TranscribeTransport;
  grid: BarGrid;
  meter: MeterId;
  grouping: readonly number[] | undefined;
  feel: GridFeel;
  focus: RecordingFocus;
  editorId: string;
  untouchedStarter: string | null;
  bars: number;
}) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [voice, setVoice] = useState<TapVoice>("melody");
  const [held, setHeld] = useState({ bass: false, melody: false });
  const hold = voice !== "drums" && held[voice];
  const [proposal, offer] = useState<ReturnType<typeof retimeBar>>(null);
  const [tapped, setTapped] = useState(new Map<number, number[]>());
  const [mode, setMode] = useState<"tap" | "compare" | null>(null);
  const [step, setStep] = useState({ bar: -1, tick: -1 });
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const previous = useRef(new Map<TapVoice, string>());
  const parts = useRef(new Map<TapVoice, Map<number, number[]>>());
  const stop = useRef<(() => void) | null>(null);
  const read = useRef<(() => number) | null>(null);
  const request = useRef(0);
  const beat = useRef<HTMLButtonElement>(null);
  const captured = useRef<number[]>([]);
  const { rate, loop, time } = transport.state;
  const span = countedSpan(grid, buffer.duration, chosen ?? loop?.startS ?? time);
  function cancel() {
    request.current++;
    stop.current?.();
    stop.current = null;
    read.current = null;
    setMode(null);
  }
  const accents = grouping?.join("+");
  useEffect(() => {
    setMode(null);
    return () => {
      request.current++;
      stop.current?.();
      read.current = null;
      stop.current = null;
    };
  }, [rate, buffer, transport, focus, accents]);
  if (!span) return null;
  const { bar, start, sec } = span;
  const now = tapped.get(bar) ?? [];
  const plan = tapPlan(span, meter, feel, rate, mode === "compare", grouping);
  const ticks = plan.frames[0]?.ticks ?? [];
  const pickup = !!grid.pickupFraction;
  const line = tappedLine(tapped, bars - Number(pickup), pickup, meter, feel, voice, hold);
  const barText = tappedBar(meter, feel, now, voice, hold);
  const move = (offset: number) => {
    offer(null);
    setChosen(start + offset * sec);
    setMessage("");
  };

  function update(hits: number[]) {
    offer(null);
    onListen();
    setTapped((last) => {
      const next = new Map(last);
      if (hits.length) next.set(bar, hits);
      else next.delete(bar);
      return next;
    });
    setMessage("");
  }
  function tap() {
    if (mode !== "tap" || !read.current) return;
    const slot = nearestTap(ticks, read.current());
    if (slot === null || captured.current.includes(slot)) return;
    captured.current = [...captured.current, slot];
    update(captured.current);
  }
  async function play(compare: boolean) {
    if (!span) return;
    cancel();
    setMessage("");
    offer(null);
    captured.current = [];
    setStep({ bar: -1, tick: -1 });
    setMode(compare ? "compare" : "tap");
    transport.pause();
    const id = request.current;
    const oak = peekOak();
    const fail = () => {
      if (id !== request.current) return;
      setMessage("Couldn’t play the bar. Stop any recording and try again.");
      setMode(null);
    };
    let failed = false;
    try {
      if (!oak || !(await oak.unlock())) throw new Error();
      if (id !== request.current) return;
      onListen();
      stop.current = auditionCount(
        oak,
        buffer,
        tapPlan(span, meter, feel, rate, compare, grouping),
        (bar, tick) => {
          if (id === request.current) setStep({ bar, tick });
        },
        () => {
          if (id !== request.current) return;
          setMode(null);
          read.current = null;
          stop.current = null;
          if (!failed && !compare && !captured.current.length)
            setMessage("No taps caught. Try again on “Tap it back”, or choose the steps below.");
        },
        () => {
          failed = true;
          fail();
        },
        {
          focus,
          ...(compare && { starts: now }),
          clock: (timer) => {
            if (id !== request.current) return;
            read.current = timer;
            if (!compare) beat.current?.focus({ preventScroll: true });
          },
        },
      );
    } catch {
      fail();
    }
  }

  function insert() {
    if (!line) return;
    const editor = editableEditor(editorId);
    if (!editor) return setMessage("The editor is still opening. Try again in a moment.");
    const code = editor.getCode();
    const next = withTaps(code, line, previous.current.get(voice), untouchedStarter);
    offer(null);
    if (next === null) {
      const current = retimeBar(code, voice, bar + Number(pickup), bars, barText);
      offer(current);
      return setMessage(
        `You already have a ${voice}: line. ` +
          (current
            ? "Try the new rhythm with your existing pitches."
            : "Keep it and copy just this bar where you want it."),
      );
    }
    if (next !== code) editor.setCode(next, { undoable: true });
    previous.current.set(voice, line);
    parts.current.set(voice, tapped);
    const token = voice === "drums" ? "hh" : voice === "bass" ? "c3" : "c4";
    let start = 0;
    while (start < code.length && code[start] === next[start]) start++;
    const from = next.indexOf(token, next === code ? next.indexOf(line) : start);
    if (from >= 0) editor.focusRanges([{ from, to: from + token.length }]);
    editor.view.focus();
    editor.view.dom.scrollIntoView({ block: "nearest" });
    setMessage(
      `Your ${voice} rhythm is in the editor. Change the sounds one at a time. Undo restores the previous draft.`,
    );
  }

  if (!open)
    return (
      <Button
        size="sm"
        onClick={() => {
          setChosen(start);
          if (!tapped.size && !parts.current.size) setVoice(focus === "low" ? "bass" : "melody");
          setOpen(true);
        }}
      >
        Tap a rhythm
      </Button>
    );

  return (
    <section className="w-full space-y-2 rounded-control border border-border p-3" aria-label="Tap a rhythm">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-text">Tap a rhythm · bar {bar + 1}</h3>
        <span>
          {FOCUS_NAMES[focus]} · {formatRate(rate)}
        </span>
        <Button size="sm" disabled={!!mode || bar === 0} onClick={() => move(-1)}>
          Previous bar
        </Button>
        <Button
          size="sm"
          disabled={!!mode || start + 2 * sec > buffer.duration + 1e-6}
          onClick={() => move(1)}
        >
          Next bar
        </Button>
        <Button
          size="sm"
          variant="link"
          onClick={() => {
            cancel();
            offer(null);
            setOpen(false);
          }}
        >
          Close taps
        </Button>
      </div>
      <p>
        One bar to count, one to listen, one to tap. When the music drops out, tap the part from memory. Use
        the pad or press Space on it.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" onClick={() => (mode ? cancel() : void play(false))}>
          {mode ? "Stop taps" : "Listen then tap"}
        </Button>
        <button
          type="button"
          ref={beat}
          disabled={mode !== "tap"}
          className="touch-none select-none rounded-control border border-control-border px-6 py-2 font-semibold text-text disabled:opacity-60 data-[ready=true]:bg-accent data-[ready=true]:text-on-accent"
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              if (!e.repeat) tap();
            }
          }}
          onPointerDown={(e) => {
            if (e.button === 0) tap();
          }}
          onClick={(e) => {
            if (e.detail === 0) tap();
          }}
          data-ready={mode === "tap" && step.bar === 2}
        >
          Tap here
        </button>
        <strong role="status">
          {mode
            ? (plan.frames[step.bar]?.label ?? "Preparing…")
            : `${now.length} ${now.length === 1 ? "start" : "starts"}`}
        </strong>
        <Button size="sm" disabled={!!mode || !now.length} onClick={() => void play(true)}>
          Hear my taps with the recording
        </Button>
      </div>
      <fieldset className="flex flex-wrap gap-1" aria-label="Adjust the starts">
        {ticks.map(({ label, at }, i) => (
          <button
            key={at}
            type="button"
            className="min-w-7 rounded-control border border-border bg-control px-1 py-1 text-center tabular-nums aria-pressed:bg-accent aria-pressed:text-on-accent aria-current:outline-2 aria-current:outline-offset-1 aria-current:outline-accent"
            aria-pressed={now.includes(i)}
            aria-label={`Step ${i + 1} · ${label}`}
            aria-current={mode && i === step.tick ? "step" : undefined}
            disabled={!!mode}
            onClick={() => update(now.includes(i) ? now.filter((n) => n !== i) : [...now, i])}
          >
            {label}
          </button>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <label>
          Write as{" "}
          <select
            className="rounded-control border border-border bg-control px-2 py-1"
            value={voice}
            disabled={!!mode}
            onChange={(e) => {
              offer(null);
              const next = e.currentTarget.value as TapVoice;
              // The first choice assigns unlabelled taps. Once a line is
              // written, each instrument has its own independent rhythm.
              if (parts.current.size) {
                parts.current.set(voice, tapped);
                setTapped(parts.current.get(next) ?? new Map());
                setMessage(`Working on ${next}. Your ${voice} taps are still here when you switch back.`);
              } else setMessage("");
              setVoice(next);
            }}
          >
            <option value="melody">Melody</option>
            <option value="bass">Bass</option>
            <option value="drums">Drums</option>
          </select>
        </label>
        {voice !== "drums" && (
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={hold}
              disabled={!!mode}
              onChange={() => {
                offer(null);
                setMessage("");
                setHeld({ ...held, [voice]: !hold });
              }}
            />
            Hold to next tap
          </label>
        )}
        <code className="break-all text-text">{barText}</code>
        <Button
          size="sm"
          variant="link"
          disabled={!now.length || !!mode}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(barText);
              setMessage(`Copied bar ${bar + 1}. Paste inside the brackets for that bar.`);
            } catch {
              setMessage("Select the notes here and copy them into the brackets for this bar.");
            }
          }}
        >
          Copy this bar
        </Button>
        <Button size="sm" variant="link" disabled={!now.length || !!mode} onClick={() => update([])}>
          Clear this bar
        </Button>
        <Button size="sm" disabled={!line || !!mode} onClick={insert}>
          Write my rhythm in Strudel
        </Button>
      </div>
      <p className="text-xs">
        Taps snap to the nearest step. Select steps to adjust them.{" "}
        {voice === "drums"
          ? "hh is a hi-hat."
          : `${voice === "bass" ? "c3" : "c4"} stands in for each pitch.`}{" "}
        {hold
          ? "Each note lasts until the next tap or the bar line. @3 gives it three steps."
          : "~ leaves a gap."}{" "}
        Tap all the bars you want, write them together, then change the notes.{" "}
        {tapped.size
          ? `Writing includes ${tapped.size === 1 ? "bar" : "bars"} ${[...tapped.keys()]
              .sort((a, b) => a - b)
              .map((n) => n + 1)
              .join(", ")}.`
          : ""}
      </p>
      {!line && tapped.size > 0 && (
        <p>Some taps are beyond the end of the draft. Increase its length to include them.</p>
      )}
      {message && <p role="status">{message}</p>}
      {proposal && (
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-border p-2 text-text">
          <span>
            Bar {bar + 1} · <code>{proposal.before}</code> → <code>{proposal.after}</code>
          </span>
          <Button
            size="sm"
            onClick={() => {
              const editor = editableEditor(editorId);
              offer(null);
              if (
                !editor ||
                editor.disposed ||
                editor.getCode() !== proposal.code ||
                retimeBar(proposal.code, voice, bar + Number(pickup), bars, barText)?.next !== proposal.next
              )
                return setMessage("Your draft changed. Write the rhythm again to see a fresh comparison.");
              editor.setCode(proposal.next, { undoable: true });
              parts.current.set(voice, tapped);
              editor.focusRanges([{ from: proposal.from, to: proposal.from + proposal.after.length }]);
              editor.view.focus();
              editor.view.dom.scrollIntoView({ block: "nearest" });
              setMessage(
                `Only bar ${bar + 1} changed. Play to hear it or undo to restore the earlier rhythm.`,
              );
            }}
          >
            Change only bar {bar + 1}
          </Button>
          <Button
            size="sm"
            variant="link"
            onClick={() => {
              offer(null);
              setMessage("");
            }}
          >
            Keep my rhythm
          </Button>
        </div>
      )}
    </section>
  );
}
