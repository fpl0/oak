// One part at a time. The listener makes a choice before Oak offers any reading
// of the notes. Only the explicit edit buttons can change the sketch.
import type { EditorHandle } from "@oak/strudel";
import { Eraser, Play, Square } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "../ui/kit/Button.tsx";
import type { WorkbenchListening } from "../workbench/Workbench.tsx";
import {
  type CrowdedPair,
  crowdedPairs,
  crowdedSentence,
  ERASE_COPY,
  erasableParts,
  leaveOut,
  listenFor,
  thinLine,
} from "./erase.ts";
import { ErasePlayback } from "./erase-playback.ts";

type Phase = "idle" | "listening" | "after";
type Reading = CrowdedPair[] | "no-haps" | "rhythm";
type Answer = "miss" | "keep-out";
const names = new Intl.ListFormat("en", { type: "conjunction" });

interface EraseProps {
  code: string;
  editor(): EditorHandle | null;
  applyCode(code: string): void;
  bars: number | null;
  testId?: string;
  listeningRef?: RefObject<WorkbenchListening | null> | undefined;
  onClose?(): void;
}

/** Studio and capstone share the entry point and the return focus. */
export function ErasePassControl(props: EraseProps) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  if (open)
    return (
      <ErasePass
        {...props}
        onClose={() => {
          setOpen(false);
          requestAnimationFrame(() => opener.current?.focus());
        }}
      />
    );
  return (
    <Button
      ref={opener}
      size="sm"
      className="self-start"
      icon={<Eraser aria-hidden className="size-4" />}
      onClick={() => setOpen(true)}
      data-testid="erase-open"
    >
      {ERASE_COPY.title}
    </Button>
  );
}

export function ErasePass({
  code,
  editor,
  applyCode,
  bars,
  testId = "erase-pass",
  listeningRef,
  onClose,
}: EraseProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [index, setIndex] = useState(0);
  const [without, setWithout] = useState(false);
  const [compared, setCompared] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [answers, setAnswers] = useState<Map<string, Answer>>(new Map());
  const [reading, setReading] = useState<Reading | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [applied, setApplied] = useState<string | null>(null);
  const [pass, setPass] = useState<ErasePlayback | null>(null);
  const active = useRef<ErasePlayback | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const readingHeading = useRef<HTMLHeadingElement>(null);
  const parts = pass?.parts ?? [];
  const part = parts[index];
  const handle = editor();

  const reset = (why: string | null = null) => {
    active.current?.close();
    active.current = null;
    setPass(null);
    setPhase("idle");
    setReading(null);
    setLoading(false);
    setProblem(why);
    setApplied(null);
  };
  useEffect(
    () => () => {
      active.current?.close();
      active.current = null;
    },
    [],
  );
  useEffect(() => {
    if (pass && (handle !== pass.editor || code !== pass.code)) reset(ERASE_COPY.changed);
  }, [pass, handle, code]);
  useEffect(() => {
    // An edit elsewhere can cancel the pass. Never take focus from that edit.
    const focused = document.activeElement;
    if (focused && focused !== document.body && !heading.current?.closest("section")?.contains(focused))
      return;
    if (phase === "idle") first.current?.focus();
    else heading.current?.focus();
  }, [phase, index]);
  // The early reading replaces the button that requested it.
  useEffect(() => {
    if (reading !== null && phase === "listening") readingHeading.current?.focus();
  }, [reading, phase]);
  useEffect(() => {
    if (!pass || phase !== "listening" || loading) return;
    // The global stop key or a different audio source can stop playback at any time.
    const timer = window.setInterval(() => {
      if (active.current !== pass) return;
      if (pass.mixChanged) reset(ERASE_COPY.mixChanged);
      else setPlaying(pass.observePlaying());
    }, 200);
    return () => window.clearInterval(timer);
  }, [pass, phase, loading]);

  const play = async (test: ErasePlayback) => {
    setLoading(true);
    const started = await test.play();
    if (active.current !== test) return;
    if (!started || !test.current) return reset(started ? ERASE_COPY.changed : ERASE_COPY.cannotPlay);
    setPlaying(true);
    setLoading(false);
    setPhase("listening");
  };
  const start = () => {
    const h = editor();
    if (!h || h.disposed) return setProblem(ERASE_COPY.noEditor);
    const test = new ErasePlayback(h, code, listeningRef);
    if (!test.current) return setProblem(ERASE_COPY.changed);
    if (!test.parts.length)
      return setProblem(erasableParts(code).length ? ERASE_COPY.noneAudible : ERASE_COPY.noneLeft);
    setProblem(null);
    setApplied(null);
    active.current = test;
    setPass(test);
    setAnswers(new Map());
    setReading(null);
    setIndex(0);
    // When stopped, start with the whole mix. Otherwise the learner may never hear
    // the missing part at all, and a one-line sketch would start in silence.
    const cut = !test.needsStart && test.parts.length > 1;
    setWithout(cut);
    setCompared(cut);
    test.compare(cut ? (test.parts[0] ?? null) : null);
    if (test.needsStart) {
      setPhase("idle");
      void play(test);
    } else {
      setPlaying(true);
      setPhase("listening");
    }
  };

  const readNow = (test: ErasePlayback) => {
    const notes = test.notes(Math.max(1, bars ?? 8));
    if (!notes.length) return setReading("no-haps");
    if (notes.every((note) => note.midi === null)) return setReading("rhythm");
    setReading(crowdedPairs(notes, { cyclesPerBar: 1, order: test.parts }));
  };

  const advance = (answer?: Answer) => {
    if (!pass || !part) return;
    if (answer) setAnswers(new Map(answers).set(part, answer));
    const next = parts[index + 1];
    if (!next) {
      if (answer || answers.size > 0) readNow(pass);
      pass.close();
      active.current = null;
      setPhase("after");
      return;
    }
    pass.compare(next);
    setWithout(true);
    setCompared(playing);
    setIndex(index + 1);
  };

  const edit = (label: string, change: "omit" | "shorter" | "every-other-bar") => {
    if (!pass?.current || editor() !== pass.editor) return reset(ERASE_COPY.changed);
    const next = change === "omit" ? leaveOut(code, label) : thinLine(code, label, change);
    if (next === code) return setProblem("Oak couldn’t edit that line. Your code is unchanged.");
    reset();
    applyCode(next);
    setApplied(`Updated ${label}. Play the draft to compare, or undo the edit in the editor.`);
  };
  const close = () => {
    reset();
    onClose?.();
  };
  const keep = parts.filter((p) => answers.get(p) === "miss");
  const notMissed = parts.filter((p) => answers.get(p) === "keep-out");
  const skipped = parts.filter((p) => !answers.has(p));

  return (
    <section
      aria-labelledby={`${testId}-title`}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface px-3 py-3 text-sm"
      data-testid={testId}
      data-phase={phase}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id={`${testId}-title`}
          ref={heading}
          tabIndex={-1}
          className="flex items-center gap-2 font-sans text-sm font-semibold"
        >
          <Eraser aria-hidden className="size-4 text-text-3" />
          {ERASE_COPY.title}
          {phase === "listening" && (
            <span className="font-normal text-text-2">
              {index + 1} of {parts.length}
            </span>
          )}
        </h2>
        {(onClose || phase !== "idle" || loading) && (
          <Button size="sm" variant="ghost" onClick={close} data-testid="erase-close">
            {ERASE_COPY.close}
          </Button>
        )}
      </div>
      {phase === "idle" && (
        <>
          <p className="text-text-2">{ERASE_COPY.intro}</p>
          {applied && (
            <p role="status" data-testid="erase-applied">
              {applied}
            </p>
          )}
          <Button
            size="sm"
            variant="primary"
            ref={first}
            className="self-start"
            onClick={start}
            loading={loading}
            icon={<Play className="size-4" aria-hidden />}
            data-testid="erase-start"
          >
            {loading ? "Starting…" : ERASE_COPY.start}
          </Button>
        </>
      )}
      {problem && (
        <p className="text-issue" role="alert">
          {problem}
        </p>
      )}

      {phase === "listening" && pass && part && (
        <div className="flex flex-col gap-2" data-testid="erase-step" data-part={part}>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              loading={loading}
              data-testid="erase-play"
              onClick={() => {
                if (pass.playing) {
                  pass.stop();
                  setPlaying(false);
                } else {
                  if (without) setCompared(true);
                  void play(pass);
                }
              }}
              icon={
                playing ? <Square aria-hidden className="size-3" /> : <Play aria-hidden className="size-3" />
              }
            >
              {playing ? "Stop" : "Play"}
            </Button>
            <Button
              size="sm"
              variant="primary"
              data-testid="erase-compare"
              disabled={loading}
              onClick={() => {
                pass.compare(without ? null : part);
                setWithout(!without);
                if (!without) setCompared(true);
                if (!pass.playing) void play(pass);
              }}
            >
              {without ? `Bring back ${part}` : `Hear without ${part}`}
            </Button>
          </div>
          <p className="font-medium" role="status">
            {!playing
              ? "Playback stopped."
              : without
                ? ERASE_COPY.now(part)
                : `Playing with ${part}. Listen for its sound.`}
          </p>
          <p className="text-text-2">{listenFor(part)}</p>
          {parts.length === 1 && <p className="text-text-2">With one part, muting it may leave silence.</p>}
          {pass.solo && <p className="text-text-2">Solo returns after the comparison.</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={!compared || loading}
              onClick={() => advance("miss")}
              data-testid="erase-miss"
            >
              {ERASE_COPY.missIt}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!compared || loading}
              onClick={() => advance("keep-out")}
              data-testid="erase-dont-miss"
            >
              {ERASE_COPY.dontMissIt}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={loading}
              onClick={() => advance()}
              data-testid="erase-next"
            >
              {index + 1 >= parts.length ? ERASE_COPY.finish : ERASE_COPY.next}
            </Button>
          </div>
          {reading === null && answers.size > 0 && (
            <Button
              size="sm"
              variant="link"
              className="self-start"
              onClick={() => readNow(pass)}
              data-testid="erase-show-reading"
            >
              {ERASE_COPY.showReading}
            </Button>
          )}
        </div>
      )}

      {phase === "after" && (
        <div className="flex flex-col gap-2" data-testid="erase-after">
          <div role="status" className="text-text-2">
            {keep.length === parts.length ? (
              <p>{ERASE_COPY.keptAll}</p>
            ) : (
              keep.length > 0 && <p>You wanted to bring back {names.format(keep)}.</p>
            )}
            {skipped.length === parts.length ? (
              <p>{ERASE_COPY.skippedAll}</p>
            ) : (
              skipped.length > 0 && <p>You skipped {names.format(skipped)}.</p>
            )}
            {notMissed.length > 0 && <p>You didn’t miss {names.format(notMissed)}.</p>}
          </div>
          {notMissed.length > 0 && (
            <>
              <p>{ERASE_COPY.notMissed}</p>
              <ul className="flex flex-col gap-2">
                {notMissed.map((label) => (
                  <li key={label} className="flex flex-col gap-1" data-testid="erase-part" data-part={label}>
                    <span className="font-mono">{label}</span>
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label={`${ERASE_COPY.leaveOut} · ${label}`}
                        onClick={() => edit(label, "omit")}
                        data-testid="erase-leave-out"
                      >
                        {ERASE_COPY.leaveOut}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`${ERASE_COPY.everyOtherBar} · ${label}`}
                        onClick={() => edit(label, "every-other-bar")}
                        data-testid="erase-every-other-bar"
                      >
                        {ERASE_COPY.everyOtherBar}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`${ERASE_COPY.shorter} · ${label}`}
                        onClick={() => edit(label, "shorter")}
                        data-testid="erase-shorter"
                      >
                        {ERASE_COPY.shorter}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Button
            size="sm"
            variant="link"
            className="self-start"
            onClick={start}
            disabled={loading}
            data-testid="erase-again"
          >
            Listen again
          </Button>
        </div>
      )}

      {reading !== null && (
        <div className="flex flex-col gap-1 border-t border-border pt-2" data-testid="erase-reading">
          <h3 ref={readingHeading} tabIndex={-1} className="font-sans text-sm font-semibold text-text-2">
            {ERASE_COPY.readingTitle}
          </h3>
          {reading === "no-haps" ? (
            <p className="text-text-3">{ERASE_COPY.runFirst}</p>
          ) : reading === "rhythm" ? (
            <p className="text-text-2">{ERASE_COPY.noPitch}</p>
          ) : reading.length === 0 ? (
            <p className="text-text-2">{ERASE_COPY.noCrowding}</p>
          ) : (
            <>
              <ul className="flex flex-col gap-1">
                {reading.map((p) => (
                  <li key={`${p.a}:${p.b}`} data-testid="erase-crowded">
                    {crowdedSentence(p)}
                  </li>
                ))}
              </ul>
              <p className="text-text-3">{ERASE_COPY.readingNote}</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
