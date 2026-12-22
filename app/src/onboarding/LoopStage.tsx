// The loop, the edit and the reaction (ux §8 `onb.loop`, `onb.edit`, `onb.react`) on one Workbench that stays
// mounted across the three screens, so the music never stops between them. The build-up is conducted from
// outside the workbench: the editor's mutes open one layer per bar (drums, bass in bar 2, chords in bar 3, the
// melody in bar 5) on the transport's own clock.
//
// Each screen has the onboarding frame (docs/design/retry.md §6.1): its name as the heading, one sentence saying
// what to do, the stage, the status line, and the footer. The reaction can be tried again as often as the learner
// likes: Try again puts the cursor on the boxed number, and every number that runs becomes theirs (`onEdited`).
// No music lenses here (no "guide tones", no "avoid 11" on the second screen of the course), and the playback
// highlights are hidden so that the only box drawn in the code is the one number to change.
import type { OnboardingStep } from "@oak/api";
import { type EvalOutcome, editorId } from "@oak/strudel";
import { clsx } from "clsx";
import { ArrowRight, Play, Square, Volume2, VolumeX } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { IS_MAC, useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Kbd } from "../ui/kit/basics.tsx";
import { Callout } from "../ui/kit/Controls.tsx";
import { UnitPrint } from "../ui/prints/UnitPrint.tsx";
import { PartActions, type PartBack, PartFrame, StatusSlot } from "../voice/parts/common.tsx";
import { useWorkbenchServices, Workbench } from "../workbench/index.ts";
import {
  BUILD_BARS,
  ENTRANCES,
  editableRange,
  endingPreview,
  isChanged,
  LAYERS,
  LOOP_BPM,
  lineRanges,
  mutedAt,
  ONBOARDING_LOOP,
  playerName,
  REACTIONS,
  readEdit,
  SLOT_NAMES,
  STARTER_VALUE,
  slotName,
  withEdit,
} from "./loop.ts";
import bassPrint from "./low-end.webp";
import { LOOP_LESSON_CTX, ONBOARDING_LINT } from "./services.ts";
import keysPrint from "./soft-keys.webp";

export const LOOP_EDITOR = "onb-loop";
const EDITOR_ID = editorId(LOOP_EDITOR, 0);
// Anchor the box to the score. Restoring a saved ending replaces the whole document
// after the build-up, and a bare range would grow to cover every line.
const starterBox = editableRange(ONBOARDING_LOOP);
const endingOnly = starterBox ? { starter: ONBOARDING_LOOP, editable: [starterBox] } : true;

/**
 * The only box in the code is the number to change. The musicians and the count carry the pulse,
 * so hide Strudel's per-token outlines throughout the first listen, including the build-up.
 *
 * Day 1 asks only to listen and change one number: the transport keeps play/stop, the bar counter and the
 * musicians' mute chips. Tempo, metre, key, practice speed, solo and the read-only badge are terms and tools the
 * first lessons bring; shown here they were noise. The Workbench's own `transport="minimal"` leaves them out (the
 * loop region and metronome are off through `loopControls`).
 */
const QUIET_CODE_CSS = `
.onb-loop .cm-editor .cm-scroller { font-size: .825rem; }
.onb-loop .cm-content [style*="outline"] { outline: none !important; }
.onb-loop--edit .oak-mark-target { outline: 2px solid var(--oak-accent) !important; outline-offset: 1px; border-radius: 2px; }
`;

export interface LoopStageProps {
  step: Extract<OnboardingStep, "loop" | "edit" | "react">;
  /** The number the learner chose (a resumed session starts from it). */
  firstEdit: number | null;
  /** A number ran: on the edit screen it finishes the step; on the reaction it becomes the learner's number. */
  onEdited(value: number, code: string): void;
  onContinue(): void;
  onCode?(code: string): void;
  back?: PartBack | null;
}

/** Strudel schedules the entrances. This clock only reports the bar reaching the headphones. */
function useBuildUp(active: boolean) {
  const { oak } = useWorkbenchServices();
  const [bar, setBar] = useState<number | null>(null);
  const [heard, setHeard] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [epoch, setEpoch] = useState(0);

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let iv: ReturnType<typeof setInterval> | null = null;
    setBar(null);
    setHeard(false);
    setPlaying(false);
    setFailed(false);
    const run = async () => {
      for (let i = 0; i < 100 && !stopped && !oak.editors.get(EDITOR_ID); i++)
        await new Promise((r) => setTimeout(r, 30));
      if (stopped) return;
      const h = oak.editors.get(EDITOR_ID);
      if (!h || h.disposed || !(await oak.unlock())) {
        if (!stopped) setFailed(true);
        return;
      }
      if (stopped || h.disposed) return;
      // Back from the edit: start a fresh build-up, even if the previous run was mid-bar or
      // the box contained an unfinished edit that would fail to play in the read-only editor.
      if (h.playing) h.stop();
      if (h.getCode() !== ONBOARDING_LOOP) h.setCode(ONBOARDING_LOOP, { undoable: false });
      h.setMutes({ ...h.getMutes(), enterAt: ENTRANCES });
      const outcome = await h.play();
      if (stopped) return;
      if (!outcome.ok || !h.playing) {
        setFailed(true);
        return;
      }
      let heardPiano = false;
      let lastCycle = 0;
      iv = setInterval(() => {
        if (h.disposed) return;
        setPlaying(h.playing);
        if (!h.playing) return;
        // The pre-roll is negative. Counting it as a bar would light every entry one bar early.
        const cycle = oak.transport.audibleCycle();
        setBar(Math.max(0, Math.floor(cycle)));
        // The roll shows the whole score. Only the live pattern respects
        // the learner's mutes. Wait for a piano attack, even after unmuting
        // in a rest, and keep the result if they later isolate another part.
        if (!heardPiano && cycle >= BUILD_BARS && !h.getMutes().muted.has("mel")) {
          const from = Math.max(BUILD_BARS, lastCycle, cycle - 1);
          if (oak.transport.haps(from, cycle).some((note) => note.track === "mel")) {
            heardPiano = true;
            setHeard(true);
          }
        }
        lastCycle = cycle;
      }, 80);
    };
    void run().catch(() => {
      if (!stopped) setFailed(true);
    });
    return () => {
      stopped = true;
      if (iv) clearInterval(iv);
    };
  }, [active, oak, epoch]);

  return { bar, heard, playing, failed, restart: () => setEpoch((e) => e + 1) };
}

const layerPrints = {
  drums: <UnitPrint unit="U01" className="block" />,
  bass: <img alt="" src={bassPrint} width={240} height={160} />,
  chords: <img alt="" src={keysPrint} width={240} height={160} />,
  mel: <UnitPrint unit="U02" className="block" />,
};

function LayerRow({
  bar,
  silenced,
  playing,
}: {
  bar: number | null;
  silenced: ReadonlySet<string>;
  playing: boolean;
}) {
  const muted = new Set(bar === null ? [] : mutedAt(bar));
  return (
    <ul
      className="grid grid-cols-2 gap-2 @[42rem]:grid-cols-4"
      aria-label="The four musicians"
      data-testid="layers"
    >
      {LAYERS.map((l) => {
        const entered = bar !== null && !muted.has(l.id);
        const on = entered && playing && !silenced.has(l.id);
        const status = silenced.has(l.id)
          ? "Muted"
          : entered
            ? playing
              ? "Playing"
              : "Paused"
            : l.entersAtBar > BUILD_BARS
              ? "Next pass"
              : `Bar ${l.entersAtBar}`;
        return (
          <li
            key={l.id}
            aria-label={`${playerName(l.id)} · ${status}`}
            title={`You write ${l.tool} yourself from ${l.unlockLesson}`}
            data-layer={l.id}
            data-on={on ? "1" : "0"}
            className={clsx(
              "flex items-center gap-3 overflow-hidden rounded-control border bg-surface pr-2 text-sm transition-colors reduced:transition-none",
              on ? "border-accent/60" : "border-border",
            )}
          >
            <span className={clsx("w-[4.875rem] max-w-[42%] shrink-0", !on && "opacity-55 grayscale")}>
              {layerPrints[l.id]}
            </span>
            <span className="py-1">
              <span className="block text-base font-medium">{playerName(l.id)}</span>
              <span
                className={clsx("flex items-center gap-1.5 tabular-nums", on ? "text-accent" : "text-text-2")}
              >
                {on ? (
                  <Volume2 className="size-3.5" aria-hidden />
                ) : silenced.has(l.id) ? (
                  <VolumeX className="size-3.5" aria-hidden />
                ) : null}
                {status}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function EndingNotes({ value, onPick }: { value: number | null; onPick: (n: number) => void }) {
  const name = useId();
  return (
    <fieldset className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2" data-keyscope="answer-pad">
      <legend className="sr-only">Last piano note</legend>
      <div className="grid min-w-0 flex-[1_1_24rem] grid-cols-8 gap-1.5">
        {SLOT_NAMES.map((note, n) => (
          <label key={n} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              aria-label={`${n}, ${slotName(n)}${n === STARTER_VALUE ? ", original" : ""}`}
              onChange={() => onPick(n)}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span className="flex min-h-11 flex-wrap items-center justify-center gap-x-2 rounded-control border border-control-border bg-control px-1 text-text-2 peer-[:hover:not(:checked)]:bg-control-hover peer-checked:border-accent peer-checked:bg-accent peer-checked:text-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
              <span className="font-mono font-semibold">{n}</span>
              <span className="font-display">{note}</span>
            </span>
          </label>
        ))}
      </div>
      <span className="w-36 text-sm text-text-2" aria-live="polite">
        {value === null
          ? "Choose one note"
          : value === STARTER_VALUE
            ? "Original ending"
            : value < STARTER_VALUE
              ? `${slotName(value)} · lower than G`
              : `${slotName(value)} · higher than G`}
      </span>
    </fieldset>
  );
}

function CompareEndings({ value }: { value: number }) {
  const { oak } = useWorkbenchServices();
  const [solo, setSolo] = useState(false);
  const [current, setCurrent] = useState(value);
  const { toggle, playing, loading, error, bar } = usePreview();
  const clip = (n: number, alone: boolean) => `ending-${n}-${alone ? "piano" : "band"}`;
  const label = (n: number) => `${n === STARTER_VALUE ? "Original" : "Yours"} · ${n} ${slotName(n)}`;
  const hear = (n: number, alone = solo) => {
    const h = oak.editors.get(EDITOR_ID);
    if (h?.playing) h.stop();
    setCurrent(n);
    const name = alone ? `${label(n)} · Piano alone` : label(n);
    void toggle({ id: clip(n, alone), name, bpm: LOOP_BPM, bars: 2, code: endingPreview(n, alone) });
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {[STARTER_VALUE, value].map((n) => {
        const active = playing === clip(n, solo);
        const Icon = active ? Square : Play;
        return (
          <Button
            key={n}
            onClick={() => hear(n)}
            variant={active ? "primary" : "secondary"}
            aria-pressed={active}
            data-testid={`ending-${n}`}
            icon={<Icon className="size-3.5" fill="currentColor" aria-hidden />}
          >
            <span className="sr-only">{active ? (loading ? "Cancel " : "Stop ") : "Play "}</span>
            {label(n)}
          </Button>
        );
      })}
      <Button
        className="min-w-[10rem]"
        variant="ghost"
        onClick={() => {
          setSolo(!solo);
          hear(current, !solo);
        }}
      >
        {solo ? "Bring back the band" : "Piano alone"}
      </Button>
      <span className="inline-flex items-center gap-2 text-sm text-text-2 tabular-nums">
        <span className={clsx(playing && !loading && bar === 0 && "font-semibold text-accent")}>
          Bar 4 · {slotName(current)}
        </span>
        <ArrowRight className="size-3.5" aria-hidden />
        <span className={clsx(playing && !loading && bar === 1 && "font-semibold text-accent")}>
          Bar 1 · G
        </span>
      </span>
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

export function LoopStage(props: LoopStageProps) {
  const { oak } = useWorkbenchServices();
  const { step, firstEdit, back } = props;
  const [code, setCode] = useState(() =>
    firstEdit !== null && step !== "loop" ? withEdit(ONBOARDING_LOOP, firstEdit) : ONBOARDING_LOOP,
  );
  const [ran, setRan] = useState<number | null>(firstEdit);
  const [runs, setRuns] = useState(0);
  const [silenced, setSilenced] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<{ text: string; n: number } | null>(null);
  const build = useBuildUp(step === "loop");
  const heard = build.heard;
  const propsRef = useRef(props);
  propsRef.current = props;
  const prevStepRef = useRef(step);
  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = step;
    if (step === "loop") {
      setProblem(null);
      if (firstEdit === null) setRan(null);
    } else if (prev === "loop" && firstEdit !== null) {
      // Returning from the loop build-up (which resets the editor to the starter 4): restore the learner's saved edit.
      setProblem(null);
      setRan(firstEdit);
      const restored = withEdit(ONBOARDING_LOOP, firstEdit);
      setCode(restored);
      const h = oak.editors.get(EDITOR_ID);
      if (h && !h.disposed && h.getCode() !== restored) h.setCode(restored, { undoable: false });
    }
  }, [step, firstEdit, oak]);
  // The tutor follows what is in this editor, even on a revisit after editing the sketch.
  useEffect(() => props.onCode?.(code), [props.onCode, code]);
  const continueRef = useRef<HTMLButtonElement>(null);
  // The build-up has been heard: Continue opens and takes the focus, so Enter goes on (retry.md §6.5 item 6).
  useEffect(() => {
    if (heard) requestAnimationFrame(() => continueRef.current?.focus());
  }, [heard]);
  // Arriving on the reaction (from ⌘↵ in the code): Continue has the focus, so Enter goes on; Try again puts the
  // cursor back on the box.
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (step !== "react") return;
    const f = requestAnimationFrame(() =>
      stage.current?.querySelector<HTMLElement>('[data-testid="result-continue"]')?.focus(),
    );
    return () => cancelAnimationFrame(f);
  }, [step]);

  // The one editable number: an editable region per mode (the editor maps it through the learner's edits, so an
  // emptied slot stays typeable); the Workbench redraws its box after every edit (`targetRegions`).
  const editMode = step === "loop" ? "listen" : "edit";
  useEffect(() => {
    const h = oak.editors.get(EDITOR_ID);
    if (!h || h.disposed) return;
    // From the edit on, the whole band plays: the build-up is over.
    if (editMode === "edit") h.setMutes({ muted: h.getMutes().muted, solo: null });
    // The box on entering the edit: the Workbench redraws it after every change (`targetRegions`), but the
    // editable region is only set once the new mode reaches the editor.
    const f = requestAnimationFrame(() => {
      if (h.disposed) return;
      const live = h.editableRanges();
      const r = live && live.length > 0 ? live[0] : editableRange(h.getCode());
      h.setMarks(editMode === "edit" && r ? [{ range: r, kind: "target" }] : []);
    });
    return () => cancelAnimationFrame(f);
  }, [editMode, oak]);

  // Arriving on the edit: the cursor is on the boxed number, so the learner types the new one and presses ⌘↵
  // (before, the focus sat on "Run it", and Enter there only said "That's still 4").
  useEffect(() => {
    if (step !== "edit") return;
    let f = requestAnimationFrame(() => {
      f = requestAnimationFrame(() => {
        const h = oak.editors.get(EDITOR_ID);
        if (!h || h.disposed) return;
        const live = h.editableRanges();
        const one = editableRange(h.getCode());
        const r = live && live.length > 0 ? live : one ? [one] : null;
        if (r) h.focusRanges(r);
        h.view.focus();
      });
    });
    return () => cancelAnimationFrame(f);
  }, [step, oak]);

  /** Puts the cursor on the boxed number (the edit screen's Try again, the reaction's Try again). */
  const focusBox = () => {
    const h = oak.editors.get(EDITOR_ID);
    if (!h || h.disposed) return null;
    const r = h.editableRanges();
    if (r && r.length > 0) h.focusRanges(r);
    h.view.focus();
    return h.view.contentDOM;
  };

  // Dispatch a normal, undoable edit inside the same permission boundary as typing.
  // Keep the focus on the radio group so the arrow keys can keep changing the note.
  const pickEnding = (value: number) => {
    const h = oak.editors.get(EDITOR_ID);
    if (!h || h.disposed) return;
    const range = editableRange(h.getCode());
    if (!range) return;
    h.view.dispatch({
      changes: { ...range, insert: String(value) },
      selection: { anchor: range.from, head: range.from + 1 },
      scrollIntoView: true,
    });
  };

  const onEvaluated = (o: EvalOutcome) => {
    if (step === "loop") return;
    const { text, value } = readEdit(o.code);
    if (value === null) {
      setProblem((p) => ({
        n: (p?.n ?? 0) + 1,
        text:
          text === ""
            ? "The box is empty. Type a number from 0 to 7."
            : `"${text}" isn't a number from 0 to 7. For this edit, choose a note from low C (0) to high C (7).`,
      }));
      return;
    }
    if (!o.ok) return;
    if (!isChanged(value) && ran === null) {
      setProblem((p) => ({
        n: (p?.n ?? 0) + 1,
        text: `That's still ${STARTER_VALUE}. Try 0 for a lower note or 7 for a higher one.`,
      }));
      return;
    }
    setProblem(null);
    setRan(value);
    setRuns((n) => n + 1);
    propsRef.current.onEdited(value, o.code);
    // Another number on the reaction is a new result: Continue takes the focus, so Enter goes on and Alt+R (Try
    // again) puts the cursor back on the box. Without it the keyboard was left in the code, nineteen Tabs away.
    if (propsRef.current.step === "react")
      requestAnimationFrame(() =>
        stage.current?.querySelector<HTMLElement>('[data-testid="result-continue"]')?.focus(),
      );
  };

  const run = async () => {
    const h = oak.editors.get(EDITOR_ID);
    if (!h || h.disposed) return;
    await oak.unlock();
    await h.evaluate({ autostart: true });
  };

  useHotkeys(
    [
      {
        id: "onboarding.playEnding",
        keys: "Mod+Enter",
        scope: "answer-pad",
        description: "Play my edit",
        run: () => void run(),
      },
    ],
    step === "edit",
  );
  const mod = IS_MAC ? "⌘" : "Ctrl";
  const changedAgain = step === "react" && readEdit(code).value !== ran;
  const reaction = ran !== null && !changedAgain ? REACTIONS[ran] : undefined;
  const lines = lineRanges(code);

  const workbench = (
    <div
      className={clsx("onb-loop", step === "loop" ? "onb-loop--build" : "onb-loop--edit")}
      data-lines={Object.keys(lines).join(" ")}
    >
      <style>{QUIET_CODE_CSS}</style>
      <Workbench
        id={LOOP_EDITOR}
        code={code}
        lessonCtx={LOOP_LESSON_CTX}
        lint={ONBOARDING_LINT}
        unit="U00"
        views={["roll"]}
        variant="compact"
        roll={{ color: "part", labels: "none" }}
        lenses={null}
        targetRegions={step !== "loop"}
        loopControls={false}
        transport="minimal"
        playText
        trackLabel={playerName}
        onMutes={(m) => {
          setSilenced(m.muted);
          if (step === "loop") oak.editors.get(EDITOR_ID)?.setMutes({ ...m, enterAt: ENTRANCES });
        }}
        readOnly={step === "loop" ? true : endingOnly}
        onChange={(next) => {
          setProblem(null);
          setCode(next);
        }}
        onEvaluated={onEvaluated}
      />
    </div>
  );

  // One tree for the three screens: the Workbench keeps its place (and keeps playing) from screen to screen.
  const loop = step === "loop";
  const edit = step === "edit";
  const listeningTip = !heard
    ? "The grid shows all four parts. The piano joins on the second pass."
    : !build.playing || silenced.has("mel")
      ? "The grid shows all four parts, even when a player is silent."
      : silenced.has("bass")
        ? "Press Bass again. Listen for the low notes under the piano."
        : "Try muting the bass for a bar. How does the piano sound without it?";
  return (
    <div ref={stage} className="@container">
      <PartFrame
        testId={`screen-${step}`}
        context="onboarding"
        title={loop ? "Your first loop" : edit ? "Change one number" : "What you changed"}
        instruction={
          loop
            ? "Tap four beats per bar with the drums. Listen for the low bass, then the chords (notes played together)."
            : edit
              ? "Pick a new ending for the piano. Listen for it at the start of bar 4."
              : changedAgain
                ? "Play your new ending to keep it. Continue without playing to keep your last version."
                : ran === STARTER_VALUE
                  ? "You’re back at the original ending. Listen as the tune starts again."
                  : "Compare the endings. How does each one lead back to the first note?"
        }
        lead={
          loop ? (
            listeningTip
          ) : edit ? (
            <>
              <Button size="sm" variant="link" onClick={focusBox}>
                Select the boxed number
              </Button>{" "}
              in <code>mel</code> and type 0 to 7, or choose a note below.
            </>
          ) : null
        }
      >
        {loop ? <LayerRow bar={build.bar} silenced={silenced} playing={build.playing} /> : null}
        {edit && <EndingNotes value={readEdit(code).value} onPick={pickEnding} />}
        {/* The result sits above the code: the roll is taller than the screen. */}
        <StatusSlot>
          {silenced.has("mel") && (
            <Callout title="The piano is muted" tone="attention">
              Press Piano below the code to hear your last note in the band.
            </Callout>
          )}
          {loop && build.failed && (
            <Callout tone="attention" title="The loop didn’t start">
              Check your audio output, then try again.
            </Callout>
          )}
          {changedAgain && ran !== null && !problem && (
            <Callout tone="info" title={`Your last ending used ${ran}`}>
              <Button size="sm" onClick={() => void run()}>
                Hear and keep the new ending
              </Button>
            </Callout>
          )}
          {!loop && !edit && reaction && (
            <Callout tone="info" title={reaction.title}>
              <span data-testid="react-reaction">{reaction.body}</span>
              <span className="mt-1 block text-text-3">{reaction.listen}</span>
              {ran !== null && ran !== STARTER_VALUE && <CompareEndings key={runs} value={ran} />}
            </Callout>
          )}
          {!loop && problem && <Callout tone="attention" title={problem.text} />}
        </StatusSlot>
        {workbench}
        {loop ? (
          <PartActions
            context="onboarding"
            back={back}
            resultKey={null}
            onRetry={null}
            onContinue={null}
            testId="loop-actions"
            extra={
              build.failed || (!build.playing && build.bar !== null) ? (
                <Button onClick={build.restart} icon={<Play aria-hidden className="size-4" />}>
                  {build.failed ? "Try again" : "Hear it again"}
                </Button>
              ) : null
            }
            action={
              <Button
                ref={continueRef}
                variant={heard ? "primary" : "secondary"}
                disabled={!heard}
                onClick={props.onContinue}
                icon={heard ? <ArrowRight aria-hidden className="size-4" /> : undefined}
                data-testid="loop-continue"
              >
                {heard
                  ? "Continue"
                  : silenced.has("mel")
                    ? "Unmute the piano to continue"
                    : !build.playing && build.bar !== null
                      ? "Play to hear the piano"
                      : "Waiting for the piano…"}
              </Button>
            }
          />
        ) : edit ? (
          <PartActions
            context="onboarding"
            back={back}
            resultKey={problem ? `problem-${problem.n}` : null}
            onRetry={
              problem
                ? () => {
                    setProblem(null);
                  }
                : null
            }
            retryFocus={focusBox}
            onContinue={null}
            testId="edit-actions"
            action={
              <Button
                variant="primary"
                onClick={() => void run()}
                data-testid="edit-run"
                aria-keyshortcuts={IS_MAC ? "Meta+Enter" : "Control+Enter"}
              >
                Play my edit
                <span aria-hidden className="inline-flex gap-1">
                  <Kbd tone="onAccent">{mod}</Kbd>
                  <Kbd tone="onAccent">Enter</Kbd>
                </span>
              </Button>
            }
          />
        ) : (
          <PartActions
            context="onboarding"
            back={back}
            resultKey={`react-${ran ?? "none"}-${runs}`}
            onRetry={() => {
              setProblem(null);
            }}
            retryFocus={focusBox}
            onContinue={props.onContinue}
            testId="react-actions"
            extra={
              <span className="text-sm text-text-3">
                {changedAgain ? (
                  <>
                    Play the change with <Kbd>{mod}</Kbd> <Kbd>Enter</Kbd>.
                  </>
                ) : (
                  "Try again selects the last note for another edit."
                )}
              </span>
            }
          />
        )}
      </PartFrame>
    </div>
  );
}
