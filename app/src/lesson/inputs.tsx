// One exercise's input, for every kind of contracts §5.4 except listen, predict and the Make (they have their own
// renderers): the code kinds edit in a Workbench (editable regions only, locked tools flagged by the graded
// lint), code-fill fills blanks with a live preview, investigate asks its questions beside a playable editor,
// and the answer kinds render an AnswerWidget with their stimulus (count-in, replays, the tap pad's bar-1 time,
// the notes to sing). The value is controlled by the caller; `inputResponse` turns it into the wire response.

import type {
  AllEx,
  AttemptResponse,
  CodeRange,
  Exercise,
  GradeResult,
  HintRung,
  InvestigateQ,
  KeySpec,
  MeterId,
  TrackLensId,
  Trial,
} from "@oak/api";
import { fillBlanks, stripMarkers } from "@oak/api";
import { normalize, resolveTarget, singTargets } from "@oak/grader";
import type { SungResult } from "@oak/pitch";
import { METERS } from "@oak/theory";
import { useQuery } from "@tanstack/react-query";
import { Play, Square } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import {
  type AnswerEnv,
  AnswerEnvProvider,
  appAudio,
  type HarmonyEnv,
  type SingTake,
  type TapEnv,
} from "../answers/env.tsx";
import { AnswerNavigation, QuestionNumber } from "../answers/navigation.ts";
import { emptyValue, isComplete, responseOf } from "../answers/response.ts";
import { type SingNote, summarize, takeSeconds } from "../answers/sing.ts";
import {
  type AnswerFeedback,
  type AnswerKind,
  type AnswerSpec,
  type AnswerSpecOf,
  type AnswerValue,
  widgetDisabled,
} from "../answers/types.ts";
import { AnswerFrame } from "../answers/ui.tsx";
import { plainMd } from "../answers/widgets/InlineMd.tsx";
import { isSungDegreeOrEcho, presentationPlan, stagingOf } from "../drills/plans.ts";
import { isStaffTrial, meterOf, pitchedTrial, RHYTHM_PITCH } from "../drills/staff.ts";
import { KeyHighlight, TrialStaff } from "../drills/TrialVisual.tsx";
import { auditionCode } from "../lib/audition.ts";
import { analyzeCode } from "../lib/grader-client.ts";
import { useLenses } from "../lib/lenses.ts";
import { onTargetStart } from "../lib/listening-plan.ts";
import { onAudioStop, peekOak, stopAllAudio } from "../lib/oak.ts";
import { Button } from "../ui/kit/Button.tsx";
import { reportTake } from "../voice/recheck.ts";
import type { ViewEvent, WorkbenchModel } from "../workbench/model.ts";
import { useWorkbenchServices } from "../workbench/services.tsx";
import { Workbench, type WorkbenchEditor, type WorkbenchProps } from "../workbench/Workbench.tsx";
import { answerResponse, savedInput, savedPart } from "./answer-response.ts";
import { lessonWidgetFor } from "./answers.tsx";
import { type Playing, playLead, playPlan, playStimulus } from "./audio.ts";
import { checkReasonId } from "./check.tsx";
import { awaitCue, awaitVoiceCue, singingReference } from "./cue-plan.ts";
import { InlineMd, useStepHost } from "./frame.tsx";
import type { TakeLookup } from "./grading.ts";
import { padSlotsFor, padStepsFor } from "./how-to.ts";
import { LeadSheetView, leadSheetOf } from "./lead-sheet.tsx";
import {
  answerSpecOf,
  codeAnswerStarter,
  comparisonCards,
  givenStart,
  questionSpec,
  revealCode,
  withTrialOptions,
} from "./model.ts";
import { CodeMusic, choiceMusic } from "./music.tsx";
import { recordTargetPlay } from "./replays.ts";
import { byEarSource, findHomeByEar, isByEar, keySignatureResponse, singLabelsFor } from "./rules.ts";
import { heardBar } from "./stimulus-timing.ts";
import { tapClock } from "./tap-plan.ts";
import { editorOf, softDraftRanges, useTargetMarks } from "./target-marks.ts";
import { isMatchSound, MATCH_SOUND_LABELS } from "./wave5.ts";
import { chromaticNeighbours, guideChordOf, keyChangeOf, seventhsTaught } from "./wave6.ts";
import {
  bpmInUnit,
  chordStyleFor,
  hideOddFactsFor,
  hideRnChordSymbolsFor,
  jazzNumerals,
  lanesResponse,
  lessonTrackLenses,
  tapLanesOf,
  voicingAskOf,
} from "./wave7.ts";

type Part = Exclude<Exercise, AllEx>;

/** Mutable per-input runtime: the AudioContext time of bar 1 of the last tap take. */
export interface InputRuntime {
  tapStart: number | null;
  plays: number;
  /** The stimulus and post-check controls share the same target allowance. */
  onPlaysChange?: (plays: number) => void;
  /** Each call in a Quiet mode echo set reports its own self-check. */
  onQuietPart?: () => void;
  /** The slot a slot strip is playing (`P`), stopped when another slot plays. */
  slotPlaying?: { stop(): void } | null;
  /** Wave 7 (`tap.lanes`): the lane of each tap of the last two-lane take (0 = F, the first lane). */
  tapVoices?: (0 | 1)[];
}

export interface InvestigateValue {
  code: string;
  answers: AnswerValue[];
}

const CODE_INPUT = new Set<Exercise["kind"]>([
  "code-modify",
  "error-hunt",
  "code-make",
  "compose-brief",
  "transcribe-step",
]);

/**
 * A dictation written as code: by ear, or from the page (U07.CP "from the page": a staff to write in `n()`); and a
 * staff read back in code (U13.L05 S6).
 */
function isCodeDictation(ex: Exercise): boolean {
  return codeAnswerStarter(ex) !== null;
}

export function isCodeInput(ex: Exercise): boolean {
  return CODE_INPUT.has(ex.kind) || isByEar(ex) || isCodeDictation(ex);
}

/** The starter of a code part as the editor shows it (clean), and its editable regions. */
export function starterOf(ex: Exercise): { code: string; editable: CodeRange[] | null } {
  if ("code" in ex && ex.code && typeof ex.code === "object" && "starter" in ex.code) {
    const c = stripMarkers(ex.code.starter);
    return { code: c.code, editable: c.editable };
  }
  const coded = codeAnswerStarter(ex);
  if (coded !== null) {
    const c = stripMarkers(coded);
    return { code: c.code, editable: c.editable };
  }
  return { code: "", editable: null };
}

export function initialInput(ex: Part, trial: Trial | null = null, saved?: AttemptResponse): unknown {
  if (isCodeInput(ex)) return saved && "code" in saved ? saved.code : starterOf(ex).code;
  if (ex.kind === "run-investigate")
    return {
      code: starterOf(ex).code,
      answers: ex.questions.map((q, i) => {
        const answer = savedPart(saved, i);
        const spec = questionSpec(q);
        return (answer && savedInput(spec, answer)) ?? emptyValue(spec as AnswerSpecOf<AnswerKind>);
      }),
    } satisfies InvestigateValue;
  // A drawn trial can bring its own answer shape (a "which bar" trial is a choice among its bars).
  const spec = withTrialOptions(answerSpecOf(ex), trial);
  const prior = saved ? savedInput(spec, saved) : null;
  if (prior !== null) return prior;
  const given = givenStart(ex, spec);
  if (given) return given;
  return spec ? emptyValue(spec as AnswerSpecOf<AnswerKind>) : null;
}

export function answeredQuestions(ex: Extract<Part, { kind: "run-investigate" }>, value: unknown): boolean[] {
  const { answers } = value as InvestigateValue;
  return ex.questions.map((q, i) => isComplete(questionSpec(q), answers[i] as AnswerValue));
}

export function inputReady(ex: Part, value: unknown, trial: Trial | null = null): boolean {
  if (ex.kind === "transcribe-step") return typeof value === "string" && value.trim().length > 0;
  if (isCodeInput(ex)) return typeof value === "string";
  if (ex.kind === "run-investigate") return answeredQuestions(ex, value).every(Boolean);
  const spec = withTrialOptions(answerSpecOf(ex), trial);
  if (!spec) return true;
  if (spec.ui === "keyboard") return Array.isArray(value) && value.length > 0;
  return isComplete(spec, value as AnswerValue);
}

export function inputResponse(
  ex: Part,
  value: unknown,
  rt: InputRuntime,
  trial: Trial | null = null,
): AttemptResponse {
  if (isCodeInput(ex)) return { code: value as string };
  if (ex.kind === "run-investigate") {
    const v = value as InvestigateValue;
    return { parts: ex.questions.map((q, i) => responseOf(questionSpec(q), v.answers[i] as AnswerValue)) };
  }
  const spec = withTrialOptions(answerSpecOf(ex), trial);
  if (!spec) return { skipped: true };
  // A key signature is placed as accidentals in order; the grader reads them as `answer.text` (wave3.md §10).
  if (spec.ui === "staff-input" && spec.mode === "key-signature")
    return keySignatureResponse(value as string);
  // Wave 7 (`tap.lanes`, R2.L04): a two-lane pad's value is one list of AudioContext seconds per lane; the grader
  // reads `{ lanes }`, seconds from bar 1 of the stimulus, in the exercise's lane order.
  if (ex.kind === "tap" && tapLanesOf(ex) && Array.isArray(value))
    return lanesResponse(value as number[], rt.tapVoices ?? [], rt.tapStart);
  const r = answerResponse(ex.kind, spec, value as AnswerValue);
  // The tap pad reports AudioContext seconds; the grader reads seconds from bar 1 of the stimulus.
  if ("taps" in r && rt.tapStart !== null) {
    const start = rt.tapStart;
    return { taps: r.taps.map((t) => Math.round((t - start) * 1000) / 1000) };
  }
  return r;
}

/**
 * The DOM event a stimulus's Play button sends (bubbling) when a press starts a play, first or replay: hosts act on
 * the play itself rather than read the button's label, which changes to "Stop" during the same press.
 */
export const STIMULUS_PLAY_EVENT = "oak:stimulus-play";

function CountInLabel({
  playing,
  count,
  bars,
  beats,
}: {
  playing: Playing | null;
  count: number;
  bars: number;
  beats: number;
}) {
  const [phase, setPhase] = useState("");
  useEffect(() => {
    if (!playing) return;
    const show = () => {
      const ctx = peekOak()?.ctx;
      if (ctx) setPhase(heardBar(ctx.currentTime, playing.startAt, playing.barSec, bars, count));
    };
    show();
    const tick = setInterval(show, 65);
    return () => {
      clearInterval(tick);
      setPhase("");
    };
  }, [playing, count, bars]);
  return (
    <span data-testid="count-in-label" role="status" className="text-sm tabular-nums text-text-2">
      {playing ? phase : count > 0 ? `${count * beats} clicks before bar 1` : `${bars} bars`}
    </span>
  );
}

/** Plays a stimulus with its count-in; counts plays against the cue's replay allowance. */
export function StimulusPlayer({
  ex,
  trial,
  runtime,
  label = "Play",
  onStart,
}: {
  ex: Part;
  trial: Trial | null;
  runtime: InputRuntime;
  label?: string;
  onStart?: (p: Playing) => void;
}) {
  const h = useStepHost();
  const navigation = useContext(AnswerNavigation);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [plays, setPlays] = useState(runtime.plays);
  const playButton = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    setPlays(runtime.plays);
    setLoading(false);
    setFailed(false);
    runtime.onPlaysChange = setPlays;
    return () => {
      request.current?.abort();
      if (runtime.onPlaysChange === setPlays) delete runtime.onPlaysChange;
    };
  }, [runtime]);
  const stim = "stimulus" in ex ? ex.stimulus : undefined;
  const cue = "cue" in ex ? ex.cue : undefined;
  useEffect(() => () => playing?.stop(), [playing]);
  if (!stim || (stim.src !== "code" && stim.src !== "generator")) return null;
  if (comparisonCards(ex)) return null;
  if (stim.src === "generator" && (!trial || trial.params.playFirst === false || trial.events.length === 0))
    return null;
  const barTrial =
    stim.src === "generator" &&
    trial &&
    (trial.params.barCounter === true ||
      (trial.family === "fam.frm.blues" && trial.params.ui === "bar-buttons"))
      ? trial
      : null;
  const replays = cue?.replays ?? -1;
  const left = replays < 0 ? null : Math.max(0, replays + 1 - plays);
  const meter = ex.meter ?? h.env.meter;
  const review =
    h.mode === "lesson" && (h.result?.status === "pass" || h.result?.status === "fail" || h.rung >= 3);
  const slower =
    review &&
    ex.kind === "identify" &&
    (stim.src === "code" || stim.family === "fam.snd.params") &&
    replays === -1
      ? ex.hints?.flatMap((hint) => (hint !== "auto" && hint.replay?.rate ? [hint.replay.rate] : []))[0]
      : undefined;
  const start = async (rate = 1) => {
    setFailed(false);
    setLoading(true);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    const unsubscribe = onAudioStop(controller, () => {
      if (request.current === controller) setLoading(false);
    });
    try {
      const p = await playStimulus({
        signal,
        rate,
        ...(stim.src === "code" ? { code: stim.code } : { trial }),
        bars: stim.src === "code" ? stim.bars : Number(trial?.params.bars ?? 1),
        meter,
        key: ex.key ?? h.env.key,
        countInBars: cue?.countInBars ?? 0,
        click: cue?.click ?? false,
        // A code stimulus plays its "chords that set home" first, as a drill trial does (U03.L02 S6).
        ...(stim.src === "code" && cue ? { context: cue.context } : {}),
      });
      if (signal.aborted) {
        p.stop();
        return;
      }
      signal.addEventListener("abort", () => p.stop(), { once: true });
      const oak = peekOak();
      if (oak)
        onTargetStart(oak.ctx, p.firstSoundAt ?? p.startAt, p.done, () => {
          recordTargetPlay(runtime);
          h.onEarStart?.();
        });
      setPlaying(p);
      onStart?.(p);
      void p.done.then(() => setPlaying((cur) => (cur === p ? null : cur)));
    } catch {
      if (!signal.aborted) setFailed(true);
    } finally {
      unsubscribe();
      if (request.current === controller) setLoading(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="stimulus">
      <Button
        ref={playButton}
        variant="secondary"
        aria-describedby={h.onEarStart ? checkReasonId(h.mode, h.step.id) : undefined}
        aria-busy={loading || undefined}
        icon={
          playing || loading ? (
            <Square aria-hidden className="size-3.5" />
          ) : (
            <Play aria-hidden className="size-4" />
          )
        }
        onClick={(e) => {
          if (playing || loading) {
            request.current?.abort();
            setLoading(false);
            setPlaying(null);
          } else {
            // Said at the press, before the sounds load, so a host can move on (a checkpoint hands the focus to
            // the answer) before a second press could start, and spend, another play.
            e.currentTarget.dispatchEvent(new CustomEvent(STIMULUS_PLAY_EVENT, { bubbles: true }));
            void start();
          }
        }}
        onKeyDown={navigation?.startAnswer}
        data-testid="play-stimulus"
      >
        {loading ? "Cancel loading" : playing ? "Stop" : plays > 0 ? "Play again" : label}
      </Button>
      {slower && (
        <Button
          size="sm"
          disabled={!!playing || loading}
          onClick={() => {
            playButton.current?.focus();
            void start(slower);
          }}
          data-testid="slow-stimulus"
        >
          Play at {Math.round(slower * 100)}%
        </Button>
      )}
      {ex.kind === "identify" && stim.src === "code" && ex.cue.countInBars > 0 && (
        <CountInLabel
          playing={playing}
          count={ex.cue.countInBars}
          beats={METERS[meter].unitsPerBar}
          bars={stim.bars}
        />
      )}
      {barTrial && (
        <CountInLabel
          playing={playing}
          count={barTrial.cue.countInBars}
          beats={METERS[meter].unitsPerBar}
          bars={Number(barTrial.params.bars) - Number(barTrial.params.cueBars ?? 0)}
        />
      )}
      {left !== null && h.mode === "checkpoint" ? (
        <span className="text-sm text-text-3" aria-live="polite" data-testid="checkpoint-plays">
          {playing && plays === 0 ? "Listening…" : `${plays} ${plays === 1 ? "play" : "plays"}`} · Replay as
          needed. Your last saved answer counts.
        </span>
      ) : (
        left !== null && (
          <span className="text-sm text-text-3" aria-live="polite">
            {left > 0
              ? `${left} ${left === 1 ? "play" : "plays"} included`
              : "Extra plays count a little less"}
          </span>
        )
      )}
      {failed && (
        <span role="status" className="text-sm text-text-2">
          The sound did not start. Check the audio status and press Play to try again.
        </span>
      )}
    </div>
  );
}

export interface PartInputProps {
  ex: Part;
  value: unknown;
  onChange(v: unknown): void;
  slot: "stage" | "answer";
  /** Workbench ID slug, unique on the page. */
  wbId: string;
  /** Pointing questions share the stage model and its canonical event IDs with the keyboard alternative. */
  pointing?: { model: WorkbenchModel | null; setModel(model: WorkbenchModel): void };
  feedback: AnswerFeedback;
  result: GradeResult | null;
  rung: HintRung;
  disabled: boolean;
  /**
   * A verdict is on screen (docs/design/retry.md §2.5): answer widgets are disabled until "Try again"; a take
   * keeps its playback; a code editor stays editable.
   */
  locked?: boolean;
  /** "Try again" presses on this step: a take widget starts a new take when it rises. */
  retake?: number;
  onSubmit(): void;
  runtime: InputRuntime;
  trial: Trial | null;
  /** A Run succeeded (run steps complete on it; modify steps re-check after the first Check). */
  onRun?(code: string): void;
  /** Pass the result to the Workbench (marks on roll, staff and editor; ghost notes from rung 3). */
  workbenchFeedback?: boolean;
  passed?: boolean;
  variant?: "full" | "compact";
  autoFocus?: boolean;
  label?: string;
}

/** Merges per-part key, meter, BPM, loopBars, pickup and lint overrides onto the step's base Workbench props. */
export function partWorkbenchBase(
  base: Omit<WorkbenchProps, "id" | "code">,
  ex: Part,
  opts: {
    variant?: "full" | "compact";
    hideOddFacts?: boolean;
    stepLoopBars?: number | undefined;
    isAllPart?: boolean;
  } = {},
): Omit<WorkbenchProps, "id" | "code"> {
  const refBars =
    "reference" in ex && ex.reference && "bars" in ex.reference && typeof ex.reference.bars === "number"
      ? ex.reference.bars
      : ex.kind === "code-make"
        ? ex.bars[1]
        : ex.kind === "transcribe-step"
          ? ex.grading.mode === "auto"
            ? ex.grading.reference.bars
            : "bars" in ex.stimulus && typeof ex.stimulus.bars === "number"
              ? ex.stimulus.bars
              : undefined
          : undefined;
  const loopBars =
    refBars !== undefined && (opts.isAllPart || opts.stepLoopBars === undefined) ? refBars : undefined;
  const lessonCtx = {
    ...base.lessonCtx,
    ...(ex.key ? { key: ex.key } : {}),
    ...(ex.meter ? { meter: ex.meter } : {}),
    ...(typeof ex.bpm === "number" ? { defaultBpm: ex.bpm } : {}),
    ...(loopBars !== undefined ? { loopBars } : {}),
  };
  const lint =
    base.lint && (ex.key || ex.meter)
      ? {
          ...base.lint,
          ...(ex.key ? { key: ex.key } : {}),
          ...(ex.meter ? { meter: ex.meter } : {}),
        }
      : base.lint;
  // A part with its own pickup (contracts §6.11) shows bar 0 as the pickup bar, as it is graded.
  // The part's own variant (a part of an "all" step is compact), else the step's: code with long lines gets the
  // full width with the music under it (LessonPlayer `wide`). review:journey: the step's choice was overwritten
  // with "full", so A1.L01's `.scope()` line was cut off in a half-width editor beside an empty column.
  const v = opts.variant ?? (base.variant === "compact" ? "compact" : "full");
  return {
    ...base,
    lessonCtx,
    ...(lint ? { lint } : {}),
    variant: v,
    ...(ex.pickup ? { pickup: ex.pickup } : {}),
    ...(opts.hideOddFacts ? { hideOddFacts: true } : {}),
  };
}

function useWorkbenchBase(ex: Part, variant?: "full" | "compact"): Omit<WorkbenchProps, "id" | "code"> {
  const h = useStepHost();
  return partWorkbenchBase(h.workbench, ex, {
    ...(variant !== undefined ? { variant } : {}),
    hideOddFacts: hideOddFactsFor(ex, h.result),
    stepLoopBars: h.step.ui.loopBars ?? h.step.example?.bars,
    isAllPart: h.exercise?.kind === "all",
  });
}

/** True when the exercise enforces `edit-only-regions` and CodeMirror should hard-lock outside `⟪…⟫`. */
function hasEditOnlyRegions(ex: Exercise): boolean {
  if ("constraints" in ex && ex.constraints?.some((c) => c.c === "edit-only-regions")) return true;
  if ("answer" in ex && ex.answer && typeof ex.answer === "object" && "constraints" in ex.answer) {
    return ex.answer.constraints?.some((c) => c.c === "edit-only-regions") ?? false;
  }
  return false;
}

/** The Workbench of a code part, its A/B target and its marks. */
function CodeStage(
  p: PartInputProps & {
    code: string;
    setCode(code: string): void;
    readOnly?: true;
    point?: NonNullable<WorkbenchProps["point"]>;
  },
) {
  const { oak } = useWorkbenchServices();
  const base = useWorkbenchBase(p.ex, p.variant);
  const starter = starterOf(p.ex);
  const { editable } = starter;
  const lockedRegions = !p.readOnly && !!editable && editable.length > 0 && hasEditOnlyRegions(p.ex);
  const softRegions = !p.readOnly && !lockedRegions && !!editable && editable.length > 0;
  // When `edit-only-regions` is active, CodeMirror hard-locks outside `⟪…⟫`; otherwise `useTargetMarks` renders
  // `⟪…⟫` as a soft dashed highlight box until edited (identical to `MakeStep`), while keeping the
  // "Edit outlined code" / "Edit gap N" keyboard controls wired to the live region offsets.
  useTargetMarks(p.wbId, p.readOnly ? null : editable, p.code === starter.code, p.result);
  const editorHeader =
    softRegions && base.editorHeader
      ? (editor: WorkbenchEditor) => {
          const ranges = softDraftRanges(starter.code, editable, editor.code);
          return base.editorHeader?.({
            ...editor,
            boxCount: ranges?.length ?? 0,
            editBox: (index) => {
              const range = ranges?.[index];
              const ed = editorOf(oak.editors, p.wbId);
              if (ed && !ed.disposed && range) {
                ed.focusRanges([range]);
                ed.view.focus();
              }
            },
          });
        }
      : base.editorHeader;
  const recording = p.ex.kind === "transcribe-step" && p.ex.stimulus.src === "code" ? p.ex.stimulus : null;
  const reference = recording?.code ?? (isByEar(p.ex) ? byEarSource(p.ex).code : revealCode(p.ex));
  // A1's "match this sound" (a controls matcher): the sound to match is the point, so it is heard from the start.
  const matchSound = isMatchSound(p.ex);
  // Before the first check the task already explains how to play and check.
  // Keep the panel for A/B playback and any feedback beyond the sidebar verdict.
  const onlyStarter = p.result?.diagnostics.length === 1 && p.result.diagnostics[0]?.id === "code.unchanged";
  const audible =
    !!recording ||
    isByEar(p.ex) ||
    matchSound ||
    ("target" in p.ex && p.ex.target && typeof p.ex.target === "object" && "audible" in p.ex.target
      ? p.ex.target.audible
      : false);
  // ux §3.6: A/B from rung 2 on a modify step, always on a dictation. A modify step that starts by ear (its
  // roll appears only after a failed check, `revealRollAfter`) can be heard from the start: the ear is the point.
  const abAudible =
    recording ||
    isByEar(p.ex) ||
    matchSound ||
    (p.ex.kind === "code-modify" && p.ex.target.revealRollAfter !== undefined && !p.ex.target.showRoll)
      ? ("always" as const)
      : ("fromHint2" as const);
  return (
    <Workbench
      {...base}
      {...(editorHeader ? { editorHeader } : {})}
      {...(p.pointing
        ? {
            onModel: (model: WorkbenchModel) => {
              base.onModel?.(model);
              p.pointing?.setModel(model);
            },
          }
        : {})}
      {...(p.point ? { point: p.point } : {})}
      id={p.wbId}
      code={p.code}
      // The regions' boxes follow every edit (wave4.md §3.5) only when the editor hard-locks outside `⟪…⟫`.
      {...(lockedRegions ? { targetRegions: true } : {})}
      {...(p.readOnly
        ? { readOnly: true as const }
        : lockedRegions
          ? { readOnly: { editable, starter: starter.code } }
          : {})}
      {...(p.workbenchFeedback && ((reference && audible) || (p.result && !onlyStarter))
        ? {
            feedback: {
              result: p.result,
              rung: p.rung,
              ...(p.passed !== undefined ? { passed: p.passed } : {}),
            },
          }
        : {})}
      target={reference && audible ? { code: reference, audible: abAudible } : null}
      {...(recording
        ? { abLabels: { a: "Your code", b: "The recording" } }
        : isByEar(p.ex)
          ? { abLabels: { a: "Your code", b: "The tune" } }
          : matchSound
            ? { abLabels: { ...MATCH_SOUND_LABELS } }
            : {})}
      onChange={(c) => p.setCode(c)}
      onEvaluated={(o) => {
        if (o.ok) p.onRun?.(o.code);
      }}
    />
  );
}

export function AnswerWidgetHost(p: {
  spec: AnswerSpec;
  value: AnswerValue;
  onChange(v: AnswerValue): void;
  feedback: AnswerFeedback;
  disabled: boolean;
  onSubmit(): void;
  rung: HintRung;
  idBase: string;
  label: string;
  autoFocus?: boolean;
  /** A verdict is on screen: a take keeps its playback, every other widget is disabled. */
  locked?: boolean;
  retake?: number;
}) {
  const Widget = lessonWidgetFor(p.spec as AnswerSpecOf<AnswerKind>);
  const locked = p.locked === true;
  if (!Widget)
    return (
      <p className="text-sm text-text-2" data-testid="answer-unavailable">
        This answer type isn't available yet. You can go on without it.
      </p>
    );
  return (
    <Widget
      spec={p.spec as AnswerSpecOf<AnswerKind>}
      value={p.value}
      onChange={p.onChange}
      onSubmit={p.onSubmit}
      disabled={widgetDisabled(p.spec.ui, p.disabled, locked)}
      feedback={p.feedback}
      label={p.label}
      rung={p.rung}
      idBase={p.idBase}
      audition={(code, bars = 1, onEnd) => auditionCode(code, bars, onEnd)}
      {...(p.autoFocus ? { autoFocus: true } : {})}
      {...(locked ? { locked: true } : {})}
      {...(p.retake ? { retake: p.retake } : {})}
    />
  );
}

type SingNotes = NonNullable<AnswerEnv["sing"]>["notes"];

/** Match the target's clock, including rests and any notes the mic missed. */
async function playPitches(notes: readonly SingNote[], signal: AbortSignal) {
  const plan = {
    events: notes.map(({ at, dur, midi }) => ({ at, dur, value: { s: "piano", note: midi } })),
    durationSec: takeSeconds(notes),
    preload: ["piano"],
  };
  await awaitVoiceCue(await playPlan(plan, signal), signal);
}

/**
 * The notes of a sing step whose target is read from music (`from: "stimulus"` or `"reference"`): the stimulus
 * (or the reference's first solution) is evaluated for its own bars, as the grader does (`singPerformance` in
 * grading.ts), so the lane shows the very notes the take is graded against. Share the analysis across
 * parts of one score. Each part still selects its own line, including after a change of track.
 */
function useSungFromMusic(
  ex: Part,
  trial: Trial | null,
  key: AnswerEnvKey,
  meter: AnswerEnvMeter,
): {
  notes: SingNotes | null;
  preparation?: NonNullable<AnswerEnv["singPreparation"]>;
} {
  const sing =
    ex.kind === "sing" && ex.target.from !== "degrees" && !Array.isArray(trial?.params.singTargets)
      ? ex
      : null;
  const src = !sing
    ? null
    : sing.target.from === "reference"
      ? (sing.target.reference.solutions[0] ?? null)
      : sing.stimulus.src === "code"
        ? sing.stimulus.code
        : null;
  const bars = !sing
    ? 0
    : sing.target.from === "reference"
      ? sing.target.reference.bars
      : sing.stimulus.src === "code"
        ? (sing.stimulus.bars ?? 4)
        : 4;
  const music = useQuery({
    queryKey: ["sing-music", src, bars, meter, key?.tonic, key?.mode],
    enabled: !!src,
    networkMode: "always", // Local worker. Listening and practice also work offline.
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => {
      if (!src) throw new Error("Missing music");
      const res = await analyzeCode(src, { mode: "lesson", bars, lint: null, meter });
      if (!res.ok) throw new Error("The score could not be read");
      return normalize(res, key ? { meter, key } : { meter });
    },
    select: (n) =>
      sing
        ? singTargets(sing.target, n, key, meter, n.cps).map((t) => ({
            midi: t.midi,
            at: t.on,
            dur: t.off - t.on,
          }))
        : [],
  });
  if (!sing || !src) return { notes: null };
  // Another part of this score may be retrying. Keep this line (and any take in progress) available.
  if (music.data?.length) return { notes: music.data };
  if (music.isPending || music.isFetching) return { notes: null, preparation: { state: "loading" } };
  return {
    notes: null,
    preparation: {
      state: music.isError ? "failed" : "empty",
      retry: () => void music.refetch({ cancelRefetch: false }),
    },
  };
}

type AnswerEnvKey = Parameters<typeof singTargets>[2];
type AnswerEnvMeter = Parameters<typeof singTargets>[3];

/**
 * Dev and e2e only: the target pitches each sing part on screen is graded against, by exercise ID, so a browser
 * spec can submit a take on its targets through the player's own path (`__oakLesson.singTargets()`).
 */
export const devSingTargets = new Map<string, number[]>();

/**
 * The takes the sing widgets on this page measured, by exercise ID: the grader reads the whole @oak/pitch result
 * of the take a response summarises (`TakeLookup`), so a failed pattern names the first wrong degree and a take
 * Oak could not hear says why (no voice, too noisy, too short, clipped). A response that is not the latest take's
 * summary (a replay, the dev hook) is graded from its summary.
 */
const takes = new Map<string, { summary: string; result: SungResult }>();
export const lessonTakes: TakeLookup = (exerciseId, sung) => {
  const t = takes.get(exerciseId);
  if (!t || t.summary !== JSON.stringify(sung)) return null;
  return t.result as unknown as ReturnType<TakeLookup>;
};

/** Keeps a finished take for grading and leaves the voice's re-check advice when it heard no voice or noise. */
function onSingTake(exerciseId: string, take: SingTake, floorDb: number | null): void {
  takes.set(exerciseId, { summary: JSON.stringify(summarize(take.result)), result: take.result });
  reportTake({
    diagnostics: take.result.diagnostics,
    ...(take.pitchFrames ? { frames: take.pitchFrames } : {}),
    floorDb,
  });
}

/** The pitches a sing part is graded against: the trial's, the music's, or its degrees placed in the key. */
function singTargetMidis(
  ex: Part,
  trial: Trial | null,
  fromMusic: SingNotes | null,
  env: { key: AnswerEnvKey & object; meter: AnswerEnvMeter; bpm: number },
): readonly { midi: number }[] | undefined {
  if (ex.kind !== "sing") return undefined;
  if (trial && Array.isArray(trial.params.singTargets)) return trial.params.singTargets as { midi: number }[];
  if (ex.target.from !== "degrees") return fromMusic ?? undefined;
  const meter = ex.meter ?? env.meter;
  return singTargets(ex.target, null, ex.key ?? env.key, meter, env.bpm / 60 / METERS[meter].unitsPerBar);
}

/** Publishes a sing part's targets for the dev hook (a no-op in a production build). */
function useDevSingTargets(exId: string, notes: readonly { midi: number }[] | undefined): void {
  const key = notes ? notes.map((n) => n.midi).join(",") : "";
  useEffect(() => {
    if (!import.meta.env.DEV || key === "") return;
    devSingTargets.set(exId, key.split(",").map(Number));
    return () => {
      devSingTargets.delete(exId);
    };
  }, [exId, key]);
}

/** The answer environment of a part: calibration, quiet mode, the tap take and the notes to sing. */
export function useAnswerEnvFor(
  ex: Part,
  runtime: InputRuntime,
  trial: Trial | null,
  code: string | null,
): AnswerEnv {
  const h = useStepHost();
  const { notes: fromMusic, preparation } = useSungFromMusic(
    ex,
    trial,
    ex.kind === "sing" ? (ex.key ?? h.env.key) : null,
    ex.kind === "sing" ? (ex.meter ?? h.env.meter) : h.env.meter,
  );
  const tapTake = useRef<AbortController | null>(null);
  const slotAbort = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      tapTake.current?.abort();
      tapTake.current = null;
      slotAbort.current?.abort();
      slotAbort.current = null;
      runtime.slotPlaying?.stop();
      runtime.slotPlaying = null;
    },
    [ex.id, runtime],
  );
  const playSlot = (opts: Omit<Parameters<typeof playStimulus>[0], "signal">) => {
    slotAbort.current?.abort();
    runtime.slotPlaying?.stop();
    runtime.slotPlaying = null;
    const controller = new AbortController();
    slotAbort.current = controller;
    void playStimulus({ ...opts, signal: controller.signal })
      .then((p) => {
        if (controller.signal.aborted) {
          p.stop();
          return;
        }
        controller.signal.addEventListener("abort", () => p.stop(), { once: true });
        runtime.slotPlaying = p;
      })
      .catch(() => null);
  };
  const allLenses = useLenses();
  const lenses = allLenses.shown;
  const env: AnswerEnv = { profile: h.env.profile, quiet: h.voice.quiet, audio: appAudio };
  env.choiceThumb = choiceMusic;
  if (preparation) env.singPreparation = preparation;
  // A checkpoint stores the answer without grading it ("Save answer"), so the widgets' Enter hint says so.
  if (h.mode === "lesson" && h.result?.status === "pass") env.hostAnnouncesPass = true;
  if (typeof trial?.params.showKey === "number") env.nameKey = true;
  const expected = trial?.expected ?? ("correct" in ex ? ex.correct : undefined);
  if (expected && typeof expected === "object" && "text" in expected && Array.isArray(expected.text)) {
    env.textParts = expected.text.length;
  }
  if (h.mode === "checkpoint") env.submitVerb = "save";
  else if (ex.kind === "predict") env.submitVerb = "lock in my guess";
  useDevSingTargets(ex.id, singTargetMidis(ex, trial, fromMusic, h.env));
  if (code !== null) env.code = code;
  // The Workbench's labels are the content's inside a step; the answer widgets read the learner's lenses
  // (wave3.md §4.3), and show what the step itself labels too: a widget shows syllables when either asks. A lens
  // switched elsewhere mid-step (Studio, the drill footer, Settings) reaches the widget without a remount.
  const labels = [h.step.ui.rollLabels ?? "none", h.step.ui.staffLabels ?? "none"];
  env.lenses = {
    degrees: lenses.degrees || labels.some((l) => l.includes("degree")),
    solfege: lenses.solfege || labels.some((l) => l.includes("solfege")),
    noteNames: lenses.noteNames || labels.includes("note"),
    // Wave 4 chord lenses: the RN palette prints a numeral's chord symbol only with that lens on,
    // and never before passing when the code stimulus already shows the chord names.
    chordSymbols: hideRnChordSymbolsFor(ex, h.result) ? false : allLenses.chords.shown.chordSymbols,
    romanNumerals: allLenses.chords.shown.romanNumerals,
  };
  // Wave 7 (wave7.md §4.2, §4.4): the tracks' lenses a widget reads — the keyboard labels a hand voicing's type
  // (voicings), a melody pick its tension (tensions) — open inside the lesson that teaches them. Added beside the
  // label lenses; a widget that does not read them ignores them.
  env.lenses = { ...env.lenses, ...trackEnvLenses(h.env.ownerId, allLenses.track) };
  // Chords, numerals and slot strips are heard and named in the step's own key and tempo (wave4.md §4.3).
  const harmonyUi = "answer" in ex && ex.answer && typeof ex.answer === "object" ? ex.answer.ui : null;
  const staged = ex.kind === "dictation" && ex.stageAnswers !== undefined;
  if (
    staged ||
    harmonyUi === "rn-palette" ||
    harmonyUi === "bar-grid" ||
    harmonyUi === "quality-pad" ||
    harmonyUi === "slot-choice" ||
    harmonyUi === "keyboard" ||
    harmonyUi === "staff-input" ||
    harmonyUi === "text"
  ) {
    const meter = ex.meter ?? h.env.meter;
    env.harmony = {
      key: ex.key ?? (trial?.params.key as KeySpec | undefined) ?? h.env.key,
      beatsPerBar: METERS[meter].unitsPerBar,
      bpm: typeof ex.bpm === "number" ? ex.bpm : h.env.bpm,
      // A graded chord is named once it is checked, never while it is built (that would give the answer away).
      nameChords: "after",
      // Wave 6: from U12.L01 the chord-name picker shows its seventh row from the start; before it, never.
      ...(seventhsTaught(h.env.ownerId) ? { sevenths: true } : {}),
      // U12.L05: a pick of a chord's 3rd and 7th names each key by its place in the chord once it is checked.
      ...(guideChordOf(ex) ? { guideChord: guideChordOf(ex) as string } : {}),
      // Wave 7 (`text.jazz-chord`, wave7.md §3.3): chord symbols are read back in the style the learner chose —
      // jazz glyphs once `tb.feature.jazz-glyphs` is on (J1.L02), else lead-sheet.
      ...wave7Harmony(ex, h.env.ownerId, h.env.unlocked),
    };
  }
  // Wave 6 (U14): after the check, a mode pick says the one note its own pick changes ("Mixolydian is major with
  // one note changed: 7 becomes ♭7"), and a scale built `from` a parent says which note moved: never before the
  // check, never in a checkpoint (nothing is marked there).
  if (h.mode !== "checkpoint" && (harmonyUi === "choice" || harmonyUi === "scale-builder")) env.facts = true;
  // Wave 6 (U17): a "where does the key change" answer is drawn over the piece's keys (the exercise's key plan);
  // the widget names the new key only once the answer is right or revealed. `P` plays from the focused bar.
  const change = keyChangeOf(ex);
  const changeStim = "stimulus" in ex ? ex.stimulus : undefined;
  if (change && (harmonyUi === "bar-buttons" || harmonyUi === "choice")) {
    const meter = ex.meter ?? h.env.meter;
    env.keyChange = {
      from: change.from,
      to: change.to,
      ...(changeStim?.src === "code"
        ? {
            play: (bar: number) => {
              const fromBar = Math.max(0, bar - 1);
              playSlot({
                code: changeStim.code,
                bars: changeStim.bars,
                meter,
                key: ex.key ?? h.env.key,
                span: { fromBar, bars: Math.max(1, Math.min(2, changeStim.bars - fromBar)) },
              });
            },
          }
        : {}),
    };
  }
  // Wave 7 (R2.L01–L02, R3.L01–L03): a grouping, a Euclidean ring and a clave pick play at the step's tempo, counted
  // in the answer's own meter (an eighth in 7/8: the grouping names its meter), as `AnswerEnv.rhythm` reads it.
  if (harmonyUi === "grouping" || harmonyUi === "euclid" || harmonyUi === "choice") {
    const own =
      harmonyUi === "grouping" && "answer" in ex ? (ex.answer as { meter?: MeterId }).meter : undefined;
    const stepMeter = ex.meter ?? h.env.meter;
    const bpm = typeof ex.bpm === "number" ? ex.bpm : h.env.bpm;
    env.rhythm = { bpm: bpmInUnit(bpm, METERS[stepMeter].tempoUnit, METERS[own ?? stepMeter].tempoUnit) };
  }
  // Wave 6 (U13): a rhythm grid is grouped and counted in the step's meter (6 steps in 6/8 are 3 + 3, "1 la li").
  if (harmonyUi === "grid") {
    const meter = ex.meter ?? h.env.meter;
    env.grid = {
      bpm: typeof ex.bpm === "number" ? ex.bpm : h.env.bpm,
      beatsPerBar: METERS[meter].unitsPerBar,
      meter: METERS[meter],
    };
  }
  // A slot strip hears its selected slot alone (`P`): slot i is the i-th equal span of the stimulus (a bar, half a
  // bar or a phrase, as the strip divides it).
  const slotSpec = harmonyUi === "slot-choice" && "answer" in ex ? (ex.answer as { slots?: number }) : null;
  const slotStim = "stimulus" in ex ? ex.stimulus : undefined;
  if (slotSpec?.slots && slotStim && (slotStim.src === "code" || trial)) {
    const meter = ex.meter ?? h.env.meter;
    const bars = slotStim.src === "code" ? slotStim.bars : Number(trial?.params.bars ?? 0);
    const per = bars / slotSpec.slots;
    if (bars > 0 && per > 0)
      env.slots = {
        play: (slot) => {
          playSlot({
            ...(slotStim.src === "code" ? { code: slotStim.code } : { trial }),
            bars,
            meter,
            key: ex.key ?? h.env.key,
            span: { fromBar: slot * per, bars: per },
          });
        },
      };
  }
  if (trial && isStaffTrial(trial)) {
    // A checkpoint presents generated dictation as an identify item. Match the staff used in Practice.
    env.staff = { meter: meterOf(trial), ...(pitchedTrial(trial) ? {} : { rhythmOnly: RHYTHM_PITCH }) };
  } else if (ex.kind === "staff-write" || ex.kind === "staff-read" || ex.kind === "dictation") {
    // d5: a swung step's staff is written straight and says "Swing 8ths" (contracts §6.10 item 3).
    const swing = ex.swing ?? h.env.swing;
    env.staff = { meter: METERS[ex.meter ?? h.env.meter], ...(swing ? { swing } : {}) };
  }
  if (ex.kind === "tap") {
    const clock = trial?.params.mode === "tap" ? tapClock(trial) : null;
    const meter = clock?.meter ?? ex.meter ?? h.env.meter;
    const lanesEnv = tapLanesEnv(ex);
    const padSlots = padSlotsFor(h.lesson.id, meter, Boolean(lanesEnv.lanes));
    const padSteps = padSlots === null ? padStepsFor(h.lesson.id, meter) : null;
    env.tap = {
      bars: clock?.bars ?? ex.bars,
      listenBars: clock?.listenBars ?? 0,
      ...(clock?.echoSound ? { echoSound: clock.echoSound } : {}),
      bpm: clock?.bpm ?? (typeof ex.bpm === "number" ? ex.bpm : h.env.bpm),
      beatsPerBar: METERS[meter].unitsPerBar,
      // Wave 6 (U13.L04): in 6/8, 9/8 and 12/8 the beat is the dotted quarter; the pad draws each beat in three.
      meter: METERS[meter],
      // Clarity pass (2026-11-22): the pad counts only what the learner has been taught. Before U01.L04 a beat is
      // one cell ("1 2 3 4"); until U01.L06 two ("1 & 2 &"); "1 e & a" only once sixteenths are taught. For 3:2
      // polyrhythms (R2.L04 and two-lane 3:2 trials) the pad shows six even slots ("1 2 3 4 5 6").
      ...(padSlots !== null ? { slotsPerBar: padSlots } : {}),
      ...(padSteps !== null ? { stepsPerBeat: padSteps } : {}),
      countInBars: ex.cue.countInBars || 1,
      // Wave 7 (`tap.lanes`): two lanes, F for the first and J for the second; the pad says which lane each tap
      // came on, kept for the response (`lanesResponse`).
      ...lanesEnv,
      onTake: (take) => {
        runtime.tapVoices = [...take.voices];
      },
      start: async () => {
        tapTake.current?.abort();
        const take = new AbortController();
        tapTake.current = take;
        const p = await playStimulus({
          signal: take.signal,
          ...(ex.stimulus.src === "code" ? { code: ex.stimulus.code } : { trial }),
          bars: trial ? Number(trial.params.bars ?? ex.bars) : ex.bars,
          meter,
          key: ex.key ?? h.env.key,
          countInBars: Math.max(1, ex.cue.countInBars),
          groupCount: true,
          click: ex.cue.click,
        });
        void awaitCue(p, take.signal);
        runtime.tapStart = p.startAt;
        runtime.plays += 1;
        return p.startAt;
      },
      stop: () => {
        tapTake.current?.abort();
        tapTake.current = null;
        stopAllAudio();
      },
    };
  }
  // A drill trial sung in a checkpoint carries its own targets (seconds from the response window) and cue.
  const trialTargets =
    ex.kind === "sing" && trial && Array.isArray(trial.params.singTargets)
      ? (trial.params.singTargets as { midi: number; on: number; off: number }[])
      : null;
  if (ex.kind === "sing" && trialTargets && trial) {
    const sight = ex.mode === "sight" || trial.params.playFirst === false;
    const key = ex.key ?? h.env.key;
    // The generated score can be in a different meter from the checkpoint shell.
    const meter = ex.meter ?? (trial.params.meter ? meterOf(trial).id : h.env.meter);
    const degrees = ex.target.from === "degrees" ? ex.target.degrees : [];
    const labels = singLabelsFor(ex, h.lesson.id);
    // Use the same single, comfortable cadence and response beat as Practice.
    // A degree is sung from the key alone. A resolution gives only its opening
    // note. The complete model is available after handing in the checkpoint.
    const stage =
      !sight && ex.role === "checkpoint" && isSungDegreeOrEcho(trial)
        ? stagingOf(trial, h.env.profile)
        : null;
    const call = stage && presentationPlan(stage);
    const playCall =
      call && (async (signal: AbortSignal) => awaitVoiceCue(await playPlan(call, signal), signal, runtime));
    const cueLabel =
      trial.family === "fam.deg.sing"
        ? "Hear the key"
        : trial.family === "fam.deg.resolve"
          ? "Hear the key and first note"
          : null;
    env.sing = {
      notes: trialTargets.map((t, i) => {
        const d = degrees[i];
        return {
          midi: t.midi,
          at: t.on,
          dur: t.off - t.on,
          ...(d && !sight ? { degree: d } : { label: "" }),
        };
      }),
      mode: ex.mode,
      tol: ex.tol,
      showTrace: ex.showTrace,
      labels,
      playPitches,
      ...(stage && call && playCall
        ? {
            leadIn: Math.max(0, stage.responseAt - call.durationSec),
            playTarget: playCall,
            ...(cueLabel && { cueLabel }),
          }
        : {}),
      ...(sight
        ? {
            reference: singingReference(ex, key),
            playTarget: async (signal: AbortSignal, automatic = false) => {
              // The model starts on the response downbeat, without another home cue or count.
              const bars = Number(trial.params.bars ?? 1);
              const p = await playStimulus({ signal, trial, bars, meter, key, span: { fromBar: 0, bars } });
              await awaitVoiceCue(p, signal, automatic ? undefined : runtime);
            },
          }
        : {}),
      ...(ex.cue.countInBars > 0
        ? {
            countIn: {
              beats: ex.cue.countInBars * METERS[meter].unitsPerBar,
              bpm: Number(trial.params.bpm ?? h.env.bpm),
            },
          }
        : {}),
      playCue: async (signal) => {
        // A reading trial's events are its score. SingCapture counts in once the mic opens.
        if (playCall) return playCall(signal);
        if (sight) {
          const lead = await playLead({
            key,
            context: ex.cue.context,
            countInBars: 0,
            meter,
            cps: trial.cps,
            signal,
          });
          await awaitVoiceCue(lead, signal);
          return;
        }
        const p = await playStimulus({
          signal,
          trial,
          bars: Number(trial.params.bars ?? 1),
          meter,
          key,
        });
        await awaitVoiceCue(p, signal, runtime);
      },
      onQuietEvidence: () => (runtime.onQuietPart ?? h.markDone)(),
      onTake: (take) => onSingTake(ex.id, take, h.env.profile.noiseFloorDb),
    };
    return env;
  }
  if (ex.kind === "sing" && (ex.target.from === "degrees" || fromMusic)) {
    const meter = ex.meter ?? h.env.meter;
    const key = ex.key ?? h.env.key;
    const cps = h.env.bpm / 60 / METERS[meter].unitsPerBar;
    const labels = singLabelsFor(ex, h.lesson.id);
    const degrees = ex.target.from === "degrees" ? ex.target.degrees : [];
    const stim = ex.stimulus.src === "code" ? ex.stimulus : null;
    env.sing = {
      notes:
        ex.target.from === "degrees"
          ? singTargets(ex.target, null, key, meter, cps).map((t, i) => ({
              midi: t.midi,
              at: t.on,
              dur: t.off - t.on,
              // A sight-sing's lane does not number the notes: the staff is what is read. Otherwise the degree
              // itself, which the widget prints as the pad does (♯4, with fi under the syllables).
              ...(ex.mode === "sight" || !degrees[i] ? { label: "" } : { degree: degrees[i] }),
              // A chromatic degree (fi, te, le) names the key's notes beside it: fa sung for fi is fa.
              ...(() => {
                const nb = chromaticNeighbours(t.midi, key);
                return nb ? { neighbours: nb } : {};
              })(),
            }))
          : (fromMusic ?? []),
      mode: ex.mode,
      tol: ex.tol,
      showTrace: ex.showTrace,
      // The widget prints the labels (numbers, or number and syllable), clicks the count-in with numerals and
      // offers home and the chords that set it; "Hear it" plays the pattern itself on the piano.
      labels,
      ...(ex.cue.countInBars > 0
        ? { countIn: { beats: ex.cue.countInBars * METERS[meter].unitsPerBar, bpm: h.env.bpm } }
        : {}),
      reference: singingReference(ex, key),
      playPitches,
      quietSet: !!runtime.onQuietPart,
      ...(stim
        ? {
            playTarget: async (signal: AbortSignal, automatic = false) => {
              const p = await playStimulus({
                code: stim.code,
                bars: stim.bars,
                meter,
                key,
                signal,
                matchPitch: ex.mode === "pitch",
              });
              await awaitVoiceCue(p, signal, automatic ? undefined : runtime);
            },
          }
        : {}),
      // Play the note to match, call to echo or whole loop to search for home.
      // Sight reading only gets the authored home cue before a take.
      playCue: async (signal) => {
        if (stim && (ex.mode === "echo" || ex.mode === "pitch" || findHomeByEar(ex))) {
          const p = await playStimulus({
            signal,
            code: stim.code,
            bars: stim.bars,
            matchPitch: ex.mode === "pitch",
            meter,
            key,
            context: ex.cue.context,
          });
          await awaitVoiceCue(p, signal, runtime);
          return;
        }
        const lead = await playLead({ key, context: ex.cue.context, countInBars: 0, meter, cps, signal });
        await awaitVoiceCue(lead, signal);
      },
      onQuietEvidence: () => (runtime.onQuietPart ?? h.markDone)(),
      onTake: (take) => onSingTake(ex.id, take, h.env.profile.noiseFloorDb),
    };
  }
  return env;
}

/** A static view of the stimulus where the exercise asks for one (staff to read, roll to look at). */
export function StimulusView({ ex }: { ex: Part }) {
  const h = useStepHost();
  // An old pass does not answer a fresh draw. A checkpoint stays a question until its separate review.
  const readingQuestion = h.mode === "checkpoint" || (h.result?.status !== "pass" && h.rung < 4);
  // Wave 4: "sing from the page" shows the tune as a lead sheet (one per step, not per part of an `all`).
  const lead =
    h.exercise?.kind === "all" &&
    !("stimulus" in ex && ex.stimulus?.src === "code" && ex.stimulus.showLeadSheet)
      ? null
      : leadSheetOf(h.step, ex);
  if (lead) return <LeadSheetView spec={lead} />;
  if (
    h.exercise?.kind === "all" &&
    ex.kind === "staff-read" &&
    leadSheetOf(h.step, h.exercise)?.code === ex.source
  )
    return null;
  if (ex.kind === "staff-read" && h.trial?.params.showStaff === true) return <TrialStaff trial={h.trial} />;
  if (ex.kind === "staff-read")
    return (
      <CodeMusic
        code={ex.source}
        bars={ex.bars}
        view="staff"
        label="The music to read"
        readingQuestion={readingQuestion}
      />
    );
  const stim = "stimulus" in ex && ex.stimulus?.src === "code" ? ex.stimulus : null;
  if (!stim) return null;
  // `showCode`: the stimulus is read as code too ("you can see the code and hear it"), read-only; in an `all`
  // whose parts share one stimulus, once, above the first part.
  const parts = h.exercise?.kind === "all" ? (h.exercise.parts as Part[]) : null;
  const firstWithCode = parts?.find(
    (q) => "stimulus" in q && q.stimulus?.src === "code" && q.stimulus.showCode,
  );
  const shared =
    parts !== null &&
    firstWithCode !== undefined &&
    firstWithCode.id !== ex.id &&
    "stimulus" in firstWithCode &&
    firstWithCode.stimulus?.src === "code" &&
    firstWithCode.stimulus.code === stim.code;
  const code =
    stim.showCode && !shared ? (
      <figure className="rounded-card border border-border bg-surface p-3" data-testid="stimulus-code">
        <figcaption className="mb-2 text-sm text-text-2">The code</figcaption>
        <pre className="overflow-x-auto font-mono text-sm leading-relaxed">
          {stim.code.replace(/[⟪⟫]/g, "")}
        </pre>
      </figure>
    ) : null;
  const music =
    stim.showRoll || stim.showStaff ? (
      <CodeMusic
        code={stim.code}
        bars={stim.bars}
        view={stim.showStaff ? "staff" : "roll"}
        label="The music"
        readingQuestion={readingQuestion}
      />
    ) : null;
  if (!code && !music) return null;
  return (
    <>
      {code}
      {music}
    </>
  );
}

/** A lesson gives the general instruction. Some trials supply a changing question too, such as
 * the chord to spell, the bar to listen for or the key for the numerals. Checkpoints already put
 * that question in their task heading. */
function drawnQuestion(ex: Part, trial: Trial | null): string | null {
  if (!trial || ex.kind !== "identify" || ex.stimulus.src !== "generator") return null;
  const prompt = trial.params.prompt;
  if (typeof prompt !== "string" || !prompt.trim() || plainMd(prompt.trim()) === plainMd(ex.prompt.trim()))
    return null;
  if (
    trial.events.length === 0 ||
    trial.params.markedBar !== undefined ||
    trial.family === "fam.har.chromatic" ||
    trial.family === "fam.frm.blues" ||
    trial.family === "fam.har.progression"
  )
    return prompt.trim();
  return null;
}

/** The input of one part, in the stage slot (its Workbench) or the answer slot (its questions and widget). */
export function PartInput(p: PartInputProps) {
  // A singing part has no stage. Multi-part steps mount both slots for every part.
  if (p.slot === "stage" && p.ex.kind === "sing") return null;
  return <PartContent {...p} />;
}

function PartContent(p: PartInputProps) {
  const ex = p.ex;
  const { mode } = useStepHost();
  const env = useAnswerEnvFor(
    ex,
    p.runtime,
    p.trial,
    ex.kind === "run-investigate" ? starterOf(ex).code : null,
  );

  if (isCodeInput(ex)) {
    if (p.slot === "answer")
      return ex.kind === "identify" && p.trial ? (
        <StimulusPlayer ex={ex} trial={p.trial} runtime={p.runtime} label="Hear the tune" />
      ) : null;
    return <CodeStage {...p} code={p.value as string} setCode={(c) => p.onChange(c)} />;
  }

  if (ex.kind === "code-fill") {
    const values = p.value as Record<string, string>;
    if (p.slot === "stage") {
      const preview = fillBlanks(
        ex.code.starter,
        Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v || "~"])),
      );
      return <CodeStage {...p} code={stripMarkers(preview).code} setCode={() => {}} readOnly />;
    }
    return (
      <AnswerWidgetHost
        spec={answerSpecOf(ex) as AnswerSpec}
        value={values}
        onChange={(v) => p.onChange(v)}
        feedback={p.feedback}
        disabled={p.disabled}
        {...lockProps(p)}
        onSubmit={p.onSubmit}
        rung={p.rung}
        idBase={`${p.wbId}-fill`}
        label={p.label ?? "Fill the gaps"}
        {...(p.autoFocus ? { autoFocus: true } : {})}
      />
    );
  }

  if (ex.kind === "run-investigate") {
    const v = p.value as InvestigateValue;
    // The step has no single answer. Only a granted automatic reveal can
    // supply the individual widgets with the answers beside the learner's.
    const reveal = mode === "lesson" && p.rung >= 4 && ex.hints?.[3] === "auto";
    const pointIndex = ex.questions.findIndex((q) => q.q === "click-roll" || q.q === "click-staff");
    const pointQuestion = ex.questions[pointIndex];
    const changed = pointIndex >= 0 && v.code !== starterOf(ex).code;
    const canPick = !changed && !p.disabled && !p.locked;
    const pick = (id: string) => {
      if (!canPick) return;
      const answers = [...v.answers];
      answers[pointIndex] = id;
      p.onChange({ ...v, answers });
    };
    if (p.slot === "stage")
      return (
        <CodeStage
          {...p}
          code={v.code}
          {...(pointQuestion && canPick
            ? {
                point: {
                  source: pointQuestion.q === "click-roll" ? ("roll" as const) : ("staff" as const),
                  id: typeof v.answers[pointIndex] === "string" ? (v.answers[pointIndex] as string) : null,
                  onPick: pick,
                },
              }
            : {})}
          setCode={(c) => {
            const answers = [...v.answers];
            if (pointIndex >= 0 && c !== v.code && !p.locked) answers[pointIndex] = null;
            p.onChange({ ...v, code: c, answers });
          }}
          workbenchFeedback={false}
        />
      );
    if (ex.questions.length === 0) return null;
    // Use the same event IDs and predicate as grading. A stale analysis or
    // an experiment in the editor cannot identify the original target.
    const model = p.pointing?.model;
    const target =
      reveal &&
      !changed &&
      model?.code === v.code &&
      model.normalized &&
      pointQuestion &&
      "target" in pointQuestion
        ? resolveTarget(model.normalized, pointQuestion.target, {
            meter: model.meter.id,
            ...(model.key ? { key: model.key } : {}),
            ...(model.pickup ? { pickup: model.pickup } : {}),
          })[0]
        : null;
    const shown = target && model?.byId.get(target.id);
    return (
      <AnswerEnvProvider value={env}>
        <ol className="flex flex-col gap-4" aria-label="Questions">
          {ex.questions.map((q: InvestigateQ, i) => (
            <li key={`${p.wbId}-q${i}`} className="flex flex-col gap-2" data-question={i + 1}>
              <p className="font-medium">
                {mode === "lesson" && ex.questions.length > 1 && (
                  <span className="mr-1.5 font-semibold text-accent">{i + 1}.</span>
                )}
                <InlineMd text={q.prompt} />
              </p>
              <QuestionNumber value={i + 1}>
                {p.pointing && i === pointIndex ? (
                  <AnswerFrame
                    kind={q.q}
                    idBase={`${p.wbId}-point`}
                    label={q.prompt.replace(/[`*]/g, "")}
                    feedback={
                      shown
                        ? { state: "revealed", correct: shown.id }
                        : questionFeedback(p.feedback, i, q, v.answers[i], reveal)
                    }
                    disabled={!canPick}
                    onSubmit={p.onSubmit}
                  >
                    {changed ? (
                      <p role="status">
                        Choose <strong>Restore starter</strong> above the code, then point to the note in the
                        original music.
                      </p>
                    ) : (
                      <label className="flex flex-col gap-1 text-sm text-text-2">
                        Or select a note by keyboard
                        <select
                          className="max-w-full rounded-control border border-border bg-surface px-2 py-2 text-text"
                          disabled={!canPick || !p.pointing.model}
                          value={String(v.answers[i] ?? "")}
                          onChange={(e) => pick(e.target.value)}
                        >
                          <option disabled value="">
                            Choose a note
                          </option>
                          {p.pointing.model?.events
                            .filter((e) => !e.band)
                            .map((e) => (
                              <option key={e.id} value={e.id}>
                                {pointLabel(e)}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    {shown && (
                      <p role="status" className="text-sm text-accent">
                        One answer · <span data-testid="revealed-point">{pointLabel(shown)}</span>
                      </p>
                    )}
                  </AnswerFrame>
                ) : (
                  <AnswerWidgetHost
                    spec={questionSpec(q)}
                    value={v.answers[i] as AnswerValue}
                    onChange={(next) => {
                      const answers = [...v.answers];
                      answers[i] = next;
                      p.onChange({ ...v, answers });
                    }}
                    feedback={questionFeedback(p.feedback, i, q, v.answers[i], reveal)}
                    disabled={p.disabled}
                    {...lockProps(p)}
                    onSubmit={p.onSubmit}
                    rung={p.rung}
                    idBase={`${p.wbId}-q${i}`}
                    label={q.prompt.replace(/[`*]/g, "")}
                    {...(p.autoFocus && i === 0 ? { autoFocus: true } : {})}
                  />
                )}
              </QuestionNumber>
            </li>
          ))}
        </ol>
      </AnswerEnvProvider>
    );
  }

  // Answer kinds: stimulus and widget, all in the answer slot.
  if (p.slot === "stage") return null;
  const spec = withTrialOptions(answerSpecOf(ex), p.trial);
  if (!spec) return null;
  const question = mode === "lesson" ? drawnQuestion(ex, p.trial) : null;
  const prompt = plainMd((question ?? ex.prompt).trim());
  return (
    <AnswerEnvProvider value={{ ...env, hostQuestion: prompt }}>
      <div className="flex flex-col gap-3">
        {question && (
          <p className="font-medium" data-testid="trial-prompt">
            <InlineMd text={question} />
          </p>
        )}
        {/* Generated sight singing carries the same score as both code and trial events.
            TrialStaff below uses the trial's own clef. */}
        {!(ex.kind === "sing" && p.trial?.params.showStaff === true) && <StimulusView ex={ex} />}
        {p.trial && typeof p.trial.params.showKey === "number" && (
          <KeyHighlight highlight={p.trial.params.showKey} />
        )}
        {p.trial?.params.showStaff === true && ex.kind !== "staff-read" && <TrialStaff trial={p.trial} />}
        {ex.kind !== "tap" &&
          !(ex.kind === "sing" && (findHomeByEar(ex) || ex.mode === "sight" || env.quiet)) && (
            <StimulusPlayer ex={ex} trial={p.trial} runtime={p.runtime} />
          )}
        <AnswerWidgetHost
          spec={spec}
          value={p.value as AnswerValue}
          onChange={(v) => p.onChange(v)}
          feedback={p.feedback}
          disabled={p.disabled}
          {...lockProps(p)}
          onSubmit={p.onSubmit}
          rung={p.rung}
          idBase={`${p.wbId}-answer`}
          label={p.label ?? `Your answer: ${prompt}`}
          {...(p.autoFocus ? { autoFocus: true } : {})}
        />
      </div>
    </AnswerEnvProvider>
  );
}

/** The retry state a part passes on to its widget (absent keys stay absent: exactOptionalPropertyTypes). */
function lockProps(p: PartInputProps): { locked?: boolean; retake?: number } {
  return {
    ...(p.locked ? { locked: true } : {}),
    ...(p.retake ? { retake: p.retake } : {}),
  };
}

function pointLabel(e: ViewEvent): string {
  return `${e.label?.display ?? e.s ?? e.track} · ${e.track} · bar ${e.bar}, beat ${e.beatLabel}`;
}

/** Grade slots address questions. Choice widgets mark the picked option by ID. */
function questionFeedback(
  fb: AnswerFeedback,
  i: number,
  q: InvestigateQ,
  value: AnswerValue | undefined,
  reveal: boolean,
): AnswerFeedback {
  const picked = q.q === "choice" && Array.isArray(value) && typeof value[0] === "string" ? value[0] : 0;
  // A reload restores the picks, not a verdict. Compare the displayed values only
  // beside a granted answer, using the same numeric tolerance as gradeQuestion.
  if (reveal && (q.q === "choice" || q.q === "number")) {
    const differs =
      q.q === "choice"
        ? typeof picked === "string" && !q.correct.includes(picked)
        : typeof value === "number" && Math.abs(value - q.correct) > (q.tol ?? 0) + 1e-9;
    return { state: "revealed", correct: q.correct, marks: differs ? [{ part: picked, ok: false }] : [] };
  }
  if (fb.state !== "wrong") return fb.state === "revealed" ? { state: "idle" } : fb;
  const missed = fb.marks?.some((m) => m.part === i);
  const marks = missed ? [{ part: picked, ok: false }] : [];
  return missed ? { state: "wrong", message: "Listen again and try this one.", marks } : { state: "correct" };
}

// --- Wave 7: what the host adds to the answer environment (wave7.md §4.2, §11) ------------------------------------

/**
 * The tracks' lenses as the answer widgets read them, beside the label lenses: the learner's switch, opened by a
 * tool, a completed lesson, or the lesson being taken when it teaches the lens (`lessonTrackLenses`).
 */
function trackEnvLenses(
  ownerId: string,
  track: Parameters<typeof lessonTrackLenses>[1],
): Partial<Record<TrackLensId, boolean>> {
  return lessonTrackLenses(ownerId, track);
}

/**
 * What a chord answer of the jazz track adds to `HarmonyEnv`: the chord style the learner reads (jazz glyphs once
 * `tb.feature.jazz-glyphs` is on, J1.L02), the jazz numerals from J2 on, and the voicing a keyboard or staff step
 * asks for (its chord and shape, as the prompt names them).
 */
function wave7Harmony(ex: Part, ownerId: string, unlocked: ReadonlySet<string>): Partial<HarmonyEnv> {
  const voicing = voicingAskOf(ex);
  const style = chordStyleFor(unlocked);
  return {
    ...(style === "jazz" ? { chordStyle: style } : {}),
    ...(jazzNumerals(ownerId) ? { jazz: true } : {}),
    ...(voicing ? { voicing: voicing as HarmonyEnv["voicing"] & object } : {}),
  };
}

/** Two-lane taps: the lanes the pad draws (a label each), nothing for a one-lane tap. */
function tapLanesEnv(ex: Part): Pick<TapEnv, "lanes"> {
  const lanes = tapLanesOf(ex);
  return lanes ? { lanes } : {};
}
