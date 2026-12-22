// The frame every step renders into (ux §3.1): the prompt column (kind label, title, the step's prose, the
// exercise prompt, answers, feedback) with its sticky footer (hints, Ask Claude, Check, Continue), and the stage
// beside it (the Workbench or a stimulus). Renderers return `<StepLayout stage answer actions />`; the host
// fills the rest through `StepHostContext`, so the lesson and the checkpoint share every renderer.
import "./lesson.css";
import type {
  AttemptResponse,
  Diagnostic,
  Exercise,
  GradeResult,
  HintRung,
  LessonDef,
  ParamValues,
  StepDef,
  StepState,
  Trial,
} from "@oak/api";
import { METERS } from "@oak/theory";
import { clsx } from "clsx";
import { createContext, type KeyboardEvent, type ReactNode, use, useEffect, useRef, useState } from "react";
import { AnswerNavigation, type StartAnswer } from "../answers/navigation.ts";
import type { WorkbenchProps } from "../workbench/Workbench.tsx";
import type { GradeEnv } from "./grading.ts";
import { howTo } from "./how-to.ts";
import type { MakePair, WorkingCopy } from "./make-practice.ts";
import type { MakeSource } from "./make-start.ts";
import { STEP_KIND_LABEL } from "./model.ts";
import type { SongStepHost } from "./song-make.ts";

/** Lesson-only Make state retained while the step's renderer unmounts for a review. */
export interface MakeVisit {
  kept: Record<MakeSource, WorkingCopy | null>;
  /** Captured on entry. A completed Make is the last step, so it isn't a look back from another step. */
  replay?: { updated: boolean };
  restoredCode?: string;
  previousDraft?: (WorkingCopy & { title?: string }) | null;
  chosen?: MakeSource | null;
  title?: string;
  onTitle(value: string): void;
  tried?: boolean;
  book?: MakePair | null;
}

export interface StepHost {
  mode: "lesson" | "checkpoint";
  lesson: LessonDef;
  step: StepDef;
  /** The exercise with the series' params substituted. */
  exercise: Exercise | undefined;
  index: number;
  total: number;
  params: ParamValues;
  seriesNo: number;
  state: StepState | null;
  result: GradeResult | null;
  rung: HintRung;
  passed: boolean;
  checking: boolean;
  /**
   * An earlier step revisited (Looking back) or a step of a completed lesson: it works as practice (docs/design/
   * retry.md §5 row 9); the server stores its attempts as practice.
   */
  review: boolean;
  /** While present, a fresh required listening question is waiting for its target to start. */
  onEarStart?: () => void;
  reviewControls?: ReactNode;
  makeVisit?: MakeVisit;
  /** Private to this open lesson. Neither raw recordings nor playback handles are shared across steps. */
  reviewInputs?: {
    answers: Map<string, unknown>;
    plays: Map<string, number[]>;
    checkedCode: Map<string, string>;
  };
  /**
   * A verdict (a checkpoint's saved answer) is on screen: the answer cannot change until "Try again"
   * (docs/design/retry.md §2.5). Playback and auditions still work; a code editor stays editable.
   */
  locked: boolean;
  /** The learner's own response when revisiting a saved checkpoint item. */
  savedAnswer?: AttemptResponse;
  /** "Try again" presses on this step in this visit: a take widget starts a new take when it rises. */
  retake: number;
  env: GradeEnv;
  /**
   * Quiet mode (server state, `voice.get`; the profile's flag until that answers) and the learner's singing
   * labels. While quiet, a sing step plays as its fallback (contracts §8.5).
   */
  voice: { quiet: boolean; labels: "numbers" | "syllables" | null };
  /** What every Workbench of this step shares: lesson context, graded lint, views, the Band. */
  workbench: Omit<WorkbenchProps, "id" | "code">;
  /**
   * Unit songs (spec 2026-11-24 §5.3): the Make's place in its unit's song (a take, a side step, or a take whose song
   * is being read); absent for every other step and for a lesson in no song.
   */
  song?: SongStepHost | null;
  /** A live check on a Make (never posted). */
  preview(result: GradeResult | null): void;
  /** Registers the renderer's Check for `Mod+Shift+Enter` (one at a time). */
  setCheck(fn: (() => void) | null): void;
  /** The drill trial a generator stimulus plays in this series. */
  trial: Trial | null;
  /** One trial per part of an `all` step (`null` for parts without a generator stimulus). */
  trials: (Trial | null)[];
  /** The editor's code for this step. */
  code: string | null;
  tutorAssisted?: boolean;
  setCode(code: string, assisted?: boolean): void;
  /**
   * Grades a response in the browser (the machine shows "checking"), or `null` when the grader failed. The
   * renderer then calls `onCheck` with the result.
   */
  grade(response: AttemptResponse, exercise?: Exercise): Promise<GradeResult | null>;
  /**
   * Grades without telling the machine (the Make's live checklist, one stage of a staged dictation, one part of
   * a by-ear transcription): never an attempt. `exercise` grades against a narrowed copy of the step's exercise.
   */
  gradeQuiet(response: AttemptResponse, exercise?: Exercise): Promise<GradeResult | null>;
  /** The Make's "Save sketch" (the lesson completes; a checkpoint records its Make item). */
  save?(code: string, title: string): void;
  /** The step was completed without a graded pass (played, ran, answered). */
  markDone(): void;
  /** Catalog copy for a diagnostic (with the exercise's own overrides). */
  render(d: Diagnostic): string;
  /** The step's prose (MDX) and the host's footer and banners. */
  prose: ReactNode;
  /** The footer: hints, Ask Claude and Continue, with the renderer's own actions placed before Continue. */
  renderFooter(actions: ReactNode, listeningTip?: string): ReactNode;
  banner: ReactNode;
}

export const StepHostContext = createContext<StepHost | null>(null);

export function useStepHostOptional(): StepHost | null {
  return use(StepHostContext);
}

export function useStepHost(): StepHost {
  const h = use(StepHostContext);
  if (!h) throw new Error("a step renderer needs a StepHostContext");
  return h;
}

/** Closing punctuation that follows a code chip. */
const CLOSING_PUNCT = /^[.,;:!?)\]”’]+/u;

/** `**bold**`, `*em*` and `` `code` `` in a one-paragraph prompt (authored Markdown, never HTML). */
export function InlineMd({ text, className }: { text: string; className?: string }) {
  const parts: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    const tok = m[0];
    last = at + tok.length;
    if (tok.startsWith("**")) parts.push(<strong key={k++}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) {
      // Punctuation right after a code chip hugs it: the chip's right padding is trimmed and the two never part at
      // a line end, so ".scale()." never reads ".scale() ." (as the Toolbox's `InlineCodeText` does). An opening
      // bracket or quote right before it hugs it the same way: "(rd)", not "( rd)".
      const punct = CLOSING_PUNCT.exec(text.slice(last))?.[0] ?? "";
      const opened = /[([“‘]$/u.test(text.slice(0, at));
      // Paper: the chip's fill is the same tone as the task card's and the callouts' bg-lane-in (1.0:1), so a
      // hairline in the control border draws its edge on every surface. Bark keeps its fill alone, as before.
      const chip = (
        <code
          key={k++}
          className={clsx(
            "rounded bg-surface-2 py-0.5 font-mono text-[0.9em] ring-1 ring-control-border ring-inset dark:ring-0",
            opened ? "pl-0.5" : "pl-1",
            punct ? "pr-0.5" : "pr-1",
          )}
        >
          {tok.slice(1, -1)}
        </code>
      );
      if (punct) {
        parts.push(
          <span key={k++} className="whitespace-nowrap">
            {chip}
            {punct}
          </span>,
        );
        last += punct.length;
      } else parts.push(chip);
    } else parts.push(<em key={k++}>{tok.slice(1, -1)}</em>);
  }
  if (last < text.length) parts.push(text.slice(last));
  return <span className={className}>{parts}</span>;
}

export interface StepLayoutProps {
  /** The Workbench or a stimulus panel; absent for steps that are only an answer. */
  stage?: ReactNode;
  /** Answers and the step's own feedback, in the prompt column. */
  answer?: ReactNode;
  /** The renderer's own buttons (Check, Play), placed before Continue in the footer. */
  actions?: ReactNode;
  /** Hide the exercise prompt (when the renderer shows it itself). */
  hidePrompt?: boolean;
  /** The listening equivalent of a sung task has its own local help. */
  listeningTip?: string | undefined;
  /** The prompt and the answer above the prose (the Make: the checklist matters more than the recap). */
  answerFirst?: boolean;
  /** After the first Check, Play can grade a revised code answer. */
  recheckOnEdit?: boolean;
  /** One entry per investigation question, using the same completeness test as Check. */
  questions?: readonly boolean[] | undefined;
}

export function StepLayout({
  stage,
  answer,
  actions,
  hidePrompt,
  listeningTip,
  answerFirst,
  questions,
  recheckOnEdit,
}: StepLayoutProps) {
  const h = useStepHost();
  const stepRef = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const answers = useRef<HTMLDivElement>(null);
  const [starts] = useState(() => new Set<StartAnswer>());
  const stepKey = `${h.mode}:${h.step.id}`;
  const active = h.mode === "lesson" && h.step.kind !== "make" && !h.locked && !h.checking;
  const list = active && questions && questions.length > 1 ? questions : null;
  const unanswered = list?.indexOf(false) ?? -1;
  const next =
    unanswered < 0
      ? null
      : {
          number: unanswered + 1,
          focus() {
            const question = answers.current?.querySelector<HTMLElement>(
              `[data-question="${unanswered + 1}"]`,
            );
            const target = question?.querySelector<HTMLElement>(
              '[data-answer] :is(input, textarea, select, button, [tabindex="0"]):not(:disabled, [tabindex="-1"], [aria-disabled="true"])',
            );
            if (!question || !target) return;
            question.scrollIntoView({ block: "nearest" });
            target.focus({ preventScroll: true });
          },
        };
  // Only the focused title and the question's listening button hand digits on. Editors and other controls
  // keep their own keys. With multiple questions the learner first chooses one by focus.
  const startAnswer = (event: KeyboardEvent<HTMLElement>) => {
    if (!active || h.exercise?.kind === "all" || list || starts.size !== 1) return;
    if (event.defaultPrevented || event.repeat || event.nativeEvent.isComposing) return;
    if (event.currentTarget !== document.activeElement || event.target !== event.currentTarget) return;
    for (const start of starts) start(event);
  };
  // Focus lands on the step's title after each transition (screen readers announce the new step).
  useEffect(() => {
    if (!stepKey) return;
    const el = heading.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }, [stepKey]);
  // Crossing the 760px layout split switches `.oak-lesson-step` between a two-column fixed frame and a
  // single scrolling column. Keep any focused control (e.g. the code editor at 200% zoom) scrolled into view.
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(width < 760px)");
    const keepVisible = () => {
      const root = stepRef.current;
      const focused = document.activeElement;
      if (root && focused instanceof HTMLElement && root.contains(focused) && focused !== heading.current) {
        focused.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    };
    mq.addEventListener("change", keepVisible);
    return () => mq.removeEventListener("change", keepVisible);
  }, []);
  const prompt = h.exercise?.prompt;
  const how =
    h.mode === "lesson"
      ? howTo(h.exercise, {
          beatsPerBar: METERS[h.exercise?.meter ?? h.env.meter].unitsPerBar,
          inSong: h.song?.kind === "take",
          replayMake: !!h.makeVisit?.replay,
          recheckOnEdit: !!recheckOnEdit,
          locked: h.locked,
        })
      : null;
  const kindLabel =
    h.mode === "checkpoint"
      ? "Checkpoint"
      : listeningTip || (h.step.kind === "sing" && h.voice.quiet)
        ? "Listen"
        : STEP_KIND_LABEL[h.step.kind];
  const wide = stage !== undefined && stage !== null;
  const prose = h.prose ? <div className="oak-lesson-prose mt-3">{h.prose}</div> : null;
  return (
    <AnswerNavigation value={active ? { starts, next, startAnswer } : null}>
      <div
        ref={stepRef}
        className={clsx(
          "oak-lesson-step grid h-full min-h-0 grid-rows-[minmax(0,1fr)_auto] min-[760px]:grid-rows-[minmax(0,1fr)_fit-content(42%)] min-[760px]:overflow-hidden",
          wide
            ? "grid-cols-[minmax(0,352px)_minmax(0,1fr)] min-[1400px]:grid-cols-[minmax(0,384px)_minmax(0,1fr)]"
            : "grid-cols-1",
        )}
        data-testid="lesson-step"
        data-step={h.step.id}
        data-kind={h.step.kind}
        data-exercise={h.exercise?.kind ?? "none"}
      >
        <section
          aria-labelledby={`${stepKey}-title`}
          data-keyscope="lesson-prompt"
          className={clsx(
            "flex min-h-0 min-w-0 flex-col bg-surface",
            wide ? "border-r border-border" : "mx-auto w-full max-w-[44rem] border-x border-border",
          )}
        >
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-10 scroll-pb-10">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-text-2">
              <span className="font-semibold tracking-wider text-accent uppercase">{kindLabel}</span>
              <span className="text-text-3">·</span>
              {h.mode === "checkpoint" ? "Item" : "Step"} {h.index + 1} of {h.total}
              {h.step.graded && !listeningTip ? <span className="ml-auto text-text-3">Graded</span> : null}
              {h.reviewControls}
            </p>
            <h2
              id={`${stepKey}-title`}
              ref={heading}
              onKeyDown={startAnswer}
              tabIndex={-1}
              className="mt-1 font-display text-[1.5rem] leading-tight font-semibold tracking-tight text-balance outline-none"
              data-testid="step-title"
            >
              {h.step.title}
            </h2>
            {h.banner}
            {answerFirst ? null : prose}
            {prompt && !hidePrompt ? (
              <section
                aria-label="Your task"
                data-testid="step-task"
                className="mt-3 max-w-[60ch] rounded-card bg-lane-in px-3.5 py-2.5"
              >
                {/* The heading runs in, like "How:": on its own row it cost every step a line of height, and a
                  step's own action (U03.L09 S5's Sing) has to stay above the fold at 1280×720. */}
                <p className="leading-relaxed">
                  <span className="mr-2 text-xs font-semibold tracking-wide text-accent uppercase">
                    Your task
                  </span>
                  <InlineMd text={prompt} />
                </p>
                {how ? (
                  <p
                    className="mt-1.5 border-t border-accent/20 pt-1.5 text-sm leading-normal text-text-2"
                    data-testid="step-how"
                  >
                    <span className="sr-only">How: </span>
                    <InlineMd text={how} />
                  </p>
                ) : null}
              </section>
            ) : null}
            {answer ? (
              <div className="mt-3 flex flex-col gap-3" data-answer-area ref={answers}>
                {answer}
              </div>
            ) : null}
            {answerFirst ? prose : null}
          </div>
        </section>
        {/* Keep all three panels as grid siblings so keyboard order can follow the
          visible rows when the workbench stacks between the prompt and actions. */}
        <footer
          data-keyscope="lesson-prompt"
          className={clsx(
            "flex min-h-0 flex-col border-t border-border bg-surface px-4 py-2 min-[760px]:max-h-full min-[760px]:overflow-hidden",
            wide ? "border-r" : "mx-auto w-full max-w-[44rem] border-x",
          )}
          data-testid="step-footer"
        >
          {list && (
            <div
              className="mb-2 flex min-h-7 shrink-0 flex-wrap items-center justify-between gap-x-2 text-sm"
              data-testid="question-progress"
            >
              <span role="status" className="text-text-2">
                {list.filter(Boolean).length} of {list.length} answered
              </span>
              {next && (
                <button
                  type="button"
                  className="min-h-7 rounded-control font-medium text-link hover:underline"
                  onClick={next.focus}
                >
                  Go to question {next.number}
                </button>
              )}
            </div>
          )}
          {h.renderFooter(actions ?? null, listeningTip)}
        </footer>
        {wide ? (
          <section
            aria-label="Workbench"
            className="oak-lesson-stage @container/lesson-stage col-start-2 row-span-2 row-start-1 min-h-0 min-w-0 overflow-y-auto p-4"
          >
            {stage}
          </section>
        ) : null}
      </div>
    </AnswerNavigation>
  );
}
