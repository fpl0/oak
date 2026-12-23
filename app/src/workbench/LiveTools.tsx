import { type CodeRange, labelledLines } from "@oak/content-kit";
import {
  applyPhrase,
  completionTail,
  type EditorHandle,
  type EvalOutcome,
  type LessonCtx,
  type PreviewTimeline,
  selectedPhrase,
} from "@oak/strudel";
import { bpmToCps, tempoOfCode } from "@oak/theory";
import {
  AudioLines,
  Brackets,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Headphones,
  ListMusic,
  ListRestart,
  RotateCcw,
  Square,
  X,
} from "lucide-react";
import {
  type CSSProperties,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { pulseWeight } from "../lib/meter.ts";
import type { WorkbenchClock } from "./clock.ts";
import { overlaps } from "./code-roles.ts";
import { alternationBars } from "./lines.ts";
import { atomAt, barHits, barPhrase, cursorPart, pitchChoices, rhythmChoices } from "./live-score.ts";
import type { WorkbenchModel } from "./model.ts";
import { PhraseListen } from "./PhraseListen.tsx";
import { studioPartInk } from "./palette.ts";

export interface LiveToolsApi {
  cursor(range: CodeRange): void;
  run(outcome: EvalOutcome): void;
  heard(source: string): void;
}
interface Props {
  api: Ref<LiveToolsApi>;
  editor: EditorHandle;
  code: string;
  ctx: LessonCtx;
  model: WorkbenchModel | null;
  clock: WorkbenchClock;
  practice: number;
  showPartColors?: boolean;
  playing: boolean;
  playedCode: string | null;
  loop: boolean;
  loopStart: number | null;
  unlocked: ReadonlySet<string>;
}

export function LiveTools({
  api,
  editor,
  code,
  ctx,
  model,
  clock,
  practice,
  showPartColors,
  playing,
  playedCode,
  loop,
  loopStart,
  unlocked,
}: Props) {
  const [range, setRange] = useState<CodeRange>(() => editor.view.state.selection.main);
  const [expanded, setExpanded] = useState(true);
  const [barChoice, chooseBar] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [hearing, setHearing] = useState(false);
  const [preview, setPreview] = useState<{
    timeline: PreviewTimeline;
    side: "original" | "variation";
  } | null>(null);
  const [mix, setMix] = useState(false);
  const [trial, setTrial] = useState<string | null>(null);
  const [follow, setFollow] = useState(false);
  const [queued, setQueued] = useState<{ at: number; source: string } | null>(null);
  const boundary = queued?.at ?? null;
  const isQueued = queued?.source === code;
  const [runs, setRuns] = useState<string[]>([]);
  const generation = useRef(0);
  const head = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLElement>(null);
  const latest = runs[0];
  const revert = boundary !== null && playedCode !== null ? playedCode : latest === code ? runs[1] : latest;
  const synced = playedCode === code && !isQueued;
  const playback = !playing ? null : isQueued ? "Queued" : synced ? "Playing" : "Draft";
  const score = model?.code === code ? model : null;
  const cursor = useMemo(() => cursorPart(code, range, score, barChoice), [code, range, score, barChoice]);
  const { events, track, hit, bar: hitBar, line } = cursor;
  const partIndex = showPartColors && track && model ? model.tracks.indexOf(track) : -1;
  const pulses = model?.meter.unitsPerBar ?? 4;
  const bars = score?.bars ?? Math.max(ctx.loopBars, alternationBars(code));
  const bar = Math.min(Math.max(0, bars - 1), barChoice ?? hitBar);
  const hits = useMemo(() => barHits(events, bar), [events, bar]);
  // Keep the last rhythm still while the worker is checking the draft.
  // Never reuse its text offsets for a click, highlight or selection.
  const updating = !score && !!model && !!track && !!code.trim();
  const displayedHits = useMemo(
    () =>
      updating
        ? barHits(
            model.events.filter((e) => !e.band && e.track === track),
            bar,
          )
        : hits,
    [updating, model, track, bar, hits],
  );
  const barSelection = useMemo(() => barPhrase(code, hits), [code, hits]);
  const phrase = useMemo(() => {
    if (range.from === range.to || editor.disposed || editor.getCode() !== code) return null;
    const current = selectedPhrase(editor.view.state);
    return current?.from === range.from && current.to === range.to ? current : null;
  }, [code, range, editor]);
  const variation = phrase?.variants.find((v) => v.text === trial);
  // The comparison opens below the code and can shorten its viewport.
  // Reveal the original phrase again without changing focus or selection.
  const comparing = !!variation;
  useEffect(() => {
    if (comparing && !editor.disposed) editor.view.dispatch({ scrollIntoView: true });
  }, [comparing, editor]);
  const atom = atomAt(code, range);
  const onBar = bar === hitBar;
  const choices = onBar ? pitchChoices(code, range, score, ctx.key, cursor) : null;
  const rhythm = onBar ? rhythmChoices(code, range, unlocked, hit) : [];
  const part = line ?? labelledLines(code).find((l) => !l.muted && l.label === track);
  const lineRange = part ? { from: part.from, to: part.from } : range;
  const cps = (score?.cps ?? bpmToCps(tempoOfCode(code, ctx.meter) ?? ctx.defaultBpm, ctx.meter)) * practice;
  const stop = useCallback(() => {
    generation.current++;
    editor.audition?.stop();
    setHearing(false);
    setMix(false);
    setPreview(null);
    setStatus("");
  }, [editor]);
  useEffect(() => {
    stop();
    setTrial(null);
    // Applying a whole draft can remap the cursor without a selection transaction.
    const selection = editor.view.state.selection.main;
    setRange((old) => (old.from === selection.from && old.to === selection.to ? old : selection));
    return () => {
      generation.current++;
      editor.audition?.stop();
    };
  }, [code, editor, stop]);
  useImperativeHandle(
    api,
    () => ({
      cursor(next) {
        if (mix) stop();
        setTrial(null);
        setFollow(false);
        setRange(next);
        chooseBar(null);
      },
      run(outcome) {
        stop();
        setTrial(null);
        if (!outcome.ok) return;
        setQueued(
          outcome.switchCycle === undefined ? null : { at: outcome.switchCycle, source: outcome.code },
        );
      },
      heard(source) {
        setRuns((prev) => (prev[0] === source ? prev : [source, ...prev.slice(0, 1)]));
      },
    }),
    [stop, mix],
  );

  // Moving the loop is an explicit choice of which bar to inspect.
  // A subsequent caret move still takes priority over automatic following.
  useEffect(() => {
    if (loopStart !== null) {
      chooseBar(loopStart);
      setFollow(true);
    } else setFollow(false);
  }, [loopStart]);

  useEffect(() => {
    if (!playing) {
      setQueued(null);
      if (!loop) setFollow(false);
    }
    const paint = (frame: ReturnType<WorkbenchClock["get"]>) => {
      const cycle = frame.audibleCycle;
      if (boundary !== null && cycle >= boundary) setQueued(null);
      if (!head.current) return;
      const current = Math.floor(cycle) % bars;
      if (follow && synced && frame.playing && cycle >= 0 && current !== bar) chooseBar(current);
      const active = synced && frame.playing && cycle >= 0 && current === bar;
      head.current.hidden = !active;
      if (active) head.current.style.left = `${(cycle % 1) * 100}%`;
    };
    paint(clock.get());
    return clock.subscribe(paint);
  }, [bar, bars, boundary, clock, playing, synced, follow, loop]);

  const hear = useCallback(
    (
      selected: CodeRange,
      mode: "line" | "token" | "auto" = "auto",
      which = bar,
      onset?: number,
      replacement?: string,
      compareBar = false,
    ) => {
      if (!editor.audition || editor.disposed) return;
      const seq = ++generation.current;
      setStatus("");
      setPreview(null);
      setHearing(true);
      setMix(compareBar);
      void editor.audition
        .hear({
          range: selected,
          cps,
          bars,
          bar: which,
          compareBar,
          line: mode === "line",
          atom: mode === "token",
          ...(onset === undefined ? {} : { onset }),
          ...(replacement === undefined ? {} : { replacement }),
          onStart(timeline) {
            if (mode === "auto" && selected.from !== selected.to && seq === generation.current)
              setPreview({
                timeline,
                side: compareBar || replacement === undefined ? "original" : "variation",
              });
          },
        })
        .then((message) => {
          if (seq !== generation.current) return;
          setStatus(message);
          setPreview(null);
          setHearing(false);
          setMix(false);
        });
    },
    [editor, cps, bar, bars],
  );
  // The sound switch is already in the audio queue. Paint the second
  // excerpt from the same clock, including after a background tab resumes.
  useEffect(() => {
    const next = preview?.timeline.variation;
    if (!preview || !next) return;
    let id = 0;
    const paint = () => {
      if (preview.timeline.now() >= next.at) {
        setPreview({
          side: "variation",
          timeline: { cues: next.cues, now: () => preview.timeline.now() - next.at },
        });
      } else id = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(id);
  }, [preview]);

  const compareMix = useCallback(() => {
    if (mix) return stop();
    if (playing || !phrase || editor.disposed || editor.getCode() !== code) return;
    const take = variation ?? phrase.variants[0];
    if (!take) return;
    setExpanded(true);
    setTrial(take.text);
    hear(range, "auto", bar, undefined, take.text, true);
  }, [mix, stop, playing, phrase, editor, code, variation, hear, range, bar]);
  const hearCursor = useCallback(() => {
    const selection = editor.view.state.selection.main;
    if (selection.empty && !atom) hear(lineRange, "line");
    else if (atom?.text === "~") {
      stop();
      setStatus("This is a rest. Choose Line to hear it in time.");
    } else hear(selection);
  }, [atom, editor, hear, lineRange, stop]);
  const canQueue = playing && !loop && !ctx.pickupStart;
  const discard = useCallback(() => {
    setTrial(null);
    stop();
    if (!editor.disposed) editor.view.focus();
  }, [editor, stop]);
  const queue = useCallback(() => {
    if (!canQueue || editor.disposed || !editor.playing) {
      setStatus("Play the full sketch first to queue an edit.");
      return;
    }
    setStatus("Preparing…");
    void editor.evaluate({ nextBar: true });
  }, [canQueue, editor]);
  useEffect(() => {
    const dom = editor.view.dom;
    const controls = panel.current;
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === "Escape" && (hearing || status || variation)) {
        discard();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === "Enter" && mod && e.shiftKey && !e.altKey && phrase && !loop) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) compareMix();
        return;
      }
      if (e.key !== "Enter" || !e.altKey || Boolean(mod) === e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (mod) queue();
      else hearCursor();
    };
    dom.addEventListener("keydown", key, true);
    controls?.addEventListener("keydown", key, true);
    return () => {
      dom.removeEventListener("keydown", key, true);
      controls?.removeEventListener("keydown", key, true);
    };
  }, [editor, hearCursor, hearing, queue, status, variation, discard, phrase, compareMix, loop]);
  const compare = (text: string) => {
    if (editor.disposed || editor.getCode() !== code) return;
    setTrial(text);
    hear(range, "auto", bar, undefined, text);
  };
  const pageTo = (index: number) => {
    if (mix) stop();
    setFollow(false);
    chooseBar(index);
  };
  const edit = (text: string, pitch = false) => {
    if (!atom || editor.disposed || editor.getCode() !== code || editor.editableRanges() !== null) return;
    const { from, to } = atom;
    const end = from + text.length;
    if (atom.text !== text)
      editor.view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from, head: end },
        userEvent: "input.apply",
        scrollIntoView: true,
      });
    editor.view.focus();
    chooseBar(bar);
    // Audition from the newly inserted token after React has cleared
    // pending previews of the previous text.
    const expected = code.slice(0, from) + text + code.slice(to);
    if (text !== "~" && !playing)
      requestAnimationFrame(() => {
        if (!editor.disposed && editor.getCode() === expected)
          hear({ from, to: end }, pitch ? "token" : "auto", bar);
      });
  };
  const restore = () => {
    if (
      revert === undefined ||
      editor.disposed ||
      editor.getCode() !== code ||
      editor.editableRanges() !== null
    )
      return;
    stop();
    editor.setCode(revert);
    editor.view.focus();
    if (editor.playing && !loop) void editor.evaluate();
  };
  const exit = !editor.disposed && completionTail(editor.view.state);
  const label = range.from !== range.to ? "selection" : atom?.text ? "note" : "bar";
  return (
    <section className="oak-live" aria-label="Live editing" data-testid="live-tools" ref={panel}>
      <div className="oak-live-actions">
        <button
          type="button"
          className="oak-live-hear"
          title="Hear the note, selection or bar · Alt Shift Enter"
          aria-label={hearing ? "Stop preview" : `Hear ${label}`}
          onClick={() => (hearing ? stop() : hearCursor())}
        >
          {hearing ? <Square /> : <Headphones />}
          {hearing ? "Stop" : "Hear"}
        </button>
        <button
          type="button"
          title="Preview one bar from this line. Any music already playing continues."
          aria-label="Hear line alone"
          onClick={() => hear(lineRange, "line")}
        >
          <ListMusic />
          Line
        </button>
        <button
          type="button"
          title="Apply edits on the next bar while playing · Cmd/Ctrl Alt Enter"
          disabled={!canQueue}
          onClick={queue}
        >
          <Clock3 />
          {isQueued ? "Queued" : "Next bar"}
        </button>
        <button
          type="button"
          title={
            boundary !== null
              ? "Return to the version playing now"
              : latest === code
                ? "Return to the previous successful Run"
                : "Restore the last successful Run"
          }
          disabled={revert === undefined}
          onClick={restore}
        >
          <RotateCcw />
          Restore
        </button>
        <button
          type="button"
          className="oak-live-toggle"
          aria-expanded={expanded}
          title="Show the rhythm and try other notes"
          onClick={() => {
            stop();
            setTrial(null);
            setExpanded((on) => !on);
          }}
        >
          <AudioLines />
          Pattern
          <ChevronDown />
        </button>
      </div>
      <div role="status" className="oak-live-msg">
        {status ||
          (isQueued
            ? "Changes enter on the next bar."
            : queued
              ? "An earlier edit is queued. Choose Next bar to replace it."
              : "")}
      </div>
      {expanded && (
        <div
          className="oak-live-body"
          style={
            partIndex >= 0 ? ({ "--pattern-ink": studioPartInk(partIndex) } as CSSProperties) : undefined
          }
        >
          <div className="oak-live-info">
            <strong>{track ?? line?.label ?? "Pattern"}</strong>
            {updating && displayedHits.length > 0 && <span>Last rhythm</span>}
            {playback && (
              <span
                className="oak-live-state"
                data-state={playback}
                title={synced ? "This pattern is playing" : "The previous version is still playing"}
              >
                {playback}
              </span>
            )}
            {choices && (
              <span>
                {choices.key.tonic} {choices.key.mode}
              </span>
            )}
            {choices?.chord && (
              <span className="oak-live-chord" title="Chord tones are underlined below">
                {choices.chord}
              </span>
            )}
            <div className="oak-live-pager">
              {barSelection && !phrase && (
                <button
                  type="button"
                  className="oak-live-select"
                  aria-label="Select phrase"
                  title="Select this bar’s pitches to hear variations. Shift-click a note to extend a selection."
                  onClick={() => {
                    if (editor.disposed || editor.getCode() !== code) return;
                    stop();
                    editor.focusRanges([barSelection]);
                    editor.view.focus();
                    pageTo(bar);
                  }}
                >
                  <Brackets />
                  Phrase
                </button>
              )}
              {playing && bars > 1 && (
                <button
                  type="button"
                  className="oak-live-follow"
                  aria-pressed={follow}
                  disabled={!synced}
                  title="Show the bar you hear. Selecting a note pauses following."
                  onClick={() => setFollow((v) => !v)}
                >
                  Follow
                </button>
              )}
              {bars > 1 && (
                <button
                  type="button"
                  aria-label="Previous pattern bar"
                  disabled={bar === 0}
                  onClick={() => pageTo(bar - 1)}
                >
                  <ChevronLeft />
                </button>
              )}
              <span>
                Bar {bar + 1}
                {bars > 1 && ` / ${bars}`}
              </span>
              {bars > 1 && (
                <button
                  type="button"
                  aria-label="Next pattern bar"
                  disabled={bar + 1 >= bars}
                  onClick={() => pageTo(bar + 1)}
                >
                  <ChevronRight />
                </button>
              )}
            </div>
          </div>
          <div className="oak-live-scroll">
            <div
              className="oak-live-grid"
              data-testid="live-rhythm"
              data-compound={model?.meter.tempoUnit === "dottedQuarter" || undefined}
              data-updating={updating || undefined}
              aria-busy={updating}
              style={{
                minWidth: Math.min(
                  1800,
                  Math.max(0, ...displayedHits.map((h) => Math.ceil(24 / Math.max(0.001, h.span)))),
                ),
              }}
            >
              {Array.from({ length: pulses }, (_, i) => (
                <span
                  className="oak-live-beat"
                  key={i}
                  data-group={(model && pulseWeight(model.meter, i) === "group") || undefined}
                  style={{ left: `${(i * 100) / pulses}%`, width: `${100 / pulses}%` }}
                >
                  {i + 1}
                </span>
              ))}
              {displayedHits.slice(0, 128).map(({ e, start, span, group }) => {
                const loc = updating ? undefined : e.primary[0],
                  inRange = !updating && e.primary.some((r) => overlaps(r, range));
                const name =
                  e.chordSymbol ?? e.label?.display ?? e.s ?? (loc ? code.slice(loc.from, loc.to) : "Hit");
                const title = group.length > 1 ? group.map((g) => g.label?.display ?? g.s).join(" + ") : name;
                return (
                  <button
                    type="button"
                    key={start}
                    title={`${title} · ${e.beatLabel} · Shift-click to extend the selection`}
                    aria-label={`Hear ${title} · ${e.beatLabel}`}
                    style={{ left: `${start * 100}%`, width: `${span * 100}%` }}
                    disabled={!loc}
                    data-in={inRange ? "yes" : "no"}
                    onClick={(event) => {
                      if (!loc || editor.disposed || editor.getCode() !== code) return;
                      const extend = event.shiftKey && hit && range.from !== range.to;
                      const target = extend
                        ? { from: Math.min(range.from, loc.from), to: Math.max(range.to, loc.to) }
                        : loc;
                      editor.focusRanges([target]);
                      editor.view.focus();
                      pageTo(bar);
                      if (extend) hear(target, "auto", bar);
                      else hear(loc, "token", bar, e.onset);
                    }}
                  >
                    {name}
                  </button>
                );
              })}
              {!displayedHits.length && (
                <span className="oak-live-empty">
                  {!code.trim()
                    ? "Write a pattern to see its rhythm"
                    : score
                      ? "Rest"
                      : "Finish this part to see its rhythm"}
                </span>
              )}
              <span className="oak-live-head" ref={head} hidden />
            </div>
          </div>
          {choices && (
            <div className="oak-live-notes">
              <span>Try</span>
              {choices.options.map((o) => (
                <button
                  type="button"
                  key={o.label}
                  title={o.info}
                  aria-label={`Try ${o.name}`}
                  aria-description={o.info}
                  data-chord={o.boost > 0}
                  aria-pressed={atom?.text.toLowerCase() === o.label.toLowerCase()}
                  onClick={() => edit(o.label, true)}
                >
                  {o.name}
                </button>
              ))}
            </div>
          )}
          {phrase ? (
            <div className="oak-phrase" data-testid="phrase-tools">
              <div className="oak-phrase-options">
                <span>{phrase.count} notes</span>
                {phrase.variants.map((v) => (
                  <button
                    type="button"
                    key={v.label}
                    title={v.description}
                    aria-pressed={v === variation}
                    onClick={() => compare(v.text)}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              {variation ? (
                <div className="oak-phrase-preview">
                  <PhraseListen
                    label="Original"
                    text={phrase.original}
                    timeline={preview?.side === "original" ? preview.timeline : null}
                    onClick={() => (preview?.side === "original" ? stop() : hear(range))}
                  />
                  <PhraseListen
                    label="Variation"
                    text={variation.text}
                    timeline={preview?.side === "variation" ? preview.timeline : null}
                    onClick={() => (preview?.side === "variation" ? stop() : compare(variation.text))}
                  />
                  <div className="oak-phrase-compare">
                    <button
                      type="button"
                      title={
                        playing
                          ? "Stop playback to compare"
                          : "Hear this bar twice with the other written parts · Cmd/Ctrl Shift Enter"
                      }
                      disabled={playing}
                      className="oak-phrase-mix"
                      aria-pressed={mix}
                      onClick={compareMix}
                    >
                      {mix ? <Square /> : <ListRestart />}
                      {mix ? "Stop comparison" : "Compare in mix"}
                    </button>
                    <button
                      type="button"
                      className="oak-phrase-apply"
                      aria-label="Apply variation"
                      onClick={() => {
                        if (editor.disposed || editor.getCode() !== code) return;
                        stop();
                        setTrial(null);
                        applyPhrase(editor.view, phrase, variation.text);
                        pageTo(bar);
                      }}
                    >
                      <Check />
                      Apply variation
                    </button>
                    <button
                      type="button"
                      aria-label="Discard variation"
                      title="Discard variation · Escape"
                      onClick={discard}
                    >
                      <X />
                      Discard
                    </button>
                  </div>
                  <p role="status" className="oak-mix-caption">
                    {mix
                      ? preview
                        ? `Bar ${bar + 1} · ${preview.side === "original" ? "Original" : "Variation"} with written parts`
                        : "Preparing both bars…"
                      : playing
                        ? "Preview only. Stop playback to compare in the mix."
                        : `Preview only. Compare plays bar ${bar + 1} twice, original first.`}
                  </p>
                </div>
              ) : (
                <p>Hear a variation before you apply it. The rhythm stays the same.</p>
              )}
            </div>
          ) : rhythm.length > 0 ? (
            <div className="oak-live-rhythm">
              {rhythm.map((r) => (
                <button
                  type="button"
                  key={r.name}
                  title={`Replace with ${r.text}`}
                  onClick={() => edit(r.text)}
                >
                  {r.name === "Double" ? "Double hit" : r.name}
                  {rhythm.length <= 2 && <code>{r.text}</code>}
                </button>
              ))}
            </div>
          ) : (
            <p>
              {exit ? (
                <>
                  Press <kbd>Tab</kbd> to step past <code>{exit.text}</code>
                </>
              ) : hits.length > 1 && hit?.midi != null ? (
                "Shift-click another note to vary the phrase."
              ) : (
                "Pick a note to vary it. Alt + drag a dotted number to adjust it."
              )}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
