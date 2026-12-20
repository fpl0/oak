import type {
  CheckpointItemSpec,
  Choice,
  Degree,
  Diagnostic,
  Exercise,
  KeySpec,
  MeterId,
  PickupSpec,
  Trial,
} from "@oak/api";
import { DEGREES } from "@oak/content-kit";
import type { DrillTrialResult } from "@oak/drills";
import { intervalSpelling } from "../../drills/interval-spelling.ts";
import { expectedText, rhythmGridText, tapFeedback, tapReport, writtenCue } from "../../drills/model.ts";
import { comparePlan, isFetTrial } from "../../drills/plans.ts";
import { lanesReport, tapLanesOf } from "../../drills/wave7.ts";
import { renderer } from "../feedback.ts";
import { answerSpecOf, withTrialOptions } from "../model.ts";
import { CP_KEY, checkpointPercent, familyResponse, type ItemRecord } from "./model.ts";

/** Reproduce only material the question made public. Never turn a hidden
 * listening stimulus or the source of a reading exercise into a code reveal. */
export interface ReviewSource {
  keySpec: KeySpec;
  meter: MeterId;
  pickup?: PickupSpec;
  cards?: Choice[];
  shownCode?: string;
  music?: { code: string; bars: number; view: "staff" | "roll" | "lead" };
}

function reviewSource(ex: Exercise, fallback: KeySpec): ReviewSource | null {
  const source: ReviewSource = {
    keySpec: ex.key ?? fallback,
    meter: ex.meter ?? "4/4",
    ...(ex.pickup ? { pickup: ex.pickup } : {}),
  };
  if ("answer" in ex && ex.answer?.ui === "choice") {
    // Keep the displayed ordering, including a fact's deterministic shuffle.
    const spec = answerSpecOf(ex);
    if (
      spec?.ui === "choice" &&
      spec.layout &&
      spec.layout !== "buttons" &&
      spec.options.some((o) => o.audio)
    )
      source.cards = spec.options;
  }
  if (ex.kind === "staff-read") source.music = { code: ex.source, bars: ex.bars, view: "staff" };
  const stim = "stimulus" in ex ? ex.stimulus : null;
  if (stim?.src === "code") {
    if (stim.showCode) source.shownCode = stim.code.replace(/[⟪⟫]/g, "");
    const view = stim.showLeadSheet ? "lead" : stim.showStaff ? "staff" : stim.showRoll ? "roll" : null;
    if (view) source.music = { code: stim.code, bars: stim.bars, view };
  }
  return source.music || source.cards || source.shownCode ? source : null;
}

export interface ReviewItem {
  idx: number;
  step: { title: string };
  exercise: Exercise;
  trial: Trial | null;
}
export interface ReviewRow {
  number: number;
  title: string;
  skillId: string;
  counted: boolean;
  revisit: boolean;
  mark: string;
  prompt: string;
  code: string | null;
  played?: ItemRecord["played"];
  /** Seconds from the response window, exactly as received by the tap grader. */
  taps?: number[];
  answer: string | null;
  next: string | null;
  trial: Trial | null;
  source?: ReviewSource;
  pickedDegree?: Degree;
}

/** Reuse the practice comparison so both notes resolve in the register of
 * the original trial. Do not infer a pitch from the displayed label. */
export function degreeComparison(row: ReviewRow) {
  const { trial, pickedDegree } = row;
  if (!trial || !pickedDegree) return null;
  const target = trial.expected.degrees?.[0];
  if (!target || target === pickedDegree) return null;
  const mine = { degrees: [pickedDegree] };
  const plan = comparePlan(trial, { taps: null, answer: mine }, null);
  if (!plan) return null;
  return {
    plan,
    label: `Hear my ${expectedText(null, mine)}, then the target ${expectedText(null, trial.expected)}`,
  };
}

/** Use the original matches. Re-grading at review could apply a different calibration. */
export function tapReview(trial: Trial, result: DrillTrialResult): ItemRecord["tapReview"] {
  if (trial.params.mode !== "tap" || !result.tapStats?.length) return;
  const lanes = tapLanesOf(trial);
  const summary = lanes ? lanesReport(lanes, result) : tapReport(result);
  if (!summary) return;
  // The comparison renders a single voice. Keep a two-handed learner's cues separate.
  let advice =
    lanes && result.tapStats.some((lane) => lane.matched < lane.total || lane.extra)
      ? "Listen to the pattern one hand at a time. Count the beats before joining in."
      : tapFeedback(result);
  const allMatched = result.tapStats.every((lane) => lane.matched === lane.total && !lane.extra);
  if (result.credit < 1 && allMatched)
    advice += " The score also reflects how close each tap came to its target.";
  return { summary, advice, inTime: result.correct && allMatched };
}

function reviewTaps(record: ItemRecord, trial: Trial): number[] | undefined {
  if (record.skipped || trial.params.mode !== "tap" || !("taps" in record.response)) return;
  const at = typeof trial.params.responseAt === "number" ? trial.params.responseAt : 0;
  const taps = familyResponse(record.response, 0, 1, at).taps;
  return taps?.length && taps.every(Number.isFinite) ? taps : undefined;
}

function firstIssue(
  record: ItemRecord,
  ex: Exercise,
  trial: Trial | null,
  catalog: Parameters<typeof renderer>[0],
): string | null {
  const result = record.result;
  if (record.skipped && !result) return null;
  const ds = result?.diagnostics ?? [];
  const problem =
    result?.rubric?.find((r) => r.required && !r.ok)?.diag ??
    ds.find((d) => d.severity === "error") ??
    ds.find((d) => d.severity === "warn");
  if (!problem) return null;
  if (problem.id === "eval.mini-parse" && problem.params.detail)
    return `Check the pattern in quotes. ${problem.params.detail}.`;
  if (trial?.params.mode === "code" && problem.where?.bar) return writtenCue(ds);
  if (trial && (problem.id === "id.wrong" || trial.params.mode === "tap")) return null;
  const text = renderer(catalog, result, ex)(problem);
  // A family-specific diagnostic may have only a count, with no fields for the lesson template.
  return !text || text === problem.id || /\{\w+\}|\b(?:NaN|undefined)\b|\[object|\b(?:fam|tb|cd)\./.test(text)
    ? null
    : text;
}

function answerText(record: ItemRecord, ex: Exercise, trial: Trial | null) {
  if (!("answer" in record.response) || record.skipped) return null;
  const value = record.response.answer;
  const spec = withTrialOptions(answerSpecOf(ex), trial);
  if (value.text) return value.text.join(" ");
  if (trial) {
    const grid = rhythmGridText(trial, value);
    if (grid) return grid;
  }
  return expectedText(spec, value);
}
function nextTry(record: ItemRecord, item: ReviewItem, catalog: Parameters<typeof renderer>[0]) {
  const { trial, exercise } = item;
  if (!record.skipped && trial && "answer" in record.response) {
    const spelling = intervalSpelling(trial, record.response.answer?.text?.[0]);
    if (spelling) return spelling;
  }
  const issue = firstIssue(record, exercise, trial, catalog);
  if (issue) return issue;
  if (record.skipped) return null;
  if (trial) {
    if (typeof trial.params.showKey === "number") {
      return `The highlighted key is ${trial.expected.text?.[0] ?? "on the keyboard"}. Find C just left of a pair of black keys and count from there.`;
    }
    if (trial.params.mode === "tap")
      return "Listen to the pattern over its pulse. Count through the rests before tapping it again.";
    if (trial.params.mode === "sing")
      return "Hold the first note in your head. Echo the shape in a comfortable octave.";
    const correct =
      rhythmGridText(trial, trial.expected) ??
      expectedText(withTrialOptions(answerSpecOf(exercise), trial), trial.expected);
    if (correct && !/\b(?:fam|tb|cd)\.|\[object/.test(correct)) return `Compare with ${correct}.`;
  }
  return "Go back to the prompt and try it once more from memory.";
}

/** Only for the just-submitted result. No extra storage, request, or tutor context.
 * Item numbers follow the visible attempt, including when Quiet mode set aside a singing item. */
export function reviewRows(
  items: readonly ReviewItem[],
  specs: readonly CheckpointItemSpec[],
  records: readonly ItemRecord[],
  catalog: ((d: Diagnostic, overrides?: Exercise["feedbackText"]) => string) | null,
  fallbackKey: KeySpec = CP_KEY,
): ReviewRow[] {
  const saved = new Map(records.map((r) => [r.idx, r]));
  return items.map((item, i) => {
    const spec = specs.find((s) => s.idx === item.idx);
    const record = saved.get(item.idx);
    const counted = spec?.role === "gating";
    const skipped = !record || record.skipped;
    // A failed required check can still carry near-full partial credit. Keep its advice visible.
    const full = !skipped && record.score >= 1 - 1e-9;
    const correct = full && (!record.result || record.result.status === "pass");
    // Human taps can be in time without being sample-perfect. Keep the fractional
    // mark and the comparison, and only flag a miss if the original take needed work.
    const inTime = !skipped && item.trial?.params.mode === "tap" && record.tapReview?.inTime === true;
    const revisit = skipped ? counted : !correct && !inTime;
    const mark = skipped
      ? "Skipped"
      : correct
        ? "Correct"
        : full
          ? "Needs another look"
          : checkpointPercent(record.score);
    let answer: string | null = null;
    let next: string | null = null;
    let taps: number[] | undefined;
    let pickedDegree: Degree | undefined;
    const source = item.trial ? null : reviewSource(item.exercise, fallbackKey);
    // Hand-in has succeeded. Even a stale saved answer or a missing diagnostic
    // template must leave the result and all other questions accessible.
    if (record) {
      try {
        if (item.trial) taps = reviewTaps(record, item.trial);
        if (
          revisit &&
          !skipped &&
          item.trial &&
          isFetTrial(item.trial) &&
          item.trial.expected.degrees?.length === 1
        ) {
          const picked = familyResponse(record.response, 0, 1, 0, item.trial.expected, item.trial).answer
            ?.degrees;
          if (picked?.length === 1 && picked[0] && DEGREES.includes(picked[0])) pickedDegree = picked[0];
        }
        if (
          !skipped &&
          item.trial?.params.mode === "tap" &&
          typeof record.tapReview?.summary === "string" &&
          typeof record.tapReview.advice === "string"
        ) {
          answer = record.tapReview.summary;
          if (!full) next = record.tapReview.advice;
        } else {
          answer = answerText(record, item.exercise, item.trial);
          if (revisit) next = nextTry(record, item, catalog);
        }
      } catch {
        if (revisit) next = "Read the prompt again. Which part would you try first?";
      }
    }
    return {
      number: i + 1,
      title: item.step.title,
      skillId: spec?.skillId ?? "",
      counted,
      revisit,
      mark,
      prompt: item.exercise.prompt,
      answer,
      code: record && "code" in record.response ? record.response.code : null,
      ...(record?.played ? { played: record.played } : {}),
      ...(taps ? { taps } : {}),
      ...(pickedDegree ? { pickedDegree } : {}),
      next,
      trial: item.trial,
      ...(source ? { source } : {}),
    };
  });
}
