// The step renderers (docs/design/wave2.md §3.2 `rendererFor`): one per exercise kind of contracts §5.4.
// Listen, predict, the Make and multi-part `all` steps have their own; every other kind (run, investigate,
// modify, fill, error hunt, order, quiz, ear, dictation, notation, sing, tap, transcription) is the single-input
// renderer over `PartInput`. Renderers grade in the browser through the host and report with `onCheck`.

import {
  type AllEx,
  type Exercise,
  type ExerciseKind,
  fillBlanks,
  type GradeResult,
  type HintRung,
  type SingEx,
  type StepDef,
  type Trial,
} from "@oak/api";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AnswerEnvProvider } from "../answers/env.tsx";
import type { AnswerFeedback, AnswerSpec, AnswerValue } from "../answers/types.ts";
import { plainMd } from "../answers/widgets/InlineMd.tsx";
import { KeyHighlight, TrialStaff } from "../drills/TrialVisual.tsx";
import { useContent } from "../lib/content.ts";
import { editableEditor } from "../lib/editors.ts";
import { useLessonSketch } from "../lib/queries.ts";
import { usePreview } from "../lib/use-preview.ts";
import { SaveLineButton } from "../studio/scraps/SaveLineButton.tsx";
import { pianoEnding } from "../studio/studio-tools.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Callout } from "../ui/kit/Controls.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import { LoadingState } from "../ui/kit/QueryState.tsx";
import type { LoopRegion } from "../workbench/loop-math.ts";
import type { WorkbenchModel } from "../workbench/model.ts";
import { Workbench, type WorkbenchListening } from "../workbench/Workbench.tsx";
import { savedPart } from "./answer-response.ts";
import { ByEarPanel } from "./byear.tsx";
import { CheckButton, quietIn, StepFeedback, useCheck } from "./check.tsx";
import { allCheckReason, checkReason } from "./check-reason.ts";
import { clearDraft, draftKey, keepsDraft, loadDraft, saveDraft } from "./drafts.ts";
import { EarAfter } from "./ear-after.tsx";
import { answerFeedback, partFeedback, revealValue } from "./feedback.ts";
import { InlineMd, StepLayout, useStepHost } from "./frame.tsx";
import {
  AnswerWidgetHost,
  answeredQuestions,
  type InputRuntime,
  type InvestigateValue,
  initialInput,
  inputReady,
  inputResponse,
  isCodeInput,
  PartInput,
  StimulusPlayer,
  StimulusView,
  starterOf,
  useAnswerEnvFor,
} from "./inputs.tsx";
import { LeadSheetView, leadSheetOf } from "./lead-sheet.tsx";
import { ListenItems, PredictionPlayback } from "./listening.tsx";
import { MakeChecklist } from "./MakeChecklist.tsx";
import { MakePractice } from "./MakePractice.tsx";
import { MakeReplay, makeCopySource } from "./MakeReplay.tsx";
import { makeChecklist } from "./make-checklist.ts";
import {
  keepPair,
  type MakePair,
  readPair,
  startPair,
  updatePair,
  type WorkingCopy,
} from "./make-practice.ts";
import {
  fromSketchOf,
  type MakeSource,
  makeStart,
  makeStartNote,
  type OwnSketch,
  ownSketchOf,
  songStartNote,
  songTempoNote,
} from "./make-start.ts";
import { ListeningNote } from "./mdx.tsx";
import { answerSpecOf, revealBlanks, revealCode, targetRollTracks, withTrialOptions } from "./model.ts";
import { CodeMusic } from "./music.tsx";
import { PassiveListenRenderer } from "./passive.tsx";
import { recordTargetPlay } from "./replays.ts";
import { failedChecks, findHomeByEar, isByEar, makeTitle, onlySinging, targetRollShown } from "./rules.ts";
import { SingRenderer } from "./sing.tsx";
import { holdsSongTempo, songPreviewOf, songSaveLine } from "./song-make.ts";
import {
  SideStepNote,
  type SongLoopNow,
  type SongMode,
  SongModeSwitch,
  SongPlayControls,
  SongStrip,
} from "./song-make-ui.tsx";
import { SourcePlayer } from "./source-player.tsx";
import { type ByEarPartState, ByEarParts, StagedRenderer } from "./staged.tsx";
import { hasParts, isStaged } from "./stages.ts";
import { useTargetMarks } from "./target-marks.ts";
import type { ExerciseRenderer, ExerciseRendererProps, RendererFor } from "./types.ts";

type Part = Exclude<Exercise, AllEx>;

/** Fills a `code-fill` starter safely from the current blanks map so diff highlighting never throws. */
function fillCodeFill(ex: Extract<Exercise, { kind: "code-fill" }>, value: unknown): string {
  const map =
    value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const filled: Record<string, string> = {};
  for (const b of ex.blanks) {
    const v = map[b.id];
    filled[b.id] = typeof v === "string" ? v : "";
  }
  return fillBlanks(ex.code.starter, filled);
}

/** Props for `<RevealCard>` on code and `code-fill` parts; preserves blanks-map state on `code-fill`. */
function codeRevealProps(
  ex: Part,
  value: unknown,
  setValue: (v: unknown) => void,
): { current: string; apply?: (code: string) => void } | null {
  if (isCodeInput(ex)) {
    return {
      current: typeof value === "string" ? value : "",
      apply: (c) => setValue(c),
    };
  }
  if (ex.kind === "code-fill") {
    const blanks = revealBlanks(ex);
    return {
      current: fillCodeFill(ex, value),
      ...(blanks ? { apply: () => setValue({ ...blanks }) } : {}),
    };
  }
  return null;
}

/** Rung 4 on a code step: the solution, with the lines that differ marked, and Apply. */
function RevealCard({
  ex,
  current,
  apply,
}: {
  ex: Exercise;
  current: string;
  apply?: (code: string) => void;
}) {
  const h = useStepHost();
  const code = revealCode(ex);
  if (h.rung < 4 || !code) return null;
  const mine = new Set(current.split("\n"));
  return (
    <section
      className="rounded-card border border-border bg-surface p-3"
      aria-label="The answer"
      data-testid="reveal"
    >
      <p className="text-sm font-medium">One way to write it</p>
      <pre className="mt-2 overflow-x-auto rounded-control bg-surface-2 p-2 font-mono text-sm leading-relaxed">
        {code.split("\n").map((line, i) => (
          <div key={`${i}-${line}`} className={mine.has(line) ? "" : "bg-accent/15"}>
            {line || " "}
          </div>
        ))}
      </pre>
      <div className="mt-2 flex items-center gap-2">
        {apply ? (
          <Button size="sm" onClick={() => apply(code)} data-testid="apply-reveal">
            Use this code
          </Button>
        ) : null}
        <span className="text-sm text-text-3">Highlighted lines differ from yours.</span>
      </div>
    </section>
  );
}

// --- unchecked answers kept over a reload (d4) ---------------------------------------------------------

interface DraftSlot {
  load(initial: unknown): unknown;
  save(value: unknown, initial: unknown): void;
  clear(): void;
}
const NO_DRAFT: DraftSlot = { load: () => null, save: () => {}, clear: () => {} };

function draftSlot(h: ReturnType<typeof useStepHost>, ex: Part, on: boolean): DraftSlot {
  const spec = answerSpecOf(ex);
  // Keep the response in this lesson while looking back, including an answer locked beside its verdict.
  // Durable drafts still cover only the original widgets. A performance needs a fresh capture.
  if (!on || h.mode !== "lesson" || ex.kind === "tap" || ex.kind === "sing") return NO_DRAFT;
  const durable = !h.review && spec && keepsDraft(spec);
  const answers = h.reviewInputs?.answers;
  const key = draftKey({
    ownerId: h.lesson.id,
    stepId: h.step.id,
    seriesNo: h.seriesNo,
    exerciseId: ex.id,
  });
  return {
    load: (initial) => answers?.get(key) ?? (durable ? loadDraft(key, spec, initial) : null),
    save: (value, initial) => {
      answers?.set(key, value);
      if (durable) saveDraft(key, value, initial);
    },
    clear: () => {
      if (durable) clearDraft(key);
    },
  };
}

function useDraft(ex: Part, on: boolean): DraftSlot {
  return draftSlot(useStepHost(), ex, on);
}

function useDrafts(parts: readonly Part[]): DraftSlot[] {
  const h = useStepHost();
  return parts.map((p) => draftSlot(h, p, true));
}

// --- visual-stimulus & interactive-staff stage classification -----------------------------------------

export type VisualStageKind = "none" | "staff-input" | "visual-stimulus";

/**
 * Classifies non-code single-input steps that should use the desktop 2-column split stage:
 * - `"staff-input"`: interactive notation entry (`staff-write` / `staff-input`), placed wide on the right stage.
 * - `"visual-stimulus"`: static score/staff/lead-sheet stimulus (`showStaff`, `showLeadSheet`, `staff-read`),
 *   keeping the staff visible on the right while prompt + answer controls stay above the fold in the left rail.
 */
export function visualStageKind(
  step: StepDef,
  ex: Part,
  trial: Trial | null,
  spec: AnswerSpec | null,
): VisualStageKind {
  if (isCodeInput(ex) || ex.kind === "code-fill" || ex.kind === "run-investigate") return "none";
  if (spec?.ui === "staff-input") return "staff-input";
  if (leadSheetOf(step, ex) !== null) return "visual-stimulus";
  if (ex.kind === "staff-read") return "visual-stimulus";
  if (
    "stimulus" in ex &&
    ex.stimulus?.src === "code" &&
    (ex.stimulus.showStaff || ex.stimulus.showLeadSheet)
  ) {
    return "visual-stimulus";
  }
  if (trial?.params.showStaff === true) return "visual-stimulus";
  return "none";
}

function drawnTrialQuestion(ex: Part, trial: Trial | null): string | null {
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

function SplitAnswerWidget({
  ex,
  spec,
  value,
  onChange,
  wbId,
  feedback,
  rung,
  disabled,
  locked,
  retake,
  onSubmit,
  runtime,
  trial,
}: {
  ex: Part;
  spec: AnswerSpec;
  value: unknown;
  onChange(v: unknown): void;
  wbId: string;
  feedback: AnswerFeedback;
  rung: HintRung;
  disabled: boolean;
  locked: boolean;
  retake: number;
  onSubmit(): void;
  runtime: InputRuntime;
  trial: Trial | null;
}) {
  const { mode } = useStepHost();
  const env = useAnswerEnvFor(ex, runtime, trial, null);
  const question = mode === "lesson" ? drawnTrialQuestion(ex, trial) : null;
  const prompt = plainMd((question ?? ex.prompt).trim());
  return (
    <AnswerEnvProvider value={{ ...env, hostQuestion: prompt }}>
      <div className="flex flex-col gap-3">
        {question && (
          <p className="font-medium" data-testid="trial-prompt">
            <InlineMd text={question} />
          </p>
        )}
        <AnswerWidgetHost
          spec={spec}
          value={value as AnswerValue}
          onChange={onChange}
          feedback={feedback}
          disabled={disabled}
          {...(locked ? { locked: true } : {})}
          {...(retake ? { retake } : {})}
          onSubmit={onSubmit}
          rung={rung}
          idBase={`${wbId}-answer`}
          label={`Your answer: ${prompt}`}
        />
      </div>
    </AnswerEnvProvider>
  );
}

// --- the single-input renderer ----------------------------------------------------------------------

function SingleRenderer(props: ExerciseRendererProps) {
  const h = useStepHost();
  const ex = h.exercise as Part;
  const rt = useRef<InputRuntime>({ tapStart: null, plays: 0 }).current;
  const code = isCodeInput(ex);
  // d4: an unchecked form, scale, chart or line of numerals is kept on this device and comes back after a reload.
  const draft = useDraft(ex, !code);
  const [local, setLocal] = useState<unknown>(() => {
    const picks =
      h.mode === "lesson" && h.rung === 4 && ex.kind === "run-investigate"
        ? h.state?.revealedPicks
        : undefined;
    const initial = initialInput(ex, h.trial, h.savedAnswer ?? picks);
    const v = draft.load(initial) ?? initial;
    if (ex.kind === "run-investigate" && h.code !== null) return { ...(v as InvestigateValue), code: h.code };
    return v;
  });
  const value = code ? (h.code ?? starterOf(ex).code) : local;
  const setValue = (v: unknown) => {
    if (code) h.setCode(v as string);
    else {
      setLocal(v);
      draft.save(v, initialInput(ex, h.trial));
      if (ex.kind === "run-investigate") h.setCode((v as InvestigateValue).code);
    }
  };
  // A by-ear step in parts opens its Check once every part passed (or the step is revealed).
  const [parts, setParts] = useState<ByEarPartState>(() => ({
    ready: !hasParts(ex),
    track: hasParts(ex) ? (ex.byEar.parts[0]?.track ?? null) : null,
    practiceBar: null,
  }));
  const [pointModel, setPointModel] = useState<WorkbenchModel | null>(null);
  const pointing =
    ex.kind === "run-investigate" && ex.questions.some((q) => q.q === "click-roll" || q.q === "click-staff");
  const questions = ex.kind === "run-investigate" ? answeredQuestions(ex, value) : undefined;
  const unchangedStarter =
    h.mode === "checkpoint" &&
    (ex.kind === "code-modify" || ex.kind === "error-hunt") &&
    typeof value === "string" &&
    value.trim() === starterOf(ex).code.trim();
  // Both the button and the keyboard submission build from this same guard.
  const ready =
    !h.onEarStart &&
    !unchangedStarter &&
    (questions ? questions.every(Boolean) : inputReady(ex, value, h.trial)) &&
    parts.ready;
  const isRun = ex.kind === "run-investigate" && ex.questions.length === 0;
  const { check, checkedCode } = useCheck(
    props,
    () => {
      if (!ready) return null;
      // Checked: the answer is the server's now, the kept copy goes.
      draft.clear();
      return inputResponse(ex, value, rt, h.trial);
    },
    rt,
    // Code is fixed in the editor with the verdict in view: Run and Mod+Shift+Enter check again from there.
    { whileLocked: code && h.mode === "lesson" },
  );
  const spec: AnswerSpec | null = withTrialOptions(answerSpecOf(ex), h.trial);
  const reason = h.onEarStart
    ? h.mode === "checkpoint"
      ? "Press Play and listen to the question before saving your answer."
      : "Press Play and listen to the question before checking."
    : unchangedStarter
      ? "Edit the code before saving your answer."
      : ex.kind === "transcribe-step" && !ready
        ? "Write your part in the editor first."
        : code || ready
          ? null
          : checkReason(ex, value, initialInput(ex, h.trial), h.trial);
  const feedback =
    quietIn(h.mode, h.checking) ??
    answerFeedback({
      result: h.result,
      checking: h.checking,
      rung: h.rung,
      spec,
      reveal: revealValue(ex, spec, h.trial),
    });
  const autoCheck =
    "code" in ex && typeof ex.code === "object" && ex.code !== null && "autoCheckOnRun" in ex.code
      ? ex.code.autoCheckOnRun !== false
      : true;
  const recheckOnEdit = h.mode === "lesson" && code && checkedCode !== null && autoCheck && !h.passed;
  const common = {
    ex,
    value,
    onChange: setValue,
    wbId: `l-${h.step.id.toLowerCase()}-${h.seriesNo}`,
    feedback,
    result: h.result,
    rung: h.rung,
    disabled: h.checking,
    locked: h.locked,
    retake: h.retake,
    onSubmit: () => void check(),
    runtime: rt,
    trial: h.trial,
    passed: h.passed,
    ...(pointing ? { pointing: { model: pointModel, setModel: setPointModel } } : {}),
    workbenchFeedback: code && h.mode === "lesson",
    // StepLayout focuses the step title on mount; letting answer widgets autoFocus fights it and can scroll.
    autoFocus: false,
    onRun: (played: string) => {
      if (isRun) h.markDone();
      // Play rechecks an edit, never a replay or a newer draft that hasn't sounded yet.
      if (recheckOnEdit && played === value && played !== checkedCode) void check();
    },
  };
  const passedNow = h.passed;
  const showTarget = targetRollShown(ex, {
    failed: failedChecks(h.state, passedNow),
    passed: passedNow,
    rung: h.rung,
  });
  const reference = showTarget ? revealCode(ex) : null;
  const refBars = "reference" in ex && ex.reference && "bars" in ex.reference ? ex.reference.bars : 1;
  const targetTracks = targetRollTracks(ex);
  // A lead sheet beside the Workbench of a "play from the page" step (answer kinds show it with the stimulus).
  const lead = isCodeInput(ex) ? leadSheetOf(h.step, ex) : null;
  // A dictation from the page (not by ear), or a staff read back in code (U13.L05 S6): the music to write down
  // stays in view above the editor.
  const fromPage = !lead && ((ex.kind === "dictation" && !isByEar(ex)) || (code && ex.kind === "staff-read"));
  const stage = (
    <div className={reference ? "flex flex-col gap-2" : "flex flex-col gap-3"}>
      {lead ? <LeadSheetView spec={lead} /> : null}
      {fromPage ? <StimulusView ex={ex} /> : null}
      {reference ? (
        <div data-testid="target-roll">
          <CodeMusic
            code={reference}
            bars={refBars}
            view="roll"
            label="The target on the roll"
            headerTitle="The target, on the roll"
            height={104}
            compact
            gutterFallback="note"
            {...(targetTracks ? { tracks: targetTracks, focusTrack: targetTracks[0] ?? null } : {})}
          />
        </div>
      ) : null}
      <PartInput {...common} slot="stage" />
    </div>
  );
  const hasCodeStage = code || ex.kind === "code-fill" || ex.kind === "run-investigate";
  const visualStage = visualStageKind(h.step, ex, h.trial, spec);
  const resolvedStage = hasCodeStage ? (
    stage
  ) : visualStage === "staff-input" ? (
    <div className="flex flex-col gap-3" data-answer-area data-testid="staff-input-stage">
      <PartInput {...common} slot="answer" />
    </div>
  ) : visualStage === "visual-stimulus" && spec ? (
    <div className="flex flex-col gap-3" data-testid="visual-stimulus-stage">
      <StimulusView ex={ex} />
      {h.trial && typeof h.trial.params.showKey === "number" && (
        <KeyHighlight highlight={h.trial.params.showKey} />
      )}
      {h.trial?.params.showStaff === true && ex.kind !== "staff-read" && <TrialStaff trial={h.trial} />}
      {ex.kind !== "tap" && <StimulusPlayer ex={ex} trial={h.trial} runtime={rt} />}
    </div>
  ) : undefined;
  return (
    <StepLayout
      {...(resolvedStage !== undefined ? { stage: resolvedStage } : {})}
      recheckOnEdit={recheckOnEdit}
      questions={questions}
      answer={
        <>
          {ex.kind === "transcribe-step" && ex.stimulus.src === "code" && (
            <SourcePlayer
              key={ex.id}
              noun="recording"
              testId="transcription-source"
              code={ex.stimulus.code}
              bars={ex.stimulus.bars}
              pickup={Boolean(ex.pickup ?? h.env.pickup)}
              rates={[1, 0.75, 0.5].filter((rate) => rate >= ex.studio.minRate)}
              onPlay={() => recordTargetPlay(rt)}
            />
          )}
          {isByEar(ex) ? <ByEarPanel ex={ex} track={parts.track} practiceBar={parts.practiceBar} /> : null}
          {hasParts(ex) && typeof value === "string" ? <ByEarParts code={value} onState={setParts} /> : null}
          {visualStage === "staff-input" ? null : visualStage === "visual-stimulus" && spec ? (
            <SplitAnswerWidget
              ex={ex}
              spec={spec}
              value={value}
              onChange={setValue}
              wbId={common.wbId}
              feedback={feedback}
              rung={h.rung}
              disabled={h.checking}
              locked={h.locked}
              retake={h.retake}
              onSubmit={() => void check()}
              runtime={rt}
              trial={h.trial}
            />
          ) : (
            <PartInput {...common} slot="answer" />
          )}
          <EarAfter ex={ex} trial={h.trial} value={value} onHearTarget={() => recordTargetPlay(rt)} />
          <StepFeedback detail={!code} />
          {(() => {
            const reveal = codeRevealProps(ex, value, setValue);
            return reveal ? <RevealCard ex={ex} {...reveal} /> : null;
          })()}
        </>
      }
      actions={
        isRun ? null : (
          <CheckButton onClick={() => void check()} disabled={!ready || h.checking} reason={reason} />
        )
      }
    />
  );
}

// --- listen -------------------------------------------------------------------------------------------

function ListenRenderer() {
  const h = useStepHost();
  const ex = h.exercise as Extract<Exercise, { kind: "listen" }>;
  if (ex.passive) return <PassiveListenRenderer />;
  return <ListenItems />;
}

// --- predict ------------------------------------------------------------------------------------------

function PredictRenderer(props: ExerciseRendererProps) {
  const h = useStepHost();
  const ex = h.exercise as Extract<Exercise, { kind: "predict" }>;
  const rt = useRef<InputRuntime>({ tapStart: null, plays: 0 }).current;
  const [value, setValue] = useState<unknown>(() => initialInput(ex, null, h.savedAnswer));
  // The outcome is on screen once a guess is locked in (here, or before a reload) until "Try again" re-opens the
  // guess; a second guess is practice (the first gave the evidence, docs/design/retry.md §3.1).
  const answered = h.locked;
  const ready = inputReady(ex, value);
  const { check } = useCheck(props, () => (ready ? inputResponse(ex, value, rt) : null), rt);
  useEffect(() => {
    if (answered) h.markDone();
  }, [answered, h.markDone]);
  const [note, setNote] = useState<HTMLDivElement | null>(null);
  return (
    <ListeningNote value={answered ? note : null}>
      <StepLayout
        stage={
          answered ? (
            <PredictionPlayback ex={ex} noteRef={setNote} />
          ) : ex.showCode === false ? (
            <figure className="overflow-hidden rounded-card border border-border bg-surface">
              <figcaption className="flex items-center gap-2 border-b border-border bg-surface-2 px-4 py-3 text-sm text-text-2">
                <span className="font-medium text-text">Before you play</span>
              </figcaption>
              <p className="px-4 py-4 text-sm text-text-2" data-testid="predict-code-hidden">
                Imagine the sound first. Lock in your guess to hear and see the code.
              </p>
            </figure>
          ) : (
            <figure className="overflow-hidden rounded-card border border-border bg-surface">
              <figcaption className="flex items-center gap-2 border-b border-border bg-surface-2 px-4 py-3 text-sm text-text-2">
                <span className="font-medium text-text">Before you play</span>
                Read the code and imagine the sound.
              </figcaption>
              <pre className="overflow-x-auto px-4 py-4 font-mono leading-relaxed" data-testid="predict-code">
                {ex.code}
              </pre>
            </figure>
          )
        }
        answer={
          <PartInput
            ex={ex}
            value={value}
            onChange={setValue}
            slot="answer"
            wbId={`l-${h.step.id.toLowerCase()}`}
            feedback={{ state: "idle" }}
            result={null}
            rung={0}
            disabled={h.checking}
            locked={answered}
            retake={h.retake}
            onSubmit={() => void check()}
            runtime={rt}
            trial={null}
            autoFocus={false}
            label="Your guess"
          />
        }
        actions={
          answered ? null : (
            <CheckButton onClick={() => void check()} disabled={!ready} label="Lock in my guess" />
          )
        }
      />
    </ListeningNote>
  );
}

// --- multi-part steps ---------------------------------------------------------------------------------

function quietPartTitle(p: SingEx) {
  if (p.mode === "sight") return "Read the phrase";
  if (findHomeByEar(p)) return "Find home by ear";
  if (p.mode === "echo") return "Echo the call";
  if (p.target.from === "degrees" && p.target.degrees.length === 1 && p.target.degrees[0] === "1")
    return "Hold the home note in your head";
  return "Follow the phrase";
}

function AllRenderer(props: ExerciseRendererProps) {
  const h = useStepHost();
  const ex = h.exercise as AllEx;
  const lead = leadSheetOf(h.step, ex);
  const parts = ex.parts;
  const runtimes = useRef<InputRuntime[]>(parts.map(() => ({ tapStart: null, plays: 0 }))).current;
  const quietSet = h.voice.quiet && onlySinging(ex);
  const quietEcho = quietSet && parts.every((p) => p.kind === "sing" && p.mode === "echo");
  const quietHome = quietSet && parts.every((p) => p.kind === "sing" && findHomeByEar(p));
  const [heardCalls, setHeardCalls] = useState<Set<number>>(() => new Set());
  useEffect(() => {
    if (quietSet && heardCalls.size === parts.length) h.markDone();
  }, [h.markDone, quietSet, heardCalls, parts.length]);
  const anyCode = parts.some((p) => isCodeInput(p) || p.kind === "code-fill" || p.kind === "run-investigate");
  const anyStaffInput = !anyCode && !lead && parts.some((p) => answerSpecOf(p)?.ui === "staff-input");
  const stageCards = anyCode || anyStaffInput;
  const leadStage = !stageCards && lead ? <LeadSheetView spec={lead} /> : null;
  const drafts = useDrafts(parts);
  const [values, setValues] = useState<unknown[]>(() =>
    parts.map((p, i) => {
      const response = savedPart(h.savedAnswer, i);
      const v = initialInput(p, h.trials[i] ?? null, response);
      return drafts[i]?.load(v) ?? v;
    }),
  );
  const ready = parts.every((p, i) => inputReady(p, values[i], h.trials[i] ?? null));
  const { check } = useCheck(
    props,
    () =>
      ready
        ? (() => {
            for (const d of drafts) d.clear();
            return {
              parts: parts.map((p, i) =>
                inputResponse(p, values[i], runtimes[i] as InputRuntime, h.trials[i] ?? null),
              ),
            };
          })()
        : null,
    runtimes,
    { whileLocked: parts.some((p) => isCodeInput(p)) },
  );
  const reason = ready
    ? null
    : allCheckReason(
        parts,
        values,
        parts.map((p, i) => initialInput(p, h.trials[i] ?? null)),
        h.trials,
      );
  const fb =
    quietIn(h.mode, h.checking) ??
    answerFeedback({ result: h.result, checking: h.checking, rung: h.rung, spec: null, reveal: null });
  const cards: ReactNode = (
    <>
      {lead && !leadStage && <LeadSheetView spec={lead} />}
      <ol className="flex flex-col gap-4" aria-label="Parts">
        {parts.map((p, i) => {
          const set = (v: unknown) => {
            drafts[i]?.save(v, initialInput(p, h.trials[i] ?? null));
            setValues((vs) => {
              const next = [...vs];
              next[i] = v;
              return next;
            });
          };
          const trial = h.trials[i] ?? null;
          const spec = withTrialOptions(answerSpecOf(p), trial);
          const quietTitle = quietSet && p.kind === "sing" ? quietPartTitle(p) : null;
          const reveal =
            h.mode === "lesson" &&
            h.rung >= 4 &&
            (p.kind === "identify" || p.kind === "code-fill") &&
            ex.hints?.[3] === "auto"
              ? revealValue(p, spec, trial)
              : null;
          const codeReveal = codeRevealProps(p, values[i], set);
          const partProps = {
            ex: p,
            ...(quietTitle && { label: `${i + 1}. ${quietTitle}` }),
            value: values[i],
            onChange: set,
            wbId: `l-${h.step.id.toLowerCase()}-p${i + 1}-${h.seriesNo}`,
            feedback:
              reveal === null
                ? partFeedback(fb, h.result, i)
                : answerFeedback({ result: null, checking: h.checking, rung: h.rung, spec, reveal }),
            result: null as GradeResult | null,
            rung: h.rung,
            disabled: h.checking,
            locked: h.locked,
            retake: h.retake,
            onSubmit: () => void check(),
            runtime: runtimes[i] as InputRuntime,
            trial,
            variant: "compact" as const,
          };
          if (quietSet)
            partProps.runtime.onQuietPart = () =>
              setHeardCalls((previous) => (previous.has(i) ? previous : new Set(previous).add(i)));
          else delete partProps.runtime.onQuietPart;
          return (
            <li key={p.id} className="rounded-card border border-border bg-surface p-3" data-part={i + 1}>
              <p className="mb-2 text-sm font-medium">
                <span className="mr-2 text-text-3">{i + 1}.</span>
                {quietTitle ?? <InlineMd text={p.prompt} />}
              </p>
              <div className="flex flex-col gap-3">
                <PartInput {...partProps} slot="stage" />
                <PartInput {...partProps} slot="answer" />
                <EarAfter
                  ex={p}
                  trial={trial}
                  value={values[i]}
                  onHearTarget={() => recordTargetPlay(partProps.runtime)}
                />
                {codeReveal ? <RevealCard ex={p} {...codeReveal} /> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
  return (
    <StepLayout
      {...(stageCards
        ? { stage: anyStaffInput ? <div data-answer-area>{cards}</div> : cards }
        : leadStage
          ? { stage: leadStage }
          : {})}
      hidePrompt={quietSet}
      listeningTip={
        !quietSet
          ? undefined
          : quietHome
            ? "Imagine the loop stopping. Which note could you hold to make it sound finished? Compare that note with the keys."
            : "Try one call at a time. Tap its rhythm, then follow the pitch with your hand. Can you hear both together in your head?"
      }
      answer={
        <>
          {quietSet && (
            <div className="flex flex-col gap-1">
              <p role="status" className="text-sm text-text-2">
                Quiet mode · {heardCalls.size} of {parts.length} self-checks
              </p>
              <p>
                {quietHome
                  ? "Play each loop to unlock its keys."
                  : quietEcho
                    ? "Play each call through. Echo it in your head, keeping the rhythm. Then choose how it went."
                    : "Listen to each phrase. Sing it in your head, then choose how it went."}
              </p>
              <p className="text-sm text-text-2">
                Your microphone stays off. You can skip or replay any time.
              </p>
            </div>
          )}
          {stageCards ? null : cards}
          <StepFeedback detail />
        </>
      }
      actions={
        quietSet ? null : (
          <CheckButton
            onClick={() => void check()}
            disabled={!ready || h.checking}
            label="Check all"
            reason={reason}
          />
        )
      }
    />
  );
}

// --- the Make -----------------------------------------------------------------------------------------

function HearEnding({
  editorId,
  code,
  number,
  first,
}: {
  editorId: string;
  code: string;
  number: number;
  first: number;
}) {
  const preview = usePreview();
  const hear = (alone: boolean) => {
    const editor = editableEditor(editorId);
    if (!editor || editor.getCode() !== code) return;
    void preview.toggle({
      id: alone ? "piano" : "band",
      name: alone ? "Piano across the repeat" : "Band across the repeat",
      draft: editor.recordingSource(),
      fromBar: 3,
      bars: 2,
      mutes: { muted: new Set(), solo: alone ? "mel" : null },
    });
  };
  return (
    <section
      aria-label="Hear your ending"
      className="flex flex-col gap-2 rounded-card border border-border p-3 text-sm"
    >
      <p>
        Hear the last part turn back into the first.{" "}
        {first !== 4
          ? "Where does the tune go after your last note?"
          : number === 0
            ? "Your low C leads up to G."
            : number === 7
              ? "Your high C leads down to G."
              : "Listen for the piano’s last note."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => hear(true)}>
          {preview.playing === "piano" ? "Stop piano" : "Piano alone"}
        </Button>
        <Button size="sm" onClick={() => hear(false)}>
          {preview.playing === "band" ? "Stop band" : "With the band"}
        </Button>
      </div>
      {preview.error && (
        <p role="alert" className="text-issue">
          {preview.error}
        </p>
      )}
      <p className="text-text-2">Which ending will you keep? Give your sketch a title that says why.</p>
    </section>
  );
}

function MakeRenderer() {
  const h = useStepHost();
  const ex = h.exercise as Extract<Exercise, { kind: "code-make" | "compose-brief" }>;
  const starter = starterOf(ex);
  // Unit songs (spec §5.3): a take step's Make plays inside its song and opens with Oak's copy at the song's tempo or
  // with the learner's take of the step's `startFrom` lesson; a side step stays a sketch of its own.
  const song = h.song?.kind === "take" ? h.song : null;
  const sideStep = h.song?.kind === "side" ? h.song : null;
  // d15: a Make that builds on an earlier lesson's sketch opens with the learner's own, when they saved one. Inside a
  // song the opening comes from `startFrom` instead (AUTHORING §23.9 rule 5).
  const from = song ? null : fromSketchOf(ex);
  const sketchQ = useLessonSketch(from);
  const content = useContent();
  const ownSketch = from !== null && sketchQ.isSuccess ? ownSketchOf(sketchQ.data) : null;
  const own: OwnSketch | null = song?.own
    ? { sketchId: song.own.lessonId, title: song.own.title, code: song.own.code }
    : ownSketch;
  const oakCode = song ? song.oakCopy : starter.code;
  // The editor waits for the answer only when it would otherwise open with Oak's copy and then change.
  const waiting =
    h.song?.kind === "pending" ||
    (from !== null && h.code === null && sketchQ.isPending && sketchQ.fetchStatus !== "idle");
  const lessonId = h.lesson.id;
  const version = h.lesson.version;
  const practice = h.mode === "lesson";
  const [book, setBook] = useState<MakePair | null>(
    () => h.makeVisit?.book ?? (practice ? readPair(lessonId, version) : null),
  );
  const restored = book?.[book.active];
  const start = makeStart({ starter: oakCode, own, current: h.code ?? restored?.code ?? null });
  const code = start.code;
  const [chosen, setChosen] = useState<MakeSource | null>(h.makeVisit?.chosen ?? null);
  const side = chosen ?? book?.source ?? start.source;
  const assisted = h.code === null ? restored?.assisted === true : h.tutorAssisted === true;
  const pair = book && book.source === side ? updatePair(book, { code, assisted }) : null;
  const ear = pair?.active === "second";
  const marked = ear ? pair.range : null;
  const kept = useRef<Record<MakeSource, WorkingCopy | null>>(
    h.makeVisit?.kept ?? { sketch: null, oak: null },
  );
  const setCode = h.setCode;
  const opened = start.code;
  useEffect(() => {
    // The tutor, grading and Studio save all read this same code.
    if (!waiting && h.code === null && (restored || opened !== starter.code)) setCode(opened, assisted);
  }, [waiting, opened, h.code, setCode, starter.code, assisted, restored]);
  useEffect(() => {
    if (waiting || !pair) return;
    if (pair !== book) setBook(pair);
    keepPair(lessonId, version, pair);
  }, [waiting, book, pair, lessonId, version]);
  const switchTo = (to: MakeSource) => {
    if (!own || to === side) return;
    kept.current[side] = { code, assisted };
    const copy = kept.current[to] ?? { code: to === "oak" ? oakCode : own.code, assisted: false };
    h.setCode(copy.code, copy.assisted);
    setChosen(to);
  };
  const fromTitle =
    content.data?.syllabus?.units.flatMap((u) => u.lessons).find((l) => l.id === from)?.title ?? null;
  const editorId = `l-${h.step.id.toLowerCase()}-make`;
  const listening = useRef<WorkbenchListening>(null);
  const ending = lessonId.startsWith("U00.") && !ear ? pianoEnding(code) : null;
  // The starter's marked spot (`⟪4⟫`: "change the highlighted number") gets the dashed target box until the
  // learner edits; the whole Make stays editable. Without it the prompt pointed at a highlight nobody could see.
  // (It looked the editor up by the Workbench's id, not the editor's `oak_…_0_` id, so the box never appeared.)
  useTargetMarks(
    editorId,
    marked ? [marked] : song ? song.oakEditable : starter.editable,
    marked !== null || (!ear && code === oakCode),
    h.result,
  );
  // "In your song | Today's code": the song with today's code in it (looping where it plays), or the code alone over
  // the lesson's own Band, as Makes played before songs.
  const preview = song && ex.kind === "code-make" ? songPreviewOf(song.step, ex, h.step.ui.loopBars) : null;
  // A song can arrive after this component mounts. Only an explicit choice overrides the lesson's opening.
  const [selectedMode, setMode] = useState<SongMode | null>(null);
  const mode = selectedMode ?? (preview ? "today" : "song");
  const inSong = song !== null && mode === "song";
  const [loopReq, setLoopReq] = useState<{
    seq: number;
    region: LoopRegion | null;
    play?: boolean;
    resetRegion?: boolean;
  } | null>(null);
  const [loopNow, setLoopNow] = useState<SongLoopNow | null>(null);
  const request = loopReq ?? { seq: 0, region: inSong ? (song?.loop ?? null) : null };
  const ask = (region: LoopRegion | null, play?: boolean) =>
    setLoopReq({ seq: request.seq + 1, region, ...(play === undefined ? {} : { play }) });
  const switchMode = (next: SongMode) => {
    if (next === mode || !song) return;
    setMode(next);
    setLoopNow(null);
    setLoopReq({ seq: request.seq + 1, region: next === "song" ? song.loop : null, resetRegion: true });
  };
  const workbench = inSong
    ? {
        ...h.workbench,
        band: song.setup,
        // A pickup in today's sketch (U07.L08) can be a stop in the middle of the song.
        pickup: null,
        // The Workbench reads, draws and loops the whole song; the editor's own tempo still wins when it sets one.
        lessonCtx: { ...h.workbench.lessonCtx, loopBars: song.lengthBars, defaultBpm: song.bpm },
        // One chip per part of the song (its earlier lessons' lines and Oak's track under it), today's lines first.
        trackChips: song.chips,
      }
    : preview
      ? { ...h.workbench, lessonCtx: { ...h.workbench.lessonCtx, loopBars: preview.bars } }
      : h.workbench;
  const [title, setTitle] = useState(() => h.makeVisit?.title ?? makeTitle(ex, h.lesson));
  // The learner has edited or played the code in this visit. The opening code is graded at once to tick the list,
  // and "Save anyway" before the learner did anything read as a verdict on Oak's own copy.
  const [tried, setTried] = useState(h.makeVisit?.tried ?? false);
  useEffect(() => {
    if (h.makeVisit) Object.assign(h.makeVisit, { title, chosen, tried, book });
  }, [h.makeVisit, title, chosen, tried, book]);
  const [unchecked, setUnchecked] = useState<string | null>(null);
  const seq = useRef(0);
  // Checkpoints give no live hints. Their host grades the submitted code once on Save.
  const r = practice ? h.result : null;
  const focusDraft = (source: string, spot: MakePair["range"]) => {
    const ed = editableEditor(editorId);
    if (!ed || ed.getCode() !== source) return;
    if (spot) ed.view.dispatch({ selection: { anchor: spot.from, head: spot.to }, scrollIntoView: true });
    ed.view.focus();
  };
  const changeDraft = (next: MakePair) => {
    const copy = next[next.active];
    ++seq.current;
    h.preview(null);
    setBook(next);
    h.setCode(copy.code, copy.assisted);
    setTried(false);
    const spot = next.active === "second" ? next.range : null;
    requestAnimationFrame(() => focusDraft(copy.code, spot));
  };
  const currentCode = useRef(code);
  currentCode.current = code;
  const live = async (src: string) => {
    if (!practice || src !== currentCode.current) return;
    const my = ++seq.current;
    const result = await h.gradeQuiet({ code: src }).catch(() => null);
    if (my !== seq.current || src !== currentCode.current) return;
    setUnchecked(result ? null : src);
    h.preview(result);
  };
  const list = makeChecklist(ex, r);
  const replay = h.makeVisit?.replay;
  const source = makeCopySource(code, oakCode, own?.code, h.makeVisit?.restoredCode);
  const previous = h.makeVisit?.previousDraft;
  const openingTitle = makeTitle(ex, h.lesson);
  const protectCurrent =
    !!book || assisted || (code !== oakCode && code !== own?.code) || title !== openingTitle;
  const recover = () => {
    if (!previous || !h.makeVisit || protectCurrent || h.checking) return;
    // A title-only recovery leaves the current lesson's live checklist in
    // place. Only a change of code triggers a fresh check below.
    if (previous.code !== code) {
      ++seq.current;
      h.preview(null);
    }
    h.makeVisit.restoredCode = previous.code;
    h.setCode(previous.code, previous.assisted);
    if (previous.title !== undefined) {
      setTitle(previous.title);
      h.makeVisit.onTitle(previous.title);
    }
    requestAnimationFrame(() => focusDraft(previous.code, null));
  };
  const saveAnyway =
    (tried || (replay && source === "draft")) && list.state !== "met" && list.state !== "pending";
  const beyond = r?.diagnostics.some((d) => d.id === "make.beyond-brief") ?? false;
  const lockedDiag = r?.diagnostics.find((d) => d.id.startsWith("code.locked")) ?? null;
  const blocked = lockedDiag !== null;
  const [confirmStarter, setConfirmStarter] = useState(false);
  const saveNow = () => h.save?.(code, title.trim() || makeTitle(ex, h.lesson));
  const save = () => {
    if (replay && song && (source === "oak" || source === "earlier")) setConfirmStarter(true);
    else saveNow();
  };
  // The list follows the code as it changes (debounced), and every Run checks at once.
  // Wait for the initial Workbench analysis to settle (avoiding worker contention), and skip
  // live-grading Oak's untouched starter when revisiting a completed lesson.
  const [analyzed, setAnalyzed] = useState(false);
  const skipInitialReplay = !!replay && !tried && source === "oak";
  const liveRef = useRef(live);
  liveRef.current = live;
  useEffect(() => {
    if (waiting || !practice || skipInitialReplay) return;
    if (!analyzed && !tried) return;
    const t = window.setTimeout(() => void liveRef.current(code), 700);
    return () => {
      ++seq.current;
      window.clearTimeout(t);
    };
  }, [code, waiting, practice, analyzed, tried, skipInitialReplay]);
  useEffect(() => {
    if (!practice) return;
    h.setCheck(() => void live(code));
    return () => h.setCheck(null);
  });
  // "The first line is set to your song's tempo" holds only while it does: a learner who sets another tempo makes it
  // the song's, and the note would contradict what plays.
  const tempoNoted = song?.tempoSet === true && holdsSongTempo(code, song.bpm);
  const startNote =
    own && song
      ? songStartNote(side, own.title, tempoNoted ? song.bpm : null)
      : own
        ? makeStartNote(side, own, fromTitle)
        : null;
  return (
    <StepLayout
      stage={
        waiting ? (
          <LoadingState
            label={song || h.song?.kind === "pending" ? "Opening your song" : "Looking for your sketch"}
          />
        ) : (
          <div className="flex min-w-0 flex-col gap-2">
            {song ? (
              <div className="flex min-w-0 flex-col gap-2" data-testid="song-make" data-mode={mode}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SongModeSwitch mode={mode} onChange={switchMode} />
                  {inSong ? (
                    <SongPlayControls
                      looping={loopNow?.on ?? request.region !== null}
                      hasToday={song.loop !== null}
                      onWhole={() => ask(null, true)}
                      onToday={() => ask(song.loop, true)}
                    />
                  ) : null}
                </div>
                {preview ? (
                  <p className="text-sm text-text-2" data-testid="song-form-note">
                    {preview.note}
                  </p>
                ) : null}
                {inSong ? (
                  <SongStrip
                    view={song.view}
                    loop={loopNow ?? (request.region ? { on: true, region: request.region } : null)}
                    onLoop={(s) => ask(s ? { from: s.startBar, bars: s.bars } : null, s !== null)}
                  />
                ) : preview ? null : (
                  <p className="text-sm text-text-2" data-testid="song-today-only">
                    {song.todays
                      ? "Today's code plays over the lesson's band, as you wrote it."
                      : "Today's code plays alone, as you wrote it."}
                  </p>
                )}
              </div>
            ) : null}
            <Workbench
              {...workbench}
              listeningRef={listening}
              key={ear ? "ear" : "working"}
              id={editorId}
              tutorBars
              code={code}
              onAnalyzed={() => setAnalyzed(true)}
              toolbar={
                <>
                  {ending && (
                    <Button
                      size="sm"
                      onClick={() => {
                        const editor = editableEditor(editorId);
                        if (!editor || editor.getCode() !== code) return;
                        editor.view.dispatch({
                          selection: { anchor: ending.from, head: ending.to },
                          scrollIntoView: true,
                        });
                        editor.view.focus();
                      }}
                    >
                      Select last note
                    </Button>
                  )}
                  <SaveLineButton
                    code={code}
                    source={{ kind: "lesson", ref: `${h.lesson.id}/${h.step.id}` }}
                    bpm={workbench.lessonCtx.defaultBpm}
                    meter={workbench.lessonCtx.meter}
                    keySpec={workbench.lessonCtx.key}
                  />
                </>
              }
              // Switching copies puts the other one into the editor even when its text equals the last prop.
              {...(own ? { codeKey: side } : {})}
              {...(song ? { loopRequest: request, onLoopChange: (l: SongLoopNow) => setLoopNow(l) } : {})}
              onChange={(c) => {
                if (c === code) return;
                ++seq.current;
                setTried(true);
                h.setCode(c);
              }}
              onEvaluated={(o) => {
                if (o.code !== currentCode.current || !practice) return;
                setTried(true);
                // A refused run (a locked tool) is graded too, so the list says why in words.
                if (o.ok) h.markDone();
                void live(o.code);
              }}
            />
          </div>
        )
      }
      answer={
        <>
          {replay && !waiting && (
            <MakeReplay lessonId={lessonId} song={song} updated={replay.updated} source={source} />
          )}
          {!replay && source === "draft" && !waiting && (
            <p className="text-sm text-text-2">Your unsaved draft is back on this device.</p>
          )}
          {previous && !waiting && (previous.code !== code || (previous.title ?? openingTitle) !== title) && (
            <details
              className="rounded-control border border-border p-3 text-sm"
              data-testid="previous-make-draft"
            >
              <summary className="cursor-pointer font-semibold">
                Lesson updated · Earlier draft available
              </summary>
              <p className="my-2 text-text-2">
                {protectCurrent
                  ? "Your current draft is protected. Copy any lines you want from the earlier draft."
                  : "This draft is on this device. The brief may have changed. Check it again before saving."}
              </p>
              {previous.title && <p className="wrap-anywhere">{previous.title}</p>}
              <textarea
                aria-label="Earlier draft code"
                readOnly
                rows={4}
                value={previous.code}
                className="my-2 w-full rounded-control border border-border bg-bg p-2 font-mono"
              />
              <Button size="sm" onClick={recover} disabled={protectCurrent || h.checking}>
                Use earlier draft
              </Button>
            </details>
          )}
          {lessonId === "U00.L02" && ending && (
            <HearEnding
              key={code}
              editorId={editorId}
              code={code}
              number={ending.value}
              first={ending.first}
            />
          )}
          {/* A song the learner has not started (a track whose first lesson is this side step) is not "your song"
              yet: the note would speak of something they have never seen. */}
          {sideStep?.started ? <SideStepNote reason={sideStep.reason} /> : null}
          {practice && !waiting && (!book || pair) && (
            <MakePractice
              code={code}
              pair={pair}
              listening={listening}
              onFocus={(range) => focusDraft(code, range)}
              onStart={(blank) => changeDraft(startPair(side, { code, assisted }, blank))}
              onSwitch={() => {
                if (pair) changeDraft({ ...pair, active: ear ? "first" : "second" });
              }}
            />
          )}
          {!ear && song && !own && tempoNoted ? (
            <p className="text-sm text-text-2" data-testid="make-start-note" data-source="oak">
              {songTempoNote(song.bpm)}
            </p>
          ) : null}
          {!ear && own && start.choice ? (
            <Callout
              tone="info"
              title={side === "sketch" ? (song ? "Your own code" : "Your own sketch") : "Oak's copy"}
              actions={
                side === "sketch" ? (
                  <Button size="sm" onClick={() => switchTo("oak")} data-testid="make-oak-copy">
                    Start from Oak's copy
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => switchTo("sketch")} data-testid="make-own-sketch">
                    {song ? "Use my code" : "Use my sketch"}
                  </Button>
                )
              }
            >
              <span data-testid="make-start-note" data-source={side}>
                {startNote}
              </span>
            </Callout>
          ) : null}
          <MakeChecklist list={list} tried={tried} lesson={practice} unavailable={unchecked === code} />
          {beyond && (
            <p
              role="status"
              className="rounded-control border-l-2 border-accent bg-lane-in px-3 py-2 text-sm"
              data-testid="beyond-brief"
            >
              {list.state === "met"
                ? "You went past today's brief. Which change would you keep?"
                : "This version runs longer than the brief suggests."}
            </p>
          )}
          {blocked && (
            <p
              role="status"
              className="rounded-control border-l-2 border-accent-2 px-3 py-2 text-sm"
              data-testid="locked-tool"
            >
              {lockedDiag ? <InlineMd text={h.render(lockedDiag)} /> : null}
            </p>
          )}
          {r?.status === "error" && !blocked && (
            <p role="status" className="rounded-control border-l-2 border-accent-2 px-3 py-2 text-sm">
              The code couldn’t run. {r.messages[0]?.text ?? "Check the marked spot in the editor."}
            </p>
          )}
          {song ? (
            <p className="text-sm text-text" data-testid="make-save-line">
              {replay
                ? (list.state === "error" || list.state === "silent"
                    ? "Saving this copy could silence parts of your song. Check that it plays first."
                    : "A new take can change the parts you hear and the song’s tempo.") +
                  " Earlier takes stay in Song history. Studio gets a separate sketch."
                : list.state === "error" || list.state === "silent"
                  ? "Save keeps this code in your song and in Studio. Check that your part plays before replacing the old one."
                  : `${songSaveLine(song.view)} It is kept in Studio as a sketch too.`}
            </p>
          ) : null}
          {practice &&
            !song &&
            ex.kind === "code-make" &&
            workbench.lessonCtx.loopBars === 2 * ex.bars[0] && (
              <p className="text-sm text-text-2" data-testid="make-length-note">
                This {workbench.lessonCtx.loopBars}-bar view fits two passes of a {ex.bars[0]}-bar phrase.
                Studio can show one pass. Use Length there to see both.
              </p>
            )}
          {replay && song && (
            <Dialog
              open={confirmStarter}
              onClose={() => setConfirmStarter(false)}
              title="Save the starter as a new take?"
              description={`This is ${source === "oak" ? "Oak’s starter" : "the starting code from an earlier lesson"}. Saving it can change which parts play in “${song.view.title}” and the song’s tempo. Your earlier takes stay in Song history.`}
              footer={
                <div className="flex flex-wrap justify-end gap-2">
                  <Button data-autofocus onClick={() => setConfirmStarter(false)}>
                    Keep editing
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setConfirmStarter(false);
                      saveNow();
                    }}
                  >
                    Save starter as new take
                  </Button>
                </div>
              }
            />
          )}
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-2">{song ? "Name in Studio" : "Sketch title"}</span>
            <input
              type="text"
              value={title}
              maxLength={120}
              onChange={(e) => {
                setTitle(e.target.value);
                if (h.makeVisit) {
                  h.makeVisit.onTitle(e.target.value);
                  if (h.code === null && !waiting) h.setCode(code, assisted);
                }
              }}
              className="h-9 rounded-control border border-border bg-surface px-2"
              data-testid="sketch-title"
            />
          </label>
        </>
      }
      actions={
        <Button
          variant="primary"
          onClick={save}
          disabled={waiting || (ear && marked !== null)}
          loading={h.checking}
          data-testid="save-sketch"
        >
          {replay
            ? (song ? "Save new take" : "Save new sketch") + (saveAnyway ? " anyway" : "")
            : song
              ? saveAnyway
                ? "Save into your song anyway"
                : "Save into your song"
              : saveAnyway
                ? "Save anyway"
                : "Save sketch"}
        </Button>
      }
      answerFirst
    />
  );
}

// --- the registry -------------------------------------------------------------------------------------

/** A dictation: staged (bass, quality, numerals; Wave 4) or the single-input renderer. */
function DictationRenderer(props: ExerciseRendererProps) {
  const h = useStepHost();
  return isStaged(h.exercise) ? <StagedRenderer {...props} /> : <SingleRenderer {...props} />;
}

const RENDERERS: Partial<Record<ExerciseKind, ExerciseRenderer<never>>> = {
  dictation: DictationRenderer as unknown as ExerciseRenderer<never>,
  listen: ListenRenderer as unknown as ExerciseRenderer<never>,
  predict: PredictRenderer as unknown as ExerciseRenderer<never>,
  all: AllRenderer as unknown as ExerciseRenderer<never>,
  "code-make": MakeRenderer as unknown as ExerciseRenderer<never>,
  sing: SingRenderer as unknown as ExerciseRenderer<never>,
  "compose-brief": SingleRenderer as unknown as ExerciseRenderer<never>,
};

export const rendererFor: RendererFor = <K extends ExerciseKind>(kind: K) =>
  (RENDERERS[kind] ?? SingleRenderer) as unknown as ExerciseRenderer<K>;

/** The Make renderer for a compose-brief used as a step's Make (capstone-style lesson Makes). */
export { MakeRenderer };
