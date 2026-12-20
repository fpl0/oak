// The checkpoint player (contracts §7.6, ux §3.9): the New block of a checkpoint day. No hints and no tutor
// until the result; 12–18 items composed by the server (family trials, authored items, the Make), answered one
// at a time and graded in the browser (family items by the drill engine, authored items and the Make by the
// grader); the result shows per-skill bars with the pass lines, the practice plan on "Not yet", and "Continue
// anyway" when the rules offer it. Copy never shames: "debt" reads "worth another look".

import { decks } from "@content/families.ts";
import {
  type AttemptResponse,
  type BandRef,
  type CheckpointAttemptStart,
  type CheckpointDef,
  type CheckpointOutcome,
  type CheckpointStatus,
  checkpointFromRouteParam,
  type Exercise,
  type FlavourId,
  type GradeResult,
  type KeySpec,
  type LearnerProfile,
  type LessonDef,
  type MeterId,
  type SessionId,
  type SingEx,
  type StepDef,
  type SyllabusDef,
  type Trial,
  toLearnerProfile,
  type UnlockableId,
} from "@oak/api";
import { createRegistry, FAMILIES, gradeTrial } from "@oak/drills";
import { METERS } from "@oak/theory";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { courseGraph } from "../../../../content/index.ts";
import { unlockedAt } from "../../../../content/lib/course.ts";
import { readCodeAnswer } from "../../drills/code-answer.ts";
import type { MineNote } from "../../drills/plans.ts";
import { expectedStaffValue } from "../../drills/staff.ts";
import { callApi } from "../../lib/api.ts";
import { isDesktopApp } from "../../lib/app-update.ts";
import { useContent } from "../../lib/content.ts";
import { lessonTitles } from "../../lib/content-model.ts";
import { formatDate } from "../../lib/format.ts";
import { analyzeCode } from "../../lib/grader-client.ts";
import { usePageTitle } from "../../lib/nav.ts";
import { stopAllAudio } from "../../lib/oak.ts";
import { initialPanelsOf } from "../../lib/panels.ts";
import { useCourseProgress, useProfile, useUnlocks, useVoiceState } from "../../lib/queries.ts";
import { currentSessionId, reportBlockDone, useSession } from "../../session/store.ts";
import { analysisForSave } from "../../studio/piece-read.ts";
import { clearSubject, setSubject, useTutorContext, useTutorName } from "../../tutor/context.ts";
import { prepareQuestion } from "../../tutor/drafts.ts";
import { useHotkeys } from "../../ui/keys/KeymapProvider.tsx";
import { Button, buttonClass } from "../../ui/kit/Button.tsx";
import { Card, Chip, EmptyState, Kbd, Page } from "../../ui/kit/basics.tsx";
import { Callout } from "../../ui/kit/Controls.tsx";
import { Meter } from "../../ui/kit/Meters.tsx";
import { ErrorState, LoadingState } from "../../ui/kit/QueryState.tsx";
import { useFocusHeader, useFocusHeaderContent } from "../../ui/shell/focus-header.ts";
import { ServicesGate } from "../../workbench/ServicesGate.tsx";
import "../../workbench/workbench.css";
import { promptOf } from "../../drills/copy.ts";
import { unitPhrase } from "../../drills/model.ts";
import { retryLine } from "../../lib/retry.ts";
import { lessonWidgetFor } from "../answers.tsx";
import { bandMutesOf, bandSetupOf, checkpointMakeBand } from "../band.ts";
import { checkReasonId } from "../check.tsx";
import { useCheckpointDef, useLessonContent } from "../content.ts";
import { checkpointEditorHeader } from "../EditRegions.tsx";
import { renderer as feedbackRenderer } from "../feedback.ts";
import { type StepHost, StepHostContext } from "../frame.tsx";
import {
  familyAnswerKind,
  familyTrial,
  type GradeEnv,
  gradedLint,
  gradeStep,
  NEUTRAL_PROFILE,
} from "../grading.ts";
import { isCodeInput, STIMULUS_PLAY_EVENT } from "../inputs.tsx";
import { partsOf, viewsOf } from "../model.ts";
import { MakeRenderer, rendererFor } from "../renderers.tsx";
import { answerFocus, ResultRow } from "../result-row.tsx";
import { CheckReasonSlot } from "../StepFooter.tsx";
import { browserGrader, catalogText, lessonServices } from "../services.ts";
import { tapClock } from "../tap-plan.ts";
import { answerMissing, registryHas, stepScopePanel } from "../wave5.ts";
import { stepMusicLenses } from "../wave6.ts";
import { trackCheckpointIntro, trackCheckpointOf, trackCheckpointResult } from "../wave7.ts";
import { AnswerReview } from "./AnswerReview.tsx";
import { type ReviewRow, reviewRows, tapReview } from "./debrief.ts";
import {
  authoredTitle,
  CP_BPM,
  CP_KEY,
  checkpointPercent,
  clearRecords,
  familyAnswerSpec,
  familyResponse,
  handInItems,
  hasSavedRecords,
  type ItemRecord,
  isSungTrial,
  itemKey,
  itemState,
  loadCodeDrafts,
  loadRecords,
  openedText,
  progressLine,
  quietNote,
  recordItem,
  resultCopy,
  retakeAdvice,
  reviewTitle,
  savedMake,
  saveRecords,
  scoreLocal,
  skillLine,
  statusWord,
  sungItemScore,
  sungPrompt,
  sungTrace,
  tracksOpenedCopy,
  trialTapLanes,
} from "./model.ts";
import { PracticePlacements } from "./PracticePlacements.tsx";
import { RecoveryPlan } from "./RecoveryPlan.tsx";
import { nextStep } from "./recovery.ts";

function scrollMainTop() {
  document.querySelector("main")?.scrollTo(0, 0);
}

// Only take focus on entry. Re-renders on the review screen must not steal focus back.
function focusReviewHeading(el: HTMLHeadingElement | null) {
  el?.focus({ preventScroll: true });
}

export function CheckpointPlayer({ unitId }: { unitId: string }) {
  const cpId = checkpointFromRouteParam(unitId);
  const content = useContent();
  const progress = useCourseProgress();
  const profile = useProfile();
  const unlocks = useUnlocks();
  // Quiet mode is server state (wave3.md §5.3): sung items are set aside, never counted (contracts §7.6, §8.5).
  const voice = useVoiceState();
  const quiet = voice.data?.quiet ?? profile.data?.quiet ?? false;
  const meta = content.data?.checkpoints.find((c) => c.id === cpId);
  // The checkpoint's Make plays the Band content names for it, else its unit's last Band.
  const covered = meta?.covers.at(-1) ?? null;
  const def = useCheckpointDef(cpId, covered);
  const lastLesson = content.data?.syllabus?.units.find((u) => u.id === covered)?.lessons.at(-1)?.id ?? "";
  const lastDef = useLessonContent(lastLesson);
  const makeBand = cpId ? checkpointMakeBand(cpId, lastDef.data?.def ?? null) : null;
  const title = meta ? `Checkpoint · ${meta.title}` : `Checkpoint ${unitId}`;
  usePageTitle(title);
  const [attempt, setAttempt] = useState<CheckpointAttemptStart | null>(null);
  const [outcome, setOutcome] = useState<CheckpointOutcome | null>(null);
  const [answerRows, setAnswerRows] = useState<ReviewRow[]>([]);
  const [resultSketch, setResultSketch] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<unknown>(null);
  const status = progress.data?.checkpoints.find((c) => c.cpId === cpId) ?? null;
  useFocusHeaderContent(title);

  // The tutor is closed only while a checkpoint attempt is actively in progress (contracts §10.2).
  // On the landing screen, already-passed review, or after hand-in, the tutor stays open.
  useEffect(() => {
    if (!cpId) return;
    const name = (id: string) => content.data?.skills.nodes.find((n) => n.id === id)?.name ?? id;
    const inProgress = attempt !== null && outcome === null;
    const persisted =
      !inProgress &&
      outcome === null &&
      (status?.status === "passed" || status?.status === "soft-passed") &&
      status.lastAttempt
        ? status.lastAttempt
        : null;
    const answer = outcome
      ? {
          kind: "checkpoint" as const,
          score: outcome.score,
          status: (outcome.passed ? "passed" : outcome.softPass ? "continuing with practice" : "retry") as
            | "passed"
            | "continuing with practice"
            | "retry",
          skills: outcome.perSkill.map((s) => `${name(s.skillId)} · ${skillLine(s).text}`),
          next: nextStep(outcome, name),
        }
      : persisted
        ? {
            kind: "checkpoint" as const,
            score: persisted.score,
            status: (status?.status === "passed" ? "passed" : "continuing with practice") as
              | "passed"
              | "continuing with practice",
            skills: persisted.perSkill.map((s) => `${name(s.skillId)} · ${skillLine(s).text}`),
            next: null,
          }
        : undefined;
    setSubject({
      thread: { subjectKind: "checkpoint", subjectId: cpId },
      title,
      tutorOpen: !inProgress,
      ...(answer ? { answer } : {}),
    });
    return () => clearSubject({ subjectKind: "checkpoint", subjectId: cpId });
  }, [cpId, title, attempt, outcome, status, content.data]);

  if (!cpId)
    return (
      <Page width="narrow">
        <EmptyState
          title="No such checkpoint"
          action={
            <Link to="/" className={buttonClass("primary")}>
              Back to Today
            </Link>
          }
        >
          “{unitId}” is not a checkpoint.
        </EmptyState>
      </Page>
    );
  if (content.isPending || progress.isPending || def.isPending)
    return (
      <Page width="narrow">
        <LoadingState label="Opening the checkpoint" />
      </Page>
    );
  if (content.isError)
    return (
      <Page width="narrow">
        <ErrorState error={content.error} onRetry={() => void content.refetch()} />
      </Page>
    );
  // Browsers can cache a failed module import. A new page gets a fresh attempt.
  if (def.isError)
    return (
      <Page width="narrow">
        <EmptyState
          title="Oak couldn’t load this checkpoint"
          action={
            <Button variant="primary" onClick={() => window.location.reload()}>
              Reload checkpoint
            </Button>
          }
        >
          {isDesktopApp()
            ? "Your progress is saved. Reload Oak to try again."
            : "Your progress is saved. Reload the page to try again."}
        </EmptyState>
      </Page>
    );
  if (progress.isError)
    return (
      <Page width="narrow">
        <ErrorState error={progress.error} onRetry={() => void progress.refetch()} />
      </Page>
    );
  const profileReady = !profile.isPending && !voice.isPending;
  const skillNames = new Map((content.data?.skills.nodes ?? []).map((n) => [n.id as string, n.name]));
  // The tolerance the server's ladder holds (wave3.md §5.3) wins over the profile's copy.
  const learner = profile.data
    ? {
        ...toLearnerProfile(profile.data),
        ...(voice.data ? { singTolCents: voice.data.ladder.cents, quiet } : {}),
      }
    : NEUTRAL_PROFILE;

  if (outcome)
    return (
      <ResultScreen
        outcome={outcome}
        rows={answerRows}
        content={content.data ?? null}
        onDebrief={() => prepareQuestion("Can we go over my checkpoint together?")}
        inSession={!outcome.practice && currentSessionId() !== null}
        makeSaved={resultSketch !== null}
        onBackToCheckpoint={
          outcome.practice
            ? () => {
                setOutcome(null);
                setAttempt(null);
                setAnswerRows([]);
                setResultSketch(null);
              }
            : undefined
        }
        onContinue={() => {
          // Report both New (checkpoint) and Make together when advancing to Coda so the session
          // header stays on Checkpoint throughout all items, review, and results.
          reportBlockDone({ block: "new", source: "checkpoint", itemId: cpId, completed: true });
          if (resultSketch) reportBlockDone({ block: "make", source: "checkpoint", sketchId: resultSketch });
          else {
            const s = useSession.getState();
            if (s.block !== null && s.block !== "coda") s.enter("coda");
          }
        }}
      />
    );
  if (attempt)
    return (
      <ServicesGate load={lessonServices} auto>
        <Runner
          key={attempt.startedAt}
          cpId={cpId}
          title={meta?.title ?? cpId}
          attempt={attempt}
          def={def.data ?? null}
          profile={learner}
          quiet={quiet}
          band={makeBand}
          flavour={profile.data?.flavour ?? "flavour.pop"}
          unlocked={[
            ...(unlocks.data?.items ?? []).map((u) => u.itemId as UnlockableId),
            ...unlockedAt(courseGraph(), content.data?.toolbox ?? [], cpId as never),
          ]}
          skillNames={skillNames}
          alreadySoftPassed={status?.status === "soft-passed"}
          onDone={(o, sketchId, rows) => {
            setAnswerRows(rows);
            setOutcome(o);
            setResultSketch(sketchId);
          }}
        />
      </ServicesGate>
    );

  const start = async (practice = false) => {
    if (!profileReady) return;
    setStarting(true);
    setStartError(null);
    try {
      setAttempt(
        await callApi("checkpoints.start", {
          params: { cpId },
          ...(practice ? { query: { practice: "1" } } : {}),
        }),
      );
    } catch (e) {
      setStartError(e);
    } finally {
      setStarting(false);
    }
  };
  return (
    <Intro
      cpId={cpId}
      title={meta?.title ?? cpId}
      covers={meta?.covers ?? []}
      titles={lessonTitles(content.data?.syllabus ?? null)}
      units={new Map((content.data?.syllabus?.units ?? []).map((u) => [u.id, u.title]))}
      skillNames={skillNames}
      status={status}
      hasItems={def.data !== null}
      ready={profileReady}
      starting={starting}
      error={startError}
      onStart={(practice) => void start(practice)}
    />
  );
}

function Intro(p: {
  cpId: string;
  title: string;
  covers: readonly string[];
  titles: ReadonlyMap<string, string>;
  /** Unit ID → title, to name the units covered in words. */
  units: ReadonlyMap<string, string>;
  skillNames: ReadonlyMap<string, string>;
  status: CheckpointStatus | null;
  hasItems: boolean;
  ready: boolean;
  starting: boolean;
  error: unknown;
  onStart(practice?: boolean): void;
}) {
  const s = p.status;
  const locked = !s || s.status === "locked";
  const done = s?.status === "passed" || s?.status === "soft-passed";
  // Wave 7: a track checkpoint (J.CP1, J.CP2, R.CP, A.CP) holds back only its track's capstones (contracts §7.6
  // rule 5): it says so before anything else, and its "not open yet" names the lesson it follows.
  const trackCp = trackCheckpointOf(p.cpId);
  const track = trackCp ? trackCheckpointIntro(trackCp, p.titles, s) : null;
  // The answers of a pending attempt live in this browser only: without them it starts again from item 1.
  const pending = Boolean(s?.pendingAttemptAt);
  const resumable =
    s?.pendingAttemptAt &&
    hasSavedRecords({
      cpId: s.cpId,
      attemptNo: s.attempts + 1,
      startedAt: s.pendingAttemptAt,
    });
  const covered = p.covers.map((u) => unitPhrase(u, p.units));
  const advice = retakeAdvice(s);
  const canStart = !locked && !done && p.ready && (p.hasItems || pending);
  // Enter starts from anywhere on the intro, as its key cap says (the button also holds focus on arrival).
  useHotkeys([
    {
      id: "checkpoint-start",
      keys: "Enter",
      scope: "global",
      group: "Checkpoint",
      description: "Start the checkpoint",
      when: (k) => !k.onControl && canStart && !p.starting,
      run: () => p.onStart(false),
    },
  ]);
  const firstUnit = /^U(\d+)$/.exec(p.covers[0] ?? "");
  const name = (id: string) => p.skillNames.get(id) ?? id;
  const last = done ? (s?.lastAttempt ?? null) : null;
  const persistedOutcome: CheckpointOutcome | null =
    done && last && s
      ? {
          cpId: s.cpId,
          attemptNo: last.attemptNo,
          score: last.score,
          passed: s.status === "passed",
          softPass: s.status === "soft-passed",
          softPassOffered: false,
          perSkill: last.perSkill,
          repairQueue: [],
          debts: [],
          opened: [],
          unlocks: [],
        }
      : null;
  return (
    <Page width="narrow">
      <div className="flex flex-col gap-5" data-testid="checkpoint-intro">
        <header>
          <p className="text-sm text-text-3">
            {!track && firstUnit && p.covers.length === 1
              ? `Unit ${Number(firstUnit[1])} checkpoint`
              : "Checkpoint"}
          </p>
          <h1 className="font-display text-h1 font-semibold">{p.title}</h1>
          <p className="mt-1 max-w-[60ch] text-text-2">
            {track
              ? track.covers
              : `A short check of ${covered.join(" and ") || "this unit"}: about 12 minutes of mixed items, then a small Make. Take your time and work on your own. You’ll see how each skill went afterwards.`}
          </p>
          {track && (
            <p className="mt-2 max-w-[60ch] text-sm text-text-2" data-testid="checkpoint-holds">
              {track.holds}
            </p>
          )}
        </header>
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <Chip tone={done ? "accent" : s?.status === "failed" ? "amber" : "neutral"}>
            {statusWord(s?.status)}
          </Chip>
          <span className="text-sm text-text-2">
            {s?.attempts ?? 0} attempt{s?.attempts === 1 ? "" : "s"}
            {s?.lastScore !== null &&
              s?.lastScore !== undefined &&
              ` · last ${checkpointPercent(s.lastScore)}`}
            {last?.finishedAt && ` · finished ${formatDate(last.finishedAt)}`}
            {s?.pendingAttemptAt && ` · unfinished since ${formatDate(s.pendingAttemptAt)}`}
          </span>
        </Card>
        {p.error ? <ErrorState error={p.error} onRetry={() => p.onStart(s?.status === "passed")} /> : null}
        {locked ? (
          <Callout tone="info" title="Not open yet">
            {track?.locked ??
              "This checkpoint opens when the lessons it covers are done. Today has your next step."}
          </Callout>
        ) : done ? (
          <>
            <Callout
              tone="success"
              title={s?.status === "soft-passed" ? "Checkpoint complete" : "Already passed"}
            >
              {s?.status === "soft-passed" && "You chose “Continue anyway”. "}
              You can revisit lessons from{" "}
              <Link
                to="/oak"
                search={{ view: "course" }}
                {...(p.covers[0] ? { hash: `unit-${p.covers[0]}` } : {})}
                className="text-link underline underline-offset-2"
              >
                the map
              </Link>{" "}
              or try your own ideas in{" "}
              <Link to="/studio" className="text-link underline underline-offset-2">
                Studio
              </Link>
              .
            </Callout>
            <div className="flex flex-wrap items-center gap-3">
              {s?.status === "soft-passed" && (p.hasItems || pending) && (
                <Button
                  variant="primary"
                  size="lg"
                  disabled={!p.ready}
                  loading={p.starting}
                  onClick={() => p.onStart(false)}
                  data-testid="retake-checkpoint"
                >
                  {resumable
                    ? "Continue where you were"
                    : pending
                      ? "Start retake from item 1"
                      : "Retake to pass"}
                </Button>
              )}
              {s?.status === "passed" && p.hasItems && (
                <Button
                  variant="secondary"
                  size="lg"
                  disabled={!p.ready}
                  loading={p.starting}
                  onClick={() => p.onStart(true)}
                  data-testid="practice-checkpoint"
                >
                  Practice again
                </Button>
              )}
              {last?.makeSketchId && (
                <Link
                  to="/studio/$sketchId"
                  params={{ sketchId: last.makeSketchId }}
                  className={buttonClass("ghost", "lg")}
                  data-testid="checkpoint-last-sketch"
                >
                  Open your Make in Studio
                </Link>
              )}
            </div>
            {persistedOutcome && s?.status === "soft-passed" && (
              <RecoveryPlan outcome={persistedOutcome} name={name} inSession={false} />
            )}
            {last && last.perSkill.length > 0 && (
              <section
                aria-label="By skill"
                className={`flex flex-col ${last.perSkill.length > 6 ? "gap-2" : "gap-3"}`}
                data-testid="checkpoint-last-skills"
              >
                <h2 className="text-sm font-semibold">Latest attempt by skill</h2>
                {last.perSkill.map((sk) => {
                  const line = skillLine(sk);
                  return (
                    <div key={sk.skillId} data-skill={sk.skillId}>
                      <Meter
                        value={sk.mean}
                        max={1}
                        label={name(sk.skillId)}
                        valueText={line.text}
                        tone={line.tone === "ok" ? "accent" : line.tone === "look" ? "amber" : "neutral"}
                        ticks={
                          sk.role === "gating"
                            ? [
                                { at: 0.7, label: "70%" },
                                { at: 0.85, label: "85%" },
                              ]
                            : []
                        }
                      />
                    </div>
                  );
                })}
              </section>
            )}
          </>
        ) : !p.hasItems && !s?.pendingAttemptAt ? (
          <Callout tone="info" title="Not written yet">
            The items of this checkpoint are still being written. It opens here as soon as they are ready.
          </Callout>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {pending && !resumable && (
              <p className="w-full text-sm text-text-2" data-testid="checkpoint-restart-note">
                The answers you gave on that attempt are not on this device, so it starts again from item 1.
              </p>
            )}
            {/* The one next action holds focus on arrival, as "Start the set" does in a drill. */}
            <Button
              variant="primary"
              size="lg"
              autoFocus
              disabled={!p.ready}
              onClick={() => p.onStart(false)}
              loading={p.starting}
              data-testid="start-checkpoint"
            >
              {resumable
                ? "Continue where you were"
                : pending
                  ? "Start again from item 1"
                  : s?.status === "failed"
                    ? "Retake it"
                    : "Start"}{" "}
              <Kbd tone="inverse">Enter</Kbd>
            </Button>
            {advice && <span className="text-sm text-text-2">{advice}</span>}
          </div>
        )}
        <Link to="/" className="text-sm text-link underline-offset-2 hover:underline">
          Back to Today
        </Link>
      </div>
    </Page>
  );
}

interface RunnerItem {
  idx: number;
  step: StepDef;
  exercise: Exercise;
  trial: Trial | null;
  kind: "family" | "authored" | "make";
  /** No widget can answer it in this version: it is skipped (level-setting skips never count). */
  unavailable: boolean;
  /** Answered by singing: level-setting, set aside in Quiet mode. */
  sung: boolean;
  /** The question must sound before an answer to a new listening item can be saved. */
  byEar?: boolean;
}

/** A drawn trial's own meter (`params.meter`), when it names one the course counts in. */
function trialMeter(m: unknown): MeterId | null {
  return typeof m === "string" && m in METERS ? (m as MeterId) : null;
}

const registry = createRegistry(FAMILIES, decks);
const HAS_WIDGET = registryHas(lessonWidgetFor);

/** Builds the items the runner shows from the server's composition and the checkpoint's definition. */
function buildItems(
  attempt: CheckpointAttemptStart,
  def: CheckpointDef | null,
  profile: LearnerProfile,
  skillNames: ReadonlyMap<string, string>,
): RunnerItem[] {
  return attempt.items.map((spec) => {
    const base = {
      panels: { roll: false, staff: false as const, keyboard: false },
      ...(def?.id === "U02.CP" ? { rollLabels: "note" as const } : {}),
    };
    if (spec.source.kind === "make" && def) {
      return {
        idx: spec.idx,
        step: {
          id: `I${spec.idx + 1}` as StepDef["id"],
          kind: "make",
          // The Make's own name ("Eight bars home"), as its sketch is saved under it.
          title: def.make.title ?? "Your groove",
          minutes: 4,
          ui: { ...base, panels: { ...base.panels, roll: true } },
        },
        exercise: def.make,
        trial: null,
        kind: "make" as const,
        unavailable: false,
        sung: false,
      };
    }
    if (spec.source.kind === "authored") {
      const slug = spec.source.exerciseId.split("/").pop() ?? "";
      const ex = def?.authored.find((e) => e.id === slug);
      if (ex) {
        // A staff item (a key signature to write, notes to place) shows the staff; a code item the roll.
        const staffy = ex.kind === "staff-write" || ex.kind === "staff-read";
        // The staff in the item's own clef (a bass-clef or grand-staff answer, U05.L06 on), else treble.
        const clef =
          staffy && "answer" in ex && ex.answer && "clef" in ex.answer && ex.answer.clef
            ? ex.answer.clef
            : "treble";
        return {
          idx: spec.idx,
          step: {
            id: `I${spec.idx + 1}` as StepDef["id"],
            kind: staffy ? "notate" : ex.kind === "fact" ? "quiz" : "modify",
            title: ex.title ?? authoredTitle(ex, skillNames.get(spec.skillId) ?? null),
            minutes: 1,
            ui: staffy
              ? { ...base, panels: { ...base.panels, staff: clef } }
              : { ...base, panels: { ...base.panels, roll: true } },
          },
          exercise: ex,
          trial: null,
          kind: "authored" as const,
          // Wave 5: an answer kind the app cannot draw yet (form, the 12-bar grid, the scale builder before
          // their widgets land) is set aside rather than shown as a dead end.
          unavailable: answerMissing(ex, HAS_WIDGET),
          sung: false,
        };
      }
    }
    if (spec.source.kind === "family") {
      const src = spec.source;
      const fam = registry.family(src.familyId);
      const cats = src.openCategories ?? fam.def.categories.map((c) => c.id);
      const trial = familyTrial(
        src.familyId,
        src.level,
        src.category,
        src.seed,
        profile,
        cats,
        !src.openCategories,
      );
      if (isSungTrial(trial)) return sungItem(spec.idx, spec.skillId, fam.def.title, trial);
      const answer = familyAnswerSpec(familyAnswerKind(src.familyId), trial, cats, fam.def);
      // The drill runner's own words for the trial ("Which two degrees sounded together? Lower first."), as
      // the learner has met them in warm-ups; never a generic "Listen, then answer".
      const prompt = promptOf(trial as Trial<unknown>, fam.def, false);
      const common = {
        id: `item-${spec.idx + 1}`,
        ...(typeof trial.params.bpm === "number" ? { bpm: trial.params.bpm } : {}),
        version: 1,
        role: "checkpoint" as const,
        prompt,
        skills: [{ skill: spec.skillId, w: 1 }],
        hints: null,
        tests: [],
      };
      const p = trial.params as Record<string, unknown>;
      const tkey = (p.key as KeySpec | undefined) ?? undefined;
      // Wave 6: a trial in its own meter (fam.rhy.meter in 6/8) is counted, tapped and drawn in it.
      const tmeter = trialMeter(p.meter);
      // Wave 7: a polyrhythm trial tapped with two hands is drawn with its two lanes (F and J).
      const lanes = trialTapLanes(trial);
      const exercise: Exercise =
        // Reading from the page (`showStaff`, not played first): the staff, and no Play.
        p.showStaff === true && p.playFirst === false && answer?.ui === "code"
          ? {
              ...common,
              kind: "staff-read",
              ...(tkey ? { key: tkey } : {}),
              ...(tmeter ? { meter: tmeter } : {}),
              source: trial.code,
              bars: typeof p.bars === "number" ? p.bars : 2,
              answer: answer as never,
              correct: trial.expected,
            }
          : answer?.ui === "tap"
            ? {
                ...common,
                kind: "tap",
                ...(tmeter ? { meter: tmeter } : {}),
                mode: tapClock(trial).mode,
                ...(lanes ? { lanes } : {}),
                stimulus: { src: "generator", family: src.familyId, level: src.level, seed: src.seed },
                cue: trial.cue,
                bars: typeof trial.params.bars === "number" ? trial.params.bars : 1,
                target: "beat",
                tol: { windowMs: "auto", tempo: "locked", forgiveOffset: true, passF1: 0.8, passTiming: 0.7 },
              }
            : {
                ...common,
                kind: "identify",
                ...(tmeter ? { meter: tmeter } : {}),
                stimulus: { src: "generator", family: src.familyId, level: src.level, seed: src.seed },
                cue: trial.cue,
                answer: (answer ?? { ui: "choice", options: [] }) as never,
                correct: trial.expected,
              };
      return {
        idx: spec.idx,
        step: {
          id: `I${spec.idx + 1}` as StepDef["id"],
          kind: "ear",
          title: fam.def.title,
          minutes: 1,
          ui: base,
        },
        exercise,
        trial,
        kind: "family" as const,
        unavailable: answer === null || !HAS_WIDGET(answer),
        sung: false,
        byEar:
          spec.role === "level-setting" &&
          fam.def.kind === "perceptual" &&
          exercise.kind === "identify" &&
          !isCodeInput(exercise) &&
          p.playFirst !== false &&
          p.showStaff !== true &&
          typeof p.showKey !== "number" &&
          trial.events.length > 0,
      };
    }
    // An authored item whose definition is missing: shown as unavailable and skipped.
    return {
      idx: spec.idx,
      step: { id: `I${spec.idx + 1}` as StepDef["id"], kind: "quiz", title: "An item", minutes: 1, ui: base },
      exercise: {
        kind: "listen",
        id: `missing-${spec.idx}`,
        version: 1,
        role: "checkpoint",
        prompt: "This item is not available.",
        skills: [],
        hints: null,
        tests: [],
        items: [],
      },
      trial: null,
      kind: "authored" as const,
      unavailable: true,
      sung: false,
    };
  });
}

/** A sung family item (`fam.deg.sing`, `fam.deg.resolve`, `fam.mel.echo`, `fam.mel.sight`) as a sing step. */
function sungItem(idx: number, skillId: string, title: string, trial: Trial): RunnerItem {
  const p = trial.params as Record<string, unknown>;
  const mode = (typeof p.singMode === "string" ? p.singMode : "degree") as SingEx["mode"];
  const degrees = trial.expected.degrees;
  const key = p.key as KeySpec | undefined;
  const exercise: SingEx = {
    kind: "sing",
    id: `item-${idx + 1}`,
    version: 1,
    role: "checkpoint",
    prompt: sungPrompt(mode, p.prompt),
    skills: [{ skill: skillId as never, w: 1 }],
    hints: null,
    tests: [],
    fallback: "skip",
    mode,
    ...(key ? { key } : {}),
    stimulus: {
      src: "code",
      code: trial.code,
      bars: typeof p.bars === "number" ? p.bars : 1,
      showCode: false,
      ...(p.showStaff === true ? { showStaff: true } : {}),
    },
    cue: trial.cue,
    target: degrees && degrees.length > 0 ? { from: "degrees", degrees } : { from: "stimulus" },
    tol: { cents: "learner", octave: "global", driftCompCents: 30, minCoverage: 0.4, passHitRate: 0.8 },
    showTrace: sungTrace(mode),
  };
  return {
    idx,
    step: {
      id: `I${idx + 1}` as StepDef["id"],
      kind: "sing",
      title,
      minutes: 1,
      ui: { panels: { roll: false, staff: false, keyboard: false } },
    },
    exercise,
    trial,
    kind: "family",
    unavailable: false,
    sung: true,
  };
}

function asResult(exerciseId: string, credit: number, diagnostics: GradeResult["diagnostics"]): GradeResult {
  return {
    exerciseId,
    exerciseVersion: 1,
    attemptNo: 1,
    firstAttempt: true,
    mode: "lesson",
    status: credit >= 1 ? "pass" : "fail",
    score: credit,
    adjustedScore: credit,
    dims: {},
    constraints: [],
    diagnostics,
    messages: [],
    assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
  };
}

function Runner(p: {
  cpId: string;
  title: string;
  attempt: CheckpointAttemptStart;
  def: CheckpointDef | null;
  profile: LearnerProfile;
  quiet: boolean;
  band: BandRef | null;
  flavour: FlavourId;
  unlocked: UnlockableId[];
  /** Skill names by ID: an untitled authored item is named by its skill. */
  skillNames: ReadonlyMap<string, string>;
  /** True when retaking a checkpoint that was already soft-passed. */
  alreadySoftPassed: boolean;
  /** The hand-in's outcome and the Make's sketch (null when the Make was skipped). */
  onDone(o: CheckpointOutcome, makeSketchId: string | null, rows: ReviewRow[]): void;
}) {
  const qc = useQueryClient();
  const [all] = useState(() => buildItems(p.attempt, p.def, p.profile, p.skillNames));
  // Quiet mode sets the sung items aside: they are handed in as skipped, which a level-setting item never counts.
  const items = p.quiet ? all.filter((it) => !it.sung) : all;
  const setAside = all.length - items.length;
  const [storedRecords, setRecords] = useState<ItemRecord[]>(() => loadRecords(p.attempt));
  const [heard, setHeard] = useState<ReadonlySet<number>>(() => new Set());
  // Keep a saved take if the learner returns to voice mode before hand-in. A set-aside
  // take must stay out of the visible count, the score preview and the submitted answers.
  const records = setAside
    ? storedRecords.filter((r) => items.some((it) => it.idx === r.idx))
    : storedRecords;
  const firstOpen = items.findIndex((it) => !records.some((r) => r.idx === it.idx));
  const [drafts, setDrafts] = useState(() => loadCodeDrafts(p.attempt));
  const firstEdit = items.findIndex((it) => drafts[it.idx] !== undefined);
  const [index, setIndex] = useState(firstEdit >= 0 ? firstEdit : firstOpen < 0 ? items.length : firstOpen);
  const code: Record<number, string> = {
    ...Object.fromEntries(records.flatMap((r) => ("code" in r.response ? [[r.idx, r.response.code]] : []))),
    ...drafts,
  };
  const [checking, setChecking] = useState(false);
  const [makeSketch, setMakeSketch] = useState<string | null>(() => savedMake(p.attempt));
  // "Try again" on a saved item re-opens it (docs/design/retry.md §3.2): its last saved answer still counts until
  // it is saved again. Per item: how many times it was re-opened (a take widget starts a new take on it).
  const [reopened, setReopened] = useState<ReadonlySet<number>>(
    () => new Set(Object.keys(drafts).map(Number)),
  );
  const [retakes, setRetakes] = useState<Record<number, number>>({});
  const [saveNo, setSaveNo] = useState(0);
  const handedIn = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<{ idx: number; detail: string } | null>(null);
  const [visitedReview, setVisitedReview] = useState(false);
  const forReview = useRef(new WeakMap<GradeResult, Pick<ItemRecord, "played" | "tapReview">>());
  const started = useRef(Date.now());
  const check = useRef<(() => void) | null>(null);
  const rec = new Map(records.map((r) => [r.idx, r]));
  const item = items[index] ?? null;
  // Dev and e2e: the drawn trial's answer of the item on screen (never in a production build).
  const devItem = useRef<RunnerItem | null>(null);
  const devApi = useRef<{ answer(r: AttemptResponse): Promise<void> } | null>(null);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (globalThis as { __oakCheckpoint?: unknown }).__oakCheckpoint = {
      expected: () => devItem.current?.trial?.expected ?? null,
      params: () => devItem.current?.trial?.params ?? null,
      trialCode: () => devItem.current?.trial?.code ?? null,
      staffValue: () => {
        const trial = devItem.current?.trial;
        return trial?.params.ui === "staff-input" ? expectedStaffValue(trial) : null;
      },
      kind: () => devItem.current?.kind ?? null,
      /** The item's index in the attempt (`CheckpointItemSpec.idx`, the server's skill per item). */
      idx: () => devItem.current?.idx ?? null,
      exercise: () => devItem.current?.exercise ?? null,
      /** Grades and saves a response for the item on screen, then moves on (the Make: saves its sketch). */
      answer: (r: AttemptResponse) => devApi.current?.answer(r),
    };
    return () => {
      delete (globalThis as { __oakCheckpoint?: unknown }).__oakCheckpoint;
    };
  }, []);

  // The rail of items in the focus header (the page owns the title).
  const setHeader = useFocusHeader((s) => s.set);
  const railSig = items
    .map((it, i) => (i === index ? "c" : rec.get(it.idx)?.skipped ? "s" : rec.has(it.idx) ? "d" : "t"))
    .join("");
  // Answered and skipped items can be opened again from the rail before hand-in (contracts §7.6: the score is
  // the hand-in's).
  const visitItem = useRef<(id: string) => void>(() => {});
  visitItem.current = (id) => {
    if (checking || submitting || handedIn.current) return;
    const i = items.findIndex((it) => String(it.idx) === id);
    if (i >= 0) setIndex(i);
  };
  useEffect(() => {
    setHeader({
      steps: items.map((it, i) => ({
        id: String(it.idx),
        label: it.step.title,
        state:
          railSig[i] === "c"
            ? "current"
            : railSig[i] === "d"
              ? "done"
              : railSig[i] === "s"
                ? "skipped"
                : "todo",
      })),
      onVisit: (id: string) => visitItem.current(id),
    });
  }, [railSig, items, setHeader]);
  useEffect(() => () => setHeader({ steps: null, onVisit: null }), [setHeader]);
  useEffect(() => {
    if (!handedIn.current) saveRecords(p.attempt, storedRecords, makeSketch, drafts);
  }, [p.attempt, storedRecords, makeSketch, drafts]);
  useEffect(() => {
    started.current = Date.now();
    setCodeError(null);
    if (index >= items.length) {
      setVisitedReview(true);
      scrollMainTop();
    }
  }, [index, items.length]);

  // The item's answer keys work from anywhere on the item, as a drill's do from its region (the hint row under
  // the widget names them): the title holds focus when an item opens (frame.tsx). Every play started from Play,
  // first or replay, by key or by mouse, hands the focus to the answer, so the next Enter saves: left on Play,
  // Enter would replay the stimulus instead of saving the answer. The player says when a press
  // starts a play (STIMULUS_PLAY_EVENT); its label is no guide, as it already reads "Stop" during that press.
  const itemSaved = item
    ? rec.get(item.idx) !== undefined && !rec.get(item.idx)?.skipped && !reopened.has(item.idx)
    : true;
  const itemCode = item ? partsOf(item.exercise).some((x) => isCodeInput(x)) : true;
  useEffect(() => {
    if (itemSaved || itemCode) return;
    let playTimer: ReturnType<typeof setTimeout> | null = null;
    const onKey = (e: KeyboardEvent) => forwardItemKey(e);
    const onPlay = (e: Event) => {
      if (!(e.target instanceof Element) || !e.target.closest("main")) return;
      // After the press has finished, so an Enter's own keydown is not also taken by the answer.
      if (playTimer !== null) clearTimeout(playTimer);
      playTimer = setTimeout(() => {
        playTimer = null;
        answerFocus(false)?.focus({ preventScroll: true });
      }, 0);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(STIMULUS_PLAY_EVENT, onPlay);
    return () => {
      if (playTimer !== null) clearTimeout(playTimer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(STIMULUS_PLAY_EVENT, onPlay);
    };
  }, [itemSaved, itemCode, item?.idx]);

  useHotkeys([
    {
      id: "checkpoint-next",
      keys: "Enter",
      scope: "global",
      group: "Checkpoint",
      description: "Next item",
      when: (k) => !k.onControl && itemSaved && item !== null && item.kind !== "make" && !checking,
      run: () => next(),
    },
    {
      id: "checkpoint-check",
      keys: "Mod+Shift+Enter",
      scope: "global",
      group: "Checkpoint",
      description: "Save the answer",
      allowInInput: true,
      when: () => check.current !== null,
      run: () => check.current?.(),
    },
  ]);

  const record = (r: ItemRecord) => {
    if (handedIn.current) return;
    const detail = r.result ? forReview.current.get(r.result) : undefined;
    setRecords((rs) => recordItem(rs, detail ? { ...r, ...detail } : r, handedIn.current));
    setDrafts((existing) => {
      if (existing[r.idx] === undefined) return existing;
      const next = { ...existing };
      delete next[r.idx];
      return next;
    });
    setReopened((s) => {
      if (!s.has(r.idx)) return s;
      const n = new Set(s);
      n.delete(r.idx);
      return n;
    });
    setSaveNo((n) => n + 1);
  };
  const reopen = (idx: number) => {
    setReopened((s) => new Set([...s, idx]));
    setRetakes((m) => ({ ...m, [idx]: (m[idx] ?? 0) + 1 }));
  };
  const next = () => setIndex((i) => Math.min(items.length, i + 1));
  // The saves counted when this item came on screen: a later one moves the focus to "Next item".
  const visit = useRef<{ index: number; saveNo: number }>({ index: -1, saveNo: 0 });
  if (visit.current.index !== index) visit.current = { index, saveNo };
  const cpKey: KeySpec = p.def?.make.key ?? CP_KEY;
  const cpBpm = typeof p.def?.make.bpm === "number" ? p.def.make.bpm : CP_BPM;
  const makeBand = bandSetupOf(p.band ?? undefined, {
    flavour: p.flavour,
    key: cpKey,
    bpm: cpBpm,
    at: p.cpId as SessionId,
  });
  // An item in its own meter (U07.CP's 3/4 tune from the page) is read, linted and graded in it.
  const itemMeter = item?.exercise.meter ?? "4/4";
  const env: GradeEnv = {
    ownerId: p.cpId,
    key: item ? itemKey(item.exercise, item.trial, cpKey) : cpKey,
    meter: itemMeter,
    bpm: typeof item?.exercise.bpm === "number" ? item.exercise.bpm : cpBpm,
    unlocked: new Set(p.unlocked),
    allowPreview: false,
    profile: p.profile,
  };

  const submit = async (acceptSoftPass: boolean) => {
    if (submitting || handedIn.current) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const outcome = await callApi("checkpoints.attempt", {
        params: { cpId: p.cpId },
        body: {
          sessionId: p.attempt.practice ? null : currentSessionId(),
          attemptNo: p.attempt.attemptNo,
          startedAt: p.attempt.startedAt,
          items: handInItems(all, records),
          makeSketchId: makeSketch,
          acceptSoftPass,
          ...(p.attempt.practice ? { practice: true } : {}),
        },
      });
      handedIn.current = true;
      clearRecords(p.attempt);
      if (!p.attempt.practice) {
        for (const k of [
          "lessons.progress",
          "tutor.timeline",
          "skills.map",
          "unlocks.list",
          "unlocks.next",
          "session.today",
          "srs.due",
          "ladder.get",
          "ladder.songs",
          "gym.plan",
          "tracks.list",
          "families.list",
          "goals.list",
          "streak.get",
          "capstones.gate",
          "course.completion",
          "course.whole",
          "progress.get",
          "cando.list",
        ])
          void qc.invalidateQueries({ queryKey: ["api", k] });
      }
      p.onDone(outcome, makeSketch, reviewRows(items, p.attempt.items, records, catalogText, cpKey));
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0)
    return (
      <Page width="narrow">
        <EmptyState title="Nothing to check yet">
          This checkpoint has no items ready. Today has your next step.
        </EmptyState>
      </Page>
    );

  if (!item) {
    const local = scoreLocal(p.attempt.items, rec, p.attempt.attemptNo);
    const offerSoftPass = !p.attempt.practice && !p.alreadySoftPassed && local.softPassOffered;
    const roleByIdx = new Map(p.attempt.items.map((s) => [s.idx, s.role]));
    const unanswered = items.filter((it) => itemState(rec.get(it.idx)) !== "answered");
    const hasUnansweredCounted = unanswered.some((it) => roleByIdx.get(it.idx) !== "level-setting");
    const hasUnansweredPractice = unanswered.some((it) => roleByIdx.get(it.idx) === "level-setting");
    return (
      <Page width="narrow">
        <div className="flex flex-col gap-4" data-testid="checkpoint-review">
          <h2 tabIndex={-1} className="font-display text-h1 font-semibold" ref={focusReviewHeading}>
            {reviewTitle(records, items.length)}
          </h2>
          <p className="text-text-2">
            {p.attempt.practice
              ? "Hand it in to check how each skill went. Practice runs do not change your passed checkpoint or progress."
              : "Hand it in to see how each skill went. You can still change any answer. Only your last save counts."}
            {hasUnansweredCounted ? " A counted item scores zero if you skip it or leave it unanswered." : ""}
            {hasUnansweredPractice ? " Unanswered practice items are left out." : ""}
          </p>
          {quietNote(setAside) && (
            <p className="text-sm text-text-3" data-testid="quiet-set-aside">
              {quietNote(setAside)}
            </p>
          )}
          {submitError && (
            <Callout tone="attention" title="It was not handed in">
              {submitError}. Your answers are kept; try again.
            </Callout>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="lg"
              loading={submitting}
              onClick={() => void submit(false)}
              data-testid="hand-in"
            >
              Hand it in
            </Button>
            {offerSoftPass && (
              <Button
                size="lg"
                disabled={submitting}
                onClick={() => void submit(true)}
                data-testid="continue-anyway"
              >
                Hand in and continue anyway
              </Button>
            )}
          </div>
          {offerSoftPass && (
            <p className="text-sm text-text-3">
              Choose “Hand it in” to practise and try again later. “Continue anyway” completes this checkpoint
              now and keeps your scores.
            </p>
          )}
          <ol
            className="flex flex-col divide-y divide-border rounded-card border border-border"
            aria-label="Items"
          >
            {items.map((it, i) => {
              const state = itemState(rec.get(it.idx));
              const isPractice = roleByIdx.get(it.idx) === "level-setting";
              const stateLabel =
                state === "answered"
                  ? "answered"
                  : state === "skipped"
                    ? isPractice
                      ? "skipped · left out if unanswered"
                      : "skipped · scores 0 if unanswered"
                    : isPractice
                      ? "not answered · left out if unanswered"
                      : "not answered · scores 0 if unanswered";
              return (
                <li
                  key={it.idx}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                  data-testid="review-item"
                  data-state={state}
                  data-role={isPractice ? "level-setting" : "gating"}
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>
                      <span className="mr-2 inline-block w-6 text-right text-text-3 tabular-nums">
                        {i + 1}.
                      </span>
                      {it.step.title}
                    </span>
                    {isPractice && (
                      <Chip tone="neutral" className="h-5 px-1.5 text-xs" data-testid="review-practice-chip">
                        Practice
                      </Chip>
                    )}
                    <span className="text-sm text-text-2">{stateLabel}</span>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={submitting}
                    onClick={() => {
                      if (state === "answered" && it.kind !== "make") reopen(it.idx);
                      setIndex(i);
                    }}
                    data-testid="review-change"
                    aria-label={`${state === "answered" ? "Change" : "Answer"} item ${i + 1}: ${it.step.title}`}
                  >
                    {state === "answered" ? "Change" : "Answer it"}
                  </Button>
                </li>
              );
            })}
          </ol>
        </div>
      </Page>
    );
  }

  const done = rec.get(item.idx);
  const allAnswered = items.length > 0 && items.every((it) => rec.has(it.idx));
  // The Make always opens in its editor. Let the learner save a revision or return to
  // review with the previous save, including after revisiting an earlier answer.
  const hasMake = item.kind === "make" && done !== undefined && !done.skipped;
  const saved = !hasMake && done !== undefined && !done.skipped && !reopened.has(item.idx);
  const ex = item.exercise;
  const codeItem = partsOf(ex).some((x) => isCodeInput(x));
  devItem.current = item;
  const grade = async (response: AttemptResponse, override?: Exercise): Promise<GradeResult | null> => {
    setChecking(true);
    setCodeError(null);
    try {
      if (item.sung && item.trial) {
        if (!("sung" in response)) return null;
        const { score, noVoice } = sungItemScore(response.sung, item.trial, p.profile.singTolCents);
        return asResult(ex.id, noVoice ? 0 : score, []);
      }
      if (item.kind === "family" && item.trial) {
        const fam = registry.family(item.trial.family);
        const at = typeof item.trial.params.responseAt === "number" ? item.trial.params.responseAt : 0;
        const answer = familyResponse(
          response,
          Date.now() - started.current,
          1,
          at,
          item.trial.expected,
          item.trial,
        );
        let notes: MineNote[] | undefined;
        if ("code" in response) {
          setCodeError(null);
          const current = visit.current;
          const take = await readCodeAnswer(item.trial, response.code, analyzeCode, gradedLint(env));
          if (current !== visit.current || handedIn.current) return null;
          if (!take.ok) {
            setCodeError({ idx: item.idx, detail: take.detail });
            return null;
          }
          answer.performed = take.performed;
          notes = take.notes;
        }
        const tr = gradeTrial(fam, item.trial, answer, p.profile);
        const result = asResult(ex.id, tr.credit, tr.diagnostics);
        if (notes) forReview.current.set(result, { played: notes });
        const timing = tapReview(item.trial, tr);
        if (timing) forReview.current.set(result, { tapReview: timing });
        return result;
      }
      return await gradeStep(browserGrader, env, override ?? ex, response, {
        params: {},
        attemptNo: 1,
        rung: 0,
        extraReplays: 0,
        trial: item.trial,
      });
    } catch (e) {
      const detail =
        e instanceof Error && e.message.trim() ? e.message.trim() : "Could not check that answer.";
      setCodeError({ idx: item.idx, detail: `${detail} Try again.` });
      return null;
    } finally {
      setChecking(false);
    }
  };
  const lessonLike = {
    id: p.cpId,
    version: 1,
    title: p.title,
    objective: "",
    key: env.key,
    meter: env.meter,
    bpm: env.bpm,
    introduces: [],
    practises: [],
    terms: [],
    canDo: [],
    steps: [item.step],
    wrapAt: item.step.id,
  } as unknown as LessonDef;

  const host: StepHost = {
    mode: "checkpoint",
    ...(item.byEar && (!done || done.skipped) && !heard.has(item.idx)
      ? { onEarStart: () => setHeard((old) => new Set(old).add(item.idx)) }
      : {}),
    lesson: lessonLike,
    step: item.step,
    exercise: ex,
    index,
    total: items.length,
    params: {},
    seriesNo: 0,
    state: null,
    result: saved ? (done?.result ?? null) : null,
    rung: 0,
    passed: false,
    checking,
    review: false,
    locked: saved,
    ...(done && !done.skipped ? { savedAnswer: done.response } : {}),
    retake: retakes[item.idx] ?? 0,
    env,
    voice: { quiet: p.quiet, labels: null },
    workbench: {
      lessonCtx: {
        key: env.key,
        meter: env.meter,
        defaultBpm: env.bpm,
        loopBars:
          item.kind === "make" && ex.kind === "code-make"
            ? ex.bars[1]
            : "reference" in ex && ex.reference && "bars" in ex.reference
              ? (ex.reference.bars as number)
              : typeof item.trial?.params.answerBars === "number"
                ? item.trial.params.answerBars
                : 2,
      },
      lint: gradedLint(env),
      ...(!saved ? { editorHeader: checkpointEditorHeader } : {}),
      views: viewsOf(item.step),
      unit: p.cpId,
      // Wave 4: an item may open a Workbench panel (the chord band, the key panel), as a lesson step does.
      ...(initialPanelsOf(item.step.ui) ? { initialPanels: initialPanelsOf(item.step.ui) ?? {} } : {}),
      ...(stepScopePanel(item.step.ui) ? { scopePanel: stepScopePanel(item.step.ui) } : {}),
      band: item.kind === "make" ? makeBand : null,
      roll: { labels: "none", color: "part" },
      // Wave 6: a checkpoint item shows no guide-tone marks (on "write the 3rds and 7ths" they are the answer),
      // whatever the learner's switch; an item in 6/8 keeps its beat grid, which is how the meter is read.
      musicLenses: { guideTones: false, ...stepMusicLenses({ lessonId: p.cpId, meter: env.meter }) },
    },
    trial: item.trial,
    trials: [item.trial],
    code: code[item.idx] ?? null,
    setCode: (c) => {
      setCodeError(null);
      setDrafts((m) => ({ ...m, [item.idx]: c }));
    },
    grade,
    gradeQuiet: async (r, over) => grade(r, over),
    preview: () => {},
    setCheck: (fn) => {
      check.current = fn;
    },
    markDone: () => {},
    save: (src, title) => {
      if (checking || handedIn.current) return;
      void (async () => {
        setChecking(true);
        setCodeError(null);
        try {
          const result = await gradeStep(
            browserGrader,
            env,
            ex,
            { code: src },
            { params: {}, attemptNo: 1, rung: 0, extraReplays: 0 },
          );
          const analysis = await analysisForSave(src, {
            meter: env.meter,
            key: env.key,
            bars: ex.kind === "code-make" ? ex.bars[1] : 16,
            minimumBars: ex.kind === "code-make" ? ex.bars[0] : 1,
            ...(ex.pickup ? { pickup: ex.pickup } : {}),
          });
          const saved = await callApi("sketches.create", {
            body: {
              title: title.slice(0, 120) || p.title,
              originKind: "checkpoint",
              originId: p.cpId,
              sessionId: currentSessionId(),
              code: src,
              bpm: analysis?.bpm ?? cpBpm,
              meter: env.meter,
              key: env.key,
              analysis,
              note: null,
              tutorAssisted: false,
              // The Band's parts the Make leaves out stay muted in the sketch (Studio plays what was heard).
              band: makeBand
                ? {
                    bandId: makeBand.band,
                    flavour: makeBand.flavour,
                    mutes: bandMutesOf(makeBand),
                  }
                : null,
              flags: { lockedTools: [], previewTools: [] },
              ranOk: result.status !== "error",
            },
          });
          // The session hears of the Make after the hand-in (the result screen's Continue), not now: the
          // checkpoint is not over until its items are handed in.
          void qc.invalidateQueries({ queryKey: ["api", "sketches.list"] });
          setMakeSketch(saved.sketch.id);
          record({
            idx: item.idx,
            score: result.status === "pass" ? 1 : result.score,
            skipped: false,
            response: { code: src },
            result,
          });
          next();
        } catch {
          setCodeError({ idx: item.idx, detail: "Your code is still here. Try Save sketch again." });
        } finally {
          setChecking(false);
        }
      })();
    },
    render: feedbackRenderer(catalogText, done?.result ?? null, ex),
    prose: null,
    banner: item.unavailable ? (
      <Callout tone="info" title="Set aside" className="mt-3">
        This kind of item can't be answered here yet. Skip it; a skipped practice-level item never counts
        against you.
      </Callout>
    ) : null,
    renderFooter: (actions: ReactNode) => (
      <div className="flex flex-col gap-2">
        <span className="text-sm text-text-3" data-testid="checkpoint-progress">
          {progressLine(records, items.length)}
        </span>
        {codeError?.idx === item.idx && !saved && (
          <p role="status" className="text-sm text-text-2" data-testid="grade-error">
            Answer not saved. {codeError.detail}
          </p>
        )}
        <CheckReasonSlot id={checkReasonId("checkpoint", item.step.id)}>
          <ResultRow
            testId="item-actions"
            resultKey={saved ? `${item.idx}:${saveNo}:${checking ? "saving" : "saved"}` : null}
            onRetry={saved && item.kind !== "make" ? () => reopen(item.idx) : null}
            retryDisabled={checking}
            retryFocus={() => answerFocus(codeItem)}
            focusOnResult={saveNo > visit.current.saveNo}
            onContinue={item.kind === "make" && !hasMake ? null : next}
            continueDisabled={!done || checking}
            continueLabel={hasMake ? "Keep last save and review" : "Next item"}
            {...(hasMake ? {} : { continueKeys: "Enter" })}
            continueTestId="next-item"
            continueNote="Save an answer, or skip this one, to go on."
            line={
              hasMake
                ? "Your last save still counts. Save this version to replace your answer."
                : saved
                  ? retryLine({ surface: "checkpoint-item", counted: true })
                  : null
            }
            action={item.unavailable || saved ? null : actions}
          >
            {index > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                icon={<ArrowLeft aria-hidden className="size-4" />}
                disabled={checking}
                onClick={() => setIndex(index - 1)}
                data-testid="previous-item"
              >
                Back to item {index}
              </Button>
            ) : null}
            {(visitedReview || allAnswered) && !hasMake ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={checking}
                onClick={() => setIndex(items.length)}
                data-testid="back-to-review"
              >
                {visitedReview ? "Back to review" : "Review & hand in"}
              </Button>
            ) : null}
            {item.kind !== "make" && !saved ? (
              done?.skipped ? (
                <span className="text-sm text-text-3" data-testid="item-skipped">
                  Skipped
                </span>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={checking}
                  onClick={() => {
                    stopAllAudio();
                    record({
                      idx: item.idx,
                      score: 0,
                      skipped: true,
                      response: { skipped: true },
                      result: null,
                    });
                    next();
                  }}
                  data-testid="skip-item"
                >
                  Skip this one
                </Button>
              )
            ) : null}
          </ResultRow>
        </CheckReasonSlot>
      </div>
    ),
  };

  devApi.current = {
    answer: async (response) => {
      if (item.kind === "make" && "code" in response) {
        host.save?.(response.code, p.title);
        return;
      }
      const result = await grade(response);
      if (!result) return;
      record({
        idx: item.idx,
        score: result.status === "error" ? 0 : result.score,
        skipped: false,
        response,
        result,
      });
      next();
    },
  };
  const Renderer =
    item.kind === "make"
      ? MakeRenderer
      : (rendererFor(ex.kind) as unknown as (props: Record<string, unknown>) => ReactNode);
  return (
    <StepHostContext value={host}>
      <Renderer
        key={item.idx}
        lesson={lessonLike}
        step={item.step}
        index={index}
        total={items.length}
        state={null}
        params={{}}
        target={20}
        sessionId={currentSessionId()}
        review={false}
        exercise={ex}
        lastResult={done?.result ?? null}
        checking={checking}
        answerWidgetFor={() => null}
        onCheck={(input: { response: AttemptResponse; result: GradeResult }) =>
          record({
            idx: item.idx,
            score: input.result.status === "error" ? 0 : input.result.score,
            skipped: input.result.status === "error",
            response: input.response,
            result: input.result,
          })
        }
        onHint={() => {}}
        onNewSeries={() => {}}
        onContinue={next}
        onCode={(c: string) => setDrafts((m) => ({ ...m, [item.idx]: c }))}
      />
    </StepHostContext>
  );
}

// Only take focus on entry. Refreshing progress or opening the tutor must not take it back.
function focusResultHeading(el: HTMLHeadingElement | null) {
  el?.focus({ preventScroll: true });
}

function ResultScreen({
  outcome,
  rows,
  content,
  onDebrief,
  inSession,
  onContinue,
  onBackToCheckpoint,
  makeSaved,
}: {
  outcome: CheckpointOutcome;
  rows: ReviewRow[];
  content: {
    families: { id: string; title: string }[];
    skills: { nodes: { id: string; name: string }[] };
    syllabus?: SyllabusDef | null;
  } | null;
  onDebrief(): void;
  /** Inside a session the primary action goes on to the Coda instead of back to Today. */
  inSession: boolean;
  onContinue(): void;
  /** Practice run on a passed checkpoint: return to the checkpoint overview. */
  onBackToCheckpoint?: (() => void) | undefined;
  /** Whether the hand-in carried the Make's sketch. */
  makeSaved: boolean;
}) {
  useEffect(() => {
    scrollMainTop();
  }, []);
  const tutor = useTutorName();
  const tutorReady = useTutorContext((s) => s.availability === "ready");
  const titles = lessonTitles(content?.syllabus ?? null);
  // Wave 7: a track checkpoint's result names the capstones it opens or holds back, and only them.
  const trackCp = trackCheckpointOf(outcome.cpId);
  const copy = outcome.practice
    ? {
        title: outcome.passed ? "Practice run passed" : "Practice run complete",
        body: "This was ungraded practice. Your passed checkpoint and progress stay the same.",
      }
    : trackCp
      ? trackCheckpointResult(outcome, trackCp, titles)
      : resultCopy(outcome);
  const name = (id: string) => content?.skills.nodes.find((n) => n.id === id)?.name ?? id;
  const focus = nextStep(outcome, name);
  // Wave 6: a pass that met an advanced-track gate says so once (U13.CP: the Jazz and Rhythm tracks).
  const tracksCopy = tracksOpenedCopy(
    outcome.gatesOpened,
    new Map((content?.syllabus?.tracks ?? []).map((t) => [t.id, t.title])),
  );
  return (
    <Page width="narrow">
      <div
        className={`flex flex-col ${outcome.perSkill.length > 6 ? "gap-4" : "gap-5"}`}
        data-testid="checkpoint-result"
        data-passed={outcome.passed ? "1" : "0"}
        {...(trackCp ? { "data-track": trackCp.trackId } : {})}
      >
        <header>
          <h1 tabIndex={-1} className="font-display text-h1 font-semibold" ref={focusResultHeading}>
            {copy.title}
          </h1>
          <p className="mt-1 max-w-[60ch] text-text-2">
            {focus ? `${focus} ${trackCp ? copy.body : "Studio and Practice stay open."}` : copy.body}{" "}
            <span data-testid="checkpoint-make-line">
              {makeSaved
                ? "Your Make went in with your answers, saved as a sketch."
                : "The Make was skipped this time."}
            </span>
          </p>
          <p className="mt-2 text-sm text-text-3">
            You scored {checkpointPercent(outcome.score)} on the counted items.
            {outcome.perSkill.some((s) => s.role === "gating") && (
              <span data-testid="skill-marks-legend">
                {" "}
                You need 70% in each counted skill and 85% overall.
              </span>
            )}
          </p>
        </header>
        {/* Keep the next step visible and first in the tab order, even after a long checkpoint
            or when the learner expands the review. */}
        <div className="flex flex-wrap gap-2">
          {onBackToCheckpoint ? (
            <Button variant="primary" size="lg" onClick={onBackToCheckpoint} data-testid="checkpoint-done">
              Back to checkpoint
            </Button>
          ) : inSession ? (
            <Button variant="primary" size="lg" onClick={onContinue} data-testid="checkpoint-done">
              On to the coda
            </Button>
          ) : (
            <Link to="/" className={buttonClass("primary", "lg")} data-testid="checkpoint-done">
              Back to Today
            </Link>
          )}
          {tutorReady && (
            <Button
              size="lg"
              onClick={onDebrief}
              title="Edit the question and choose what to share"
              data-testid="debrief"
            >
              Go over it with {tutor}
            </Button>
          )}
        </div>
        {/* A track checkpoint's headline already names what it opened (and what still waits). */}
        {!trackCp && openedText(outcome.opened, titles) !== "" && (
          <p className="text-sm text-text-2" data-testid="checkpoint-opened">
            Open now: {openedText(outcome.opened, titles)}.
          </p>
        )}
        {tracksCopy && (
          <div data-testid="tracks-opened" data-authored={tracksCopy.authored ? "1" : "0"}>
            <Callout tone="info" title={tracksCopy.title}>
              {tracksCopy.body}
            </Callout>
          </div>
        )}
        {(focus || outcome.softPass) && <RecoveryPlan outcome={outcome} name={name} inSession={inSession} />}
        <PracticePlacements placements={outcome.placements} content={content} />
        <AnswerReview rows={rows} skillName={name} />
        <section
          aria-label="By skill"
          className={`flex flex-col ${outcome.perSkill.length > 6 ? "gap-2" : "gap-3"}`}
        >
          <h2 className="text-sm font-semibold">By skill</h2>
          {outcome.perSkill.map((s) => {
            const line = skillLine(s);
            return (
              <div key={s.skillId} data-skill={s.skillId}>
                <Meter
                  value={s.mean}
                  max={1}
                  label={name(s.skillId)}
                  valueText={line.text}
                  tone={line.tone === "ok" ? "accent" : line.tone === "look" ? "amber" : "neutral"}
                  ticks={
                    s.role === "gating"
                      ? [
                          { at: 0.7, label: "70%" },
                          { at: 0.85, label: "85%" },
                        ]
                      : []
                  }
                />
              </div>
            );
          })}
        </section>
      </div>
    </Page>
  );
}

/**
 * A digit or Enter pressed on the item outside its answer widget reaches the widget (one per item), as if pressed
 * there. A digit also moves focus into the widget, so the next Enter saves rather than pressing the button that
 * had focus (Play would start another replay). A text field takes
 * the digit itself: it gets the focus before the key's character lands. Enter on a button or link keeps its own meaning.
 */
function forwardItemKey(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.isComposing || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
  if (document.querySelector("dialog[open]")) return;
  const digit = /^(?:Digit|Numpad)\d$/.test(e.code) || /^\d$/.test(e.key);
  if (!digit && e.key !== "Enter") return;
  const target = e.target instanceof HTMLElement ? e.target : null;
  if (
    target?.closest(
      "[data-answer], input, textarea, select, [contenteditable='true'], [role='dialog'], dialog[open]",
    )
  )
    return;
  if (!digit && target?.closest("button, a[href], summary, [role='button'], [role='tab'], [role='menuitem']"))
    return;
  const frames = document.querySelectorAll<HTMLElement>("main [data-answer]");
  const frame = frames.length === 1 ? frames[0] : null;
  if (!frame || frame.getAttribute("aria-disabled") === "true") return;
  const field = frame.querySelector<HTMLElement>("input:not([readonly]), textarea:not([readonly])");
  if (field) {
    field.focus({ preventScroll: true });
    if (digit) return;
  }
  const stop =
    field ??
    frame.querySelector<HTMLElement>("[tabindex='0'], button:not([disabled]):not([data-enter='native'])") ??
    frame;
  if (digit) stop.focus({ preventScroll: true });
  e.preventDefault();
  stop.dispatchEvent(
    new KeyboardEvent("keydown", { key: e.key, code: e.code, bubbles: true, cancelable: true }),
  );
}
