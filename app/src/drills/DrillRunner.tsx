// The drill runner (ux §4.1 TrialFrame): one set from the first trial to its summary. The machine
// (machine.ts) decides; runtime.ts plays, captures and talks to the server; this file draws the frame —
// header (family, level, trial n of N, results so far), the stimulus panel, the answer surface, the feedback
// line and the key-labelled controls. Keyboard-first: digits answer inside the pad, Space or R replays, C
// replays the cadence, Enter checks or moves on, A plays the answer, P compares, Shift+S skips a sung part.
import type {
  Answer,
  ChordQuality,
  Degree,
  DrillFinish,
  DrillSession,
  FamilyDef,
  FamilyId,
  KeySpec,
  Trial,
} from "@oak/api";
import { formLetters } from "@oak/content-kit";
import { repairSkill } from "@oak/drills";
import { keyDisplay, labelPitch } from "@oak/theory";
import { useMachine } from "@xstate/react";
import { clsx } from "clsx";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnswerEnvProvider } from "../answers/env.tsx";
import { rnDisplay } from "../answers/keys.ts";
import { AnswerNavigation, type StartAnswer } from "../answers/navigation.ts";
import { emptyValue, isComplete } from "../answers/response.ts";
import { type AnswerFeedback, type AnswerValue, AUTO_SUBMIT_KINDS } from "../answers/types.ts";
import { useLenses } from "../lib/lenses.ts";
import { useDrillSession } from "../lib/queries.ts";
import { useRunnerView } from "../session/hooks.ts";
import { clearSubject, debriefDrill, patchSubject, setSubject } from "../tutor/context.ts";
import { keyScope, useHotkeys } from "../ui/keys/KeymapProvider.tsx";
import type { Binding } from "../ui/keys/keymap.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Chip, Kbd } from "../ui/kit/basics.tsx";
import { Callout } from "../ui/kit/Controls.tsx";
import { InlineCodeText } from "../ui/kit/InlineCodeText.tsx";
import { ErrorState, LoadingState } from "../ui/kit/QueryState.tsx";
import { ResultActions } from "../ui/kit/ResultActions.tsx";
import { RecheckHint } from "../voice/panels.tsx";
import { reportTake, useRecheck } from "../voice/recheck.ts";
import { useVoiceSync } from "../voice/sync.ts";
import { useVoice } from "../voice/use-voice.ts";
import { answerWidgetLabel } from "./answer-label.ts";
import { drillWidgetFor } from "./answer-widget.tsx";
import { CountPlayback } from "./CountPlayback.tsx";
import { codeDifference, codeReference } from "./code-hearing.ts";
import {
  bassLinePrompt,
  dictationPrompt,
  LINE_STEP_PROMPTS,
  levelMoveText,
  mixedLevelText,
  promptOf,
  readyPrompt,
  resolutionText,
  STEP_PROMPTS,
  stageText,
  stepRetryText,
  sungListenLabels,
  sungRetryText,
} from "./copy.ts";
import { countReview } from "./count-review.ts";
import { DictationTools, isDictation, mineOf } from "./DictationTools.tsx";
import { homeCueLocation } from "./degree-summary.ts";
import { ChordStrip, QualityRow, StepsSoFar, StepTrack } from "./HarmonyPanels.tsx";
import {
  bassAloneWhileAnswering,
  bassSingTargets,
  type ChordStep,
  chordSlotsOf,
  contextKeyOf,
  gradeStep,
  hideRnChordSymbols,
  isBassTrial,
  isHarmonyTrial,
  slotLabels,
  slotRn,
  slotSymbol,
  stagedKeyOf,
  stepSpecOf,
  widgetHarmonyKey,
} from "./harmony.ts";
import {
  clearInflight,
  clearWarmupSummary,
  clearWarmupSummaryBySession,
  inflightKey,
  isNotFoundError,
  loadInflight,
  outcomeOfRecord,
  resumeFromServer,
  type WarmupSummary,
} from "./inflight.ts";
import { intervalSpelling, spellingComparison } from "./interval-spelling.ts";
import { hidesNoteLenses, LensSwitches } from "./LensSwitches.tsx";
import { aloneLabel as aloneLabelOf, alonePlan, stepComparison } from "./listen.ts";
import { MeterPlayback } from "./MeterPlayback.tsx";
import {
  type DrillPurpose,
  drillMachine,
  onInnerStep,
  type ResumeState,
  type StepsState,
  shownOutcome,
  waitingForListeningTarget,
} from "./machine.ts";
import { meterInstruments } from "./meter-choice.ts";
import {
  DICTATION_MODE_LABELS,
  type DictationMode,
  debriefTrials,
  dictationModesOf,
  dictationSurface,
  expectedText,
  expectedValueOf,
  gridDifference,
  rhythmGridText,
  type Surface,
  sequenceCue,
  surfaceOf,
  type TrialOutcome,
  tapFeedback,
  trialAnswerOf,
  wrongMarks,
} from "./model.ts";
import {
  answerPlan,
  CODE_REVIEW_RATE,
  comparePlan,
  cuePlan,
  gridTakePlan,
  intervalReview,
  isFetTrial,
  keyOfTrial,
  minePlan,
  presentationPlan,
  resolutionOf,
  SOUND_REVIEW_RATE,
  stagingOf,
  targetMidisOf,
} from "./plans.ts";
import { quietHeardShortcut } from "./quiet-practice.ts";
import {
  AUTO_WRONG_GUARD_MS,
  type DrillRowState,
  drillLine,
  drillResultKey,
  isAutoWrongGuarded,
} from "./retry.ts";
import { auditionCode, drillDeps, drillImplementations, useLive } from "./runtime.ts";
import { SetSummary } from "./SetSummary.tsx";
import { SingPanel } from "./SingPanel.tsx";
import { BarChart, SectionsBar } from "./StageEPanels.tsx";
import { FollowUpCard, KeyRibbon } from "./StageFPanels.tsx";
import { LaneTapPanel, QuietSingCard, RhythmLanesView } from "./StageGPanels.tsx";
import {
  expectedStaffValue,
  isStaffTrial,
  meterOf,
  pitchedTrial,
  RHYTHM_PITCH,
  staffAnswer,
} from "./staff.ts";
import { STEP_HINT } from "./step-hearing.ts";
import { TapPanel } from "./TapPanel.tsx";
import { KeyHighlight, TrialStaff } from "./TrialVisual.tsx";
import { useCodeAnswer } from "./use-code-answer.ts";
import type { DrillData } from "./use-drill-data.ts";
import { usePlanPlayer } from "./use-plan-player.ts";
import {
  bassLineCodeOf,
  bassLineTrialOf,
  bassUsesNotes,
  bluesChartOf,
  formModeOf,
  foundBassOf,
  isBassLineTrial,
  playedSwung,
  rootsOf,
  rootsSpecOf,
  scalePlan,
  sectionPlan,
  sectionsOf,
  wayHomeText,
  withoutSeventhPlan,
} from "./wave5.ts";
import {
  chromaticAskedOf,
  clickCellsOf,
  clickCellText,
  followUpOf,
  keyChangeLabels,
  keyChangeLine,
  keyChangeOf,
  leanLabels,
  leanText,
  meterLine,
  modalStudy,
  modeLine,
  nearMissOf,
  outsideChordOf,
  outsideLine,
  pushLine,
  referenceQualityLine,
  seventhFactsOf,
  seventhLine,
  wave6Alone,
} from "./wave6.ts";
import {
  isWave7Listen,
  lanesComparePlan,
  rhythmLanesOf,
  stageGFact,
  tapLanesOf,
  wave7Alone,
  wave7FollowUp,
  wave7Near,
} from "./wave7.ts";

export interface SetResult {
  drillSessionId: string | null;
  meanCredit: number | null;
  finish: DrillFinish | null;
  outcomes: TrialOutcome[];
  /** The level of the set's last trial (free practice continues from there). */
  lastLevel: number | null;
}

export interface DrillRunnerProps {
  data: DrillData;
  purpose: DrillPurpose;
  familyIds: FamilyId[];
  /** Shown in the header: the family's title, or the composite's. */
  title: string;
  warmupItemId?: string | null;
  /** Exclude the melodies modelled in this item's sight-singing introduction. */
  sightLines?: readonly string[];
  sessionId?: string | null;
  /** The learner explicitly chose "Start the set" for the current activity. */
  tapStarted?: boolean;
  /** Only the session host puts this runner under its Pause overlay. */
  inSession?: boolean;
  /** Finished and awaiting Next in this exact session slot. */
  summary?: WarmupSummary;
  /** The storage key `WarmUp` saved `summary` under, so 404 eviction clears the exact entry. */
  summaryKey?: string | null;
  /** Free practice: the level the staircase starts at. */
  practiceLevel?: number | null;
  /** An optional focus chosen on the skill map. Never used for a scheduled review. */
  practiceSkill?: string | null;
  /** Warm-up: open with an easy trial. */
  easyFirst?: boolean;
  /** FET sets: sung resolutions in this set (3 in the first set of the day, else 2). */
  sungResolutions?: number;
  /** "Set 2 of 4" inside a warm-up. */
  position?: { index: number; total: number } | null;
  continueLabel: string;
  onContinue(result: SetResult): void;
  /** More summary actions (free practice: "Another set"). */
  extraActions?: (result: SetResult) => ReactNode;
  /** Targeted 6-trial A/B contrast rehab micro-set flags (used when RehabRunner delegates to DrillRunner). */
  rehab?: boolean;
  rehabPair?: [string, string] | null;
  initialSession?: DrillSession | null;
  initialSessionId?: string | null;
  /** Invalidates server state after the set (families, due, map). */
  onFinished?(finish: DrillFinish): void;
}

const INSTRUMENT_DRUMS = new Set(["bd", "sd", "hh", "oh", "rim", "cp", "cr", "rd", "lt", "mt", "ht", "cb"]);

function instrumentsOf(trial: Trial<unknown>): string[] {
  const out = new Set<string>();
  for (const e of trial.events) if (e.midi !== null && e.s && !INSTRUMENT_DRUMS.has(e.s)) out.add(e.s);
  return [...out];
}

function keyText(trial: Trial<unknown>): string | null {
  const k = keyOfTrial(trial);
  if (!k) return null;
  return keyDisplay(k);
}

/**
 * The runner, after it knows whether a set is in flight: this browser's pointer is read back from the server
 * (`drills.get`), which holds every trial answered so far, so a reload continues from the server's record.
 */
export function DrillRunner(props: DrillRunnerProps) {
  // Quiet mode switched in another tab reaches this set at once (the QUIET event below follows voice.get).
  useVoiceSync();
  const key = inflightKey({
    warmupItemId: props.warmupItemId ?? null,
    familyIds: props.familyIds,
    purpose: props.purpose,
    practiceSkill: props.practiceSkill ?? null,
  });
  const [local] = useState(() => {
    if (props.summary || props.initialSession || props.initialSessionId) return null;
    const saved = loadInflight(key);
    if (props.inSession && saved?.session.sessionId !== props.sessionId) return null;
    return saved;
  });
  const useExternalId =
    !props.summary && !props.initialSession && !local && props.initialSessionId
      ? props.initialSessionId
      : null;
  const id = props.summary?.finish.session.id ?? local?.session.id ?? useExternalId;
  const detail = useDrillSession(id);
  const saved = detail.data?.session;
  const finished =
    props.inSession &&
    saved?.id === id &&
    saved.finishedAt &&
    saved.sessionId === props.sessionId &&
    saved.purpose === props.purpose &&
    saved.familyIds.join(",") === props.familyIds.join(",")
      ? detail.data
      : null;
  // Decided once: later renders (a refetch of the family data) must never touch the set that runs by then.
  const [settled, setSettled] = useState<{ resume: ResumeState | null } | null>(() => {
    if (props.initialSession) return { resume: null };
    return local || props.summary || useExternalId ? null : { resume: null };
  });
  useEffect(() => {
    if (settled || detail.isPending || detail.isFetching) return;
    // The server might have committed just before a reload, while the browser
    // still had only the in-flight pointer. In either case never finish twice.
    if (finished) {
      const records = [...finished.trials].sort((a, b) => a.idx - b.idx);
      setSettled({
        resume: {
          session: finished.session,
          outcomes: records.map(outcomeOfRecord),
          records,
          ...(props.summary ? { finish: props.summary.finish } : {}),
        },
      });
      return;
    }
    const notFound = isNotFoundError(detail.error);
    if (!local) {
      if (useExternalId) {
        if (detail.data) {
          const records = [...detail.data.trials].sort((a, b) => a.idx - b.idx);
          setSettled({
            resume: {
              session: detail.data.session,
              outcomes: records.map(outcomeOfRecord),
              records,
            },
          });
        } else if (notFound || detail.isError) {
          setSettled({ resume: null });
        }
        return;
      }
      if (props.summary && notFound) {
        if (props.summaryKey) clearWarmupSummary(props.summaryKey);
        clearWarmupSummaryBySession(props.summary.finish.session.id);
        setSettled({ resume: null });
      }
      return;
    }
    const resume = resumeFromServer(local, detail.data ?? (notFound ? null : undefined));
    if (!resume) clearInflight(key);
    setSettled({ resume });
  }, [
    settled,
    local,
    useExternalId,
    detail.isPending,
    detail.isFetching,
    detail.isError,
    detail.error,
    detail.data,
    key,
    props.summary,
    props.summaryKey,
    finished,
  ]);
  if (!settled && props.summary && !detail.isPending && !detail.isFetching && !finished)
    return (
      <ErrorState
        error={detail.error ?? new Error("Couldn’t load the finished set.")}
        onRetry={() => void detail.refetch()}
      />
    );
  if (!settled)
    return (
      <Card className="p-6">
        <LoadingState rows={3} label="Picking up the set" />
      </Card>
    );
  const { summary: _summary, ...restProps } = props;
  const activeSummary = settled.resume?.finish ? props.summary : undefined;
  return (
    <RunnerCore
      {...restProps}
      {...(activeSummary ? { summary: activeSummary } : {})}
      inflight={key}
      resume={settled.resume}
    />
  );
}

function RunnerCore(props: DrillRunnerProps & { inflight: string; resume: ResumeState | null }) {
  const { data, purpose, familyIds } = props;
  const key = props.inflight;
  // Finishing refreshes family history while the summary is visible. Compare with the
  // same pre-set state used to plan the trials, before this set's credit was added.
  const [startStates] = useState(() =>
    props.summary ? new Map(props.summary.before.map((s) => [s.familyId, s])) : data.states,
  );
  const onFinishedRef = useRef(props.onFinished);
  onFinishedRef.current = props.onFinished;
  const [machine] = useState(() =>
    drillMachine.provide(
      drillImplementations({
        registry: data.registry,
        defs: data.defs,
        states: startStates,
        sightLines: props.sightLines ?? [],
        profile: props.summary ? { ...data.profile, quiet: props.summary.quiet } : data.profile,
        easyFirst: props.easyFirst ?? false,
        sungResolutions: props.sungResolutions ?? 2,
        practiceLevel: props.practiceLevel ?? null,
        practiceSkill: props.practiceSkill ?? null,
        inflightKey: key,
        rehab: props.rehab ?? false,
        rehabPair: props.rehabPair ?? null,
        initialSession: props.initialSession ?? null,
        onFinished: (finish) => onFinishedRef.current?.(finish),
      }),
    ),
  );
  const [resume] = useState(() => props.resume);
  const [snap, send] = useMachine(machine, {
    input: {
      purpose,
      familyIds,
      warmupItemId: props.warmupItemId ?? null,
      sessionId: props.sessionId ?? null,
      tapStarted: props.tapStarted ?? false,
      quiet: data.profile.quiet,
      tolCents: data.profile.singTolCents,
      resume,
      deps: drillDeps({ registry: data.registry, profile: data.profile }),
    },
  });
  const ctx = snap.context;
  // Quiet mode can change mid-set (the mic chip, Settings): the machine follows, and the runner reads Quiet mode
  // from the machine so what is shown and what is listened for always agree.
  const liveQuiet = data.profile.quiet;
  useEffect(() => {
    send({ type: "QUIET", quiet: liveQuiet });
  }, [liveQuiet, send]);
  const thread = { subjectKind: "drill" as const, subjectId: ctx.session?.id ?? familyIds.join("+") };
  const region = useRef<HTMLFieldSetElement>(null);
  const [starts] = useState(() => new Set<StartAnswer>());

  // The tutor never sees a trial in progress (contracts §10.4); it opens again at the summary.
  useEffect(() => {
    setSubject({ thread, title: props.title, tutorOpen: false });
    return () => clearSubject(thread);
  }, [thread.subjectId, props.title]);
  const atSummary = snap.matches("summary");
  // At the summary the tutor gets the finished set, trial by trial (tutor/context.ts `debriefDrill`).
  useEffect(() => {
    if (atSummary)
      debriefDrill(thread, { family: props.title, trials: debriefTrials(ctx.trials, ctx.records) });
    else patchSubject(thread, { tutorOpen: false });
  }, [atSummary, thread.subjectId, props.title]);

  if (snap.matches("loading"))
    return (
      <Card className="p-6">
        <LoadingState rows={3} label="Preparing the set" />
        <p className="mt-2 text-sm text-text-3">Loading sounds for this set…</p>
      </Card>
    );
  if (snap.matches("failed") || snap.matches("finishFailed"))
    return (
      <Card className="p-6">
        <ErrorState
          error={new Error(ctx.error ?? "The set could not continue.")}
          onRetry={() => send({ type: "RETRY" })}
        />
        {snap.matches("finishFailed") && (
          <p className="mt-2 text-center text-sm text-text-3">
            Your answers are kept; retrying sends them again.
          </p>
        )}
      </Card>
    );
  if (atSummary) {
    const def = data.defs.get(familyIds[0] as string) as FamilyDef;
    // A reply lost after commit leaves the stored trial credits, but no
    // finish payload. Use the same answered-trial filter as drills.finish.
    const scored = ctx.records.filter(
      (r) =>
        !r.response.skipped && (!data.defs.get(r.familyId)?.mic || (r.modality ?? "normal") === "normal"),
    );
    const savedMean = scored.length ? scored.reduce((sum, r) => sum + r.credit, 0) / scored.length : 0;
    const result: SetResult = {
      drillSessionId: ctx.session?.id ?? null,
      meanCredit: ctx.finish?.meanCredit ?? (ctx.session?.finishedAt ? savedMean : null),
      finish: ctx.finish,
      outcomes: ctx.outcomes,
      lastLevel: ctx.trials[ctx.trials.length - 1]?.level ?? null,
    };
    return (
      <SetSummary
        data={data}
        before={ctx.session?.finishedAt && !ctx.finish ? null : (startStates.get(def.id) ?? null)}
        def={def}
        title={props.title}
        familyIds={familyIds}
        context={ctx}
        purpose={purpose}
        primary={
          <Button
            variant="primary"
            size="lg"
            autoFocus
            onClick={() => {
              props.onContinue(result);
              if (ctx.session?.finishedAt && !ctx.finish) clearInflight(key);
            }}
          >
            {props.continueLabel} <Kbd tone="inverse">Enter</Kbd>
          </Button>
        }
        extra={props.extraActions?.(result)}
      />
    );
  }
  if (!ctx.current) return <LoadingState rows={2} />;
  return (
    <fieldset
      ref={region}
      aria-label="Practice trial"
      onKeyDown={(e) => {
        // Audition controls disappear while playing. From the region or
        // another playback button the next digit still reaches the sole pad.
        if (
          e.defaultPrevented ||
          e.repeat ||
          e.nativeEvent.isComposing ||
          starts.size !== 1 ||
          openDialog() ||
          !snap.matches("trial")
        )
          return;
        const target = e.target;
        if (
          !(target instanceof HTMLElement) ||
          (target !== e.currentTarget && !target.closest("[data-drill-audition]"))
        )
          return;
        for (const start of starts) start(e);
      }}
      tabIndex={-1}
      {...keyScope("answer-pad")}
      className="min-w-0 outline-none"
      data-testid="drill-runner"
    >
      {/* A practice take ("Try again") opens the same trial afresh: a new answer, nothing carried over. */}
      <AnswerNavigation value={{ starts, next: null }}>
        <TrialView
          key={`${ctx.index}:${ctx.retries}`}
          props={props}
          snap={snap}
          send={send}
          region={region}
        />
      </AnswerNavigation>
    </fieldset>
  );
}

const DIALOG_SELECTOR = 'dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]';
const DIALOG_GRACE_MS = 500;

/** A dialog is on screen (a modal, the shortcut sheet, a popover dialog): focus is its business. */
function openDialog(): boolean {
  for (const el of document.querySelectorAll(DIALOG_SELECTOR)) {
    if (el instanceof HTMLDialogElement && !el.open) continue;
    if (el instanceof HTMLElement && el.getClientRects().length > 0) return true;
  }
  return false;
}

type Snap = ReturnType<typeof useMachine<typeof drillMachine>>[0];
type Send = ReturnType<typeof useMachine<typeof drillMachine>>[1];

function TrialView({
  props,
  snap,
  send,
  region,
}: {
  props: DrillRunnerProps;
  snap: Snap;
  send: Send;
  region: React.RefObject<HTMLFieldSetElement | null>;
}) {
  const { data } = props;
  const lenses = useLenses();
  const player = usePlanPlayer();
  const voice = useVoice();
  const ctx = snap.context;
  const quietNow = ctx.input.quiet;
  const trial = (ctx.current as NonNullable<typeof ctx.current>).trial;
  const def = data.defs.get(trial.family) as FamilyDef;
  // Pads show syllables when the solfège lens is shown (wave3.md §4.3); the degree number is always printed.
  const solfegeShown = lenses.shown.solfege;
  const solfege = solfegeShown ? ("syllables" as const) : ("numbers" as const);
  // The verdict on screen: a practice take's while one is shown, else the trial's first answer (retry.md §3.3).
  const outcome = shownOutcome(ctx);
  const inFeedback = snap.matches("feedback") || snap.matches("resolution");
  const presenting =
    snap.matches({ trial: "presenting" }) ||
    snap.matches({ trial: "cueing" }) ||
    snap.matches({ trial: "bassAlone" });
  const answering = snap.matches({ trial: "answering" });
  // Timed taps and live singing can wait here, before playback or capture begins.
  const ready = snap.matches({ trial: "ready" });
  const singingPart = snap.matches({ trial: "singingPart" });
  const auditioning = snap.matches({ feedback: "auditioning" });
  const resolving = snap.matches({ resolution: "running" });
  const imagining = snap.matches({ resolution: "imagining" });
  const fet = isFetTrial(trial);
  const waitingTarget = !inFeedback && waitingForListeningTarget(ctx);
  const waitingShape = waitingTarget && trial.params.ui === "contour";
  const harmony = isHarmonyTrial(trial);
  const bassEcho = trial.family === "fam.har.sing-bass";
  // The first echoes have guide notes. Once chords join in, let the ear find the bass
  // before showing the learner its pitches alongside the take.
  const hideBassPitches = bassEcho && harmony && !inFeedback;
  // Only the introductory sight-singing level names the degrees before the take.
  const readFromStaff =
    trial.params.singMode === "sight" && trial.params.degreeLabels === false && !inFeedback;
  const echo = trial.family === "fam.mel.echo";
  const singInterval = trial.family === "fam.int.sing";
  const singByEar = (echo || singInterval) && trial.level > 1 && !inFeedback;
  // Rhythm and form families label no pitch: the note lenses would switch nothing on screen, so they are not shown.
  const unlabelled = hidesNoteLenses(def);
  // Stage D chord dictation: bass → quality → numerals, one step open at a time (the last one is the answer).
  const steps = ctx.steps;
  const lastStep = steps ? steps.order.length - 1 : 0;
  // A bass-line dictation (Wave 5) is staged too: the roots under the chords first, then the whole line.
  const lineStaged = isBassLineTrial(trial);
  const anyStep = steps
    ? ((inFeedback ? steps.order[lastStep] : steps.order[Math.min(steps.at, lastStep)]) ?? null)
    : null;
  const step: ChordStep | null = !lineStaged && anyStep ? (anyStep as ChordStep) : null;
  const lineStep: "bass" | "line" | null = lineStaged && anyStep ? (anyStep as "bass" | "line") : null;
  const innerStep = !inFeedback && onInnerStep(steps);
  // Melodic dictation from level 4: written as degrees, in code or on the staff (the learner's choice); a bass-degree
  // trial's roots on the pad, or its line as code or on the bass staff (Wave 5).
  const dictModes = dictationModesOf(trial, def);
  const [dictMode, setDictMode] = useState<DictationMode>(() =>
    isBassTrial(trial) ? "degrees" : preferredDictationMode(dictModes),
  );
  const bassMode = isBassTrial(trial) && dictModes.length > 0;
  const lineTrial = useMemo(
    () => (bassMode && dictMode !== "degrees" ? bassLineTrialOf(trial) : null),
    [bassMode, dictMode, trial],
  );
  // The trial a written answer is read against (the bass line of a bass trial, else the trial itself).
  const answerTrial = lineTrial ?? trial;
  const formMode = formModeOf(trial);
  const surface: Surface =
    lineStep === "bass"
      ? {
          kind: "widget",
          spec: rootsSpecOf(trial, solfegeShown) as NonNullable<ReturnType<typeof rootsSpecOf>>,
        }
      : lineStep === "line" && dictModes.length === 0
        ? surfaceOf(trial, def, { solfege })
        : steps && step
          ? {
              kind: "widget",
              spec: stepSpecOf(trial, step, { syllables: solfegeShown }) as NonNullable<
                ReturnType<typeof stepSpecOf>
              >,
            }
          : dictModes.length > 0
            ? dictationSurface(trial, def, dictMode, { solfege })
            : surfaceOf(trial, def, { solfege });
  const spec = surface.kind === "widget" ? surface.spec : null;
  // One value per step (or per dictation mode), so moving on keeps what was written.
  const slotKey =
    step ?? (lineStep === "bass" ? "bass" : null) ?? (dictModes.length > 0 ? dictMode : (lineStep ?? "main"));
  const [values, setValues] = useState<Record<string, AnswerValue>>({});
  const value: AnswerValue | null =
    values[slotKey] ?? (spec ? (emptyValue(spec as never) as AnswerValue) : null);
  const setValue = (v: AnswerValue) => setValues((prev) => ({ ...prev, [slotKey]: v }));
  const qualityCount = step === "quality" ? chordSlotsOf(trial).length : 0;
  const dictation =
    isDictation(trial, def.generator) ||
    lineTrial !== null ||
    (lineStaged && lineStep === "line" && spec?.ui !== "degree-pad");
  // A staff answer is graded (and played back as "mine") as the code it spells (staff.ts).
  const staffTrial = spec?.ui === "staff-input";
  const written = useCodeAnswer(
    answerTrial,
    spec?.ui === "code" && !inFeedback && typeof value === "string" && value !== spec.starter ? value : null,
  );
  const mine =
    dictation && !inFeedback
      ? spec?.ui === "code"
        ? written.mine
        : mineOf(answerTrial, staffTrial ? staffAnswer(answerTrial, String(value ?? ""))?.text?.[0] : value)
      : null;
  // A full pad checks itself, except in dictation (the learner plays theirs back first) and in a staged trial
  // (each step is checked with Enter).
  const autoSubmit = spec !== null && AUTO_SUBMIT_KINDS.includes(spec.ui) && !dictation && !steps;
  const autoWrong =
    autoSubmit &&
    inFeedback &&
    outcome != null &&
    !outcome.result.correct &&
    !outcome.result.skipped &&
    !outcome.revealed;
  const autoWrongAt = useRef<number | null>(null);
  if (autoWrong && autoWrongAt.current === null) autoWrongAt.current = performance.now();
  else if (!autoWrong && autoWrongAt.current !== null) autoWrongAt.current = null;
  const isSing = surface.kind === "sing";
  // Wave 7: a sung trial in Quiet mode is heard in the head while it plays (the mic never opens), then Space.
  const quietSing = isSing && quietNow;
  const isTap = surface.kind === "tap";
  // The microphone failed mid-trial: Try again (listen again) and Skip singing are the row's.
  const micRow = ctx.micError !== null && !inFeedback;
  const total = ctx.source?.total ?? 0;
  const hasCue = !isTap && !isSing && cuePlan(trial, data.profile) !== null;
  const codeCue = codeReference(trial);
  const homeChord = hasCue && (presenting || answering) ? homeCueLocation(trial) : null;
  const cueLabel =
    codeCue?.label ??
    (trial.cue.countInBars > 0
      ? "Count-in"
      : Number(trial.params.cueBars ?? 0) > 0 || harmony
        ? "Cadence"
        : "Hear the key");
  // A sung part before the pick (the roots of a bass-degree trial): never in Quiet mode.
  const sungPartOffered = isBassTrial(trial) && !quietNow;
  // The bass line by itself before the answer (a bass trial, a staged bass step): counts as a replay.
  const bassAloneNow =
    answering && bassAloneWhileAnswering(trial, steps ? (steps.order[steps.at] ?? null) : null);
  const sungPart = ctx.sungPart;
  // A trial read from the page (playFirst: false) is not played before the answer: its sound is the reveal.
  const staged = stagingOf(trial, data.profile);
  const sungListen = sungListenLabels(trial);
  const replayLabel = sungListen?.again ?? "Hear it again";
  // A chord trial's "answer" is the passage itself (Hear it again): its own listening is bass, broken, in its key.
  const interval = inFeedback ? intervalReview(trial) : null;
  const stepsListen = inFeedback ? stepComparison(trial) : null;
  const spellingPair = inFeedback ? spellingComparison(trial, outcome, data.completed.has("U04.L02")) : null;
  const playingPair = player.playing === "spelling-pair";
  const exampleLabel = useLive((s) => (ctx.audition === "answer" ? s.exampleLabel : null));
  const audibleAnswer =
    trial.family === "fam.pit.steps"
      ? stepsListen !== null
      : (!harmony || bassEcho) && answerPlan(trial).events.length > 0;
  const answerListenLabel = codeCue
    ? `Play at ${Math.round(CODE_REVIEW_RATE * 100)}%`
    : trial.family === "fam.snd.params"
      ? `Play at ${Math.round(SOUND_REVIEW_RATE * 100)}%`
      : (sungListen?.answer ??
        interval?.answerLabel ??
        stepsListen?.label ??
        (fet ? "Hear it resolve" : bassEcho ? "Hear it in your range" : "Hear the answer"));
  const listenLabel = spellingPair
    ? playingPair
      ? "Stop comparison"
      : "Hear minor then major"
    : answerListenLabel;
  const playAnswer = () => {
    if (!spellingPair) send({ type: "AUDITION", what: "answer" });
    else if (playingPair) player.stop();
    else player.play("spelling-pair", spellingPair.plan);
  };
  const canReplay = inFeedback
    ? !resolving && (staged.stimulus !== null || audibleAnswer)
    : answering && (isTap || isSing || staged.stimulus !== null);
  const compare = outcome
    ? (lanesComparePlan(trial, ctx.captured.taps, ctx.captured.voices) ??
      comparePlan(trial, ctx.captured, outcome.sung))
    : null;
  const prevLevel = ctx.index > 0 ? ctx.trials[ctx.index - 1]?.level : undefined;
  const levelMove =
    props.purpose === "practice" && prevLevel !== undefined ? levelMoveText(prevLevel, trial.level) : null;
  const repair = props.purpose === "repair" ? repairSkill(ctx.session?.focus[trial.family]) : null;
  const focusName = repair ? data.content.skills.nodes.find((s) => s.id === repair)?.name : null;
  const setLevel = ctx.session?.levels[trial.family] ?? trial.level;
  const shownLevel = props.purpose === "practice" ? trial.level : setLevel;
  const reviewLevel = mixedLevelText(shownLevel, trial.level);
  const replayLimit = trial.cue.replays;
  // Wave 5, stage E: after every answer, the thing alone and the thing in context (the passage again), and where
  // it helps the other version (the other feel, the chord without its seventh) or the scale it was in.
  const stageEFamily = STAGE_E_LISTEN.has(trial.family) || fet;
  // Wave 6: the families of stages E–F and H name their own "alone" (the 3rd and 7th, the chord and where it
  // goes, the two homes, the kick), and every one of them can be heard against its near miss.
  // Wave 7: stage G, the rest of H and the sound families name their own "alone" and near miss too.
  const wave7 = isWave7Listen(trial);
  const aloneOk =
    wave7Alone(trial) !== null ||
    wave6Alone(trial) !== null ||
    (!harmony && stageEFamily && alonePlan(trial) !== null);
  const aloneLabel = aloneLabelOf(trial);
  const follow =
    snap.matches("feedback") && outcome && !outcome.result.skipped
      ? (followUpOf(trial, def) ?? wave7FollowUp(trial))
      : null;
  const [reply, setReply] = useState<{ pick: string | null } | null>(null);
  // Keep the first grade and listening controls. The key ribbon, chord
  // chart and even the name of the comparison can answer the ear question.
  const pendingEar = follow !== null && reply === null;
  const hideComparison = pendingEar && !wave7;
  const near = useMemo(
    () =>
      inFeedback && !hideComparison
        ? (wave7Near(trial, def, ctx.captured.answer) ?? nearMissOf(trial, def, ctx.captured.answer))
        : null,
    [inFeedback, hideComparison, trial, def, ctx.captured.answer],
  );
  const comparingMeters = auditioning && ctx.audition === "near" ? near?.counts : null;
  const count = inFeedback ? countReview(trial) : null;
  const instruments = !inFeedback
    ? []
    : trial.family === "fam.rhy.meter"
      ? meterInstruments(trial, ctx.audition === "alone")
      : sungListen
        ? [...new Set(presentationPlan(staged).events.map((e) => e.value.s))]
        : instrumentsOf(trial);
  // Wave 7: a two-lane take (one hand per pulse), the rhythm drawn as lanes once answered (the clave grid and the
  // pulse lanes follow their track lenses; an odd bar's groups are the answer itself), a sung trial in Quiet mode.
  const tapLanes = tapLanesOf(trial);
  const lanesDrawing = inFeedback ? rhythmLanesOf(trial) : null;
  const lanesShown =
    lanesDrawing !== null &&
    (trial.family === "fam.rhy.clave"
      ? lenses.track.shown.clave
      : trial.family === "fam.rhy.polyrhythm"
        ? lenses.track.shown.polyLanes
        : true);
  const trackLensIds =
    trial.family === "fam.rhy.clave"
      ? (["clave"] as const)
      : trial.family === "fam.rhy.polyrhythm"
        ? (["polyLanes"] as const)
        : ([] as const);
  const lean = chromaticAskedOf(trial) !== null;
  const keyChange = inFeedback ? keyChangeOf(trial) : null;
  const otherLabel =
    trial.family === "fam.rhy.swing"
      ? playedSwung(trial)
        ? "Hear it straight"
        : "Hear it swung"
      : withoutSeventhPlan(trial) !== null
        ? "Without its seventh"
        : null;
  const scaleOk = def.generator === "key-mode" && scalePlan(trial) !== null;
  const contextOk = harmony || stageEFamily || wave7 || formMode !== null || isBarChartFamily(def.generator);
  const sections = formMode ? sectionsOf(trial) : [];
  // After a stage E answer the passage again is the thing in context (R, and K as for chords).
  const contextAgain = snap.matches("feedback") && !harmony && contextOk;
  const chart = bluesChartOf(trial, def);

  // Focus: the pad while answering (widgets focus themselves), the region otherwise so the keys keep working.
  // Dev only (tree-shaken from production): the trial on screen, for the browser suites' right answers.
  useEffect(() => {
    if (import.meta.env.DEV) {
      (globalThis as { __oakDrillTrial?: Trial }).__oakDrillTrial = trial;
      // A staff trial's answer as the staff writes it (the browser suites type it into the typed alternative).
      (globalThis as { __oakDrillStaffAnswer?: string | null }).__oakDrillStaffAnswer = isStaffTrial(trial)
        ? expectedStaffValue(trial)
        : null;
      // A staged trial's three answers as @oak/theory reads them (bass degrees, qualities, numerals).
      (globalThis as { __oakDrillSteps?: unknown }).__oakDrillSteps = stagedKeyOf(trial);
      // Wave 6: the cells of a push trial as the grid counts them, and the second question's answer.
      (globalThis as { __oakDrillCells?: unknown }).__oakDrillCells = clickCellsOf(trial)?.expected ?? null;
      // The answer widget's spec as the trial opens (pad keys and choice labels, in the order the widget draws).
      (globalThis as { __oakDrillSpec?: unknown }).__oakDrillSpec =
        surfaceOf(trial, def).kind === "widget" ? (surfaceOf(trial, def) as { spec: unknown }).spec : null;
      (globalThis as { __oakDrillFollow?: unknown }).__oakDrillFollow =
        followUpOf(trial, def) ?? wave7FollowUp(trial);
      // Wave 7: a two-lane take's lanes (each hand's targets, in seconds from the response window).
      (globalThis as { __oakDrillLanes?: unknown }).__oakDrillLanes = tapLanesOf(trial);
      // Wave 5: a bass trial's roots and its line as the learner would write it in code.
      const line = isBassTrial(trial) ? bassLineTrialOf(trial) : null;
      (globalThis as { __oakDrillBassLine?: unknown }).__oakDrillBassLine = line?.params.answerCode
        ? {
            code: line.params.answerCode,
            roots: rootsOf(trial),
            staged: isBassLineTrial(trial),
          }
        : null;
    }
  }, [trial, def]);

  // Focus that falls to the page (a button that goes away under it: "I heard it", "Quiet mode for today", a
  // disabled control) comes back to the region, so the drill's keys keep working without the mouse — with focus
  // on <body> the region's Enter, digits and R were dead.
  // Never from a dialog: one that closes hands focus back to its own trigger (often a moment after it unmounts),
  // and one that is open keeps it. Focus that was in a dialog in the last half second is the dialog's business.
  useEffect(() => {
    let dialogAt = Number.NEGATIVE_INFINITY;
    const inDialog = (t: EventTarget | null) => t instanceof Element && t.closest(DIALOG_SELECTOR) !== null;
    const onIn = (e: FocusEvent) => {
      if (inDialog(e.target)) dialogAt = performance.now();
    };
    const onOut = (e: FocusEvent) => {
      if (inDialog(e.target) || openDialog()) {
        dialogAt = performance.now();
        return;
      }
      setTimeout(() => {
        if (openDialog() || performance.now() - dialogAt < DIALOG_GRACE_MS) return;
        if (document.activeElement === document.body || document.activeElement === null)
          region.current?.focus({ preventScroll: true });
      }, 30);
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, [region]);

  // After the quiet "I heard it" button goes, focus comes back to the region (Enter moves on).
  // Wave 7: a sung trial in Quiet mode keeps focus on its "I heard it" button until it is answered.
  // The Pause overlay makes the trial inert, so restore Start focus when the overlay goes away.
  const sessionPaused = useRunnerView((v) => props.inSession === true && v.paused);
  // A slow comparison must not start over the question when Replay, a cue or Pause wins the race.
  const stopAudition = player.stop;
  const pairAvailable = !!spellingPair && !sessionPaused;
  useEffect(() => {
    if (sessionPaused) stopAudition();
  }, [sessionPaused, stopAudition]);
  useEffect(() => {
    if (playingPair && !pairAvailable) stopAudition();
  }, [playingPair, pairAvailable, stopAudition]);
  useEffect(() => {
    if (dictation && !answering) stopAudition();
  }, [dictation, answering, stopAudition]);
  const startButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ready) return;
    useLive.getState().reset();
    if (!sessionPaused) startButton.current?.focus();
  }, [ready, sessionPaused]);

  useEffect(() => {
    if (ready || imagining || (quietSing && !inFeedback)) return;
    if (inFeedback || isTap || isSing) region.current?.focus({ preventScroll: true });
  }, [inFeedback, isTap, isSing, region, imagining, resolving, quietSing, ready]);

  // The session's Pause (Alt+P) puts the page under an overlay: a sung part listening then stops at once (it
  // counts as skipped, no penalty), so the mic is never live behind "Paused".
  const listening = (isSing && !quietSing && (presenting || answering)) || resolving || singingPart;
  useEffect(() => {
    if (sessionPaused && isTap && presenting) send({ type: "PAUSE_TAP" });
  }, [sessionPaused, isTap, presenting, send]);
  useEffect(() => {
    if (sessionPaused && listening) {
      player.stop();
      send({ type: "SKIP_SUNG" });
    }
  }, [sessionPaused, listening, send, player]);

  // A finished sung take that heard no voice (or mostly noise) leaves the "re-run the quiet check" suggestion
  // (app/src/voice/recheck.ts), shown under the feedback; once per trial.
  const reported = useRef(false);
  const footer = useRef<HTMLElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);
  const verdictId = useId();
  useEffect(() => {
    if (!outcome || !isSing || reported.current || outcome.result.skipped) return;
    reported.current = true;
    const frames = ctx.captured.frames;
    if (frames)
      reportTake({
        diagnostics: outcome.result.diagnostics,
        frames,
        floorDb: data.profile.noiseFloorDb ?? null,
      });
  }, [outcome, isSing, ctx.captured.frames, data.profile.noiseFloorDb]);

  // The sung roots prefill the pad (up to the first one no steady note reached); the learner checks them.
  const prefilled = useRef<unknown>(null);
  useEffect(() => {
    if (!sungPart || sungPart.skipped || prefilled.current === sungPart) return;
    prefilled.current = sungPart;
    const heard: Degree[] = [];
    for (const d of sungPart.degrees) {
      if (d === null) break;
      heard.push(d);
    }
    if (heard.length > 0)
      setValues((prev) => ({ ...prev, [lineStaged ? "bass" : bassMode ? "degrees" : "main"]: heard }));
  }, [sungPart, bassMode, lineStaged]);

  const complete = (v: AnswerValue | null): boolean => {
    if (!spec || v === null) return false;
    if (spec.ui === "code") return typeof v === "string" && !!v.trim() && v !== spec.starter;
    if (step === "quality") {
      const qs = v as (ChordQuality | undefined)[];
      return qs.length === qualityCount && qs.every((q) => q !== undefined);
    }
    return isComplete(spec, v);
  };
  const submit = (v: AnswerValue | null = value) => {
    if (waitingTarget || !spec || v === null) return;
    if (!complete(v)) return;
    player.stop();
    const answer =
      step === "quality"
        ? { qualities: v as ChordQuality[] }
        : spec.ui === "staff-input"
          ? staffAnswer(answerTrial, v as string)
          : trialAnswerOf(trial, spec, v);
    if (answer === null) return;
    if (spec.ui === "code") {
      written.check((performed) => send({ type: "SUBMIT", answer, performed }));
      return;
    }
    // An inner step (bass, quality) is checked on its own; the last step is the trial's answer.
    send(innerStep ? { type: "STEP_CHECK", answer } : { type: "SUBMIT", answer });
  };
  const change = (v: AnswerValue) => {
    if (waitingTarget) return;
    setValue(v);
    if (autoSubmit && spec && complete(v)) submit(v);
  };

  const heardShortcut = quietHeardShortcut({
    imagining,
    quietSing,
    targetFailed: ctx.targetFailed,
    presenting,
    answering,
  });

  const bindings: Binding[] = [
    {
      id: "drill-replay",
      keys: "R",
      scope: "answer-pad",
      group: "Drills",
      description: replayLabel,
      when: () => canReplay,
      run: () => (inFeedback ? send({ type: "AUDITION", what: "again" }) : send({ type: "REPLAY" })),
    },
    {
      id: "drill-replay-space",
      keys: "Space",
      scope: "answer-pad",
      group: "Drills",
      description: `${replayLabel} (when no button has focus)`,
      when: (k) => !k.onControl && canReplay,
      run: () => (inFeedback ? send({ type: "AUDITION", what: "again" }) : send({ type: "REPLAY" })),
    },
    {
      id: "drill-cue",
      keys: "C",
      scope: "answer-pad",
      group: "Drills",
      description: codeCue?.label ?? "Cadence (or the key) again",
      when: () => hasCue && (answering || snap.matches({ feedback: "idle" })),
      run: () => (inFeedback ? send({ type: "AUDITION", what: "cue" }) : send({ type: "CUE" })),
    },
    {
      id: "drill-answer",
      keys: "A",
      scope: "answer-pad",
      group: "Drills",
      description: listenLabel,
      when: () => snap.matches("feedback") && (audibleAnswer || pairAvailable),
      run: playAnswer,
    },
    {
      id: "drill-compare",
      keys: "P",
      scope: "answer-pad",
      group: "Drills",
      description: "Compare: yours, then the answer",
      when: () => snap.matches("feedback") && compare !== null,
      run: () => send({ type: "AUDITION", what: "compare" }),
    },
    {
      id: "drill-play-mine",
      keys: "P",
      scope: "answer-pad",
      group: "Drills",
      description: "Play or stop mine (dictation)",
      when: (k) => !k.inEditable && answering && mine !== null,
      run: () => {
        if (player.playing === "mine") player.stop();
        else if (mine) player.play("mine", minePlan(trial, mine));
      },
    },
    {
      id: "drill-sing-part",
      keys: "V",
      scope: "answer-pad",
      group: "Drills",
      description: "Sing the bass before you pick the degrees",
      when: (k) => !k.inEditable && answering && sungPartOffered,
      run: () => send({ type: "SING_PART" }),
    },
    {
      id: "drill-bass",
      keys: "B",
      scope: "answer-pad",
      group: "Drills",
      description: "Hear the bass alone",
      when: () =>
        ((snap.matches("feedback") && harmony) || bassAloneNow) && trial.family !== "fam.chd.quality-7th",
      run: () =>
        snap.matches("feedback") ? send({ type: "AUDITION", what: "bass" }) : send({ type: "BASS_ALONE" }),
    },
    {
      id: "drill-arpeggio",
      keys: "G",
      scope: "answer-pad",
      group: "Drills",
      description: "Hear the chords broken, note by note",
      when: () => snap.matches("feedback") && harmony,
      run: () => send({ type: "AUDITION", what: "arpeggio" }),
    },
    {
      id: "drill-context",
      keys: "K",
      scope: "answer-pad",
      group: "Drills",
      description: harmony ? "Hear it in its key" : "Hear it in context",
      when: () => snap.matches("feedback") && contextOk,
      run: () => send({ type: "AUDITION", what: harmony ? "context" : "again" }),
    },
    {
      id: "drill-alone",
      keys: "L",
      scope: "answer-pad",
      group: "Drills",
      description: `${aloneLabel}`,
      when: () => snap.matches("feedback") && aloneOk,
      run: () => send({ type: "AUDITION", what: "alone" }),
    },
    {
      id: "drill-other",
      keys: "O",
      scope: "answer-pad",
      group: "Drills",
      description: otherLabel ?? "The other version",
      when: () => snap.matches("feedback") && otherLabel !== null,
      run: () => send({ type: "AUDITION", what: "other" }),
    },
    {
      id: "drill-near",
      keys: "N",
      scope: "answer-pad",
      group: "Drills",
      description: near ? near.label : "Hear it against its near miss",
      when: () => snap.matches("feedback") && near !== null,
      run: () => send({ type: "AUDITION", what: "near" }),
    },
    ...(follow && pendingEar
      ? follow.options.map(
          (o, i): Binding => ({
            id: `drill-follow-${i + 1}`,
            keys: String(i + 1),
            scope: "answer-pad",
            group: "Drills",
            description: `One more for the ear: ${o.label}`,
            when: (k) => !k.inEditable && snap.matches("feedback"),
            run: () => setReply({ pick: o.id }),
          }),
        )
      : []),
    {
      id: "drill-scale",
      keys: "M",
      scope: "answer-pad",
      group: "Drills",
      description: "Hear the scale it was in",
      when: () => snap.matches("feedback") && scaleOk,
      run: () => send({ type: "AUDITION", what: "scale" }),
    },
    {
      id: "drill-heard",
      keys: "Space",
      scope: "answer-pad",
      group: "Drills",
      description: "Heard it in my head (Quiet mode)",
      when: () => heardShortcut.active,
      run: () => send({ type: "HEARD" }),
    },
    {
      id: "drill-next",
      keys: "Enter",
      scope: "answer-pad",
      group: "Drills",
      description: "Check, or next trial",
      when: (k) =>
        !k.onControl &&
        (inFeedback
          ? !resolving && !(autoWrong && isAutoWrongGuarded(autoWrongAt.current, performance.now()))
          : answering && spec !== null),
      run: () => (imagining ? send({ type: "HEARD" }) : inFeedback ? send({ type: "NEXT" }) : submit()),
    },
    {
      id: "drill-skip-sung",
      keys: "Shift+S",
      scope: "answer-pad",
      group: "Drills",
      description: "Skip the sung part (no penalty)",
      when: () =>
        (isSing && (ready || presenting || answering)) || micRow || resolving || imagining || singingPart,
      run: () => send({ type: "SKIP_SUNG" }),
    },
    {
      id: "drill-start",
      keys: "Enter",
      scope: "answer-pad",
      group: "Drills",
      description: isTap ? "Start the tapping trial" : "Start the sung trial",
      when: (k) => !k.onControl && ready && !sessionPaused,
      run: () => send({ type: "START" }),
    },
  ];
  // Only keys that work for this trial are registered, so the shortcut sheet lists exactly those.
  useHotkeys(
    bindings.filter(
      (b) =>
        (b.id !== "drill-cue" || hasCue) &&
        (b.id !== "drill-start" || ready) &&
        (b.id !== "drill-compare" || compare !== null) &&
        (b.id !== "drill-skip-sung" || isSing || trial.params.sungResolution === true || sungPartOffered) &&
        (b.id !== "drill-play-mine" || dictation) &&
        (b.id !== "drill-sing-part" || sungPartOffered) &&
        (b.id !== "drill-bass" || (harmony && trial.family !== "fam.chd.quality-7th")) &&
        (b.id !== "drill-arpeggio" || harmony) &&
        (b.id !== "drill-context" || contextOk) &&
        (b.id !== "drill-alone" || aloneOk) &&
        (b.id !== "drill-other" || otherLabel !== null) &&
        (b.id !== "drill-near" || near !== null) &&
        (b.id !== "drill-scale" || scaleOk) &&
        (b.id !== "drill-heard" || heardShortcut.registered),
    ),
  );

  const expected = trial.expected as Answer;
  const expectedValue = !spec
    ? null
    : spec.ui === "staff-input"
      ? expectedStaffValue(answerTrial)
      : formMode && spec.ui === "form"
        ? formMode.expected
        : expectedValueOf(spec, expected);
  const stepResult = steps && (step || lineStep) ? steps.results[(step ?? lineStep) as ChordStep] : undefined;
  // Editing one chord clears its mark without hiding the others.
  const checked = stepResult?.answer?.qualities ?? stepResult?.answer?.degrees;
  const stepMarks =
    innerStep && stepResult && !stepResult.passed && stepResult.tries > 0
      ? stepResult.marks.map((ok, i) =>
          checked && Array.isArray(value) && checked[i] !== value[i] ? undefined : ok,
        )
      : null;
  const stepCorrection =
    stepResult && stepMarks?.some((ok) => ok !== undefined) && (step || lineStep)
      ? stepMarks.includes(undefined)
        ? "The remaining marks are from your last check. Check again when you’re ready."
        : stepRetryText(lineStep ? "bass" : (step as ChordStep), stepResult.marks)
      : null;
  // Keep the verdict banner clearly above the sticky footer when feedback appears on shorter viewports (1280×800).
  // Oak scrolls inside <main overflow-auto>, not window, so scroll the nearest scrollable ancestor after layout.
  useEffect(() => {
    if (!outcome && !stepCorrection) return;
    const el = verdictRef.current;
    const bar = footer.current;
    if (!el || !bar || typeof window === "undefined") return;
    const scrollIt = () => {
      const vRect = el.getBoundingClientRect();
      const fRect = bar.getBoundingClientRect();
      const overlap = vRect.bottom - (fRect.top - 12);
      if (overlap <= 0) return;
      const delta = Math.ceil(overlap);
      let node: HTMLElement | null = el.parentElement;
      while (node) {
        const oy = window.getComputedStyle(node).overflowY;
        if ((oy === "auto" || oy === "scroll") && node.scrollHeight > node.clientHeight + 1) {
          node.scrollTop += delta;
          return;
        }
        node = node.parentElement;
      }
      if (typeof window.scrollBy === "function") window.scrollBy(0, delta);
    };
    const raf =
      typeof window.requestAnimationFrame === "function" ? window.requestAnimationFrame(scrollIt) : null;
    if (raf === null) scrollIt();
    return () => {
      if (raf !== null && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(raf);
    };
  }, [outcome, stepCorrection]);
  const feedback: AnswerFeedback = innerStep
    ? stepCorrection && stepMarks
      ? { state: "wrong", marks: stepMarks.flatMap((ok, part) => (ok === undefined ? [] : [{ part, ok }])) }
      : { state: "idle" }
    : !outcome
      ? { state: "idle" }
      : outcome.result.correct
        ? { state: "correct" }
        : spec && expectedValue !== null
          ? {
              state: "revealed",
              correct: expectedValue as AnswerValue,
              ...(spec.ui === "staff-input" ? {} : { marks: wrongMarks(spec, value, expectedValue) }),
            }
          : { state: "wrong" };
  // The answers registry draws every widget; the form answer has a runner fallback until the registry has one.
  const Widget = spec ? drillWidgetFor(spec) : null;
  // After a key change every chord is read in the key in force at its bar, never in the first key.
  const chordLabels =
    harmony && inFeedback && !pendingEar
      ? keyChange?.to
        ? keyChangeLabels(trial, lenses.chords.shown)
        : slotLabels(trial, lenses.chords.shown)
      : [];
  const stage =
    echo && ctx.stage === "cue"
      ? "Listen to the chords. The melody comes next."
      : sungListen && ctx.stage === "listen"
        ? echo && quietSing
          ? "Listen to the whole melody. When it stops, echo it silently."
          : `${sungListen.listen} Leave one quiet beat.`
        : imagining
          ? "Hear it in your head, then press Space."
          : tapLanes && ctx.stage === "respond"
            ? "Your turn: F for the left hand, J for the right."
            : quietSing && ctx.stage === "listen"
              ? bassEcho
                ? "Follow the bass…"
                : "Hear it in your head while it plays…"
              : trial.family === "fam.rhy.pulse" && ctx.stage === "listen"
                ? "Listening · Count four beats, then start tapping on the next beat."
                : ctx.stage === "cue" && codeCue
                  ? codeCue.label
                  : stageText(ctx.stage, trial.params.mode);
  const auditionText =
    ctx.audition === "resolve"
      ? "Hear it walk home…"
      : ctx.audition === "compare"
        ? isTap
          ? "Your taps first, then Oak’s rhythm"
          : spec?.ui === "grid"
            ? "Your hits first, then Oak’s rhythm"
            : singInterval
              ? "Your pitch first, then the target"
              : isSing
                ? "Your pitches first, then the melody"
                : harmony
                  ? "Your chord first, then Oak’s chord"
                  : "Your answer first, then Oak’s answer"
        : (exampleLabel ?? "Playing…");
  const showKey = typeof trial.params.showKey === "number" ? trial.params.showKey : null;
  // The result row (docs/design/retry.md §2.2, §3.3): which result is on screen, and the primary's words. Its
  // primary keeps the drill's own test id ("next-trial"), which the drill, session and review suites address.
  const rowState: DrillRowState = snap.matches("feedback")
    ? "trial"
    : snap.matches({ resolution: "done" })
      ? "resolution"
      : "running";
  const resultKey = drillResultKey({ index: ctx.index, retries: ctx.retries, state: rowState });
  // After an auto-submitted wrong answer, hold auto-focus on Next trial for AUTO_WRONG_GUARD_MS so a habitual
  // pick -> Enter cannot advance before the learner sees the reveal, then hand focus over if they stayed idle.
  useEffect(() => {
    if (!autoWrong) return;
    const elapsed = autoWrongAt.current === null ? 0 : performance.now() - autoWrongAt.current;
    const wait = Math.max(0, AUTO_WRONG_GUARD_MS - elapsed);
    const id = window.setTimeout(() => {
      if (openDialog()) return;
      const active = document.activeElement;
      const stillIdle =
        active === null ||
        active === document.body ||
        active === region.current ||
        (active instanceof Element && active.closest("[data-answer]") !== null);
      if (stillIdle) {
        footer.current
          ?.querySelector<HTMLButtonElement>('[data-testid="next-trial"]:not(:disabled)')
          ?.focus();
      }
    }, wait);
    return () => window.clearTimeout(id);
  }, [autoWrong, resultKey, region]);
  const continueLabel =
    snap.matches("feedback") && trial.params.sungResolution === true && !ctx.outcomes[ctx.index]?.revealed
      ? lean
        ? quietNow
          ? "Hear it lean"
          : "Sing the lean"
        : quietNow
          ? "Hear it home"
          : "Sing it home"
      : ctx.index + 1 < total
        ? "Next trial"
        : "Finish set";
  const singTargets = resolving
    ? resolutionOf(trial).targets
    : singingPart
      ? bassSingTargets(trial, data.profile)
      : ((trial.params.singTargets as { midi: number; on: number; off: number }[] | undefined) ?? []);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-text-2">
            {props.position ? `Set ${props.position.index + 1} of ${props.position.total} · ` : ""}
            {props.title}
            {focusName && ` · ${focusName}`}
          </p>
          <h2 className="text-h3" data-testid="trial-prompt">
            {bassMode ? (
              bassLinePrompt(dictMode, bassUsesNotes(trial), lineStep === "bass")
            ) : dictModes.length > 0 ? (
              dictationPrompt(trial, dictMode)
            ) : quietSing && bassEcho ? (
              "Listen for the bass line."
            ) : (
              <InlineCodeText text={promptOf(trial, def)} />
            )}
          </h2>
          {homeChord && (
            <p className="mt-0.5 text-sm text-text-2" data-testid="degree-home-guide">
              Find home (1{solfegeShown ? ", do" : ""}) in the lowest note of the {homeChord} chord. Keep it
              in mind or hum it in your range. {answering && "C replays just the chords."}
            </p>
          )}
          {codeCue && !inFeedback && (
            <p className="mt-0.5 text-sm text-text-2" data-testid="code-guide">
              {codeCue.guide}
            </p>
          )}
          {reviewLevel && <p className="mt-0.5 text-sm text-text-2">{reviewLevel}</p>}
          {steps && step && !inFeedback && (
            <p className="mt-0.5 text-sm text-text-2" data-testid="step-prompt">
              {STEP_PROMPTS[step]}
            </p>
          )}
          {lineStep && !inFeedback && (
            <p className="mt-0.5 text-sm text-text-2" data-testid="step-prompt">
              {LINE_STEP_PROMPTS[lineStep]}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Chip
            title={
              props.purpose === "practice" && !props.practiceSkill
                ? "Free practice adapts the level as you go"
                : undefined
            }
          >
            Level {shownLevel} of {def.levels.length}
          </Chip>
          <span className="text-sm tabular-nums text-text-2" data-testid="trial-counter">
            Trial {Math.min(ctx.index + 1, total)} of {total}
          </span>
          <TrialDots outcomes={ctx.outcomes} total={total} index={ctx.index} />
        </div>
      </header>

      <Card
        className={clsx(
          "flex flex-col items-center justify-center gap-3 text-center",
          // Keep audio-only stimulus panels compact so tall answer widgets (staff input + shortcut hint + feedback)
          // clear the sticky footer at 1280×800 without overlap; give full height when a visual lives in the card.
          chart ||
            keyChange ||
            (sections.length > 0 && inFeedback) ||
            trial.params.showStaff === true ||
            showKey !== null ||
            (lanesShown && Boolean(lanesDrawing))
            ? "min-h-36 p-5"
            : "min-h-20 p-4",
        )}
        data-testid="stimulus-panel"
      >
        <div className="flex items-center gap-2 text-text-2" aria-live="polite">
          {(presenting || resolving || (ctx.stage !== null && !inFeedback)) && (
            <span
              aria-hidden
              className="size-2.5 animate-pulse rounded-full bg-accent reduced:animate-none"
            />
          )}
          {answering && ctx.targetFailed && canReplay ? (
            <span data-testid="stage-text">
              {singInterval
                ? "The starting note didn’t finish."
                : echo || trial.params.ui === "contour"
                  ? "The full melody didn’t play."
                  : "The sound stopped before the question."}{" "}
              No replay used. Press R to retry.
            </span>
          ) : waitingShape ? (
            <span data-testid="stage-text">Listen through the last note. Then choose the shape.</span>
          ) : waitingTarget ? (
            <span data-testid="stage-text">
              Setting the key… Wait for{" "}
              {Array.isArray(trial.params.steps) && trial.params.steps.length > 1
                ? "the melody."
                : "your note."}
            </span>
          ) : fet && snap.matches({ trial: "presenting" }) && ctx.targetPlay === "heard" ? (
            <span data-testid="stage-text">Answer now, or keep listening.</span>
          ) : inFeedback && trial.family === "fam.int.spell" ? (
            <span data-testid="stage-text">{spellingPair?.description ?? "Try again or move on."}</span>
          ) : comparingMeters ? (
            <MeterPlayback counts={comparingMeters} />
          ) : count ? (
            <CountPlayback
              review={count}
              playing={auditioning ? (ctx.audition === "answer" ? "slow" : "original") : null}
            />
          ) : (
            <span data-testid="stage-text">
              {stage ??
                (inFeedback
                  ? auditioning
                    ? auditionText
                    : "Listen back, try again, or move on."
                  : answering
                    ? quietSing
                      ? "Hear it in your head, then press Space."
                      : isTap || isSing
                        ? "Ready."
                        : "Your turn."
                    : snap.matches({ trial: "bassAlone" })
                      ? "The bass alone…"
                      : ready
                        ? readyPrompt(trial, !!tapLanes)
                        : "Getting ready…")}
            </span>
          )}
        </div>
        {trial.params.showStaff === true && <TrialStaff trial={trial} />}
        {chart && (
          <BarChart
            chart={chart}
            revealed={inFeedback}
            onPlayBar={(bar) => send({ type: "AUDITION", what: "part", part: bar })}
          />
        )}
        {sections.length > 0 && inFeedback && (
          <SectionsBar
            sections={sections}
            revealed={inFeedback}
            yours={
              inFeedback && ctx.captured.answer?.sections
                ? formLetters(ctx.captured.answer.sections).split("")
                : null
            }
            playing={ctx.audition === "part" ? ctx.auditionPart : null}
            onPlay={(i) => send({ type: "AUDITION", what: "part", part: i })}
          />
        )}
        {keyChange && !pendingEar && (
          <KeyRibbon
            change={keyChange}
            onPlayBar={(bar) => send({ type: "AUDITION", what: "part", part: bar })}
          />
        )}
        {showKey !== null && <KeyHighlight highlight={showKey} />}
        {lanesShown && lanesDrawing && <RhythmLanesView lanes={lanesDrawing} />}
        {inFeedback &&
          !count &&
          !comparingMeters &&
          (keyText(trial) || harmony || instruments.length > 0) && (
            <p className="text-sm text-text-3" data-testid="trial-details">
              {[
                keyChange?.to || (pendingEar && wave7)
                  ? null
                  : keyText(trial)
                    ? `In ${keyText(trial)}`
                    : harmony && contextKeyOf(trial)
                      ? `Heard in ${keyName(contextKeyOf(trial) as KeySpec)}`
                      : null,
                harmony ? loneChordText(trial, lenses.chords.shown) : null,
                pendingEar ? null : noteNamesText(trial, lenses.shown),
                instruments.join(", ") || null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        {levelMove && <p className="text-sm text-text-2">{levelMove}</p>}
      </Card>

      <section
        aria-label="Your answer"
        className={clsx("flex flex-col gap-3", !(steps && inFeedback) && "min-h-28")}
      >
        {steps && (
          <div className="flex flex-col gap-2">
            <StepTrack
              steps={steps}
              done={inFeedback}
              lastRight={outcome?.result.correct ?? true}
              {...(lineStaged ? { titles: LINE_STEP_TITLES } : {})}
            />
            {!inFeedback && step !== "quality" && !lineStaged && <StepsSoFar trial={trial} steps={steps} />}
            {!inFeedback && lineStep === "line" && <RootsFound trial={trial} steps={steps} />}
          </div>
        )}
        {dictModes.length > 0 && !inFeedback && lineStep !== "bass" && (
          <DictationModeSwitch
            modes={dictModes}
            mode={dictMode}
            labels={bassMode ? BASS_MODE_LABELS : undefined}
            onChange={(m) => {
              setDictMode(m);
              if (!bassMode) rememberDictationMode(m);
            }}
          />
        )}
        {/* Its Try again and Skip singing are the result row's (docs/design/retry.md §5 #19). */}
        {micRow && (
          <Callout tone="attention" title={quietNow ? "Quiet mode is on" : "The microphone is not available"}>
            {ctx.micError}
          </Callout>
        )}
        {isTap && tapLanes && (
          <LaneTapPanel
            trial={trial}
            lanes={tapLanes}
            stage={ctx.stage}
            done={inFeedback}
            result={inFeedback && outcome ? outcome.result : null}
            taps={inFeedback ? ctx.captured.taps : null}
            voices={inFeedback ? (ctx.captured.voices ?? null) : null}
          />
        )}
        {isTap && !tapLanes && (
          <TapPanel
            trial={trial}
            stage={ctx.stage}
            done={inFeedback}
            result={inFeedback && outcome ? outcome.result : null}
            taps={inFeedback ? ctx.captured.taps : null}
          />
        )}
        {quietSing && !ctx.targetFailed && (presenting || answering) && (
          <QuietSingCard trial={trial} onHeard={() => send({ type: "HEARD" })} />
        )}
        {imagining && (
          <Card className="flex flex-col items-center gap-3 p-5 text-center" data-testid="quiet-resolution">
            <p className="text-text">
              Quiet mode: hear {lean ? "the lean" : "the way home"} again in your head.
            </p>
            <p className="text-sm text-text-2">Nothing is recorded, and nothing counts against you.</p>
            <Button variant="primary" autoFocus onClick={() => send({ type: "HEARD" })}>
              I heard it <Kbd tone="inverse">Space</Kbd>
            </Button>
          </Card>
        )}
        {((isSing && !quietNow) || (resolving && !quietNow) || singingPart) && (
          <SingPanel
            trial={trial}
            targets={singTargets}
            tolCents={data.profile.singTolCents}
            compact={resolving}
            labels={
              (resolving ? leanLabels(trial, data.solfege === "syllables") : null) ??
              singLabelsOf(trial, singTargets, data.solfege)
            }
            active={ctx.stage === "sing"}
            micOpen={
              (presenting || resolving || singingPart) &&
              !ctx.micError &&
              (ctx.stage === "sing" ||
                ctx.stage === "listen" ||
                ctx.stage === "resolution" ||
                (echo && ctx.stage === "cue") ||
                ((echo || singInterval) && ctx.stage === "breath"))
            }
            guideOnly={singInterval && trial.level === 1 && !inFeedback}
            label={
              resolving
                ? lean
                  ? "Sing the note, then the note it leans to."
                  : "Sing the way home."
                : singingPart
                  ? "Sing the bass."
                  : bassEcho
                    ? "Sing back the bass."
                    : singTargets.length > 1
                      ? "Sing the line."
                      : "Sing the note."
            }
            blind={
              singingPart || hideBassPitches || readFromStaff || singByEar
                ? [data.profile.comfLow - 3, data.profile.comfHigh + 3]
                : undefined
            }
          />
        )}
        {sungPart && !inFeedback && !singingPart && (
          <p className="text-sm text-text-2" data-testid="sung-part-line">
            {sungPart.skipped
              ? "Singing skipped. Pick the bass notes on the pad."
              : sungPart.degrees.some((d) => d !== null)
                ? `You sang ${sungPart.degrees.map((d) => (d === null ? "–" : d.replace(/^b/, "♭").replace(/^#/, "♯"))).join(" ")}. Check them on the pad, then press Enter.`
                : "No steady note reached the mic. Pick the bass notes on the pad."}
          </p>
        )}
        {step === "quality" && spec?.ui === "quality-pad" && !inFeedback && (
          <AnswerEnvProvider value={{ hostVerdictId: verdictId }}>
            <QualityRow
              spec={spec}
              count={qualityCount}
              value={(Array.isArray(value) ? value : []) as (ChordQuality | undefined)[]}
              onChange={(v) => setValue(v as unknown as AnswerValue)}
              onSubmit={() => submit()}
              disabled={!(answering || presenting)}
              marks={stepMarks}
              captions={qualityCaptions(trial)}
              idBase={`drill-${ctx.index}-quality`}
              autoFocus
            />
          </AnswerEnvProvider>
        )}
        {spec &&
          !resolving &&
          !singingPart &&
          step !== "quality" &&
          // A staged trial, once answered, is read in the strip below (bar by bar, yours where it differs).
          !(steps && inFeedback) &&
          (Widget ? (
            <AnswerEnvProvider
              value={{
                hostVerdictId: verdictId,
                nameKey: showKey !== null,
                textParts: (trial.expected as Answer).text?.length ?? 1,
                lenses: {
                  degrees: lenses.shown.degrees,
                  solfege: lenses.shown.solfege,
                  noteNames: lenses.shown.noteNames,
                  chordSymbols: hideRnChordSymbols(trial, spec.ui, inFeedback)
                    ? false
                    : lenses.chords.shown.chordSymbols,
                  romanNumerals: lenses.chords.shown.romanNumerals,
                },
                ...(spec.ui === "grid"
                  ? { grid: { bpm: trial.cps * 60 * meterOf(trial).unitsPerBar, meter: meterOf(trial) } }
                  : {}),
                ...(staffTrial
                  ? {
                      staff: {
                        meter: meterOf(answerTrial),
                        sound: "piano",
                        // A drum rhythm is written on one pitch: letters and clicks place it, pitch keys are off.
                        ...(pitchedTrial(answerTrial) ? {} : { rhythmOnly: RHYTHM_PITCH }),
                      },
                    }
                  : {}),
                // Form by ear: a section block plays that section (P, or a click); a replay of part of it.
                ...(formMode && sections.length > 0 && !inFeedback
                  ? {
                      slots: {
                        play: (i: number) => {
                          const plan = sectionPlan(trial, i);
                          if (!plan) return;
                          player.play(`section${i}`, plan, () => send({ type: "LISTENED" }));
                        },
                      },
                    }
                  : {}),
                ...(() => {
                  const hKey = widgetHarmonyKey(trial, spec.ui);
                  return hKey
                    ? {
                        harmony: {
                          key: hKey,
                          bpm: Number(trial.params.bpm ?? 90),
                          // c8: in the numerals step, the numerals that fit the bass the learner found are lit
                          // (in minor too: ♭3 ♭6 ♭7 are degrees like any other).
                          ...(step === "rn" && steps
                            ? (() => {
                                const found = foundBassOf(steps.results.bass, stagedKeyOf(trial)?.bass ?? []);
                                return found ? { bassDegrees: found } : {};
                              })()
                            : {}),
                        },
                      }
                    : {};
                })(),
                ...(autoSubmit ? { autoSubmit: true } : {}),
              }}
            >
              <Widget
                spec={spec as never}
                value={value as never}
                onChange={(v) => change(v as AnswerValue)}
                onSubmit={() => submit()}
                disabled={inFeedback || singingPart || waitingShape}
                feedback={feedback}
                autoFocus={!inFeedback}
                label={answerWidgetLabel(spec)}
                solfege={solfegeShown ? "syllables" : "numbers"}
                {...(spec.ui === "choice" && spec.options.some((o) => o.audio)
                  ? {
                      audition: auditionCode,
                      auditionDisabled: sessionPaused || !(answering || snap.matches({ feedback: "idle" })),
                    }
                  : spec.ui === "grid" && answering
                    ? {
                        audition: (_code, _bars, onDone) => {
                          player.play(
                            "grid",
                            gridTakePlan(
                              trial,
                              (value as boolean[][] | null)?.[0] ?? [],
                              spec.stepsPerBar,
                              spec.bars,
                            ),
                            undefined,
                            onDone,
                          );
                          return () => player.stop();
                        },
                      }
                    : {})}
                idBase={`drill-${ctx.index}`}
              />
            </AnswerEnvProvider>
          ) : (
            <Callout tone="info" title="This answer type is not available yet">
              Choose Show me to hear the answer and move on.
            </Callout>
          ))}
      </section>

      {written.error && (
        <p className="text-sm text-text-2" role="status">
          {written.error}
        </p>
      )}
      {dictation && (answering || presenting) && (
        <DictationTools
          trial={answerTrial}
          mine={mine}
          player={player}
          presenting={presenting}
          onSourceHeard={() => send({ type: "LISTENED" })}
        />
      )}

      {/* One live region for the whole trial, filled by its verdict (docs/design/retry.md §2.3): a region added
          together with its content is not announced, so the verdict would go unheard before the focus reaches
          Next trial. It reads out what the feedback says, before the row in reading order. */}
      <div
        ref={verdictRef}
        role="status"
        id={verdictId}
        data-testid="trial-live"
        className={outcome || stepCorrection ? "pb-2" : "sr-only"}
      >
        {stepCorrection && (
          <p className="text-sm text-text-2" data-testid="step-retry">
            {stepCorrection}
          </p>
        )}
        {outcome && (
          <FeedbackLine
            outcome={outcome}
            countWhere={count?.where}
            code={ctx.captured.answer?.text?.[0]}
            text={
              lineTrial && bassLineCodeOf(trial)
                ? `${bassLineCodeOf(trial)}, degrees ${expectedText(null, expected) ?? ""}`
                : (clickCellText(trial) ??
                  rhythmGridText(trial, expected) ??
                  expectedText(spec, expected, data.solfege === "syllables", def.generator))
            }
            def={def}
            trial={answerTrial}
            resolving={resolving || imagining}
            lean={lean}
            quiet={quietNow}
            resolutionDone={snap.matches({ resolution: "done" })}
            solfege={data.solfege === "syllables"}
            micError={ctx.micError}
            onQuietToday={() => void voice.setQuiet(true, "today")}
            heardInHead={(ctx.practice ? quietNow : ctx.records[ctx.index]?.modality === "quiet") && isSing}
            practice={ctx.practice !== null}
          />
        )}
      </div>
      {interval &&
        outcome &&
        !outcome.result.skipped &&
        (outcome.result.correct || trial.category !== "i8" || outcome.revealed) && (
          <p data-testid="interval-description" className="text-sm text-text-2">
            {interval.description}
          </p>
        )}
      {outcome && !outcome.result.skipped && isSing && !quietSing && inFeedback && <RecheckHint />}
      {fet &&
        outcome &&
        !outcome.result.skipped &&
        inFeedback &&
        (lean || wayHomeText(trial, data.solfege === "syllables")) && (
          <p className="text-sm text-text-2" data-testid="way-home">
            {lean
              ? `${leanText(trial, data.solfege === "syllables")}.`
              : `The way home: ${wayHomeText(trial, data.solfege === "syllables")}`}
          </p>
        )}
      {comparingMeters ? (
        <p className="text-sm text-text-2">
          Tap on the kick and each rim click. The hi-hat keeps the same tick. The last kick returns to one.
        </p>
      ) : (
        outcome &&
        !outcome.result.skipped &&
        inFeedback &&
        !pendingEar && (
          <FactLine
            trial={trial}
            shown={{
              chordSymbols: lenses.chords.shown.chordSymbols,
              romanNumerals: lenses.chords.shown.romanNumerals,
              noteNames: lenses.shown.noteNames,
              syllables: lenses.shown.solfege,
            }}
          />
        )
      )}
      {follow && <FollowUpCard follow={follow} reply={reply} onPick={(pick) => setReply({ pick })} />}
      {chordLabels.length > 0 && (
        <ChordStrip
          labels={chordLabels}
          title="The answer in context"
          {...(steps ? { yours: yoursOf(trial, ctx.captured.answer) } : {})}
        />
      )}

      <footer
        className={clsx(
          "border-t border-border pt-3",
          // d23: the primary action stays in view however tall the feedback above it grows (a long answer in
          // context, a second question, a key ribbon): the footer holds the bottom of the window.
          "sticky bottom-0 z-10 -mx-2 bg-bg px-2 pb-3",
        )}
        data-testid="trial-footer"
        ref={footer}
      >
        {/* The result row (docs/design/retry.md §2): auditions and lenses at the left; Check before an answer;
            after any result Try again (⌥R, a practice take of this trial) then the primary, which has the focus so
            Enter moves on. Nothing moves on by itself. */}
        <ResultActions
          resultKey={micRow ? `mic:${ctx.index}:${ctx.replays}` : resultKey}
          onRetry={
            micRow
              ? quietNow
                ? null
                : () => send({ type: sungPartOffered ? "SING_PART" : "REPLAY" })
              : resultKey !== null
                ? () => send({ type: "RETRY" })
                : null
          }
          // A tapped take ends on the learner's keys: a late Space must never land on Next trial, so the focus
          // stays in the runner (Enter still moves on, ⌥R tries again). An auto-submitted wrong answer also holds
          // auto-focus for AUTO_WRONG_GUARD_MS so a habitual pick -> Enter cannot skip the reveal.
          focusOnResult={!isTap && !autoWrong}
          retryFocus={() =>
            region.current && !region.current.contains(document.activeElement) ? region.current : null
          }
          onContinue={
            inFeedback ? () => send({ type: "NEXT" }) : micRow ? () => send({ type: "SKIP_SUNG" }) : null
          }
          continueDisabled={resolving || imagining}
          continueLabel={micRow ? "Skip singing" : continueLabel}
          continueTestId="next-trial"
          // The focused Next trial / Try again also describe the verdict, for a reader that drops the live region.
          describedBy={outcome ? verdictId : undefined}
          continueKeys={micRow ? "Shift+S" : "Enter"}
          line={micRow ? null : drillLine(rowState)}
          action={
            (answering || (presenting && steps !== null)) &&
            spec &&
            !autoSubmit && (
              <Button
                variant="primary"
                disabled={waitingTarget || value === null || !complete(value)}
                onClick={() => submit()}
                data-testid="check-answer"
              >
                {innerStep && lineStep
                  ? "Check the roots"
                  : innerStep && step
                    ? `Check the ${step === "bass" ? "bass" : "qualities"}`
                    : "Check"}{" "}
                {spec.ui === "code" ? null : <Kbd tone="inverse">Enter</Kbd>}
              </Button>
            )
          }
        >
          {ready && (
            <Button
              variant="primary"
              ref={startButton}
              onClick={() => send({ type: "START" })}
              data-testid="drill-start"
            >
              Start <Kbd tone="inverse">Enter</Kbd>
            </Button>
          )}
          {canReplay && (
            <Button
              data-drill-audition=""
              onClick={() =>
                inFeedback ? send({ type: "AUDITION", what: "again" }) : send({ type: "REPLAY" })
              }
              {...(contextAgain ? { "data-testid": "hear-in-context" } : {})}
            >
              {answering && ctx.targetFailed
                ? "Retry sound"
                : contextAgain
                  ? "Hear it in context"
                  : isTap || isSing
                    ? inFeedback
                      ? replayLabel
                      : "Once more"
                    : "Hear it again"}{" "}
              <Kbd>R</Kbd>
            </Button>
          )}
          {hasCue && (answering || snap.matches({ feedback: "idle" })) && (
            <Button
              data-drill-audition=""
              onClick={() => (inFeedback ? send({ type: "AUDITION", what: "cue" }) : send({ type: "CUE" }))}
            >
              {cueLabel} <Kbd>C</Kbd>
            </Button>
          )}
          {snap.matches("feedback") && (audibleAnswer || pairAvailable) && (
            <Button onClick={playAnswer}>
              {listenLabel} <Kbd>A</Kbd>
            </Button>
          )}
          {snap.matches("feedback") && compare && (
            <Button onClick={() => send({ type: "AUDITION", what: "compare" })}>
              {codeCue
                ? "Your choice, then the target"
                : spec?.ui === "grid"
                  ? "Compare my hits with the answer"
                  : "Compare"}{" "}
              <Kbd>P</Kbd>
            </Button>
          )}
          {snap.matches("feedback") && harmony && (
            <>
              {/* A lone seventh chord's bass is its root: the 3rd and 7th are what there is to hear alone. */}
              {trial.family !== "fam.chd.quality-7th" && (
                <Button onClick={() => send({ type: "AUDITION", what: "bass" })} data-testid="hear-bass">
                  Bass alone <Kbd>B</Kbd>
                </Button>
              )}
              <Button onClick={() => send({ type: "AUDITION", what: "arpeggio" })} data-testid="hear-broken">
                Broken chords <Kbd>G</Kbd>
              </Button>
              <Button onClick={() => send({ type: "AUDITION", what: "context" })} data-testid="hear-context">
                In its key <Kbd>K</Kbd>
              </Button>
            </>
          )}
          {snap.matches("feedback") && aloneOk && (
            <Button onClick={() => send({ type: "AUDITION", what: "alone" })} data-testid="hear-alone">
              {aloneLabel} <Kbd>L</Kbd>
            </Button>
          )}
          {snap.matches("feedback") && near && (
            <Button onClick={() => send({ type: "AUDITION", what: "near" })} data-testid="hear-near">
              {near.label} <Kbd>N</Kbd>
            </Button>
          )}
          {snap.matches("feedback") && otherLabel && (
            <Button onClick={() => send({ type: "AUDITION", what: "other" })} data-testid="hear-other">
              {otherLabel} <Kbd>O</Kbd>
            </Button>
          )}
          {snap.matches("feedback") && scaleOk && (
            <Button onClick={() => send({ type: "AUDITION", what: "scale" })} data-testid="hear-scale">
              The scale <Kbd>M</Kbd>
            </Button>
          )}
          {bassAloneNow && (
            <Button
              data-drill-audition=""
              onClick={() => send({ type: "BASS_ALONE" })}
              data-testid="hear-bass-now"
            >
              Bass alone <Kbd>B</Kbd>
            </Button>
          )}
          {answering && sungPartOffered && !micRow && (
            <Button onClick={() => send({ type: "SING_PART" })} data-testid="sing-part">
              Sing the bass <Kbd>V</Kbd>
            </Button>
          )}
          {(answering || presenting) && innerStep && (step || lineStep) && (
            <Button variant="ghost" onClick={() => send({ type: "STEP_REVEAL" })} data-testid="show-step">
              Show the {lineStep ? "roots" : step === "bass" ? "bass" : "qualities"}
            </Button>
          )}
          {answering && spec && !innerStep && (
            <Button variant="ghost" onClick={() => send({ type: "REVEAL" })}>
              Show me
            </Button>
          )}
          {((isSing && !quietSing && !micRow && (ready || presenting || answering)) ||
            resolving ||
            imagining ||
            singingPart) && (
            <Button variant="ghost" onClick={() => send({ type: "SKIP_SUNG" })}>
              Skip singing <Kbd>⇧S</Kbd>
            </Button>
          )}
          {(answering || presenting) &&
            replayLimit >= 0 &&
            !isTap &&
            !isSing &&
            (staged.stimulus || dictation || bassAloneNow) && (
              <span
                data-testid="replay-budget"
                aria-live="polite"
                className="text-sm text-text-2 tabular-nums"
              >
                {ctx.replays < replayLimit
                  ? `Replays ${ctx.replays} of ${replayLimit}`
                  : ctx.replays === replayLimit
                    ? "Your next replay counts as help."
                    : "Extra replays count as help."}
                {bassAloneNow && ctx.replays < replayLimit && " Bass alone uses one."}
              </span>
            )}
          {/* Wave 7: the jazz families' sentences name chords, so their chord lenses switch here too. */}
          {!unlabelled && (
            <LensSwitches
              lenses={lenses}
              chords={harmony || trial.family.startsWith("fam.jzz.")}
              hideNoteNames={!inFeedback || pendingEar}
            />
          )}
          {unlabelled && trackLensIds.length > 0 && (
            <LensSwitches lenses={lenses} notes={false} track={trackLensIds} />
          )}
        </ResultActions>
      </footer>
    </div>
  );
}

function TrialDots({
  outcomes,
  total,
  index,
}: {
  outcomes: readonly TrialOutcome[];
  total: number;
  index: number;
}) {
  return (
    <ol className="flex items-center gap-1" aria-label="Trials">
      {Array.from({ length: total }, (_, i) => {
        const o = outcomes[i];
        const state = !o
          ? i === index
            ? "current"
            : "todo"
          : o.result.skipped
            ? "skipped"
            : o.result.correct
              ? "right"
              : "missed";
        return (
          <li key={i} aria-current={i === index ? "step" : undefined}>
            <span className="sr-only">
              Trial {i + 1}:{" "}
              {state === "right"
                ? "right"
                : state === "missed"
                  ? "not this time"
                  : state === "skipped"
                    ? "skipped"
                    : state === "current"
                      ? "current"
                      : "to do"}
            </span>
            <span
              aria-hidden
              className={clsx(
                "block size-2.5 rounded-full",
                state === "right" && "bg-accent",
                state === "missed" && "border-2 border-accent-2",
                state === "skipped" && "border border-dashed border-text-3",
                state === "current" && "ring-2 ring-accent ring-offset-1 ring-offset-bg",
                (state === "todo" || state === "current") && "bg-border",
              )}
            />
          </li>
        );
      })}
    </ol>
  );
}

function FeedbackLine({
  outcome,
  countWhere,
  code,
  text,
  def,
  trial,
  resolving,
  lean,
  quiet,
  resolutionDone,
  solfege,
  micError,
  onQuietToday,
  heardInHead = false,
  practice = false,
}: {
  outcome: TrialOutcome;
  countWhere: string | undefined;
  code: string | undefined;
  /** The sung part is a chromatic degree's lean to the note beside it, not the walk home. */
  lean: boolean;
  text: string | null;
  def: FamilyDef;
  trial: Trial;
  resolving: boolean;
  quiet: boolean;
  resolutionDone: boolean;
  solfege: boolean;
  micError: string | null;
  onQuietToday(): void;
  /** Wave 7: a sung trial heard in the head in Quiet mode (its record says `quiet`). */
  heardInHead?: boolean;
  /** The verdict of a practice take ("Try again"), not of the first answer (docs/design/retry.md §3.3). */
  practice?: boolean;
}) {
  const r = outcome.result;
  let line: string;
  const mode = trial.params.mode;
  const miniWrite = trial.family === "fam.code.mini" && mode === "code";
  const example = miniWrite ? text : trial.params.answerCode;
  const spelling = r.skipped
    ? null
    : intervalSpelling(trial, outcome.revealed ? undefined : r.confusion?.[1]);
  // When the mic advice shows under the feedback (RecheckHint), it says why and what to do: the line only reports.
  const micAdvice = useRecheck();
  if (r.skipped && heardInHead)
    line =
      "Heard in your head. Nothing is recorded for it, and nothing counts against you. Hear the line to check yours.";
  else if (r.skipped) line = "Skipped. No penalty, and nothing counted.";
  else if (countWhere) {
    const placement = `The clap lands on ${countWhere} in bar 2.`;
    line = outcome.revealed
      ? `${placement} Hear it, then move on.`
      : `${r.correct ? "That's it." : "Not quite."} ${placement}`;
  } else if (miniWrite) {
    if (outcome.revealed) line = "Here’s one way to write the pattern.";
    else if (r.correct) line = "Your drum sounds and timing match.";
    else if (r.diagnostics.some((d) => d.where?.bar)) line = "Check the first difference.";
    else line = "Check the drum names, spaces and brackets, then play your pattern.";
  } else if (outcome.revealed && spelling) line = "Here’s how to work it out.";
  else if (outcome.revealed) line = text ? `It was ${text}. Hear it, then move on.` : "Here is the answer.";
  else if (mode === "tap") line = tapFeedback(r, trial);
  else if (mode === "sing") line = r.correct ? "In tune." : sungRetryText(outcome.sung, Boolean(micAdvice));
  else if (r.correct) line = text ? `That's it: ${text}.` : "That's it.";
  else line = text ? `It was ${text}.` : "Not this time.";
  const tip = r.confusion ? def.confusionTips?.[r.confusion.join("|")] : undefined;
  const difference = codeDifference(trial, r.confusion?.[1]);
  const cue =
    !outcome.revealed && !r.correct && !r.skipped
      ? difference
        ? `${difference.tip} Press P to hear both versions of bar ${difference.bar}.`
        : trial.family === "fam.pit.steps"
          ? STEP_HINT
          : ((r.confusion && gridDifference(def.generator, r.confusion.join("|"))?.feedback) ??
            sequenceCue(trial, r, solfege, code))
      : null;
  return (
    <div
      data-testid="trial-feedback"
      data-correct={r.correct ? "true" : "false"}
      data-practice={practice ? "true" : undefined}
      className={clsx(
        "rounded-control border px-4 py-3",
        r.correct ? "border-accent/40 bg-lane-in" : "border-border bg-surface-2",
      )}
    >
      <p className="font-medium [overflow-wrap:anywhere] [&_span]:whitespace-normal">
        <InlineCodeText text={line} />
      </p>
      {miniWrite && outcome.revealed && typeof example === "string" ? (
        <pre className="mt-1 whitespace-pre-wrap break-words text-xs">{example}</pre>
      ) : (
        (outcome.revealed || (!r.skipped && !r.correct)) &&
        typeof example === "string" && (
          <details className="mt-1 text-sm">
            <summary className="cursor-pointer">See one way to write it</summary>
            <pre className="mt-1 whitespace-pre-wrap break-words text-xs">{example}</pre>
          </details>
        )
      )}
      {spelling && <p className="mt-1 text-sm text-text-2">{spelling}</p>}
      {cue && <p className="mt-1 text-sm text-text-2">{cue}</p>}
      {tip && <p className="mt-1 text-sm text-text-2">{tip}</p>}
      {(resolving || resolutionDone) && (
        <p className="mt-1 text-sm text-text-2">
          {resolving
            ? quiet
              ? `Listen to ${lean ? "the lean" : "the way home"}. It does not change this answer.`
              : `Now sing ${lean ? "the lean: the note, then the note it leans to" : "the way home"}. It does not change this answer.`
            : outcome.sungResolution?.skipped && micError && !quiet
              ? `${micError.split(". ")[0]?.replace(/\.$/, "")}, so the way home was not sung. No penalty.`
              : outcome.sungResolution?.skipped
                ? "Singing skipped. No penalty."
                : outcome.sungResolution?.quiet
                  ? lean
                    ? "Heard the lean, in your head."
                    : "Heard home, in your head."
                  : outcome.sungResolution
                    ? resolutionText(outcome.sungResolution, lean)
                    : "Resolution heard."}
        </p>
      )}
      {resolutionDone && outcome.sungResolution?.skipped && micError && !quiet && (
        <div className="mt-2">
          <Button size="sm" onClick={onQuietToday} data-testid="quiet-today">
            Quiet mode for today
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Wave 6: what the thing was, in one sentence under the feedback (the two notes that make a seventh chord's
 * quality, the chord from outside the key and where it leans, the one note that makes a mode, where home moved,
 * where the push sits, how a compound bar counts). Null for a trial that has no such fact.
 */
function factOf(
  trial: Trial,
  shown: { chordSymbols: boolean; romanNumerals: boolean; noteNames: boolean; syllables: boolean },
): string | null {
  // Wave 7: the ii–V and its key, the guide-tone line, the colour note, the substitute, the clave, the groups, the
  // pulses, how hard it swings, the sound change, who plays which role.
  const w7 = stageGFact(trial, shown);
  if (w7) return w7;
  const key = keyOfTrial(trial);
  const referenced = referenceQualityLine(trial, shown.noteNames);
  if (referenced) return referenced;
  const seventh = trial.family === "fam.chd.quality-7th" ? seventhFactsOf(trial) : null;
  if (seventh) return seventhLine(seventh, shown);
  const outside = outsideChordOf(trial);
  if (outside && key) return outsideLine(outside, key, shown);
  const change = keyChangeOf(trial);
  if (change) return keyChangeLine(change);
  if (trial.family === "fam.key.mode") return modeLine(trial);
  return modalStudy(trial)?.fact ?? pushLine(trial) ?? meterLine(trial);
}

function FactLine(props: {
  trial: Trial;
  shown: { chordSymbols: boolean; romanNumerals: boolean; noteNames: boolean; syllables: boolean };
}) {
  const fact = factOf(props.trial, props.shown);
  if (!fact) return null;
  return (
    <p className="text-sm text-text-2" data-testid="trial-fact">
      {fact}
    </p>
  );
}

/** The note names of the asked notes, when the note-name lens is shown ("F♯4"). */
function noteNamesText(trial: Trial, shown: { noteNames: boolean }): string | null {
  if (!shown.noteNames) return null;
  const key = keyOfTrial(trial) as KeySpec | undefined;
  const midis = targetMidisOf(trial).slice(0, 8);
  if (!key || midis.length === 0) return null;
  return midis.map((m) => labelPitch(m, key).display).join(" ");
}

/** Ribbon labels of sung targets: the degree, with its syllable once syllables are the singing labels (§8.3). */
function singLabelsOf(
  trial: Trial,
  targets: readonly { midi: number }[],
  labels: "numbers" | "syllables",
): string[] | undefined {
  const key = keyOfTrial(trial) as KeySpec | undefined;
  if (!key) return undefined;
  return targets.map((t) => {
    const l = labelPitch(t.midi, key);
    return labels === "syllables" ? `${l.degreeDisplay} · ${l.syllable}` : l.degreeDisplay;
  });
}

/** "B♭ major", "G Mixolydian". */
function keyName(k: KeySpec): string {
  return keyDisplay(k);
}

/** A lone chord's name and its numeral in the key it was heard in, as the chord lenses allow ("Bm · vi"). */
function loneChordText(
  trial: Trial,
  shown: { chordSymbols: boolean; romanNumerals: boolean },
): string | null {
  const slots = chordSlotsOf(trial);
  const key = contextKeyOf(trial);
  if (slots.length !== 1 || !key) return null;
  const parts = [
    shown.chordSymbols ? slotSymbol(slots, 0, key) : null,
    shown.romanNumerals ? slotRn(slots, 0, key) : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

const DICTATION_MODE_KEY = "oak.drills.dictation-mode";

/** A bass trial's answer modes: the roots on the pad, or the line as code or on the bass staff. */
const BASS_MODE_LABELS: Readonly<Record<DictationMode, string>> = {
  degrees: "Degrees",
  code: "Line as code",
  staff: "Line on the staff",
};

/** A bass-line dictation's steps. */
const LINE_STEP_TITLES: Readonly<Record<string, string>> = { bass: "Roots", line: "Line" };

/** The roots settled in step 1 of a bass-line dictation, shown while the line is written. */
function RootsFound({ trial, steps }: { trial: Trial; steps: StepsState }) {
  const r = steps.results.bass;
  const roots: string[] = r?.revealed ? rootsOf(trial) : (r?.answer?.degrees ?? rootsOf(trial));
  return (
    <p className="text-sm text-text-2" data-testid="roots-found">
      Roots: {roots.map((d) => String(d).replace(/^b/, "♭").replace(/^#/, "♯")).join(" · ")}. Now the line:
      the root on beat 1, then what moves it on.
    </p>
  );
}

/** Stage E families with their own after-answer listening (Wave 5). */
const STAGE_E_LISTEN = new Set([
  "fam.rhy.swing",
  "fam.rhy.groove-lock",
  "fam.key.mode",
  // Wave 6: the push and the hats' division are heard alone and in the groove.
  "fam.rhy.syncopation",
  "fam.rhy.subdivision",
]);
const isBarChartFamily = (generator: string): boolean => generator === "form-blues";

/** The learner's last dictation mode (a per-viewer convenience; storage may be unavailable). */
function preferredDictationMode(modes: readonly DictationMode[]): DictationMode {
  let saved: string | null = null;
  try {
    saved = typeof localStorage === "undefined" ? null : localStorage.getItem(DICTATION_MODE_KEY);
  } catch {
    saved = null;
  }
  return modes.includes(saved as DictationMode) ? (saved as DictationMode) : (modes[0] ?? "code");
}
function rememberDictationMode(mode: DictationMode): void {
  try {
    localStorage.setItem(DICTATION_MODE_KEY, mode);
  } catch {
    // Not remembered: the next trial starts on its own mode.
  }
}

/** Degrees, code or the staff: how a written dictation is answered (from level 4). */
function DictationModeSwitch({
  modes,
  mode,
  labels,
  onChange,
}: {
  modes: readonly DictationMode[];
  mode: DictationMode;
  labels?: Readonly<Record<DictationMode, string>> | undefined;
  onChange(m: DictationMode): void;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a labelled group of toggle buttons
    <div
      role="group"
      aria-label="Write it as"
      className="flex flex-wrap items-center gap-1.5"
      data-testid="dictation-mode"
    >
      <span aria-hidden className="text-sm text-text-2">
        Write it as
      </span>
      {modes.map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={m === mode}
          onClick={() => onChange(m)}
          data-mode={m}
          className={clsx(
            "h-7 rounded-control border px-2.5 text-sm font-medium transition-colors duration-150",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            m === mode
              ? "border-accent bg-lane-in text-text"
              : "border-border bg-surface text-text-2 hover:text-text",
          )}
        >
          {(labels ?? DICTATION_MODE_LABELS)[m]}
        </button>
      ))}
    </div>
  );
}

/** "Chord 1 · bass 1": the quality step builds on the bass that is settled. */
function qualityCaptions(trial: Trial): string[] {
  const bass = stagedKeyOf(trial)?.bass ?? [];
  return bass.map((d, i) => `Chord ${i + 1} · bass ${d.replace(/^b/, "♭").replace(/^#/, "♯")}`);
}

/** The learner's numerals where they differ from the chords (by degree, quality and inversion), for the strip. */
function yoursOf(trial: Trial, answer: Answer | null): (string | null)[] {
  const got = answer?.rn ?? [];
  const marks = gradeStep(trial, "rn", { rn: got }).marks;
  return marks.map((ok, i) => (ok ? null : got[i] ? rnDisplay(got[i] as string) : "—"));
}
